import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  createServerClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}));

vi.mock('@/lib/fuzzy-match', () => ({
  normalizeRoadName: (name: string) => name.toLowerCase().trim(),
  tokenJaccardSimilarity: () => 0,
}));

import { GET } from '../projects/geojson/route';
import { NextRequest } from 'next/server';

function makeRequest(params: Record<string, string>) {
  const url = new URL('http://localhost:3000/api/projects/geojson');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

function setupMocks(
  projects: unknown[] | null,
  roadsGeoJSON: { features: unknown[] } | null,
  projectsError: { message: string } | null = null,
  roadsError: { message: string } | null = null
) {
  let callCount = 0;
  const createChain = () => {
    const chain: Record<string, unknown> = {};
    const terminalFn = () => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve({ data: projects, error: projectsError });
      }
      return Promise.resolve({ data: [], error: null });
    };

    chain.range = vi.fn(terminalFn);
    chain.select = vi.fn(() => chain);
    chain.neq = vi.fn(() => chain);
    chain.order = vi.fn(() => chain);
    chain.eq = vi.fn(() => chain);
    chain.in = vi.fn(() => chain);
    chain.ilike = vi.fn(() => chain);
    chain.or = vi.fn(() => chain);

    return chain;
  };

  const chain = createChain();
  mockFrom.mockReturnValue(chain);
  mockRpc.mockResolvedValue({ data: roadsGeoJSON, error: roadsError });
  return chain;
}

describe('GET /api/projects/geojson', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns GeoJSON FeatureCollection', async () => {
    setupMocks(
      [{ id: 1, road_name: 'Test Road', contractor_name: 'Corp', status: 'In Progress', disruption_status: 'active', days_overdue: 0 }],
      { features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[72.8, 19.0], [72.9, 19.1]] }, properties: { name: 'Test Road' } }] }
    );

    const req = makeRequest({});
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.type).toBe('FeatureCollection');
    expect(body.features.length).toBeGreaterThan(0);
  });

  it('applies multi-disruption filter with .in()', async () => {
    const chain = setupMocks(
      [{ id: 1, road_name: 'Test Road', contractor_name: 'Corp', status: 'In Progress', disruption_status: 'overdue', days_overdue: 10 }],
      { features: [] }
    );

    const req = makeRequest({ disruption: 'overdue,neglected' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    expect(chain.in).toHaveBeenCalledWith('disruption_status', ['overdue', 'neglected']);
  });

  it('applies single disruption filter with .eq()', async () => {
    const chain = setupMocks(
      [{ id: 1, road_name: 'Test Road', contractor_name: 'Corp', status: 'In Progress', disruption_status: 'overdue', days_overdue: 10 }],
      { features: [] }
    );

    const req = makeRequest({ disruption: 'overdue' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    expect(chain.eq).toHaveBeenCalledWith('disruption_status', 'overdue');
    expect(chain.in).not.toHaveBeenCalled();
  });

  it('applies search param as .or() filter', async () => {
    const chain = setupMocks(
      [{ id: 1, road_name: 'Western Express', contractor_name: 'Corp', status: 'In Progress', disruption_status: 'active', days_overdue: 0 }],
      { features: [] }
    );

    const req = makeRequest({ search: 'Western' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    expect(chain.or).toHaveBeenCalledWith('road_name.ilike.%Western%,contractor_name.ilike.%Western%');
  });

  it('returns 400 for invalid disruption value', async () => {
    const req = makeRequest({ disruption: 'invalid' });
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Invalid disruption value');
  });

  it('returns 400 when one of comma-separated values is invalid', async () => {
    const req = makeRequest({ disruption: 'overdue,bad_value' });
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('bad_value');
  });

  it('returns 500 when projects query fails', async () => {
    setupMocks(null, { features: [] }, { message: 'DB Error' });

    const req = makeRequest({});
    const res = await GET(req);
    expect(res.status).toBe(500);
  });

  it('returns 500 when roads RPC fails', async () => {
    setupMocks([], null, null, { message: 'RPC Error' });

    const req = makeRequest({});
    const res = await GET(req);
    expect(res.status).toBe(500);
  });
});
