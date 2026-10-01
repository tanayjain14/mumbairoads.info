// Archived from src/lib/data/types.ts. Restore these into the live data contract before
// restoring the pipeline (see ../../../README.md).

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
