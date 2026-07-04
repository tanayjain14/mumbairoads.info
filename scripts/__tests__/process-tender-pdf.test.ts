import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  appendTenderRecord,
  buildTenderRecord,
  readTendersFile,
  writeTendersFileAtomic,
} from '../process-tender-pdf';
import { canonicalizeContractor } from '../../src/lib/data/normalization';
import type { ExtractionResult, FinalSummaryResult } from '../../src/lib/pdf';
import type { Tender } from '../../src/lib/data/types';

const fixedNow = () => new Date('2026-07-04T00:00:00.000Z');

function makeExtractionResult(): ExtractionResult {
  return {
    pages: [
      {
        pageNumber: 1,
        text: 'Tender notice text',
        wordCount: 3,
      },
    ],
    metadata: {
      title: 'Metadata Tender Title',
    },
    totalPages: 1,
    totalWords: 3,
  };
}

function makeFinalSummary(): FinalSummaryResult {
  return {
    executiveSummary: 'Executive summary',
    scopeOfWork: 'Scope of work',
    keyFacts: {
      tender_number: 'T-001',
      tender_title: 'Structured Tender Title',
      issuing_authority: 'BMC',
      contractor_name: 'M/s N.C.C Ltd. W-421.',
      estimated_cost: 123456,
      earnest_money_deposit: null,
      completion_period_days: 180,
      bid_submission_deadline: null,
      work_location: 'Mumbai',
      key_specifications: ['cement concrete road work'],
    },
  };
}

function makeTender(id: string): Tender {
  return buildTenderRecord({
    id,
    filename: 'sample.pdf',
    extractionResult: makeExtractionResult(),
    finalSummary: makeFinalSummary(),
    processedAt: '2026-07-04T00:00:00.000Z',
  });
}

describe('process-tender-pdf static storage helpers', () => {
  it('uses the shared data pipeline contractor canonicalization', () => {
    const tender = makeTender('hash');

    expect(tender.contractor).toBe(
      canonicalizeContractor('M/s N.C.C Ltd. W-421.').contractor
    );
    expect(canonicalizeContractor('M/s. Eagle Infra India Pvt. Ltd. E-289.').contractor).toBe(
      'M/s Eagle Infra India Pvt Ltd'
    );
    expect(canonicalizeContractor('   ').contractor).toBe('');
  });

  it('builds a Tender record and compacts nullable key facts for the static contract', () => {
    const tender = makeTender('hash');

    expect(tender).toMatchObject({
      id: 'hash',
      filename: 'sample.pdf',
      pageCount: 1,
      title: 'Structured Tender Title',
      contractor: 'M/s NCC Ltd',
      contractorRaw: 'M/s N.C.C Ltd. W-421.',
      estimatedCostRupees: 123456,
      executiveSummary: 'Executive summary',
      scopeOfWork: 'Scope of work',
    });
    expect(tender.keyFacts).toEqual({
      tender_number: 'T-001',
      tender_title: 'Structured Tender Title',
      issuing_authority: 'BMC',
      contractor_name: 'M/s N.C.C Ltd. W-421.',
      estimated_cost: 123456,
      completion_period_days: 180,
      work_location: 'Mumbai',
      key_specifications: ['cement concrete road work'],
    });
  });

  it('maps empty shared contractor canonicalization to null for the tender contract', () => {
    const finalSummary = makeFinalSummary();
    finalSummary.keyFacts.contractor_name = '   ';

    const tender = buildTenderRecord({
      id: 'hash',
      filename: 'sample.pdf',
      extractionResult: makeExtractionResult(),
      finalSummary,
      processedAt: '2026-07-04T00:00:00.000Z',
    });

    expect(canonicalizeContractor('   ').contractor).toBe('');
    expect(tender.contractor).toBeNull();
  });

  it('initializes, appends, and atomically writes a TendersFile', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mrm-tenders-test-'));
    const outputPath = path.join(tempDir, 'nested', 'tenders.json');
    const initial = await readTendersFile(outputPath, fixedNow);
    const tender = makeTender('hash');

    expect(initial).toEqual({
      generatedAt: '2026-07-04T00:00:00.000Z',
      modelUsed: 'claude-sonnet-5',
      tenders: [],
    });

    await writeTendersFileAtomic(
      outputPath,
      appendTenderRecord(initial, tender, '2026-07-04T01:00:00.000Z')
    );

    const written = await readTendersFile(outputPath, fixedNow);
    expect(written.generatedAt).toBe('2026-07-04T01:00:00.000Z');
    expect(written.modelUsed).toBe('claude-sonnet-5');
    expect(written.tenders).toHaveLength(1);
    expect(written.tenders[0]?.id).toBe('hash');
  });
});
