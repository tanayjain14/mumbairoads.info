// Tender PDF Processing Pipeline
// Run with: npx tsx scripts/process-tender-pdf.ts <path-to-pdf>
//
// This script processes a tender PDF through the following steps:
// 1. Extract text page-by-page
// 2. Chunk into semantic sections
// 3. Summarize each chunk with Claude API (MAP)
// 4. Create final summary (REDUCE)
// 5. Store results in Supabase

import * as path from 'path';
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import {
  extractAllPages,
  getFileSize,
  chunkPages,
  getChunkingStats,
  summarizeChunks,
  createFinalSummary,
  getModelUsed,
} from '../src/lib/pdf';

dotenv.config({ path: '.env.local' });

// Validate environment
function validateEnv() {
  const required = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'ANTHROPIC_API_KEY'];
  const missing = required.filter(key => !process.env[key]);

  if (missing.length > 0) {
    console.error('Missing required environment variables:');
    missing.forEach(key => console.error(`  - ${key}`));
    console.error('\nPlease add them to .env.local');
    process.exit(1);
  }
}

// Initialize Supabase client
function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!
  );
}

// Check if tables exist
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function checkTables(supabase: any) {
  const tables = ['tender_documents', 'tender_chunks', 'tender_summaries'];

  for (const table of tables) {
    const { error } = await supabase.from(table).select('id').limit(1);
    if (error && error.code === '42P01') {
      console.error(`Table '${table}' does not exist.`);
      console.error('Please run the SQL in scripts/sql/tender-tables.sql first.');
      process.exit(1);
    }
  }
}

