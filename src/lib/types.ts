// Database types

export interface Contractor {
  id: number;
  name: string;
  registration_id: string | null;
  total_roads_assigned: number;
  total_complaints: number;
  avg_resolution_days: number | null;
  created_at: string;
  updated_at: string;
}

export interface Road {
  id: number;
  name: string;
  alternate_names: string[] | null;
  geometry: string; // PostGIS geometry as WKT or GeoJSON
  ward: string | null;
  zone: string | null;
  road_type: string | null;
  length_km: number | null;
  contractor_id: number | null;
  last_repair_date: string | null;
  dlp_end_date: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  contractor?: Contractor;
  pothole_count?: number;
}

export interface Pothole {
  id: number;
  location: string; // PostGIS point as WKT or GeoJSON
  road_id: number | null;
  status: 'reported' | 'in_progress' | 'resolved' | 'invalid';
  reported_at: string | null;
  resolved_at: string | null;
  source: string | null;
  external_id: string | null;
  created_at: string;
  // Joined fields
  road?: Road;
}

export interface Repair {
  id: number;
  road_id: number | null;
  contractor_id: number | null;
  repair_type: string | null;
  cost_rupees: number | null;
  tender_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  dlp_months: number | null;
  source_url: string | null;
  created_at: string;
  // Joined fields
  road?: Road;
  contractor?: Contractor;
}

// GeoJSON types for map
export interface RoadGeoJSON {
  type: 'Feature';
  properties: {
    id: number;
    name: string;
    ward: string | null;
    zone: string | null;
    road_type: string | null;
    length_km: number | null;
    contractor_id: number | null;
    contractor_name: string | null;
    pothole_count: number;
    active_potholes: number;
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

export interface RoadsGeoJSONCollection {
  type: 'FeatureCollection';
  features: RoadGeoJSON[];
}

// Stats
export interface DashboardStats {
  total_roads: number;
  active_potholes: number;
  total_spent: number;
  contractors: number;
  avg_resolution_days: number;
}

// Road Projects (BMC disruption data)
export type DisruptionStatus = 'overdue' | 'neglected' | 'active' | 'completed' | 'on_hold';

export interface RoadProject {
  id: number;
  road_name: string;
  contractor_name: string;
  ward: string | null;
  length_m: number | null;
  width_m: number | null;
  status: 'In Progress' | 'Completed' | 'Not Started' | 'On Hold' | 'Deleted';
  disruption_status: DisruptionStatus;
  source: string | null;
  start_date: string | null;
  end_date: string | null;
  days_overdue: number;
  image_path: string | null;
  created_at: string;
  updated_at: string;
}

// Contractor Dossier
export interface ContractorDossier {
  name: string;
  total_projects: number;
  completed_projects: number;
  in_progress_projects: number;
  not_started_projects: number;
  overdue_projects: number;
  total_length_km: number;
  efficiency_score: number; // % completed
  wards: string[];
  avg_days_overdue: number;
  linked_tenders_count: number;
  total_tender_value: number;
}

// Disruption Stats
export interface DisruptionStats {
  total_projects: number;
  overdue_count: number;
  neglected_count: number;
  active_count: number;
  completed_count: number;
  total_disrupted_km: number;
}

// Filter state for search/filter bar
export interface FilterState {
  search: string;
  disruptions: string[];
  ward: string | null;
  contractor: string | null;
}

// PDF Tender Processing Types
export type TenderDocumentStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type TenderChunkType = 'cover' | 'scope' | 'specs' | 'pricing' | 'terms' | 'other';

export interface TenderDocument {
  id: number;
  filename: string;
  file_size_bytes: number | null;
  page_count: number | null;
  status: TenderDocumentStatus;
  tender_title: string | null;
  contractor_name: string | null;
  estimated_cost_rupees: number | null;
  raw_metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface TenderChunk {
  id: number;
  tender_id: number;
  chunk_index: number;
  page_start: number | null;
  page_end: number | null;
  raw_text: string;
  summary: string | null;
  chunk_type: TenderChunkType | null;
  token_count: number | null;
  extracted_data: TenderExtractedData | null;
  created_at: string;
}

export interface TenderExtractedData {
  contractor_names?: string[];
  amounts?: { value: number; currency: string; context: string }[];
  dates?: { date: string; context: string }[];
  specifications?: string[];
}

export interface TenderSummary {
  id: number;
  tender_id: number;
  executive_summary: string | null;
  key_facts: TenderKeyFacts | null;
  scope_of_work: string | null;
  model_used: string | null;
  created_at: string;
}

export interface TenderKeyFacts {
  tender_number?: string;
  tender_title?: string;
  issuing_authority?: string;
  contractor_name?: string;
  estimated_cost?: number;
  earnest_money_deposit?: number;
  completion_period_days?: number;
  bid_submission_deadline?: string;
  work_location?: string;
  key_specifications?: string[];
}
