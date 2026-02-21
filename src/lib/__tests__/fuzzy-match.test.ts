import { describe, it, expect } from 'vitest';
import {
  normalizeRoadName,
  normalizeContractorName,
  tokenJaccardSimilarity,
  fuzzyMatch,
  fuzzyMatchRoad,
  fuzzyMatchContractor,
} from '../fuzzy-match';

describe('normalizeRoadName', () => {
  it('lowercases input', () => {
    expect(normalizeRoadName('ANDHERI WEST Road')).toBe('andheri west road');
  });

  it('expands abbreviations', () => {
    expect(normalizeRoadName('SV Rd')).toBe('sv road');
    expect(normalizeRoadName('Linking Rd Jn')).toBe('linking road junction');
  });

  it('removes punctuation and collapses spaces', () => {
    expect(normalizeRoadName('S.V. Road - (West)')).toBe('s v road west');
  });

  it('handles empty string', () => {
    expect(normalizeRoadName('')).toBe('');
  });

  it('trims whitespace', () => {
    expect(normalizeRoadName('  some road  ')).toBe('some road');
  });
});

describe('normalizeContractorName', () => {
  it('removes noise words', () => {
    expect(normalizeContractorName('M/s. GHV (India) Pvt. Ltd.')).toBe('ghv india');
  });

  it('lowercases input', () => {
    expect(normalizeContractorName('NCC LIMITED')).toBe('ncc');
  });

  it('removes all common noise tokens', () => {
    expect(normalizeContractorName('M/s RPS Infraprojects Pvt. Ltd.')).toBe('rps infraprojects');
  });

  it('handles empty string', () => {
    expect(normalizeContractorName('')).toBe('');
  });

  it('handles name with only noise words', () => {
    expect(normalizeContractorName('M/s Pvt Ltd')).toBe('');
  });
});

describe('tokenJaccardSimilarity', () => {
  it('returns 1 for identical strings', () => {
    expect(tokenJaccardSimilarity('hello world', 'hello world')).toBe(1);
  });

  it('returns 0 for completely different strings', () => {
    expect(tokenJaccardSimilarity('hello world', 'foo bar')).toBe(0);
  });

  it('returns 1 for both empty strings', () => {
    expect(tokenJaccardSimilarity('', '')).toBe(1);
  });

  it('returns 0 when one is empty', () => {
    expect(tokenJaccardSimilarity('hello', '')).toBe(0);
    expect(tokenJaccardSimilarity('', 'hello')).toBe(0);
  });

  it('returns correct value for partial overlap', () => {
    // tokens: {a, b, c} vs {b, c, d} → intersection=2, union=4 → 0.5
    expect(tokenJaccardSimilarity('a b c', 'b c d')).toBe(0.5);
  });

  it('handles duplicate tokens within a string (set-based)', () => {
    // "a a b" → set {a, b}, "a b" → set {a, b}
    expect(tokenJaccardSimilarity('a a b', 'a b')).toBe(1);
  });
});

describe('fuzzyMatch', () => {
  const haystack = ['andheri west road', 'linking road bandra', 'marine drive'];

  it('returns exact match with confidence 1', () => {
    const result = fuzzyMatch('marine drive', haystack);
    expect(result).toEqual({ match: 'marine drive', confidence: 1 });
  });

  it('returns null for empty haystack', () => {
    expect(fuzzyMatch('test', [])).toBeNull();
  });

  it('returns null when below threshold', () => {
    const result = fuzzyMatch('completely unrelated', haystack);
    expect(result).toBeNull();
  });

  it('returns best match above threshold', () => {
    const result = fuzzyMatch('andheri road west', haystack, 0.5);
    expect(result).not.toBeNull();
    expect(result!.match).toBe('andheri west road');
    expect(result!.confidence).toBeGreaterThan(0.5);
  });

  it('respects custom threshold', () => {
    // With a very high threshold, partial matches should fail
    const result = fuzzyMatch('andheri road', haystack, 0.99);
    expect(result).toBeNull();
  });
});

describe('fuzzyMatchRoad', () => {
  const roads = ['S.V. Road', 'Linking Rd.', 'Marine Drive'];

  it('matches with abbreviation expansion', () => {
    // 'Linking Road' normalizes to 'linking road', 'Linking Rd.' normalizes to 'linking road' (rd→road)
    const result = fuzzyMatchRoad('Linking Road', roads, 0.9);
    expect(result).not.toBeNull();
    expect(result!.match).toBe('Linking Rd.');
    expect(result!.confidence).toBe(1); // Exact token match after normalization
  });

  it('returns original (un-normalized) match', () => {
    const result = fuzzyMatchRoad('Linking Road', roads, 0.5);
    expect(result).not.toBeNull();
    expect(result!.match).toBe('Linking Rd.');
  });

  it('returns null for empty haystack', () => {
    expect(fuzzyMatchRoad('test', [])).toBeNull();
  });

  it('returns null when no match above threshold', () => {
    const result = fuzzyMatchRoad('Completely Different Street', roads);
    expect(result).toBeNull();
  });
});

describe('fuzzyMatchContractor', () => {
  const contractors = [
    'M/s. GHV (India) Pvt. Ltd.',
    'M/s NCC Ltd.',
    'M/s. Gawar Construction Ltd.',
  ];

  it('matches ignoring noise words', () => {
    const result = fuzzyMatchContractor('GHV India', contractors, 0.5);
    expect(result).not.toBeNull();
    expect(result!.match).toBe('M/s. GHV (India) Pvt. Ltd.');
  });

  it('matches NCC', () => {
    const result = fuzzyMatchContractor('NCC', contractors, 0.5);
    expect(result).not.toBeNull();
    expect(result!.match).toBe('M/s NCC Ltd.');
  });

  it('returns original string not normalized version', () => {
    const result = fuzzyMatchContractor('Gawar Construction', contractors, 0.5);
    expect(result).not.toBeNull();
    expect(result!.match).toBe('M/s. Gawar Construction Ltd.');
  });

  it('returns null for empty haystack', () => {
    expect(fuzzyMatchContractor('test', [])).toBeNull();
  });

  it('returns null when below threshold', () => {
    const result = fuzzyMatchContractor('Completely Different Corp', contractors, 0.8);
    expect(result).toBeNull();
  });
});
