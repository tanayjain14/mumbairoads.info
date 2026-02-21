-- ============================================================
-- Fix all Supabase security linter issues
-- Run in Supabase SQL Editor
-- ============================================================

-- ============================================================
-- 1. Enable RLS on all public tables
-- ============================================================

ALTER TABLE public.road_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spatial_ref_sys ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 2. RLS Policies - Public read, service_role write
--
-- This is a public accountability dashboard. All data is
-- meant to be publicly readable. Writes only happen via
-- server scripts using the service_role key (which bypasses RLS).
-- ============================================================

-- road_projects: public read
CREATE POLICY "Public read access" ON public.road_projects
  FOR SELECT USING (true);

CREATE POLICY "Service role full access" ON public.road_projects
  FOR ALL USING (auth.role() = 'service_role');

-- tender_documents: public read
CREATE POLICY "Public read access" ON public.tender_documents
  FOR SELECT USING (true);

CREATE POLICY "Service role full access" ON public.tender_documents
  FOR ALL USING (auth.role() = 'service_role');

-- tender_chunks: public read
CREATE POLICY "Public read access" ON public.tender_chunks
  FOR SELECT USING (true);

CREATE POLICY "Service role full access" ON public.tender_chunks
  FOR ALL USING (auth.role() = 'service_role');

-- tender_summaries: public read
CREATE POLICY "Public read access" ON public.tender_summaries
  FOR SELECT USING (true);

CREATE POLICY "Service role full access" ON public.tender_summaries
  FOR ALL USING (auth.role() = 'service_role');

-- spatial_ref_sys: PostGIS system table, read-only
CREATE POLICY "Public read access" ON public.spatial_ref_sys
  FOR SELECT USING (true);

-- ============================================================
-- 3. Fix function search_path (mutable search_path warnings)
--
-- Recreate functions with explicit search_path to prevent
-- schema injection attacks.
-- ============================================================

-- get_roads_geojson
CREATE OR REPLACE FUNCTION public.get_roads_geojson()
RETURNS json
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(
      json_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(geometry)::json,
        'properties', json_build_object(
          'id', id,
          'name', name,
          'ward', ward,
          'zone', zone,
          'contractor_id', contractor_id
        )
      )
    ), '[]'::json)
  )
  FROM public.roads
  WHERE geometry IS NOT NULL;
$$;

-- get_potholes_geojson
CREATE OR REPLACE FUNCTION public.get_potholes_geojson(
  p_status text DEFAULT NULL,
  p_road_id integer DEFAULT NULL
)
RETURNS json
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT json_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(json_agg(
      json_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(p.geometry)::json,
        'properties', json_build_object(
          'id', p.id,
          'road_id', p.road_id,
          'status', p.status,
          'reported_at', p.reported_at,
          'resolved_at', p.resolved_at
        )
      )
    ), '[]'::json)
  )
  FROM public.potholes p
  WHERE p.geometry IS NOT NULL
    AND (p_status IS NULL OR p.status = p_status)
    AND (p_road_id IS NULL OR p.road_id = p_road_id);
$$;

-- get_total_spent
CREATE OR REPLACE FUNCTION public.get_total_spent()
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(SUM(cost_rupees), 0) FROM public.repairs;
$$;

-- get_avg_resolution_days
CREATE OR REPLACE FUNCTION public.get_avg_resolution_days()
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    AVG(
      EXTRACT(EPOCH FROM (resolved_at - reported_at)) / 86400
    )::numeric,
    0
  )
  FROM public.potholes
  WHERE resolved_at IS NOT NULL;
$$;

-- ============================================================
-- 4. Add file_hash column for tender idempotency (new feature)
-- ============================================================

ALTER TABLE public.tender_documents
  ADD COLUMN IF NOT EXISTS file_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tender_documents_hash
  ON public.tender_documents(file_hash);

-- ============================================================
-- 5. Verify everything
-- ============================================================

-- Check RLS is enabled
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('road_projects', 'tender_documents', 'tender_chunks', 'tender_summaries', 'spatial_ref_sys');

-- Check policies exist
SELECT schemaname, tablename, policyname
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
