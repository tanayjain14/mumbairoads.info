import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.fn();

vi.mock('@/lib/supabase', () => ({
  createServerClient: () => ({
    from: mockFrom,
  }),
}));

import { GET } from '../export/route';
import { NextRequest } from 'next/server';

function makeRequest(params: Record<string, string>) {
  const url = new URL('http://localhost:3000/api/export');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url);
}

function setupPaginatedMock(firstPageData: unknown[] | null, error: { message: string } | null = null) {
  // Build a chain mock that supports the query builder pattern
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

    // range() is terminal - returns promise
    chain.range = vi.fn(terminalFn);
    // These all return the chain for further chaining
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
}

describe('GET /api/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when format is not csv', async () => {
    const req = makeRequest({ format: 'json' });
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Only format=csv');
  });

  it('returns 400 for invalid disruption value', async () => {
    const req = makeRequest({ format: 'csv', disruption: 'invalid' });
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Invalid disruption value');
  });

  it('returns CSV with correct Content-Type and Content-Disposition', async () => {
    const mockData = [
      {
        road_name: 'Test Road',
        contractor_name: 'Test Corp',
        ward: 'K/W',
        status: 'In Progress',
        disruption_status: 'active',
        days_overdue: 0,
        start_date: '2025-01-01',
        end_date: '2025-06-01',
        length_m: 500,
        width_m: 10,
      },
    ];

    setupPaginatedMock(mockData);

    const req = makeRequest({ format: 'csv' });
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('Content-Disposition')).toContain('attachment; filename=');
    expect(res.headers.get('Content-Disposition')).toContain('.csv');

    const csv = await res.text();
    expect(csv).toContain('road_name,contractor_name');
    expect(csv).toContain('Test Road');
  });

  it('escapes CSV values with commas', async () => {
    const mockData = [
      {
        road_name: 'Road, With Comma',
        contractor_name: 'Corp',
        ward: null,
        status: 'In Progress',
        disruption_status: 'active',
        days_overdue: 0,
        start_date: null,
        end_date: null,
        length_m: null,
        width_m: null,
      },
    ];

    setupPaginatedMock(mockData);

    const req = makeRequest({ format: 'csv' });
    const res = await GET(req);
    const csv = await res.text();
    // Value with comma should be quoted
    expect(csv).toContain('"Road, With Comma"');
  });

  it('escapes CSV values with quotes', async () => {
    const mockData = [
      {
        road_name: 'Road "Special"',
        contractor_name: 'Corp',
        ward: null,
        status: 'In Progress',
        disruption_status: 'active',
        days_overdue: 0,
        start_date: null,
        end_date: null,
        length_m: null,
        width_m: null,
      },
    ];

    setupPaginatedMock(mockData);

    const req = makeRequest({ format: 'csv' });
    const res = await GET(req);
    const csv = await res.text();
    // Quotes should be doubled and value should be quoted
    expect(csv).toContain('"Road ""Special"""');
  });

  it('returns 500 when supabase returns error', async () => {
    setupPaginatedMock(null, { message: 'DB Error' });

    const req = makeRequest({ format: 'csv' });
    const res = await GET(req);
    expect(res.status).toBe(500);
  });

  it('supports comma-separated disruption values', async () => {
    const mockData = [
      {
        road_name: 'Test Road',
        contractor_name: 'Test Corp',
        ward: 'K/W',
        status: 'In Progress',
        disruption_status: 'overdue',
        days_overdue: 10,
        start_date: '2025-01-01',
        end_date: '2025-06-01',
        length_m: 500,
        width_m: 10,
      },
    ];

    setupPaginatedMock(mockData);

    const req = makeRequest({ format: 'csv', disruption: 'overdue,neglected' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    const csv = await res.text();
    expect(csv).toContain('Test Road');

    // Verify .in() was called (the mock chain should have been called with .in)
    const chain = mockFrom.mock.results[0]?.value;
    expect(chain.in).toHaveBeenCalledWith('disruption_status', ['overdue', 'neglected']);
  });

  it('returns 400 for invalid value in comma-separated disruption', async () => {
    const req = makeRequest({ format: 'csv', disruption: 'overdue,bogus' });
    const res = await GET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('bogus');
  });

  it('handles empty result set', async () => {
    setupPaginatedMock([]);

    const req = makeRequest({ format: 'csv' });
    const res = await GET(req);
    expect(res.status).toBe(200);

    const csv = await res.text();
    // Should have header row only
    expect(csv).toBe('road_name,contractor_name,ward,status,disruption_status,days_overdue,start_date,end_date,length_m,width_m');
  });
});
