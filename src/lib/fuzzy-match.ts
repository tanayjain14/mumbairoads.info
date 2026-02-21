/** Fuzzy matching utilities for road names and contractor names */

export interface FuzzyMatchResult {
  match: string;
  confidence: number;
}

const ROAD_ABBREVIATIONS: Record<string, string> = {
  'rd': 'road',
  'st': 'street',
  'ave': 'avenue',
  'dr': 'drive',
  'ln': 'lane',
  'blvd': 'boulevard',
  'marg': 'marg',
  'nagar': 'nagar',
  'chowk': 'chowk',
  'flyover': 'flyover',
  'bridge': 'bridge',
  'jn': 'junction',
  'junc': 'junction',
  'stn': 'station',
};

const CONTRACTOR_NOISE = ['m/s', 'm/s.', 'ms', 'pvt', 'pvt.', 'private', 'ltd', 'ltd.', 'limited', 'inc', 'inc.', 'llp', 'jv'];

/**
 * Normalize a road name for matching.
 * Lowercases, removes extra spaces, expands common abbreviations.
 */
export function normalizeRoadName(name: string): string {
  let normalized = name.toLowerCase().replace(/[.,\-()]/g, ' ').replace(/\s+/g, ' ').trim();

  // Expand abbreviations
  const tokens = normalized.split(' ');
  const expanded = tokens.map(t => ROAD_ABBREVIATIONS[t] || t);
  return expanded.join(' ');
}

/**
 * Normalize a contractor name for matching.
 * Lowercases, removes "M/s", "Pvt", "Ltd", and common noise.
 */
export function normalizeContractorName(name: string): string {
  let normalized = name.toLowerCase().replace(/[.,\-()]/g, ' ').replace(/\s+/g, ' ').trim();

  // Remove noise words
  const tokens = normalized.split(' ').filter(t => !CONTRACTOR_NOISE.includes(t));
  return tokens.join(' ').trim();
}

/**
 * Token-based Jaccard similarity between two strings.
 * Returns 0-1 where 1 is identical token sets.
 */
export function tokenJaccardSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.split(/\s+/).filter(Boolean));
  const tokensB = new Set(b.split(/\s+/).filter(Boolean));

  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  Array.from(tokensA).forEach(t => {
    if (tokensB.has(t)) intersection++;
  });

  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Find the best fuzzy match for `needle` in `haystack`.
 * Returns the best match above threshold, or null.
 */
export function fuzzyMatch(
  needle: string,
  haystack: string[],
  threshold: number = 0.6
): FuzzyMatchResult | null {
  if (haystack.length === 0) return null;

  let bestMatch = '';
  let bestScore = 0;

  for (const candidate of haystack) {
    // Exact match shortcut
    if (needle === candidate) return { match: candidate, confidence: 1 };

    const score = tokenJaccardSimilarity(needle, candidate);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = candidate;
    }
  }

  if (bestScore >= threshold) {
    return { match: bestMatch, confidence: bestScore };
  }

  return null;
}

/**
 * Find the best fuzzy match for a road name against a list of road names.
 * Normalizes both sides before comparing.
 */
export function fuzzyMatchRoad(
  needle: string,
  haystack: string[],
  threshold: number = 0.6
): FuzzyMatchResult | null {
  const normalizedNeedle = normalizeRoadName(needle);
  const normalizedHaystack = haystack.map(normalizeRoadName);

  const result = fuzzyMatch(normalizedNeedle, normalizedHaystack, threshold);
  if (!result) return null;

  // Return the original (un-normalized) match string
  const idx = normalizedHaystack.indexOf(result.match);
  return { match: haystack[idx], confidence: result.confidence };
}

/**
 * Find the best fuzzy match for a contractor name against a list.
 * Normalizes both sides before comparing.
 */
export function fuzzyMatchContractor(
  needle: string,
  haystack: string[],
  threshold: number = 0.6
): FuzzyMatchResult | null {
  const normalizedNeedle = normalizeContractorName(needle);
  const normalizedHaystack = haystack.map(normalizeContractorName);

  const result = fuzzyMatch(normalizedNeedle, normalizedHaystack, threshold);
  if (!result) return null;

  // Return the original (un-normalized) match string
  const idx = normalizedHaystack.indexOf(result.match);
  return { match: haystack[idx], confidence: result.confidence };
}
