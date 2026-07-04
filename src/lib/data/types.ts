/** BMC refresh produces raw project status; status derivation and filters consume it. */
export type BmcStatus =
  | "In Progress"
  | "Completed"
  | "Not Started"
  | "On Hold"
  | "Deleted";

/** UI derives this from BmcStatus and todayIST; views and filters consume it. */
export type DisruptionStatus =
  | "overdue"
  | "awaiting_closeout"
  | "active"
  | "neglected"
  | "completed"
  | "on_hold";

export interface PhaseWindow {
  plannedStart: string | null;
  plannedEnd: string | null;
}

export interface ProjectTimeline {
  excavation: PhaseWindow;
  ducting: PhaseWindow;
  concreting: PhaseWindow;
  pqcPercentProgress: number | null;
  pqcCompletedOn: string | null;
}

/** Data refresh produces one normalized BMC road project; all dashboard views consume it. */
export interface Project {
  // Deterministic slug of roadName|ward|startDate; null fields use literal "x".
  // Slug rule: lowercase, non-alphanumerics -> single hyphen, trim hyphens.
  id: string;
  roadName: string; // as sent by BMC, with surrounding whitespace trimmed
  // Contract-level code from contractorName suffix or road-layer record; null when BMC carries none.
  workCode: string | null;
  contractor: string; // canonicalized (W-code stripped, normalized)
  contractorRaw: string; // as sent by BMC, with surrounding whitespace trimmed
  ward: string | null; // canonical ward code, e.g. "K/W"
  zone: string | null;
  roadType: string | null;
  lengthM: number | null;
  widthM: number | null;
  status: BmcStatus;
  startDate: string | null; // ISO date "2023-04-01"
  endDate: string | null;
  imagePath: string | null;
  hasGeometry: boolean;
  geometryIds: string[]; // feature ids in roads.geojson
  timeline?: ProjectTimeline; // only emitted for matched In Progress projects with BMC phase data
}

/** Data refresh writes this on each GeoJSON feature; map and joins consume it. */
export interface RoadFeatureProps {
  id: string; // stable feature id
  projectId: string | null; // Project.id, null only if join failed
}

/** Data refresh writes MultiLineString geometry; map rendering consumes it. */
export interface RoadFeatureGeometry {
  type: "MultiLineString";
  coordinates: number[][][];
}

/** Data refresh writes one road segment feature; map rendering and joins consume it. */
export interface RoadFeature {
  type: "Feature";
  properties: RoadFeatureProps;
  geometry: RoadFeatureGeometry;
}

/** Data refresh writes the road layer file; map rendering consumes it. */
export interface RoadsGeoJson {
  type: "FeatureCollection";
  features: RoadFeature[];
}

/** Data refresh writes dataset provenance and counts; diagnostics and headers consume it. */
export interface Meta {
  scrapedAt: string; // ISO timestamp
  sources: { projects: string; roadLayer: string };
  counts: {
    projects: number;
    features: number;
    matchedFeatures: number;
    unmatchedFeatures: number;
    projectsWithGeometry: number;
    deletedProjects: number;
  };
  validation: {
    joinMatchRate: number;
    ambiguousJoins: number;
    notes: string[];
  };
}

/** Tender CLI produces extracted tender facts; tender panels and linking consume it. */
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

/** Tender CLI produces one summarized tender; tender panels and contractor links consume it. */
export interface Tender {
  id: string; // sha256 file hash
  filename: string;
  pageCount: number | null;
  title: string | null;
  contractor: string | null;
  contractorRaw: string | null;
  estimatedCostRupees: number | null;
  executiveSummary: string;
  scopeOfWork: string;
  keyFacts: TenderKeyFacts;
  processedAt: string;
}

/** Tender CLI writes the tender data file; tender panels and linking consume it. */
export interface TendersFile {
  generatedAt: string;
  modelUsed: string;
  tenders: Tender[];
}

/** Mahatenders refresh writes currently open BMC Roads tenders; the Tenders tab consumes it. */
export interface ActiveTender {
  refNo: string;
  tenderId: string;
  title: string;
  workDescription: string;
  category: string | null;
  estValueRupees: number | null;
  emdRupees: number | null;
  ePublishedDate: string;
  closingDate: string;
  openingDate: string;
  orgChain: string;
  wardHint: string | null;
}

/** Active tender scraper writes the live open-tender data file served from public/data. */
export interface ActiveTendersFile {
  scrapedAt: string;
  source: "https://mahatenders.gov.in";
  tenders: ActiveTender[];
}

/** UI owns this state; static-data filters and map/list components consume it. */
export interface FilterState {
  search: string;
  disruptions: DisruptionStatus[];
  ward: string | null;
  contractor: string | null;
  monsoonMissed: boolean;
}

/** Client-side aggregation produces this summary; dashboard stat cards consume it. */
export interface DisruptionStats {
  total_projects: number;
  overdue_count: number;
  awaiting_closeout_count: number;
  neglected_count: number;
  active_count: number;
  completed_count: number;
  total_disrupted_km: number;
}

/** Client-side aggregation computes this derived view; side panels consume it, not data files. */
export interface ContractorDossier {
  name: string;
  total_projects: number;
  completed_projects: number;
  in_progress_projects: number;
  not_started_projects: number;
  overdue_projects: number;
  awaiting_closeout_projects: number;
  total_length_km: number;
  delivered_km: number;
  in_progress_km: number;
  efficiency_score: number; // % completed
  wards: string[];
  avg_days_overdue: number;
  linked_tenders_count: number;
  total_tender_value: number;
  cost_per_km_rupees: number | null;
}
