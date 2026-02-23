import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { RoadProject, DisruptionStats } from '@/lib/types';

const VALID_DISRUPTIONS = ['overdue', 'neglected', 'active', 'completed', 'on_hold'] as const;

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  const ward = searchParams.get('ward');
  const contractor = searchParams.get('contractor');
  const disruptionParam = searchParams.get('disruption');
  const format = searchParams.get('format');
  const search = searchParams.get('search');

  // Parse comma-separated disruption values
  const disruptions = disruptionParam ? disruptionParam.split(',').map(d => d.trim()).filter(Boolean) : [];

  // Validate enum params
  for (const d of disruptions) {
    if (!VALID_DISRUPTIONS.includes(d as any)) {
      return NextResponse.json({ error: `Invalid disruption value "${d}". Must be one of: ${VALID_DISRUPTIONS.join(', ')}` }, { status: 400 });
    }
  }

  // Return disruption stats summary
  if (format === 'stats') {
    const allProjects: { disruption_status: string; length_m: number | null }[] = [];
    let page = 0;
    const pageSize = 1000;

    while (true) {
      let statsQuery = supabase
        .from('road_projects')
        .select('disruption_status, length_m')
        .order('id', { ascending: true });

      if (ward) statsQuery = statsQuery.eq('ward', ward);
      if (contractor) statsQuery = statsQuery.eq('contractor_name', contractor);
      if (disruptions.length === 1) {
        statsQuery = statsQuery.eq('disruption_status', disruptions[0]);
      } else if (disruptions.length > 1) {
        statsQuery = statsQuery.in('disruption_status', disruptions);
      }
      if (search) {
        const searchTerm = `%${search}%`;
        statsQuery = statsQuery.or(`road_name.ilike.${searchTerm},contractor_name.ilike.${searchTerm}`);
      }

      const { data: projects, error } = await statsQuery.range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (!projects || projects.length === 0) break;
      allProjects.push(...projects);
      if (projects.length < pageSize) break;
      page++;
    }

    const stats: DisruptionStats = {
      total_projects: allProjects.length,
      overdue_count: 0,
      neglected_count: 0,
      active_count: 0,
      completed_count: 0,
      total_disrupted_km: 0,
    };

    for (const p of allProjects) {
      const lengthKm = (p.length_m || 0) / 1000;
      switch (p.disruption_status) {
        case 'overdue':
          stats.overdue_count++;
          stats.total_disrupted_km += lengthKm;
          break;
        case 'neglected':
          stats.neglected_count++;
          stats.total_disrupted_km += lengthKm;
          break;
        case 'active':
          stats.active_count++;
          stats.total_disrupted_km += lengthKm;
          break;
        case 'completed':
          stats.completed_count++;
          break;
      }
    }

    return NextResponse.json(stats);
  }

  // Paginated fetch (Supabase 1000 row limit)
  const allProjects: RoadProject[] = [];
  let listPage = 0;
  const listPageSize = 1000;

  while (true) {
    let query = supabase
      .from('road_projects')
      .select('*')
      .neq('status', 'Deleted')
      .order('id', { ascending: true });

    if (ward) query = query.eq('ward', ward);
    if (contractor) query = query.eq('contractor_name', contractor);
    if (disruptions.length === 1) {
      query = query.eq('disruption_status', disruptions[0]);
    } else if (disruptions.length > 1) {
      query = query.in('disruption_status', disruptions);
    }
    if (search) {
      const searchTerm = `%${search}%`;
      query = query.or(`road_name.ilike.${searchTerm},contractor_name.ilike.${searchTerm}`);
    }

    const { data: projects, error } = await query.range(listPage * listPageSize, (listPage + 1) * listPageSize - 1);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!projects || projects.length === 0) break;
    allProjects.push(...(projects as RoadProject[]));
    if (projects.length < listPageSize) break;
    listPage++;
  }

  // Sort by days_overdue descending (pagination requires id ordering)
  allProjects.sort((a, b) => (b.days_overdue || 0) - (a.days_overdue || 0));

  return NextResponse.json(allProjects);
}