async function processPDF(pdfPath: string) {
  console.log('═'.repeat(60));
  console.log('  Tender PDF Processing Pipeline');
  console.log('═'.repeat(60));
  console.log();

  validateEnv();
  const supabase = getSupabase();
  await checkTables(supabase);

  const absolutePath = path.resolve(pdfPath);
  const filename = path.basename(absolutePath);

  console.log(`📄 Processing: ${filename}`);
  console.log(`   Path: ${absolutePath}`);
  console.log();

  // =========================================================================
  // STEP 1: Create document record
  // =========================================================================
  console.log('Step 1: Creating document record...');

  const fileSize = getFileSize(absolutePath);
  console.log(`   File size: ${(fileSize / 1024 / 1024).toFixed(2)} MB`);

  const { data: docRecord, error: docError } = await supabase
    .from('tender_documents')
    .insert({
      filename,
      file_size_bytes: fileSize,
      status: 'processing',
    })
    .select()
    .single();

  if (docError) {
    console.error('Failed to create document record:', docError.message);
    process.exit(1);
  }

  const tenderId = docRecord.id;
  console.log(`   Created document ID: ${tenderId}`);
  console.log();

  try {
    // =========================================================================
    // STEP 2: Extract text page-by-page
    // =========================================================================
    console.log('Step 2: Extracting text from PDF...');

    const extractionResult = await extractAllPages(absolutePath, (current, total) => {
      process.stdout.write(`   Extracting page ${current}/${total}\r`);
    });
    console.log();

    console.log(`   Total pages: ${extractionResult.totalPages}`);
    console.log(`   Total words: ${extractionResult.totalWords.toLocaleString()}`);

    if (extractionResult.metadata.title) {
      console.log(`   Title: ${extractionResult.metadata.title}`);
    }

    // Update document with page count
    await supabase
      .from('tender_documents')
      .update({
        page_count: extractionResult.totalPages,
        raw_metadata: extractionResult.metadata,
      })
      .eq('id', tenderId);

    console.log();

    // =========================================================================
    // STEP 3: Chunk into semantic sections
    // =========================================================================
    console.log('Step 3: Chunking document...');

    const chunks = chunkPages(extractionResult.pages);
    const stats = getChunkingStats(chunks);

    console.log(`   Created ${stats.totalChunks} chunks`);
    console.log(`   Avg tokens per chunk: ${stats.avgTokensPerChunk}`);
    console.log(`   Chunks by type:`);
    for (const [type, count] of Object.entries(stats.chunksByType)) {
      if (count > 0) {
        console.log(`     - ${type}: ${count}`);
      }
    }
    console.log();

    // =========================================================================
    // STEP 4: Summarize each chunk (MAP phase)
    // =========================================================================
    console.log('Step 4: Summarizing chunks with Claude API...');
    console.log(`   Using model: ${getModelUsed()}`);
    console.log();

    const chunkSummaries = await summarizeChunks(chunks, (current, total, message) => {
      console.log(`   [${current}/${total}] ${message}`);
    });

    // Store chunks in database
    console.log();
    console.log('   Storing chunks in database...');

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const summary = chunkSummaries[i];

      const { error: chunkError } = await supabase.from('tender_chunks').insert({
        tender_id: tenderId,
        chunk_index: chunk.index,
        page_start: chunk.pageStart,
        page_end: chunk.pageEnd,
        raw_text: chunk.text,
        summary: summary.summary,
        chunk_type: summary.chunkType,
        token_count: chunk.tokenCount,
        extracted_data: summary.extractedData,
      });

      if (chunkError) {
        console.error(`   Failed to store chunk ${i}:`, chunkError.message);
      }
    }

    console.log(`   Stored ${chunks.length} chunks`);
    console.log();

    // =========================================================================
    // STEP 5: Create final summary (REDUCE phase)
    // =========================================================================
    console.log('Step 5: Creating final summary...');

    const finalSummary = await createFinalSummary(chunkSummaries, (message) => {
      console.log(`   ${message}`);
    });

    // Store final summary
    const { error: summaryError } = await supabase.from('tender_summaries').insert({
      tender_id: tenderId,
      executive_summary: finalSummary.executiveSummary,
      key_facts: finalSummary.keyFacts,
      scope_of_work: finalSummary.scopeOfWork,
      model_used: getModelUsed(),
    });

    if (summaryError) {
      console.error('   Failed to store summary:', summaryError.message);
    }

    // Update document with extracted info
    await supabase
      .from('tender_documents')
      .update({
        status: 'completed',
        tender_title: finalSummary.keyFacts.tender_title || null,
        contractor_name: finalSummary.keyFacts.contractor_name || null,
        estimated_cost_rupees: finalSummary.keyFacts.estimated_cost || null,
      })
      .eq('id', tenderId);

    console.log();

    // =========================================================================
    // RESULTS
    // =========================================================================
    console.log('═'.repeat(60));
    console.log('  Processing Complete');
    console.log('═'.repeat(60));
    console.log();

    console.log('📋 Executive Summary:');
    console.log('─'.repeat(40));
    console.log(finalSummary.executiveSummary);
    console.log();

    console.log('📊 Key Facts:');
    console.log('─'.repeat(40));
    const kf = finalSummary.keyFacts;
    if (kf.tender_number) console.log(`   Tender No: ${kf.tender_number}`);
    if (kf.tender_title) console.log(`   Title: ${kf.tender_title}`);
    if (kf.issuing_authority) console.log(`   Authority: ${kf.issuing_authority}`);
    if (kf.contractor_name) console.log(`   Contractor: ${kf.contractor_name}`);
    if (kf.estimated_cost) console.log(`   Est. Cost: ₹${kf.estimated_cost.toLocaleString('en-IN')}`);
    if (kf.earnest_money_deposit) console.log(`   EMD: ₹${kf.earnest_money_deposit.toLocaleString('en-IN')}`);
    if (kf.completion_period_days) console.log(`   Duration: ${kf.completion_period_days} days`);
    if (kf.bid_submission_deadline) console.log(`   Deadline: ${kf.bid_submission_deadline}`);
    if (kf.work_location) console.log(`   Location: ${kf.work_location}`);
    console.log();

    if (kf.key_specifications && kf.key_specifications.length > 0) {
      console.log('📝 Key Specifications:');
      console.log('─'.repeat(40));
      kf.key_specifications.forEach((spec, i) => {
        console.log(`   ${i + 1}. ${spec}`);
      });
      console.log();
    }

    console.log('💾 Stored in Supabase:');
    console.log(`   - tender_documents (id: ${tenderId})`);
    console.log(`   - tender_chunks (${chunks.length} records)`);
    console.log(`   - tender_summaries (1 record)`);
    console.log();

  } catch (error) {
    // Mark document as failed
    await supabase
      .from('tender_documents')
      .update({ status: 'failed' })
      .eq('id', tenderId);

    throw error;
  }
}

// Main
const args = process.argv.slice(2);

if (args.length === 0) {
  console.log('Usage: npx tsx scripts/process-tender-pdf.ts <path-to-pdf>');
  console.log();
  console.log('Example:');
  console.log('  npx tsx scripts/process-tender-pdf.ts data/tenders/sample-tender.pdf');
  process.exit(1);
}

processPDF(args[0]).catch((error) => {
  console.error();
  console.error('Processing failed:', error.message);
  process.exit(1);
});
