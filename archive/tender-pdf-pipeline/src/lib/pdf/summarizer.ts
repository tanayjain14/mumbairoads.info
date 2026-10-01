// Claude API Summarizer for Tender PDFs
// Implements MapReduce pattern: chunk summaries -> final summary.

import Anthropic, { APIError } from '@anthropic-ai/sdk';
import type { Model } from '@anthropic-ai/sdk/resources/messages';
import type { BetaJSONOutputFormat } from '@anthropic-ai/sdk/resources/beta/messages';
import type {
  Chunk,
  ChunkSummaryOutput,
  ChunkSummaryResult,
  FinalSummaryOutput,
  FinalSummaryResult,
} from './types';

const MODEL = 'claude-sonnet-5';
const SDK_MODEL = MODEL as unknown as Model;
const STRUCTURED_OUTPUT_BETA = 'structured-outputs-2025-11-13';

const RETRY_CONFIG = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  rateLimitDelayMs: 1000,
};

let anthropic: Anthropic | null = null;

function getClient(): Anthropic {
  if (!anthropic) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is not set');
    }
    anthropic = new Anthropic({ apiKey });
  }
  return anthropic;
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof APIError) {
    return error.status === 429 || error.status === 503 || error.status === 500;
  }
  return false;
}

function getRetryDelay(attempt: number): number {
  const baseDelay = RETRY_CONFIG.initialDelayMs * Math.pow(2, attempt);
  const jitter = Math.random() * baseDelay * 0.5;
  return Math.min(baseDelay + jitter, RETRY_CONFIG.maxDelayMs);
}

async function callWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_CONFIG.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < RETRY_CONFIG.maxRetries && isRetryableError(error)) {
        const delay = getRetryDelay(attempt);
        console.warn(`API call failed (attempt ${attempt + 1}/${RETRY_CONFIG.maxRetries + 1}), retrying in ${Math.round(delay)}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function extractTextFromResponse(response: { content: Array<{ type: string; text?: string }> }): string {
  if (!response.content || response.content.length === 0) {
    throw new Error('Empty response from Claude API');
  }

  const text = response.content
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text as string)
    .join('');

  if (!text.trim()) {
    throw new Error('Claude API response did not include a text JSON payload');
  }

  return text;
}

const CHUNK_SUMMARY_OUTPUT_FORMAT: BetaJSONOutputFormat = {
  type: 'json_schema',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['summary', 'contractor_names', 'amounts', 'dates', 'specifications'],
    properties: {
      summary: { type: 'string' },
      contractor_names: {
        type: 'array',
        items: { type: 'string' },
      },
      amounts: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['value', 'currency', 'context'],
          properties: {
            value: { type: ['number', 'null'] },
            currency: { type: ['string', 'null'] },
            context: { type: 'string' },
          },
        },
      },
      dates: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['date', 'context'],
          properties: {
            date: { type: ['string', 'null'] },
            context: { type: 'string' },
          },
        },
      },
      specifications: {
        type: 'array',
        items: { type: 'string' },
      },
    },
  },
};

const FINAL_SUMMARY_OUTPUT_FORMAT: BetaJSONOutputFormat = {
  type: 'json_schema',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['executive_summary', 'key_facts', 'scope_of_work'],
    properties: {
      executive_summary: { type: 'string' },
      key_facts: {
        type: 'object',
        additionalProperties: false,
        required: [
          'tender_number',
          'tender_title',
          'issuing_authority',
          'contractor_name',
          'estimated_cost',
          'earnest_money_deposit',
          'completion_period_days',
          'bid_submission_deadline',
          'work_location',
          'key_specifications',
        ],
        properties: {
          tender_number: { type: ['string', 'null'] },
          tender_title: { type: ['string', 'null'] },
          issuing_authority: { type: ['string', 'null'] },
          contractor_name: { type: ['string', 'null'] },
          estimated_cost: { type: ['number', 'null'] },
          earnest_money_deposit: { type: ['number', 'null'] },
          completion_period_days: { type: ['number', 'null'] },
          bid_submission_deadline: { type: ['string', 'null'] },
          work_location: { type: ['string', 'null'] },
          key_specifications: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
      scope_of_work: { type: 'string' },
    },
  },
};

const CHUNK_SUMMARY_SYSTEM = `You are an expert at analyzing Indian government tender documents. Extract key information and provide concise summaries.

Your task is to:
1. Summarize this chunk in 2-3 sentences
2. Extract any contractor names mentioned
3. Extract any monetary amounts with context (e.g., "estimated cost", "EMD", "security deposit")
4. Extract any important dates with context
5. Extract key specifications or requirements

Return a JSON object matching the configured schema. Focus on extracting factual information. If a field has no relevant data, use an empty array.`;

const FINAL_SUMMARY_SYSTEM = `You are an expert at synthesizing information from Indian government tender documents.

Given the summaries of individual chunks from a tender document, create:
1. A comprehensive executive summary (3-5 sentences)
2. Key facts extracted from all chunks
3. A detailed scope of work description

Return a JSON object matching the configured schema. Use null for scalar fields where information is not available. Amounts should be numbers in INR, not strings.`;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function isChunkSummaryOutput(value: unknown): value is ChunkSummaryOutput {
  if (!isObject(value)) return false;
  if (typeof value.summary !== 'string') return false;
  if (!isStringArray(value.contractor_names)) return false;
  if (!isStringArray(value.specifications)) return false;

  if (!Array.isArray(value.amounts)) return false;
  const amountsValid = value.amounts.every((amount) => {
    return (
      isObject(amount) &&
      isNullableNumber(amount.value) &&
      isNullableString(amount.currency) &&
      typeof amount.context === 'string'
    );
  });
  if (!amountsValid) return false;

  if (!Array.isArray(value.dates)) return false;
  return value.dates.every((date) => {
    return (
      isObject(date) &&
      isNullableString(date.date) &&
      typeof date.context === 'string'
    );
  });
}

function isFinalSummaryOutput(value: unknown): value is FinalSummaryOutput {
  if (!isObject(value)) return false;
  if (typeof value.executive_summary !== 'string') return false;
  if (typeof value.scope_of_work !== 'string') return false;
  if (!isObject(value.key_facts)) return false;

  const keyFacts = value.key_facts;
  return (
    isNullableString(keyFacts.tender_number) &&
    isNullableString(keyFacts.tender_title) &&
    isNullableString(keyFacts.issuing_authority) &&
    isNullableString(keyFacts.contractor_name) &&
    isNullableNumber(keyFacts.estimated_cost) &&
    isNullableNumber(keyFacts.earnest_money_deposit) &&
    isNullableNumber(keyFacts.completion_period_days) &&
    isNullableString(keyFacts.bid_submission_deadline) &&
    isNullableString(keyFacts.work_location) &&
    isStringArray(keyFacts.key_specifications)
  );
}

function parseStructuredJson<T>(
  text: string,
  label: string,
  validate: (value: unknown) => value is T
): T {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} response was not valid JSON: ${(error as Error).message}`);
  }

  if (!validate(parsed)) {
    throw new Error(`${label} response did not match the expected structured-output schema`);
  }

  return parsed;
}

