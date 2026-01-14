import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;

  // Query params
  const roadId = searchParams.get('road_id');
  const status = searchParams.get('status');
  const limit = parseInt(searchParams.get('limit') || '100');
  const format = searchParams.get('format') || 'json'; // 'json' or 'geojson'

  // If GeoJSON format requested, use the database function
  if (format === 'geojson') {
    const { data, error } = await supabase.rpc('get_potholes_geojson', {
      p_status: status || null,
      p_road_id: roadId ? parseInt(roadId) : null,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  }

  // Default JSON response
  let query = supabase
    .from('potholes')
    .select(`
      *,
      road:roads(id, name, ward)
    `)
    .order('reported_at', { ascending: false })
    .limit(limit);

  // Apply filters
  if (roadId) query = query.eq('road_id', parseInt(roadId));
  if (status) query = query.eq('status', status);

  const { data: potholes, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(potholes);
}
