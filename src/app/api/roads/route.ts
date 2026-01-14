import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  // Query params
  const format = searchParams.get('format') || 'json'; // 'json' or 'geojson'

  // If GeoJSON format requested, use the database function
  if (format === 'geojson') {
    const { data, error } = await supabase.rpc('get_roads_geojson');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  }

  // Default JSON response
  const ward = searchParams.get('ward');
  const zone = searchParams.get('zone');
  const contractorId = searchParams.get('contractor_id');

  let query = supabase
    .from('roads')
    .select(`
      *,
      contractor:contractors(*)
    `);

  // Apply filters
  if (ward) query = query.eq('ward', ward);
  if (zone) query = query.eq('zone', zone);
  if (contractorId) query = query.eq('contractor_id', parseInt(contractorId));

  const { data: roads, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Get pothole counts for each road
  const roadsWithStats = await Promise.all(roads.map(async (road) => {
    const { count: totalPotholes } = await supabase
      .from('potholes')
      .select('*', { count: 'exact', head: true })
      .eq('road_id', road.id);

    const { count: activePotholes } = await supabase
      .from('potholes')
      .select('*', { count: 'exact', head: true })
      .eq('road_id', road.id)
      .neq('status', 'resolved');

    return {
      ...road,
      pothole_count: totalPotholes || 0,
      active_potholes: activePotholes || 0,
    };
  }));

  return NextResponse.json(roadsWithStats);
}
