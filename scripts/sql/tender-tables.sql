-- Tender Document Processing Tables
-- Run this SQL in Supabase SQL Editor to create required tables

-- Tender documents master table
CREATE TABLE IF NOT EXISTS tender_documents (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  file_size_bytes BIGINT,
  page_count INTEGER,
  status TEXT DEFAULT 'pending',  -- pending/processing/completed/failed
  tender_title TEXT,
  contractor_name TEXT,
  estimated_cost_rupees BIGINT,
  raw_metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tender chunks - individual sections/pages with summaries
CREATE TABLE IF NOT EXISTS tender_chunks (
  id SERIAL PRIMARY KEY,
  tender_id INTEGER REFERENCES tender_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  page_start INTEGER,
  page_end INTEGER,
  raw_text TEXT NOT NULL,
  summary TEXT,
  chunk_type TEXT,  -- cover/scope/specs/pricing/terms/other
  token_count INTEGER,
  extracted_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Final summaries with key facts
CREATE TABLE IF NOT EXISTS tender_summaries (
  id SERIAL PRIMARY KEY,
  tender_id INTEGER REFERENCES tender_documents(id) ON DELETE CASCADE UNIQUE,
  executive_summary TEXT,
  key_facts JSONB,
  scope_of_work TEXT,
  model_used TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_tender_documents_status ON tender_documents(status);
CREATE INDEX IF NOT EXISTS idx_tender_documents_contractor ON tender_documents(contractor_name);
CREATE INDEX IF NOT EXISTS idx_tender_chunks_tender_id ON tender_chunks(tender_id);
CREATE INDEX IF NOT EXISTS idx_tender_chunks_type ON tender_chunks(chunk_type);
CREATE INDEX IF NOT EXISTS idx_tender_summaries_tender_id ON tender_summaries(tender_id);
