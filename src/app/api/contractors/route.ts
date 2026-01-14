import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  const sortBy = searchParams.get('sort') || 'name'; // 'name', 'complaints', 'resolution', 'roads'
  const order = searchParams.get('order') || 'asc';

  // Get contractors with computed stats
  const { data: contractors, error } = await supabase
    .from('contractors')
    .select(`
      *,
      roads(id),
      repairs(cost_rupees)
    `);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Get pothole counts per contractor (through roads)
  const contractorsWithStats = await Promise.all(contractors.map(async (contractor) => {
    const roadIds = contractor.roads?.map((r: { id: number }) => r.id) || [];

    let activePotholes = 0;
    let resolvedPotholes = 0;

    if (roadIds.length > 0) {
      const { data: potholes } = await supabase
        .from('potholes')
        .select('status')
        .in('road_id', roadIds);

      activePotholes = potholes?.filter(p => p.status !== 'resolved').length || 0;
      resolvedPotholes = potholes?.filter(p => p.status === 'resolved').length || 0;
    }

    const totalSpent = contractor.repairs?.reduce((sum: number, r: { cost_rupees: number | null }) => sum + (r.cost_rupees || 0), 0) || 0;

    // Calculate rating (1-5 based on resolution time and complaints)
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
  }));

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
  // Simple rating algorithm
  // Better resolution time = higher rating
  // Lower complaints per road = higher rating

  let score = 3; // Start at middle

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
