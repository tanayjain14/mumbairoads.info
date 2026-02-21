import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

const VALID_FORMATS = ['json', 'geojson'] as const;

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  const format = searchParams.get('format') || 'json';

  // Validate format param
  if (!VALID_FORMATS.includes(format as any)) {
    return NextResponse.json({ error: `Invalid format value. Must be one of: ${VALID_FORMATS.join(', ')}` }, { status: 400 });
  }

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

  // Validate numeric param
  if (contractorId && isNaN(parseInt(contractorId))) {
    return NextResponse.json({ error: 'Invalid contractor_id: must be a number' }, { status: 400 });
  }

  // Paginate roads fetch (Supabase 1000 row limit)
  const allRoads: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    let query = supabase
      .from('roads')
      .select(`
        *,
        contractor:contractors(*)
      `)
      .order('id', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (ward) query = query.eq('ward', ward);
    if (zone) query = query.eq('zone', zone);
    if (contractorId) query = query.eq('contractor_id', parseInt(contractorId));

    const { data: roads, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!roads || roads.length === 0) break;
    allRoads.push(...roads);
    if (roads.length < pageSize) break;
    page++;
  }

  // Batch fetch pothole counts (fixes 2N+1 query pattern)
  const roadIds = allRoads.map(r => r.id);
  const potholeCounts = new Map<number, { total: number; active: number }>();

  if (roadIds.length > 0) {
    const chunkSize = 500;
    for (let i = 0; i < roadIds.length; i += chunkSize) {
      const chunk = roadIds.slice(i, i + chunkSize);
      const { data: potholes } = await supabase
        .from('potholes')
        .select('road_id, status')
        .in('road_id', chunk);

      if (potholes) {
        for (const p of potholes) {
          const entry = potholeCounts.get(p.road_id) || { total: 0, active: 0 };
          entry.total++;
          if (p.status !== 'resolved') entry.active++;
          potholeCounts.set(p.road_id, entry);
        }
      }
    }
  }

  const roadsWithStats = allRoads.map(road => ({
    ...road,
    pothole_count: potholeCounts.get(road.id)?.total || 0,
    active_potholes: potholeCounts.get(road.id)?.active || 0,
  }));

  return NextResponse.json(roadsWithStats);
}
