// Tender PDF Processing Pipeline
// Run with: npx tsx scripts/process-tender-pdf.ts [--dry-run] [--output path] <path-to-pdf>
//
// This local dev tool processes a tender PDF through:
// 1. Extract text page-by-page
// 2. Chunk into semantic sections
// 3. Summarize each chunk with Claude API (MAP)
// 4. Create final summary (REDUCE)
// 5. Append one Tender record to public/data/tenders.json

import * as path from 'path';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import {
  extractAllPages,
  getFileSize,
  chunkPages,
  getChunkingStats,
  summarizeChunks,
  createFinalSummary,
  getModelUsed,
} from '../src/lib/pdf';
import type {
  Chunk,
  ChunkSummaryResult,
  ExtractionResult,
  FinalSummaryResult,
  FinalSummaryKeyFacts,
} from '../src/lib/pdf';
import type { Tender, TenderKeyFacts, TendersFile } from '../src/lib/data/types';

dotenv.config({ path: '.env.local', quiet: true });

const DEFAULT_TENDERS_PATH = path.resolve('public/data/tenders.json');

export interface ProcessTenderOptions {
  dryRun?: boolean;
  outputPath?: string;
  now?: () => Date;
}

export interface ProcessTenderResult {
  status: 'processed' | 'skipped';
  outputPath: string;
  tender?: Tender;
}

interface CliArgs {
  pdfPath: string;
  options: ProcessTenderOptions;
}

function nowIso(now: () => Date): string {
  return now().toISOString();
}

// Keep this in sync with the static data pipeline contractor normalization.
export function canonicalizeTenderContractor(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const withoutWorkCode = trimmed.replace(/[\s.]*[A-Z]{1,2}-\d+\.?\s*$/, '');
  const canonical = withoutWorkCode.replace(/\./g, '').replace(/\s+/g, ' ').trim();
  return canonical || null;
}

function validateEnv(options: ProcessTenderOptions) {
  if (options.dryRun) {
    return;
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('Missing required environment variable:');
    console.error('  - ANTHROPIC_API_KEY');
    console.error('\nPlease add it to .env.local, or use --dry-run to exercise extraction/chunking without API calls.');
    process.exit(1);
  }
}