export async function summarizeChunk(
  chunk: Chunk,
  onProgress?: (message: string) => void
): Promise<ChunkSummaryResult> {
  const client = getClient();

  if (onProgress) {
    onProgress(`Summarizing chunk ${chunk.index + 1} (pages ${chunk.pageStart}-${chunk.pageEnd})`);
  }

  const response = await callWithRetry(() =>
    client.beta.messages.create({
      model: SDK_MODEL,
      max_tokens: 2048,
      thinking: { type: 'disabled' },
      betas: [STRUCTURED_OUTPUT_BETA],
      output_format: CHUNK_SUMMARY_OUTPUT_FORMAT,
      system: CHUNK_SUMMARY_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `Analyze this section from a tender document (pages ${chunk.pageStart}-${chunk.pageEnd}, detected type: ${chunk.type}):\n\n${chunk.text}`,
        },
      ],
    })
  );

  const parsed = parseStructuredJson(
    extractTextFromResponse(response),
    'Chunk summary',
    isChunkSummaryOutput
  );

  return {
    summary: parsed.summary,
    extractedData: {
      contractor_names: parsed.contractor_names,
      amounts: parsed.amounts,
      dates: parsed.dates,
      specifications: parsed.specifications,
    },
    chunkType: chunk.type,
  };
}

export async function summarizeChunks(
  chunks: Chunk[],
  onProgress?: (current: number, total: number, message: string) => void
): Promise<ChunkSummaryResult[]> {
  const results: ChunkSummaryResult[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    if (onProgress) {
      onProgress(i + 1, chunks.length, `Processing chunk ${i + 1}/${chunks.length}`);
    }

    const result = await summarizeChunk(chunk);
    results.push(result);

    // Rate limiting: wait between API calls.
    if (i < chunks.length - 1) {
      await new Promise(resolve => setTimeout(resolve, RETRY_CONFIG.rateLimitDelayMs));
    }
  }

  return results;
}

export async function createFinalSummary(
  chunkSummaries: ChunkSummaryResult[],
  onProgress?: (message: string) => void
): Promise<FinalSummaryResult> {
  const client = getClient();

  if (onProgress) {
    onProgress('Creating final summary from all chunks...');
  }

  // Combine all chunk summaries into a single input.
  const combinedInput = chunkSummaries
    .map((cs, i) => {
      const amounts = cs.extractedData.amounts
        .filter(a => a.value != null)
        .map(a => `${a.context || 'amount'}: INR ${a.value!.toLocaleString('en-IN')}`)
        .join(', ') || 'none';
      const dates = cs.extractedData.dates
        .filter(d => d.date != null)
        .map(d => `${d.context || 'date'}: ${d.date}`)
        .join(', ') || 'none';

      return `## Chunk ${i + 1} (${cs.chunkType})
Summary: ${cs.summary}
Contractors: ${cs.extractedData.contractor_names.join(', ') || 'none'}
Amounts: ${amounts}
Dates: ${dates}
Specs: ${cs.extractedData.specifications.join(', ') || 'none'}`;
    })
    .join('\n\n');

  const response = await callWithRetry(() =>
    client.beta.messages.create({
      model: SDK_MODEL,
      max_tokens: 8192,
      betas: [STRUCTURED_OUTPUT_BETA],
      output_format: FINAL_SUMMARY_OUTPUT_FORMAT,
      system: FINAL_SUMMARY_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `Create a comprehensive summary from these tender document chunks:\n\n${combinedInput}`,
        },
      ],
    })
  );

  const parsed = parseStructuredJson(
    extractTextFromResponse(response),
    'Final summary',
    isFinalSummaryOutput
  );

  return {
    executiveSummary: parsed.executive_summary,
    keyFacts: parsed.key_facts,
    scopeOfWork: parsed.scope_of_work,
  };
}

export function getModelUsed(): string {
  return MODEL;
}
