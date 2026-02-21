import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = createServerClient();
  const roadId = parseInt(params.id);
  if (isNaN(roadId)) {
    return NextResponse.json({ error: 'Invalid road ID: must be a number' }, { status: 400 });
  }

  // Get road with contractor and potholes
  const { data: road, error } = await supabase
    .from('roads')
    .select(`
      *,
      contractor:contractors(*),
      potholes(*)
    `)
    .eq('id', roadId)
    .single();

  if (error) {
    const status = error.code === 'PGRST116' ? 404 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }

  // Get repairs for this road
  const { data: repairs } = await supabase
    .from('repairs')
    .select(`
      *,
      contractor:contractors(name)
    `)
    .eq('road_id', roadId)
    .order('completed_at', { ascending: false });

  // Calculate stats
  const activePotholes = road.potholes?.filter((p: { status: string }) => p.status !== 'resolved').length || 0;
  const resolvedPotholes = road.potholes?.filter((p: { status: string }) => p.status === 'resolved').length || 0;
  const totalSpent = repairs?.reduce((sum: number, r: { cost_rupees: number | null }) => sum + (r.cost_rupees || 0), 0) || 0;

  return NextResponse.json({
    ...road,
    stats: {
      active_potholes: activePotholes,
      resolved_potholes: resolvedPotholes,
      total_potholes: road.potholes?.length || 0,
      total_spent: totalSpent,
    },
    repairs: repairs || [],
    potholes: undefined, // Don't send raw potholes in detail view
  });
}
