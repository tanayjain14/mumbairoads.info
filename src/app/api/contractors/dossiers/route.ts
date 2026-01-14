import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { ContractorDossier } from '@/lib/types';

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;
  const contractorName = searchParams.get('name');

  // Supabase has a 1000 row limit per request, need to paginate
  const allProjects: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    let query = supabase
      .from('road_projects')
      .select('*')
      .neq('status', 'Deleted')
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (contractorName) {
      query = query.eq('contractor_name', contractorName);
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

  const projects = allProjects;

  // Aggregate by contractor
  const dossierMap = new Map<string, {
    total_projects: number;
    completed_projects: number;
    in_progress_projects: number;
    not_started_projects: number;
    overdue_projects: number;
    total_length_km: number;
    total_days_overdue: number;
    wards: Set<string>;
  }>();

  for (const p of projects) {
    const name = p.contractor_name;
    if (!dossierMap.has(name)) {
      dossierMap.set(name, {
        total_projects: 0,
        completed_projects: 0,
        in_progress_projects: 0,
        not_started_projects: 0,
        overdue_projects: 0,
        total_length_km: 0,
        total_days_overdue: 0,
        wards: new Set(),
      });
    }

    const d = dossierMap.get(name)!;
    d.total_projects++;
    d.total_length_km += (p.length_m || 0) / 1000;
    if (p.ward) d.wards.add(p.ward);
    d.total_days_overdue += p.days_overdue || 0;

    if (p.status === 'Completed') d.completed_projects++;
    else if (p.status === 'In Progress') d.in_progress_projects++;
    else if (p.status === 'Not Started') d.not_started_projects++;

    if (p.disruption_status === 'overdue') d.overdue_projects++;
  }

  // Convert to dossiers
  const dossiers: ContractorDossier[] = [...dossierMap.entries()].map(([name, d]) => ({
    name,
    total_projects: d.total_projects,
    completed_projects: d.completed_projects,
    in_progress_projects: d.in_progress_projects,
    not_started_projects: d.not_started_projects,
    overdue_projects: d.overdue_projects,
    total_length_km: Math.round(d.total_length_km * 100) / 100,
    efficiency_score: d.total_projects > 0
      ? Math.round((d.completed_projects / d.total_projects) * 100)
      : 0,
    wards: [...d.wards].sort(),
    avg_days_overdue: d.overdue_projects > 0
      ? Math.round(d.total_days_overdue / d.overdue_projects)
      : 0,
  }));

  // Sort by total projects (descending) by default
  const sortBy = searchParams.get('sort') || 'projects';
  if (sortBy === 'efficiency') {
    dossiers.sort((a, b) => a.efficiency_score - b.efficiency_score); // Worst first
  } else if (sortBy === 'overdue') {
    dossiers.sort((a, b) => b.overdue_projects - a.overdue_projects);
  } else if (sortBy === 'volume') {
    dossiers.sort((a, b) => b.total_length_km - a.total_length_km);
  } else {
    dossiers.sort((a, b) => b.total_projects - a.total_projects);
  }

  // If specific contractor requested, return just that one
  if (contractorName) {
    const dossier = dossiers.find(d => d.name === contractorName);
    return NextResponse.json(dossier || null);
  }

  return NextResponse.json(dossiers);
}
