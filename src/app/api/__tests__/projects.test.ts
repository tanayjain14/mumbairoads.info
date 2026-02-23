import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.fn();

vi.mock('@/lib/supabase', () => ({
  createServerClient: () => ({
    from: mockFrom,
  }),
}));

import { GET } from '../projects/route';
import { NextRequest } from 'next/server';

function makeRequest(params: Record<string, string>) {
  const url = new URL('http://localhost:3000/api/projects');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

function setupPaginatedMock(firstPageData: unknown[] | null, error: { message: string } | null = null) {
  let callCount = 0;
  const createChain = () => {
    const chain: Record<string, unknown> = {};
    const terminalFn = () => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve({ data: firstPageData, error });
      }
      return Promise.resolve({ data: [], error: null });
    };

    chain.range = vi.fn(terminalFn);
    chain.select = vi.fn(() => chain);
    chain.neq = vi.fn(() => chain);
    chain.order = vi.fn(() => chain);
    chain.eq = vi.fn(() => chain);
    chain.in = vi.fn(() => chain);
    chain.or = vi.fn(() => chain);

    return chain;
  };

  const chain = createChain();
  mockFrom.mockReturnValue(chain);
  return chain;
}

describe('GET /api/projects', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('format=stats', () => {
    it('returns global stats with no filters', async () => {
      const mockData = [
        { disruption_status: 'overdue', length_m: 1000 },
        { disruption_status: 'neglected', length_m: 2000 },
        { disruption_status: 'active', length_m: 3000 },
        { disruption_status: 'completed', length_m: 4000 },
      ];

      setupPaginatedMock(mockData);

      const req = makeRequest({ format: 'stats' });
      const res = await GET(req);
      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.total_projects).toBe(4);
      expect(body.overdue_count).toBe(1);
      expect(body.neglected_count).toBe(1);
      expect(body.active_count).toBe(1);
      expect(body.completed_count).toBe(1);
      expect(body.total_disrupted_km).toBeCloseTo(6); // overdue + neglected + active
    });

    it('returns filtered stats with ward param', async () => {
      const mockData = [
        { disruption_status: 'overdue', length_m: 1000 },
      ];

      const chain = setupPaginatedMock(mockData);

      const req = makeRequest({ format: 'stats', ward: 'K/W' });
      const res = await GET(req);
      expect(res.status).toBe(200);

      // Verify .eq was called with ward filter
      expect(chain.eq).toHaveBeenCalledWith('ward', 'K/W');
    });

    it('returns filtered stats with multi-disruption param', async () => {
      const mockData = [
        { disruption_status: 'overdue', length_m: 1000 },
        { disruption_status: 'neglected', length_m: 2000 },
      ];

      const chain = setupPaginatedMock(mockData);

      const req = makeRequest({ format: 'stats', disruption: 'overdue,neglected' });
      const res = await GET(req);
      expect(res.status).toBe(200);

      expect(chain.in).toHaveBeenCalledWith('disruption_status', ['overdue', 'neglected']);

      const body = await res.json();
      expect(body.total_projects).toBe(2);
    });

    it('returns 500 on database error', async () => {
      setupPaginatedMock(null, { message: 'DB Error' });

      const req = makeRequest({ format: 'stats' });
      const res = await GET(req);
      expect(res.status).toBe(500);
    });
  });

  describe('list mode', () => {
    it('returns projects with multi-disruption filter', async () => {
      const mockData = [
        { id: 1, road_name: 'Road A', disruption_status: 'overdue', days_overdue: 10 },
        { id: 2, road_name: 'Road B', disruption_status: 'neglected', days_overdue: 0 },
      ];

      const chain = setupPaginatedMock(mockData);

      const req = makeRequest({ disruption: 'overdue,neglected' });
      const res = await GET(req);
      expect(res.status).toBe(200);

      expect(chain.in).toHaveBeenCalledWith('disruption_status', ['overdue', 'neglected']);

      const body = await res.json();
      expect(body).toHaveLength(2);
    });

    it('uses .eq for single disruption filter', async () => {
      const mockData = [
        { id: 1, road_name: 'Road A', disruption_status: 'overdue', days_overdue: 10 },
      ];

      const chain = setupPaginatedMock(mockData);

      const req = makeRequest({ disruption: 'overdue' });
      const res = await GET(req);
      expect(res.status).toBe(200);

      expect(chain.eq).toHaveBeenCalledWith('disruption_status', 'overdue');
      expect(chain.in).not.toHaveBeenCalled();
    });

    it('returns 400 for invalid disruption value', async () => {
      const req = makeRequest({ disruption: 'invalid' });
      const res = await GET(req);
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain('Invalid disruption value');
    });

    it('returns 400 when one of comma-separated values is invalid', async () => {
      const req = makeRequest({ disruption: 'overdue,bogus' });
      const res = await GET(req);
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain('bogus');
    });

    it('sorts results by days_overdue descending', async () => {
      const mockData = [
        { id: 1, road_name: 'Road A', disruption_status: 'overdue', days_overdue: 5 },
        { id: 2, road_name: 'Road B', disruption_status: 'overdue', days_overdue: 20 },
      ];

      setupPaginatedMock(mockData);

      const req = makeRequest({});
      const res = await GET(req);
      const body = await res.json();
      expect(body[0].days_overdue).toBe(20);
      expect(body[1].days_overdue).toBe(5);
    });
  });
});
