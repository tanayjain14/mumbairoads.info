// Claude API Summarizer for Tender PDFs
// Implements MapReduce pattern: chunk summaries -> final summary

import Anthropic, { APIError } from '@anthropic-ai/sdk';
import type { Chunk, ChunkSummaryResult, FinalSummaryResult, ChunkType } from './types';

const MODEL = 'claude-sonnet-4-20250514';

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
  return response.content
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text as string)
    .join('');
}

const CHUNK_SUMMARY_SYSTEM = `You are an expert at analyzing Indian government tender documents. Extract key information and provide concise summaries.

Your task is to:
1. Summarize this chunk in 2-3 sentences
2. Extract any contractor names mentioned
3. Extract any monetary amounts with context (e.g., "estimated cost", "EMD", "security deposit")
4. Extract any important dates with context
5. Extract key specifications or requirements

Respond in JSON format:
{
  "summary": "2-3 sentence summary",
  "contractor_names": ["name1", "name2"],
  "amounts": [{"value": 1000000, "currency": "INR", "context": "estimated cost"}],
  "dates": [{"date": "2025-03-15", "context": "bid submission deadline"}],
  "specifications": ["spec1", "spec2"]
}

Focus on extracting factual information. If a field has no relevant data, use an empty array.`;

const FINAL_SUMMARY_SYSTEM = `You are an expert at synthesizing information from Indian government tender documents.

Given the summaries of individual chunks from a tender document, create:
1. A comprehensive executive summary (3-5 sentences)
2. Key facts extracted from all chunks
3. A detailed scope of work description

Respond in JSON format:
{
  "executive_summary": "3-5 sentence comprehensive summary",
  "key_facts": {
    "tender_number": "if found",
    "tender_title": "title of the tender",
    "issuing_authority": "BMC/MCGM/etc",
    "contractor_name": "if pre-selected or mentioned",
    "estimated_cost": 1000000,
    "earnest_money_deposit": 50000,
    "completion_period_days": 365,
    "bid_submission_deadline": "2025-03-15",
    "work_location": "location",
    "key_specifications": ["spec1", "spec2"]
  },
  "scope_of_work": "Detailed description of work to be done"
}

Use null for fields where information is not available. Amounts should be numbers (in INR), not strings.`;

export async function summarizeChunk(
  chunk: Chunk,
  onProgress?: (message: string) => void
): Promise<ChunkSummaryResult> {
  const client = getClient();

  if (onProgress) {
    onProgress(`Summarizing chunk ${chunk.index + 1} (pages ${chunk.pageStart}-${chunk.pageEnd})`);
  }

  const response = await callWithRetry(() =>
    client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: CHUNK_SUMMARY_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `Analyze this section from a tender document (pages ${chunk.pageStart}-${chunk.pageEnd}, detected type: ${chunk.type}):\n\n${chunk.text}`,
        },
      ],
    })
  );

  const text = extractTextFromResponse(response);

  try {
    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = text;
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1];
    }

    const parsed = JSON.parse(jsonStr);

    return {
      summary: parsed.summary || '',
      extractedData: {
        contractor_names: parsed.contractor_names || [],
        amounts: parsed.amounts || [],
        dates: parsed.dates || [],
        specifications: parsed.specifications || [],
      },
      chunkType: chunk.type,
    };
  } catch {
    // If JSON parsing fails, return the raw text as summary
    return {
      summary: text.substring(0, 500),
      extractedData: {},
      chunkType: chunk.type,
    };
  }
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

    // Rate limiting: wait between API calls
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

  // Combine all chunk summaries into a single input
  const combinedInput = chunkSummaries
    .map((cs, i) => {
      const amounts = cs.extractedData.amounts
        ?.filter(a => a.value != null)
        .map(a => `${a.context || 'amount'}: ₹${a.value.toLocaleString('en-IN')}`)
        .join(', ') || 'none';
      const dates = cs.extractedData.dates
        ?.filter(d => d.date != null)
        .map(d => `${d.context || 'date'}: ${d.date}`)
        .join(', ') || 'none';

      return `## Chunk ${i + 1} (${cs.chunkType})
Summary: ${cs.summary}
Contractors: ${cs.extractedData.contractor_names?.join(', ') || 'none'}
Amounts: ${amounts}
Dates: ${dates}
Specs: ${cs.extractedData.specifications?.join(', ') || 'none'}`;
    })
    .join('\n\n');

  const response = await callWithRetry(() =>
    client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      system: FINAL_SUMMARY_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `Create a comprehensive summary from these tender document chunks:\n\n${combinedInput}`,
        },
      ],
    })
  );

  const text = extractTextFromResponse(response);

  try {
    // Extract JSON from response
    let jsonStr = text;
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1];
    }

    const parsed = JSON.parse(jsonStr);

    return {
      executiveSummary: parsed.executive_summary || '',
      keyFacts: parsed.key_facts || {},
      scopeOfWork: parsed.scope_of_work || '',
    };
  } catch {
    // If JSON parsing fails, return a basic structure
    return {
      executiveSummary: text.substring(0, 1000),
      keyFacts: {},
      scopeOfWork: '',
    };
  }
}

export function getModelUsed(): string {
  return MODEL;
}
