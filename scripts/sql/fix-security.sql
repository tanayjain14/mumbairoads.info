-- ============================================================
-- Fix all Supabase security linter issues (v3)
-- Run in Supabase SQL Editor (safe to re-run, fully idempotent)
--
-- Fixes:
--   ERROR: RLS disabled on 4 app tables (spatial_ref_sys unfixable, see below)
--   WARN:  Mutable search_path on 4 functions
--   NOTE:  PostGIS cannot SET SCHEMA on this instance, so
--          "extension in public" warning is accepted (cosmetic)
--
-- Based on GPT-5.3 security review + manual verification.
-- ============================================================

BEGIN;

-- ============================================================
-- 1. PostGIS extension stays in public schema
--
-- PostGIS does not support SET SCHEMA on this Supabase instance.
-- Instead we enable RLS on spatial_ref_sys directly and accept
-- the "extension in public" warning (cosmetic, not a real risk).
-- ============================================================


-- ============================================================
-- 2. Enable RLS on all public tables without it
-- ============================================================

ALTER TABLE public.road_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_summaries ENABLE ROW LEVEL SECURITY;
-- spatial_ref_sys: owned by supabase_admin, cannot enable RLS or move.
-- This is a known Supabase limitation (see github.com/orgs/supabase/discussions/26302).
-- The table only contains EPSG coordinate system definitions (no sensitive data).
-- The linter warning for this table must be accepted.


-- ============================================================
-- 3. RLS Policies - Public read only
--
-- This is a public accountability dashboard:
--   - All data is publicly readable (anon + authenticated)
--   - Writes happen ONLY via server scripts using service_role key
--   - service_role bypasses RLS entirely, so no write policies needed
--
-- DROP IF EXISTS makes this idempotent.
-- ============================================================

-- road_projects
DROP POLICY IF EXISTS "Public read access" ON public.road_projects;
DROP POLICY IF EXISTS "Service role full access" ON public.road_projects;
CREATE POLICY "Public read access" ON public.road_projects
  FOR SELECT USING (true);

-- tender_documents
DROP POLICY IF EXISTS "Public read access" ON public.tender_documents;
DROP POLICY IF EXISTS "Service role full access" ON public.tender_documents;
CREATE POLICY "Public read access" ON public.tender_documents
  FOR SELECT USING (true);

-- tender_chunks
DROP POLICY IF EXISTS "Public read access" ON public.tender_chunks;
DROP POLICY IF EXISTS "Service role full access" ON public.tender_chunks;
CREATE POLICY "Public read access" ON public.tender_chunks
  FOR SELECT USING (true);

-- tender_summaries
DROP POLICY IF EXISTS "Public read access" ON public.tender_summaries;
DROP POLICY IF EXISTS "Service role full access" ON public.tender_summaries;
CREATE POLICY "Public read access" ON public.tender_summaries
  FOR SELECT USING (true);

-- spatial_ref_sys: cannot set RLS (owned by supabase_admin, known limitation)


-- ============================================================
-- 4. Fix function search_path (mutable search_path warnings)
--
-- Adds SET search_path = public and SECURITY INVOKER + schema-
-- qualifies all references. search_path must include public because
-- PostGIS stays in public and its operators/casts need it resolvable.
-- Function response shapes are preserved
-- EXACTLY as the originals in supabase/functions.sql and
-- supabase/stats-functions.sql to avoid app regressions.
-- ============================================================

-- get_roads_geojson
-- Original: supabase/functions.sql - returns road_type, length_km,
-- contractor_name (via JOIN), pothole_count, active_potholes
CREATE OR REPLACE FUNCTION public.get_roads_geojson()
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(
      json_build_object(
        'type', 'Feature',
        'properties', json_build_object(
          'id', r.id,
          'name', r.name,
          'ward', r.ward,
          'zone', r.zone,
          'road_type', r.road_type,
          'length_km', r.length_km,
          'contractor_id', r.contractor_id,
          'contractor_name', c.name,
          'pothole_count', (SELECT COUNT(*) FROM public.potholes WHERE road_id = r.id),
          'active_potholes', (SELECT COUNT(*) FROM public.potholes WHERE road_id = r.id AND status != 'resolved')
        ),
        'geometry', public.ST_AsGeoJSON(r.geometry)::json
      )
    ), '[]')
  )
  FROM public.roads r
  LEFT JOIN public.contractors c ON r.contractor_id = c.id;
$$;

-- get_potholes_geojson
-- Original: supabase/functions.sql - uses p.location (NOT p.geometry),
-- returns road_name (via JOIN) and source
CREATE OR REPLACE FUNCTION public.get_potholes_geojson(
  p_status text DEFAULT NULL,
  p_road_id int DEFAULT NULL
)
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(
      json_build_object(
        'type', 'Feature',
        'properties', json_build_object(
          'id', p.id,
          'road_id', p.road_id,
          'road_name', r.name,
          'status', p.status,
          'reported_at', p.reported_at,
          'resolved_at', p.resolved_at,
          'source', p.source
        ),
        'geometry', public.ST_AsGeoJSON(p.location)::json
      )
    ), '[]')
  )
  FROM public.potholes p
  LEFT JOIN public.roads r ON p.road_id = r.id
  WHERE (p_status IS NULL OR p.status = p_status)
    AND (p_road_id IS NULL OR p.road_id = p_road_id);
$$;

-- get_total_spent
-- Original: supabase/stats-functions.sql - returns BIGINT
CREATE OR REPLACE FUNCTION public.get_total_spent()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(cost_rupees), 0)::BIGINT FROM public.repairs;
$$;

-- get_avg_resolution_days
-- Original: supabase/stats-functions.sql - returns NUMERIC(5,1),
-- filters on status='resolved' AND both dates non-null
CREATE OR REPLACE FUNCTION public.get_avg_resolution_days()
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE(
    AVG(EXTRACT(EPOCH FROM (resolved_at - reported_at)) / 86400),
    0
  )::NUMERIC(5,1)
  FROM public.potholes
  WHERE status = 'resolved'
    AND resolved_at IS NOT NULL
    AND reported_at IS NOT NULL;
$$;

COMMIT;


-- ============================================================
-- 5. Verify everything (run after COMMIT)
-- ============================================================

-- Check RLS is enabled on all app tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'road_projects', 'tender_documents', 'tender_chunks', 'tender_summaries',
    'contractors', 'roads', 'potholes', 'repairs'
  )
ORDER BY tablename;

-- Check policies exist
SELECT schemaname, tablename, policyname, permissive, cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- Confirm function search_paths are locked down
SELECT proname, proconfig
FROM pg_proc
WHERE proname IN ('get_roads_geojson', 'get_potholes_geojson', 'get_total_spent', 'get_avg_resolution_days')
  AND pronamespace = 'public'::regnamespace;

-- spatial_ref_sys: linter warning persists (owned by supabase_admin, unfixable)
-- See: https://github.com/orgs/supabase/discussions/26302
