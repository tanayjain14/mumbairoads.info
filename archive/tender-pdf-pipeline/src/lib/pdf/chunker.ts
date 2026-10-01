// Semantic Chunker for Tender PDFs
// Combines pages into chunks of 1500-3000 tokens while detecting section types

import type { ExtractedPage, Chunk, ChunkType, ChunkingOptions } from './types';

const DEFAULT_OPTIONS: Required<ChunkingOptions> = {
  minTokens: 1500,
  maxTokens: 3000,
  overlapTokens: 100,
};

// Rough token estimation: ~4 characters per token for English text
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// Section header patterns for tender documents
const SECTION_PATTERNS: { pattern: RegExp; type: ChunkType }[] = [
  // Cover page indicators
  { pattern: /tender\s+(notice|document|no\.?|number)/i, type: 'cover' },
  { pattern: /invitation\s+(for|to)\s+(bid|tender)/i, type: 'cover' },
  { pattern: /notice\s+inviting\s+(tender|bid)/i, type: 'cover' },

  // Scope of work
  { pattern: /scope\s+of\s+(work|works|project)/i, type: 'scope' },
  { pattern: /description\s+of\s+work/i, type: 'scope' },
  { pattern: /work\s+details/i, type: 'scope' },
  { pattern: /project\s+description/i, type: 'scope' },

  // Technical specifications
  { pattern: /technical\s+specifications?/i, type: 'specs' },
  { pattern: /specifications?\s+and\s+standards/i, type: 'specs' },
  { pattern: /material\s+specifications?/i, type: 'specs' },
  { pattern: /quality\s+(control|requirements)/i, type: 'specs' },

  // Pricing / Bill of Quantities
  { pattern: /bill\s+of\s+quantities/i, type: 'pricing' },
  { pattern: /price\s+(schedule|bid|list)/i, type: 'pricing' },
  { pattern: /estimated\s+cost/i, type: 'pricing' },
  { pattern: /rate\s+analysis/i, type: 'pricing' },
  { pattern: /schedule\s+of\s+(rates|quantities)/i, type: 'pricing' },
  { pattern: /financial\s+bid/i, type: 'pricing' },

  // Terms and conditions
  { pattern: /terms\s+(and|&)\s+conditions/i, type: 'terms' },
  { pattern: /general\s+conditions/i, type: 'terms' },
  { pattern: /special\s+conditions/i, type: 'terms' },
  { pattern: /contract\s+(terms|conditions)/i, type: 'terms' },
  { pattern: /eligibility\s+criteria/i, type: 'terms' },
  { pattern: /bid\s+(security|validity)/i, type: 'terms' },
  { pattern: /earnest\s+money/i, type: 'terms' },
  { pattern: /payment\s+terms/i, type: 'terms' },
];

function detectChunkType(text: string): ChunkType {
  // Check first 500 characters for section headers
  const headerSection = text.substring(0, 500).toLowerCase();

  for (const { pattern, type } of SECTION_PATTERNS) {
    if (pattern.test(headerSection)) {
      return type;
    }
  }

  // Check full text for more context
  for (const { pattern, type } of SECTION_PATTERNS) {
    if (pattern.test(text)) {
      return type;
    }
  }

  return 'other';
}

function findSectionBreak(text: string, startPos: number, endPos: number): number {
  // Look for section breaks (double newlines, page breaks, headers)
  const segment = text.substring(startPos, endPos);

  // Try to find a good break point: double newline or period followed by newline
  const breakPatterns = [
    /\n\n/g,           // Double newline
    /\.\s*\n/g,        // Period followed by newline
    /:\s*\n/g,         // Colon followed by newline
  ];

  let lastBreak = -1;
  for (const pattern of breakPatterns) {
    let match;
    while ((match = pattern.exec(segment)) !== null) {
      if (match.index > lastBreak) {
        lastBreak = match.index;
      }
    }
  }

  if (lastBreak > 0) {
    return startPos + lastBreak;
  }

  // Fall back to space break
  const spaceIndex = segment.lastIndexOf(' ');
  if (spaceIndex > 0) {
    return startPos + spaceIndex;
  }

  return endPos;
}

