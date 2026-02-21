import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import type { ContractorDossier } from '@/lib/types';
import { normalizeContractorName, tokenJaccardSimilarity } from '@/lib/fuzzy-match';

const VALID_SORTS = ['projects', 'efficiency', 'overdue', 'volume'] as const;
const TENDER_MATCH_THRESHOLD = 0.5;

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;
  const contractorName = searchParams.get('name');
  const ward = searchParams.get('ward');
  const search = searchParams.get('search');

  // Supabase has a 1000 row limit per request, need to paginate
  const allProjects: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    let query = supabase
      .from('road_projects')
      .select('*')
      .neq('status', 'Deleted')
      .order('id', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (contractorName) {
      query = query.eq('contractor_name', contractorName);
    }
    if (ward) {
      query = query.eq('ward', ward);
    }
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

  // Fetch completed tenders for linking
  const { data: tenders } = await supabase
    .from('tender_documents')
    .select('contractor_name, estimated_cost_rupees')
    .eq('status', 'completed');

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

  // Link tenders to contractors via fuzzy matching
  const tendersByContractor = new Map<string, { count: number; totalValue: number }>();
  if (tenders && tenders.length > 0) {
    const contractorNames = Array.from(dossierMap.keys());
    const normalizedContractors = contractorNames.map(normalizeContractorName);

    for (const tender of tenders) {
      if (!tender.contractor_name) continue;
      const normalizedTender = normalizeContractorName(tender.contractor_name);

      let bestMatch = '';
      let bestScore = 0;

      for (let i = 0; i < normalizedContractors.length; i++) {
        const nc = normalizedContractors[i];
        // Exact match
        if (nc === normalizedTender) {
          bestMatch = contractorNames[i];
          bestScore = 1;
          break;
        }
        // Substring match
        if (nc.includes(normalizedTender) || normalizedTender.includes(nc)) {
          if (0.85 > bestScore) {
            bestScore = 0.85;
            bestMatch = contractorNames[i];
          }
          continue;
        }
        // Jaccard similarity
        const score = tokenJaccardSimilarity(normalizedTender, nc);
        if (score > bestScore) {
          bestScore = score;
          bestMatch = contractorNames[i];
        }
      }

      if (bestScore >= TENDER_MATCH_THRESHOLD && bestMatch) {
        const entry = tendersByContractor.get(bestMatch) || { count: 0, totalValue: 0 };
        entry.count++;
        entry.totalValue += tender.estimated_cost_rupees || 0;
        tendersByContractor.set(bestMatch, entry);
      }
    }
  }

  // Convert to dossiers
  const dossiers: ContractorDossier[] = Array.from(dossierMap.entries()).map(([name, d]) => {
    const tenderData = tendersByContractor.get(name);
    return {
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
      wards: Array.from(d.wards).sort(),
      avg_days_overdue: d.overdue_projects > 0
        ? Math.round(d.total_days_overdue / d.overdue_projects)
        : 0,
      linked_tenders_count: tenderData?.count || 0,
      total_tender_value: tenderData?.totalValue || 0,
    };
  });

  // Sort
  const sortBy = searchParams.get('sort') || 'projects';
  if (!VALID_SORTS.includes(sortBy as any)) {
    return NextResponse.json({ error: `Invalid sort value. Must be one of: ${VALID_SORTS.join(', ')}` }, { status: 400 });
  }
  if (sortBy === 'efficiency') {
    dossiers.sort((a, b) => a.efficiency_score - b.efficiency_score);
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
