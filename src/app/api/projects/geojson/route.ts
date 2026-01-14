import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

// GeoJSON for road projects - matches projects to road geometry
export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;
  const ward = searchParams.get('ward');

  // Get all road projects with disruption data
  let projectQuery = supabase
    .from('road_projects')
    .select('*')
    .neq('status', 'Deleted');

  if (ward) projectQuery = projectQuery.eq('ward', ward);

  const { data: projects, error: projectError } = await projectQuery;

  if (projectError) {
    return NextResponse.json({ error: projectError.message }, { status: 500 });
  }

  // Get roads with geometry
  const { data: roadsGeoJSON, error: roadsError } = await supabase.rpc('get_roads_geojson');

  if (roadsError) {
    return NextResponse.json({ error: roadsError.message }, { status: 500 });
  }

  // Build a map of road names to project info for quick lookup
  // Use fuzzy matching since BMC road names may differ slightly
  const projectMap = new Map<string, typeof projects[0]>();
  for (const p of projects) {
    // Normalize road name for matching
    const normalized = p.road_name.toLowerCase().replace(/\s+/g, ' ').trim();
    projectMap.set(normalized, p);
  }

  // Enhance GeoJSON features with project/disruption data
  const enhancedFeatures = roadsGeoJSON.features.map((feature: any) => {
    const roadName = feature.properties.name || '';
    const normalized = roadName.toLowerCase().replace(/\s+/g, ' ').trim();

    // Try exact match first
    let project = projectMap.get(normalized);

    // If no exact match, try partial matching
    if (!project) {
      for (const [pName, p] of projectMap.entries()) {
        if (normalized.includes(pName) || pName.includes(normalized)) {
          project = p;
          break;
        }
      }
    }

    return {
      ...feature,
      properties: {
        ...feature.properties,
        // Add disruption data if project found
        has_project: !!project,
        project_status: project?.status || null,
        disruption_status: project?.disruption_status || null,
        days_overdue: project?.days_overdue || 0,
        contractor_name: project?.contractor_name || feature.properties.contractor_name,
        start_date: project?.start_date || null,
        end_date: project?.end_date || null,
      },
    };
  });

  // Also add projects that don't match existing roads as separate features
  // (These are road projects we don't have geometry for yet)

  return NextResponse.json({
    type: 'FeatureCollection',
    features: enhancedFeatures,
  });
}