export function chunkPages(
  pages: ExtractedPage[],
  options: ChunkingOptions = {}
): Chunk[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Validate option bounds
  if (opts.minTokens <= 0) {
    throw new Error(`minTokens must be > 0, got ${opts.minTokens}`);
  }
  if (opts.maxTokens < opts.minTokens) {
    throw new Error(`maxTokens (${opts.maxTokens}) must be >= minTokens (${opts.minTokens})`);
  }
  if (opts.overlapTokens < 0) {
    throw new Error(`overlapTokens must be >= 0, got ${opts.overlapTokens}`);
  }
  if (opts.overlapTokens >= opts.minTokens) {
    throw new Error(`overlapTokens (${opts.overlapTokens}) must be < minTokens (${opts.minTokens})`);
  }

  const chunks: Chunk[] = [];

  // Combine all pages into one text with page markers
  let currentChunk = {
    text: '',
    pageStart: 1,
    pageEnd: 1,
    tokens: 0,
  };

  let chunkIndex = 0;

  for (const page of pages) {
    const pageTokens = estimateTokens(page.text);

    // If adding this page would exceed max tokens, finalize current chunk
    if (currentChunk.tokens + pageTokens > opts.maxTokens && currentChunk.tokens >= opts.minTokens) {
      // Finalize current chunk
      const chunkType = detectChunkType(currentChunk.text);
      chunks.push({
        index: chunkIndex++,
        text: currentChunk.text.trim(),
        pageStart: currentChunk.pageStart,
        pageEnd: currentChunk.pageEnd,
        tokenCount: currentChunk.tokens,
        type: chunkType,
      });

      // Start new chunk with overlap from previous
      const overlapText = currentChunk.text.slice(-opts.overlapTokens * 4);
      currentChunk = {
        text: overlapText + '\n\n',
        pageStart: page.pageNumber,
        pageEnd: page.pageNumber,
        tokens: estimateTokens(overlapText),
      };
    }

    // If single page exceeds max tokens, split it
    if (pageTokens > opts.maxTokens) {
      // Split large page into smaller chunks
      const pageChunks = splitLargeText(
        page.text,
        opts.maxTokens,
        opts.minTokens,
        opts.overlapTokens
      );

      for (const splitText of pageChunks) {
        if (currentChunk.tokens > 0 && currentChunk.tokens + estimateTokens(splitText) > opts.maxTokens) {
          // Finalize current chunk first
          const chunkType = detectChunkType(currentChunk.text);
          chunks.push({
            index: chunkIndex++,
            text: currentChunk.text.trim(),
            pageStart: currentChunk.pageStart,
            pageEnd: currentChunk.pageEnd,
            tokenCount: currentChunk.tokens,
            type: chunkType,
          });

          currentChunk = {
            text: '',
            pageStart: page.pageNumber,
            pageEnd: page.pageNumber,
            tokens: 0,
          };
        }

        currentChunk.text += splitText + '\n\n';
        currentChunk.pageEnd = page.pageNumber;
        currentChunk.tokens += estimateTokens(splitText);
      }
    } else {
      // Add page to current chunk
      currentChunk.text += `[Page ${page.pageNumber}]\n${page.text}\n\n`;
      currentChunk.pageEnd = page.pageNumber;
      currentChunk.tokens += pageTokens;
    }
  }

  // Don't forget the last chunk
  if (currentChunk.tokens > 0) {
    const chunkType = detectChunkType(currentChunk.text);
    chunks.push({
      index: chunkIndex,
      text: currentChunk.text.trim(),
      pageStart: currentChunk.pageStart,
      pageEnd: currentChunk.pageEnd,
      tokenCount: currentChunk.tokens,
      type: chunkType,
    });
  }

  return chunks;
}

function splitLargeText(
  text: string,
  maxTokens: number,
  minTokens: number,
  overlapTokens: number
): string[] {
  const results: string[] = [];
  const maxChars = maxTokens * 4;
  const overlapChars = overlapTokens * 4;

  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);

    // Find a good break point if not at end
    if (end < text.length) {
      end = findSectionBreak(text, start, end);
    }

    results.push(text.substring(start, end));
    start = end - overlapChars;

    if (start >= text.length - minTokens * 4) {
      // Remaining text is small enough, include it all
      if (start < text.length) {
        results.push(text.substring(start));
      }
      break;
    }
  }

  return results;
}

export function getChunkingStats(chunks: Chunk[]): {
  totalChunks: number;
  avgTokensPerChunk: number;
  chunksByType: Record<ChunkType, number>;
  pagesCovered: [number, number];
} {
  const chunksByType: Record<ChunkType, number> = {
    cover: 0,
    scope: 0,
    specs: 0,
    pricing: 0,
    terms: 0,
    other: 0,
  };

  if (chunks.length === 0) {
    return {
      totalChunks: 0,
      avgTokensPerChunk: 0,
      chunksByType,
      pagesCovered: [0, 0],
    };
  }

  let totalTokens = 0;
  let minPage = Infinity;
  let maxPage = 0;

  for (const chunk of chunks) {
    totalTokens += chunk.tokenCount;
    chunksByType[chunk.type]++;
    minPage = Math.min(minPage, chunk.pageStart);
    maxPage = Math.max(maxPage, chunk.pageEnd);
  }

  return {
    totalChunks: chunks.length,
    avgTokensPerChunk: Math.round(totalTokens / chunks.length),
    chunksByType,
    pagesCovered: [minPage, maxPage],
  };
}
