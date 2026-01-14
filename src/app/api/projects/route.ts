import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { RoadProject, DisruptionStats } from '@/lib/types';

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  const ward = searchParams.get('ward');
  const contractor = searchParams.get('contractor');
  const disruption = searchParams.get('disruption'); // overdue, neglected, active, completed
  const format = searchParams.get('format'); // 'stats' for summary

  // Return disruption stats summary
  if (format === 'stats') {
    // Supabase has a 1000 row limit per request, need to paginate
    const allProjects: { disruption_status: string; length_m: number | null }[] = [];
    let page = 0;
    const pageSize = 1000;

    while (true) {
      const { data: projects, error } = await supabase
        .from('road_projects')
        .select('disruption_status, length_m')
        .range(page * pageSize, (page + 1) * pageSize - 1);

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

  // Build query (Supabase default limit is 1000)
  let query = supabase
    .from('road_projects')
    .select('*')
    .neq('status', 'Deleted')
    .order('days_overdue', { ascending: false })
    .limit(5000);

  if (ward) query = query.eq('ward', ward);
  if (contractor) query = query.eq('contractor_name', contractor);
  if (disruption) query = query.eq('disruption_status', disruption);

  const { data: projects, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(projects);
}
