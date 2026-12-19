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
  startDate: string | null; // ISO date "2023-04-01"; null when BMC sent none or a malformed one
  endDate: string | null;
  // Raw BMC values excluded from calculations as obviously malformed (e.g. year 0206); emitted only when present.
  malformedDates?: { startDate?: string; endDate?: string };
  imagePath: string | null;
  hasGeometry: boolean;
  geometryIds: string[]; // feature ids in roads.geojson
  geometryWarning?: "length" | "separated";
  distantGeometryIds?: string[]; // mapped features well outside the listed ward on the legacy map
  timeline?: ProjectTimeline; // only emitted for matched In Progress projects with BMC phase data
}

/** The dashboard needs feature ids only for lines with a disputed ward. */
export type DashboardProject = Omit<Project, "geometryIds"> & { bidRef?: [page: number, row: number] };

export interface RoadSegment {
  project: DashboardProject | null;
  coordinates: RoadFeatureGeometry["coordinates"];
  outsideWard: boolean;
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

export interface CitySnapshot {
  date: string; // Day checked in IST
  projects: number;
  completed: number;
  overdue: number;
  km: number | null; // Incomplete lengths aren't comparable.
}

/** Data refresh writes dataset provenance and counts; diagnostics and headers consume it. */
export interface Meta {
  scrapedAt: string; // ISO timestamp
  trend?: CitySnapshot[];
  /**
   * Latest edit BMC itself recorded on its road layer (geometry, phase timelines, PQC progress),
   * from the records' modifiedOn fields. Absent in snapshots written before 2026-10-01.
   */
  roadLayerLastEditedAt?: string | null;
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
  disruptions: DisruptionStatus[];
  ward: string | null;
  contractor: string | null;
  monsoonMissed: boolean;
}

/** Client-side aggregation produces this summary; dashboard stat cards consume it. */
export interface DisruptionStats {
  listed_count: number;
  unmapped_count: number;
  missing_deadline_count: number;
  missing_pqc_count: number;
  active_without_deadline: number;
  disrupted_without_length: number;
  on_hold_count: number;
  total_projects: number;
  overdue_count: number;
  awaiting_closeout_count: number;
  neglected_count: number;
  /** Not Started roads whose BMC deadline has passed; a subset of neglected_count (decisions.md D-21). */
  not_started_past_deadline_count: number;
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
  not_started_past_deadline_projects: number;
  overdue_projects: number;
  awaiting_closeout_projects: number;
  total_length_km: number;
  missing_lengths: number;
  completed_missing_lengths: number;
  delivered_km: number;
  in_progress_km: number | null;
  overdue_share: number | null;
  wards: string[];
  avg_days_overdue: number;
}
