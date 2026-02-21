import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

const VALID_SORT = ['name', 'complaints', 'resolution', 'roads', 'rating'] as const;
const VALID_ORDER = ['asc', 'desc'] as const;

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  const sortBy = searchParams.get('sort') || 'name';
  const order = searchParams.get('order') || 'asc';

  // Validate enum params
  if (!VALID_SORT.includes(sortBy as any)) {
    return NextResponse.json({ error: `Invalid sort value. Must be one of: ${VALID_SORT.join(', ')}` }, { status: 400 });
  }
  if (!VALID_ORDER.includes(order as any)) {
    return NextResponse.json({ error: `Invalid order value. Must be one of: ${VALID_ORDER.join(', ')}` }, { status: 400 });
  }

  // Paginate contractors fetch (Supabase 1000 row limit)
  const allContractors: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data: contractors, error } = await supabase
      .from('contractors')
      .select(`
        *,
        roads(id),
        repairs(cost_rupees)
      `)
      .order('id', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!contractors || contractors.length === 0) break;
    allContractors.push(...contractors);
    if (contractors.length < pageSize) break;
    page++;
  }

  // Collect all road IDs across all contractors for batch pothole fetch
  const allRoadIds: number[] = [];
  for (const c of allContractors) {
    const ids = c.roads?.map((r: { id: number }) => r.id) || [];
    allRoadIds.push(...ids);
  }

  // Batch fetch all potholes in chunks (fixes N+1 query pattern)
  const potholesByRoad = new Map<number, { active: number; resolved: number }>();
  if (allRoadIds.length > 0) {
    const chunkSize = 500;
    for (let i = 0; i < allRoadIds.length; i += chunkSize) {
      const chunk = allRoadIds.slice(i, i + chunkSize);
      const { data: potholes } = await supabase
        .from('potholes')
        .select('road_id, status')
        .in('road_id', chunk);

      if (potholes) {
        for (const p of potholes) {
          const entry = potholesByRoad.get(p.road_id) || { active: 0, resolved: 0 };
          if (p.status === 'resolved') entry.resolved++;
          else entry.active++;
          potholesByRoad.set(p.road_id, entry);
        }
      }
    }
  }

  // Build contractor stats using pre-fetched data (no N+1)
  const contractorsWithStats = allContractors.map((contractor) => {
    const roadIds = contractor.roads?.map((r: { id: number }) => r.id) || [];

    let activePotholes = 0;
    let resolvedPotholes = 0;
    for (const rid of roadIds) {
      const counts = potholesByRoad.get(rid);
      if (counts) {
        activePotholes += counts.active;
        resolvedPotholes += counts.resolved;
      }
    }

    const totalSpent = contractor.repairs?.reduce((sum: number, r: { cost_rupees: number | null }) => sum + (r.cost_rupees || 0), 0) || 0;
    const rating = calculateRating(contractor.avg_resolution_days, contractor.total_complaints, contractor.total_roads_assigned);

    return {
      id: contractor.id,
      name: contractor.name,
      registration_id: contractor.registration_id,
      roads_assigned: roadIds.length,
      active_potholes: activePotholes,
      resolved_potholes: resolvedPotholes,
      total_complaints: contractor.total_complaints,
      avg_resolution_days: contractor.avg_resolution_days,
      total_spent: totalSpent,
      rating,
    };
  });

  // Sort
  const sortedContractors = contractorsWithStats.sort((a, b) => {
    let aVal: number | string = 0;
    let bVal: number | string = 0;

    switch (sortBy) {
      case 'complaints':
        aVal = a.total_complaints;
        bVal = b.total_complaints;
        break;
      case 'resolution':
        aVal = a.avg_resolution_days || 999;
        bVal = b.avg_resolution_days || 999;
        break;
      case 'roads':
        aVal = a.roads_assigned;
        bVal = b.roads_assigned;
        break;
      case 'rating':
        aVal = a.rating;
        bVal = b.rating;
        break;
      default:
        aVal = a.name;
        bVal = b.name;
    }

    if (order === 'desc') {
      return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
    }
    return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
  });

  return NextResponse.json(sortedContractors);
}

function calculateRating(avgResolutionDays: number | null, complaints: number, roads: number): number {
  let score = 3;

  if (avgResolutionDays !== null) {
    if (avgResolutionDays <= 5) score += 1;
    else if (avgResolutionDays <= 10) score += 0.5;
    else if (avgResolutionDays > 15) score -= 1;
  }

  if (roads > 0) {
    const complaintsPerRoad = complaints / roads;
    if (complaintsPerRoad <= 5) score += 1;
    else if (complaintsPerRoad <= 10) score += 0.5;
    else if (complaintsPerRoad > 15) score -= 0.5;
  }

  return Math.max(1, Math.min(5, Math.round(score * 10) / 10));
}
