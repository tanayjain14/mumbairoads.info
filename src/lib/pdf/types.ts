// PDF Processing Internal Types
// These types are used internally by the PDF processing pipeline.

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  wordCount: number;
}

export interface PDFMetadata {
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modificationDate?: Date;
}

export interface ExtractionResult {
  pages: ExtractedPage[];
  metadata: PDFMetadata;
  totalPages: number;
  totalWords: number;
}

export interface Chunk {
  index: number;
  text: string;
  pageStart: number;
  pageEnd: number;
  tokenCount: number;
  type: ChunkType;
}

export type ChunkType = 'cover' | 'scope' | 'specs' | 'pricing' | 'terms' | 'other';

export interface ChunkingOptions {
  minTokens?: number;  // Default: 1500
  maxTokens?: number;  // Default: 3000
  overlapTokens?: number; // Default: 100
}

export interface ChunkExtractedAmount {
  value: number | null;
  currency: string | null;
  context: string;
}

export interface ChunkExtractedDate {
  date: string | null;
  context: string;
}

export interface ChunkExtractedData {
  contractor_names: string[];
  amounts: ChunkExtractedAmount[];
  dates: ChunkExtractedDate[];
  specifications: string[];
}

export interface ChunkSummaryOutput {
  summary: string;
  contractor_names: string[];
  amounts: ChunkExtractedAmount[];
  dates: ChunkExtractedDate[];
  specifications: string[];
}

export interface ChunkSummaryResult {
  summary: string;
  extractedData: ChunkExtractedData;
  chunkType: ChunkType;
}

export interface FinalSummaryKeyFacts {
  tender_number: string | null;
  tender_title: string | null;
  issuing_authority: string | null;
  contractor_name: string | null;
  estimated_cost: number | null;
  earnest_money_deposit: number | null;
  completion_period_days: number | null;
  bid_submission_deadline: string | null;
  work_location: string | null;
  key_specifications: string[];
}

export interface FinalSummaryOutput {
  executive_summary: string;
  key_facts: FinalSummaryKeyFacts;
  scope_of_work: string;
}

export interface FinalSummaryResult {
  executiveSummary: string;
  keyFacts: FinalSummaryKeyFacts;
  scopeOfWork: string;
}

export interface ProcessingProgress {
  stage: 'extracting' | 'chunking' | 'summarizing_chunks' | 'final_summary' | 'complete';
  current: number;
  total: number;
  message: string;
}

export type ProgressCallback = (progress: ProcessingProgress) => void;
