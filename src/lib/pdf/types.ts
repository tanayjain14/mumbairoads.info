// PDF Processing Internal Types
// These types are used internally by the PDF processing pipeline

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

export interface ChunkSummaryResult {
  summary: string;
  extractedData: {
    contractor_names?: string[];
    amounts?: { value: number; currency: string; context: string }[];
    dates?: { date: string; context: string }[];
    specifications?: string[];
  };
  chunkType: ChunkType;
}

export interface FinalSummaryResult {
  executiveSummary: string;
  keyFacts: {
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
  };
  scopeOfWork: string;
}

export interface ProcessingProgress {
  stage: 'extracting' | 'chunking' | 'summarizing_chunks' | 'final_summary' | 'complete';
  current: number;
  total: number;
  message: string;
}

export type ProgressCallback = (progress: ProcessingProgress) => void;
