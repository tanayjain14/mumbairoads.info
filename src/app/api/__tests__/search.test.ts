import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.fn();

vi.mock('@/lib/supabase', () => ({
  createServerClient: () => ({
    from: mockFrom,
  }),
}));

import { GET } from '../search/route';
import { NextRequest } from 'next/server';

function makeRequest(params: Record<string, string>) {
  const url = new URL('http://localhost:3000/api/search');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

function setupSearchMocks(
  projectsData: unknown[] | null,
  tendersData: unknown[] | null,
  projectsError: { message: string } | null = null,
  tendersError: { message: string } | null = null
) {
  mockFrom.mockImplementation((table: string) => {
    if (table === 'road_projects') {
      return {
        select: () => ({
          neq: () => ({
            or: () => ({
              order: () => ({
                limit: () => Promise.resolve({ data: projectsData, error: projectsError }),
              }),
            }),
          }),
        }),
      };
    }
    if (table === 'tender_documents') {
      return {
        select: () => ({
          or: () => ({
            limit: () => Promise.resolve({ data: tendersData, error: tendersError }),
          }),
        }),
      };
    }
    return {};
  });
}

describe('GET /api/search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when q is missing', async () => {
    const req = makeRequest({});
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Missing required parameter');
  });

  it('returns 400 when q is empty', async () => {
    const req = makeRequest({ q: '  ' });
    const res = await GET(req);
    expect(res.status).toBe(400);
  });

  it('returns correct structure with projects, contractors, and tenders', async () => {
    setupSearchMocks(
      [
        { id: 1, road_name: 'Test Road', contractor_name: 'Test Corp', ward: 'K/W', status: 'In Progress', disruption_status: 'active', days_overdue: 0 },
      ],
      [
        { id: 1, tender_title: 'Test Tender', contractor_name: 'Test Corp', estimated_cost_rupees: 1000000, status: 'completed' },
      ]
    );

    const req = makeRequest({ q: 'Test' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toHaveProperty('projects');
    expect(body).toHaveProperty('contractors');
    expect(body).toHaveProperty('tenders');
    expect(body.projects).toHaveLength(1);
    expect(body.tenders).toHaveLength(1);
    expect(body.contractors).toContain('Test Corp');
  });

  it('returns empty results when no matches found', async () => {
    setupSearchMocks([], []);

    const req = makeRequest({ q: 'nonexistent' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.projects).toHaveLength(0);
    expect(body.contractors).toHaveLength(0);
    expect(body.tenders).toHaveLength(0);
  });

  it('deduplicates contractor names', async () => {
    setupSearchMocks(
      [
        { id: 1, road_name: 'Road 1', contractor_name: 'Same Corp', ward: 'K/W', status: 'In Progress', disruption_status: 'active', days_overdue: 0 },
        { id: 2, road_name: 'Road 2', contractor_name: 'Same Corp', ward: 'K/E', status: 'In Progress', disruption_status: 'active', days_overdue: 5 },
      ],
      []
    );

    const req = makeRequest({ q: 'Corp' });
    const res = await GET(req);
    const body = await res.json();
    expect(body.contractors).toHaveLength(1);
    expect(body.contractors[0]).toBe('Same Corp');
  });

  it('returns 500 when projects query fails', async () => {
    setupSearchMocks(null, [], { message: 'DB Error' });

    const req = makeRequest({ q: 'test' });
    const res = await GET(req);
    expect(res.status).toBe(500);
  });

  it('returns 500 when tenders query fails', async () => {
    setupSearchMocks([], null, null, { message: 'DB Error' });

    const req = makeRequest({ q: 'test' });
    const res = await GET(req);
    expect(res.status).toBe(500);
  });
});