async function computeFileHash(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

function isNodeNotFoundError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTender(value: unknown): value is Tender {
  if (!isObject(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.filename === 'string' &&
    (typeof value.pageCount === 'number' || value.pageCount === null) &&
    (typeof value.title === 'string' || value.title === null) &&
    (typeof value.contractor === 'string' || value.contractor === null) &&
    (typeof value.contractorRaw === 'string' || value.contractorRaw === null) &&
    (typeof value.estimatedCostRupees === 'number' || value.estimatedCostRupees === null) &&
    typeof value.executiveSummary === 'string' &&
    typeof value.scopeOfWork === 'string' &&
    isObject(value.keyFacts) &&
    typeof value.processedAt === 'string'
  );
}

function isTendersFile(value: unknown): value is TendersFile {
  if (!isObject(value)) return false;
  return (
    typeof value.generatedAt === 'string' &&
    typeof value.modelUsed === 'string' &&
    Array.isArray(value.tenders) &&
    value.tenders.every(isTender)
  );
}

export async function readTendersFile(filePath: string, now: () => Date = () => new Date()): Promise<TendersFile> {
  try {
    const existing = await fs.readFile(filePath, 'utf8');
    const parsed: unknown = JSON.parse(existing);

    if (!isTendersFile(parsed)) {
      throw new Error(`Existing tenders file does not match TendersFile shape: ${filePath}`);
    }

    return parsed;
  } catch (error) {
    if (isNodeNotFoundError(error)) {
      return {
        generatedAt: nowIso(now),
        modelUsed: getModelUsed(),
        tenders: [],
      };
    }

    if (error instanceof SyntaxError) {
      throw new Error(`Existing tenders file is not valid JSON: ${filePath}`);
    }

    throw error;
  }
}

export async function writeTendersFileAtomic(filePath: string, data: TendersFile): Promise<void> {
  const directory = path.dirname(filePath);
  await fs.mkdir(directory, { recursive: true });

  const tempPath = path.join(
    directory,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`
  );

  await fs.writeFile(tempPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tempPath, filePath);
}

function compactKeyFacts(keyFacts: FinalSummaryKeyFacts): TenderKeyFacts {
  const compacted: TenderKeyFacts = {};

  if (keyFacts.tender_number) compacted.tender_number = keyFacts.tender_number;
  if (keyFacts.tender_title) compacted.tender_title = keyFacts.tender_title;
  if (keyFacts.issuing_authority) compacted.issuing_authority = keyFacts.issuing_authority;
  if (keyFacts.contractor_name) compacted.contractor_name = keyFacts.contractor_name;
  if (typeof keyFacts.estimated_cost === 'number') compacted.estimated_cost = keyFacts.estimated_cost;
  if (typeof keyFacts.earnest_money_deposit === 'number') compacted.earnest_money_deposit = keyFacts.earnest_money_deposit;
  if (typeof keyFacts.completion_period_days === 'number') compacted.completion_period_days = keyFacts.completion_period_days;
  if (keyFacts.bid_submission_deadline) compacted.bid_submission_deadline = keyFacts.bid_submission_deadline;
  if (keyFacts.work_location) compacted.work_location = keyFacts.work_location;
  if (keyFacts.key_specifications.length > 0) compacted.key_specifications = keyFacts.key_specifications;

  return compacted;
}

function cleanText(value: string | null | undefined): string | null {
  const cleaned = value?.replace(/\s+/g, ' ').trim();
  return cleaned || null;
}

export function buildTenderRecord(params: {
  id: string;
  filename: string;
  extractionResult: ExtractionResult;
  finalSummary: FinalSummaryResult;
  processedAt: string;
}): Tender {
  const contractorRaw = cleanText(params.finalSummary.keyFacts.contractor_name);
  const title = cleanText(params.finalSummary.keyFacts.tender_title) ?? cleanText(params.extractionResult.metadata.title);
  const estimatedCost = params.finalSummary.keyFacts.estimated_cost;

  return {
    id: params.id,
    filename: params.filename,
    pageCount: params.extractionResult.totalPages,
    title,
    contractor: canonicalizeTenderContractor(contractorRaw),
    contractorRaw,
    estimatedCostRupees: typeof estimatedCost === 'number' ? estimatedCost : null,
    executiveSummary: params.finalSummary.executiveSummary,
    scopeOfWork: params.finalSummary.scopeOfWork,
    keyFacts: compactKeyFacts(params.finalSummary.keyFacts),
    processedAt: params.processedAt,
  };
}

export function appendTenderRecord(existing: TendersFile, tender: Tender, generatedAt: string): TendersFile {
  return {
    generatedAt,
    modelUsed: getModelUsed(),
    tenders: [...existing.tenders, tender],
  };
}

function emptyFinalSummaryKeyFacts(): FinalSummaryKeyFacts {
  return {
    tender_number: null,
    tender_title: null,
    issuing_authority: null,
    contractor_name: null,
    estimated_cost: null,
    earnest_money_deposit: null,
    completion_period_days: null,
    bid_submission_deadline: null,
    work_location: null,
    key_specifications: [],
  };
}

function createDryRunChunkSummaries(chunks: Chunk[]): ChunkSummaryResult[] {
  return chunks.map((chunk) => ({
    summary: `Dry-run summary for pages ${chunk.pageStart}-${chunk.pageEnd}; ${chunk.tokenCount} estimated tokens.`,
    extractedData: {
      contractor_names: [],
      amounts: [],
      dates: [],
      specifications: [],
    },
    chunkType: chunk.type,
  }));
}

export function createDryRunFinalSummary(
  filename: string,
  extractionResult: ExtractionResult,
  chunks: Chunk[]
): FinalSummaryResult {
  const chunkTypes = Array.from(new Set(chunks.map(chunk => chunk.type))).join(', ') || 'none';
  return {
    executiveSummary: `Dry run for ${filename}: extracted ${extractionResult.totalPages} pages, ${extractionResult.totalWords.toLocaleString('en-IN')} words, and ${chunks.length} chunks without calling the Anthropic API.`,
    keyFacts: {
      ...emptyFinalSummaryKeyFacts(),
      tender_title: cleanText(extractionResult.metadata.title),
      key_specifications: chunkTypes === 'none' ? [] : [`Detected chunk types: ${chunkTypes}`],
    },
    scopeOfWork: 'Dry-run mode uses a mocked summarizer boundary; no scope of work was inferred.',
  };
}

async function summarizeWithProgress(
  chunks: Chunk[],
  filename: string,
  extractionResult: ExtractionResult,
  dryRun: boolean
): Promise<{ chunkSummaries: ChunkSummaryResult[]; finalSummary: FinalSummaryResult }> {
  if (dryRun) {
    console.log('Step 4: Dry-run summarizer boundary...');
    console.log('   Skipping Claude API calls and using deterministic mock summaries.');
    console.log();

    const chunkSummaries = createDryRunChunkSummaries(chunks);
    return {
      chunkSummaries,
      finalSummary: createDryRunFinalSummary(filename, extractionResult, chunks),
    };
  }

  console.log('Step 4: Summarizing chunks with Claude API...');
  console.log(`   Using model: ${getModelUsed()}`);
  console.log();

  const chunkSummaries = await summarizeChunks(chunks, (current, total, message) => {
    console.log(`   [${current}/${total}] ${message}`);
  });

  console.log();
  console.log('Step 5: Creating final summary...');

  const finalSummary = await createFinalSummary(chunkSummaries, (message) => {
    console.log(`   ${message}`);
  });

  return { chunkSummaries, finalSummary };
}

function resolveOutputPath(options: ProcessTenderOptions, fileHash: string): string {
  if (options.outputPath) {
    return path.resolve(options.outputPath);
  }

  if (options.dryRun) {
    return path.join(os.tmpdir(), `mrm-tender-dry-run-${fileHash.slice(0, 16)}.json`);
  }

  return DEFAULT_TENDERS_PATH;
}

export async function processPDF(pdfPath: string, options: ProcessTenderOptions = {}): Promise<ProcessTenderResult> {
  const now = options.now ?? (() => new Date());

  console.log('='.repeat(60));
  console.log('  Tender PDF Processing Pipeline');
  console.log('='.repeat(60));
  console.log();

  validateEnv(options);

  const absolutePath = path.resolve(pdfPath);
  const filename = path.basename(absolutePath);

  console.log(`Processing: ${filename}`);
  console.log(`   Path: ${absolutePath}`);
  if (options.dryRun) {
    console.log('   Mode: dry-run (no API calls)');
  }
  console.log();

  // ========================================================================
  // STEP 0: Idempotency check via SHA-256 file hash
  // ========================================================================
  console.log('Step 0: Checking if already processed...');
  const fileHash = await computeFileHash(absolutePath);
  const outputPath = resolveOutputPath(options, fileHash);
  const tendersFile = await readTendersFile(outputPath, now);

  console.log(`   SHA-256: ${fileHash.substring(0, 16)}...`);
  console.log(`   Output: ${outputPath}`);

  const existingTender = tendersFile.tenders.find(tender => tender.id === fileHash);
  if (existingTender) {
    console.log(`   Tender already processed (id: ${existingTender.id}, file: ${existingTender.filename}). Skipping.`);
    return {
      status: 'skipped',
      outputPath,
      tender: existingTender,
    };
  }
  console.log();

  // ========================================================================
  // STEP 1: Extract text page-by-page
  // ========================================================================
  console.log('Step 1: Extracting text from PDF...');

  const fileSize = getFileSize(absolutePath);
  console.log(`   File size: ${(fileSize / 1024 / 1024).toFixed(2)} MB`);

  const extractionResult = await extractAllPages(absolutePath, (current, total) => {
    process.stdout.write(`   Extracting page ${current}/${total}\r`);
  });
  console.log();

  console.log(`   Total pages: ${extractionResult.totalPages}`);
  console.log(`   Total words: ${extractionResult.totalWords.toLocaleString()}`);

  if (extractionResult.metadata.title) {
    console.log(`   Title: ${extractionResult.metadata.title}`);
  }
  console.log();

  // ========================================================================
  // STEP 2: Chunk into semantic sections
  // ========================================================================
  console.log('Step 2: Chunking document...');

  const chunks = chunkPages(extractionResult.pages);
  const stats = getChunkingStats(chunks);

  console.log(`   Created ${stats.totalChunks} chunks`);
  console.log(`   Avg tokens per chunk: ${stats.avgTokensPerChunk}`);
  console.log('   Chunks by type:');
  for (const [type, count] of Object.entries(stats.chunksByType)) {
    if (count > 0) {
      console.log(`     - ${type}: ${count}`);
    }
  }
  console.log();

  // ========================================================================
  // STEP 3-4: Summarize in memory
  // ========================================================================
  const { chunkSummaries, finalSummary } = await summarizeWithProgress(
    chunks,
    filename,
    extractionResult,
    options.dryRun === true
  );
  console.log(`   Chunk summaries retained in memory only: ${chunkSummaries.length}`);
  console.log();

  // ========================================================================
  // STEP 5: Append to static data file
  // ========================================================================
  console.log('Step 5: Writing static tender data...');

  const generatedAt = nowIso(now);
  const tender = buildTenderRecord({
    id: fileHash,
    filename,
    extractionResult,
    finalSummary,
    processedAt: generatedAt,
  });
  const nextTendersFile = appendTenderRecord(tendersFile, tender, generatedAt);
  await writeTendersFileAtomic(outputPath, nextTendersFile);

  console.log(`   Appended tender id: ${tender.id}`);
  console.log(`   Wrote ${nextTendersFile.tenders.length} tenders to ${outputPath}`);
  console.log();

  // ========================================================================
  // RESULTS
  // ========================================================================
  console.log('='.repeat(60));
  console.log('  Processing Complete');
  console.log('='.repeat(60));
  console.log();

  console.log('Executive Summary:');
  console.log('-'.repeat(40));
  console.log(finalSummary.executiveSummary);
  console.log();

  console.log('Key Facts:');
  console.log('-'.repeat(40));
  const kf = finalSummary.keyFacts;
  if (kf.tender_number) console.log(`   Tender No: ${kf.tender_number}`);
  if (kf.tender_title) console.log(`   Title: ${kf.tender_title}`);
  if (kf.issuing_authority) console.log(`   Authority: ${kf.issuing_authority}`);
  if (kf.contractor_name) console.log(`   Contractor: ${kf.contractor_name}`);
  if (kf.estimated_cost) console.log(`   Est. Cost: INR ${kf.estimated_cost.toLocaleString('en-IN')}`);
  if (kf.earnest_money_deposit) console.log(`   EMD: INR ${kf.earnest_money_deposit.toLocaleString('en-IN')}`);
  if (kf.completion_period_days) console.log(`   Duration: ${kf.completion_period_days} days`);
  if (kf.bid_submission_deadline) console.log(`   Deadline: ${kf.bid_submission_deadline}`);
  if (kf.work_location) console.log(`   Location: ${kf.work_location}`);
  console.log();

  if (kf.key_specifications.length > 0) {
    console.log('Key Specifications:');
    console.log('-'.repeat(40));
    kf.key_specifications.forEach((spec, i) => {
      console.log(`   ${i + 1}. ${spec}`);
    });
    console.log();
  }

  console.log('Stored in static data file:');
  console.log(`   - ${outputPath}`);
  console.log();

  return {
    status: 'processed',
    outputPath,
    tender,
  };
}

function parseArgs(args: string[]): CliArgs {
  const options: ProcessTenderOptions = {};
  let pdfPath: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (arg === '--output' || arg === '-o') {
      const outputPath = args[i + 1];
      if (!outputPath) {
        throw new Error(`${arg} requires a path`);
      }
      options.outputPath = outputPath;
      i++;
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    }

    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }

    if (pdfPath) {
      throw new Error(`Expected one PDF path, got extra argument: ${arg}`);
    }

    pdfPath = arg;
  }

  if (!pdfPath) {
    throw new Error('Missing PDF path');
  }

  return { pdfPath, options };
}

function printUsage() {
  console.log('Usage: npx tsx scripts/process-tender-pdf.ts [--dry-run] [--output path] <path-to-pdf>');
  console.log();
  console.log('Examples:');
  console.log('  npx tsx scripts/process-tender-pdf.ts data/tenders/sample-tender.pdf');
  console.log('  npx tsx scripts/process-tender-pdf.ts --dry-run --output /tmp/tenders.json data/tenders/sample-tender.pdf');
}

function isDirectRun(): boolean {
  return path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url);
}

if (isDirectRun()) {
  let parsed: CliArgs;

  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);
    console.log();
    printUsage();
    process.exit(1);
  }

  processPDF(parsed.pdfPath, parsed.options).catch((error) => {
    console.error();
    console.error('Processing failed:', error.message);
    process.exit(1);
  });
}
