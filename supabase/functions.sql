-- PostGIS helper functions for API
-- Run this in Supabase SQL Editor

-- Function to get roads as GeoJSON FeatureCollection
CREATE OR REPLACE FUNCTION get_roads_geojson()
RETURNS json
LANGUAGE sql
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
          'pothole_count', (SELECT COUNT(*) FROM potholes WHERE road_id = r.id),
          'active_potholes', (SELECT COUNT(*) FROM potholes WHERE road_id = r.id AND status != 'resolved')
        ),
        'geometry', ST_AsGeoJSON(r.geometry)::json
      )
    ), '[]')
  )
  FROM roads r
  LEFT JOIN contractors c ON r.contractor_id = c.id;
$$;

-- Function to get potholes as GeoJSON FeatureCollection
CREATE OR REPLACE FUNCTION get_potholes_geojson(p_status text DEFAULT NULL, p_road_id int DEFAULT NULL)
RETURNS json
LANGUAGE sql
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
        'geometry', ST_AsGeoJSON(p.location)::json
      )
    ), '[]')
  )
  FROM potholes p
  LEFT JOIN roads r ON p.road_id = r.id
  WHERE (p_status IS NULL OR p.status = p_status)
    AND (p_road_id IS NULL OR p.road_id = p_road_id);
$$;
