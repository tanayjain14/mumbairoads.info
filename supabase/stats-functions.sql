-- Stats helper functions
-- Run this in Supabase SQL Editor

-- Function to get total spent on repairs
CREATE OR REPLACE FUNCTION get_total_spent()
RETURNS BIGINT
LANGUAGE sql
AS $$
  SELECT COALESCE(SUM(cost_rupees), 0)::BIGINT FROM repairs;
$$;

-- Function to calculate average resolution days
CREATE OR REPLACE FUNCTION get_avg_resolution_days()
RETURNS NUMERIC
LANGUAGE sql
AS $$
  SELECT COALESCE(
    AVG(EXTRACT(EPOCH FROM (resolved_at - reported_at)) / 86400),
    0
  )::NUMERIC(5,1)
  FROM potholes
  WHERE status = 'resolved' AND resolved_at IS NOT NULL AND reported_at IS NOT NULL;
$$;

-- Update contractor avg_resolution_days based on their repairs
UPDATE contractors c
SET avg_resolution_days = (
  SELECT AVG(EXTRACT(EPOCH FROM (p.resolved_at - p.reported_at)) / 86400)::NUMERIC(5,2)
  FROM potholes p
  JOIN roads r ON p.road_id = r.id
  WHERE r.contractor_id = c.id
    AND p.status = 'resolved'
    AND p.resolved_at IS NOT NULL
    AND p.reported_at IS NOT NULL
);
