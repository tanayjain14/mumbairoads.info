-- Mumbai Roads Monitor Database Schema
-- Run this in Supabase SQL Editor

-- Enable PostGIS extension (usually already enabled in Supabase)
CREATE EXTENSION IF NOT EXISTS postgis;

-- Contractors table
CREATE TABLE contractors (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  registration_id VARCHAR(100),
  total_roads_assigned INT DEFAULT 0,
  total_complaints INT DEFAULT 0,
  avg_resolution_days DECIMAL(5,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Roads table with geometry
CREATE TABLE roads (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  alternate_names TEXT[],
  geometry GEOMETRY(LINESTRING, 4326),
  ward VARCHAR(10),
  zone VARCHAR(50),
  road_type VARCHAR(50), -- 'concrete', 'asphalt', 'mixed'
  length_km DECIMAL(10,2),
  contractor_id INT REFERENCES contractors(id),
  last_repair_date DATE,
  dlp_end_date DATE, -- defect liability period end
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Pothole reports
CREATE TABLE potholes (
  id SERIAL PRIMARY KEY,
  location GEOMETRY(POINT, 4326),
  road_id INT REFERENCES roads(id),
  status VARCHAR(50) DEFAULT 'reported', -- 'reported', 'in_progress', 'resolved', 'invalid'
  reported_at TIMESTAMP WITH TIME ZONE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  source VARCHAR(50), -- 'bmc_app', 'twitter', 'manual'
  external_id VARCHAR(100), -- BMC complaint ID
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Repair history
CREATE TABLE repairs (
  id SERIAL PRIMARY KEY,
  road_id INT REFERENCES roads(id),
  contractor_id INT REFERENCES contractors(id),
  repair_type VARCHAR(100), -- 'pothole_fix', 'resurfacing', 'concrete'
  cost_rupees BIGINT,
  tender_id VARCHAR(100),
  started_at DATE,
  completed_at DATE,
  dlp_months INT DEFAULT 12,
  source_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Spatial indexes for fast geo queries
CREATE INDEX idx_roads_geometry ON roads USING GIST(geometry);
CREATE INDEX idx_potholes_location ON potholes USING GIST(location);

-- Regular indexes
CREATE INDEX idx_roads_contractor ON roads(contractor_id);
CREATE INDEX idx_roads_ward ON roads(ward);
CREATE INDEX idx_potholes_road ON potholes(road_id);
CREATE INDEX idx_potholes_status ON potholes(status);
CREATE INDEX idx_repairs_road ON repairs(road_id);

-- Enable Row Level Security (optional, can be configured later)
ALTER TABLE contractors ENABLE ROW LEVEL SECURITY;
ALTER TABLE roads ENABLE ROW LEVEL SECURITY;
ALTER TABLE potholes ENABLE ROW LEVEL SECURITY;
ALTER TABLE repairs ENABLE ROW LEVEL SECURITY;

-- Public read access policies (for MVP - no auth)
CREATE POLICY "Public read access" ON contractors FOR SELECT USING (true);
CREATE POLICY "Public read access" ON roads FOR SELECT USING (true);
CREATE POLICY "Public read access" ON potholes FOR SELECT USING (true);
CREATE POLICY "Public read access" ON repairs FOR SELECT USING (true);
