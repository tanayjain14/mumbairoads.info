import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

const VALID_DISRUPTIONS = ['overdue', 'neglected', 'active', 'completed', 'on_hold'] as const;

const CSV_COLUMNS = [
  'road_name',
  'contractor_name',
  'ward',
  'status',
  'disruption_status',
  'days_overdue',
  'start_date',
  'end_date',
  'length_m',
  'width_m',
] as const;

function escapeCSV(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// GET /api/export?format=csv - Export road projects as CSV
export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  const format = searchParams.get('format');
  const ward = searchParams.get('ward');
  const contractor = searchParams.get('contractor');
  const disruption = searchParams.get('disruption');
  const search = searchParams.get('search');

  if (format !== 'csv') {
    return NextResponse.json({ error: 'Only format=csv is supported' }, { status: 400 });
  }

  if (disruption && !VALID_DISRUPTIONS.includes(disruption as any)) {
    return NextResponse.json({ error: `Invalid disruption value. Must be one of: ${VALID_DISRUPTIONS.join(', ')}` }, { status: 400 });
  }

  // Paginated fetch
  const allProjects: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    let query = supabase
      .from('road_projects')
      .select('road_name, contractor_name, ward, status, disruption_status, days_overdue, start_date, end_date, length_m, width_m')
      .neq('status', 'Deleted')
      .order('id', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (ward) query = query.eq('ward', ward);
    if (contractor) query = query.eq('contractor_name', contractor);
    if (disruption) query = query.eq('disruption_status', disruption);
    if (search) {
      const searchTerm = `%${search}%`;
      query = query.or(`road_name.ilike.${searchTerm},contractor_name.ilike.${searchTerm}`);
    }

    const { data: projects, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!projects || projects.length === 0) break;
    allProjects.push(...projects);
    if (projects.length < pageSize) break;
    page++;
  }

  // Build CSV
  const header = CSV_COLUMNS.join(',');
  const rows = allProjects.map(p =>
    CSV_COLUMNS.map(col => escapeCSV(p[col])).join(',')
  );
  const csv = [header, ...rows].join('\n');

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="mumbai-road-projects-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
