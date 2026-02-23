import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { normalizeRoadName, tokenJaccardSimilarity } from '@/lib/fuzzy-match';

const VALID_DISRUPTIONS = ['overdue', 'neglected', 'active', 'completed', 'on_hold'] as const;

// Default Mumbai center for unmatched projects
const MUMBAI_CENTER: [number, number] = [72.8777, 19.0760];

// GeoJSON for road projects - matches projects to road geometry
export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;
  const ward = searchParams.get('ward');
  const disruptionParam = searchParams.get('disruption');
  const contractor = searchParams.get('contractor');
  const search = searchParams.get('search');

  // Parse comma-separated disruption values
  const disruptions = disruptionParam ? disruptionParam.split(',').map(d => d.trim()).filter(Boolean) : [];

  // Validate enum params
  for (const d of disruptions) {
    if (!VALID_DISRUPTIONS.includes(d as any)) {
      return NextResponse.json({ error: `Invalid disruption value "${d}". Must be one of: ${VALID_DISRUPTIONS.join(', ')}` }, { status: 400 });
    }
  }

  // Paginated fetch for projects (Supabase 1000 row limit)
  const projects: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    let projectQuery = supabase
      .from('road_projects')
      .select('*')
      .neq('status', 'Deleted')
      .order('id', { ascending: true });

    if (ward) projectQuery = projectQuery.eq('ward', ward);
    if (disruptions.length === 1) {
      projectQuery = projectQuery.eq('disruption_status', disruptions[0]);
    } else if (disruptions.length > 1) {
      projectQuery = projectQuery.in('disruption_status', disruptions);
    }
    if (contractor) projectQuery = projectQuery.ilike('contractor_name', `%${contractor}%`);
    if (search) {
      const searchTerm = `%${search}%`;
      projectQuery = projectQuery.or(`road_name.ilike.${searchTerm},contractor_name.ilike.${searchTerm}`);
    }

    const { data: batch, error: projectError } = await projectQuery.range(page * pageSize, (page + 1) * pageSize - 1);

    if (projectError) {
      return NextResponse.json({ error: projectError.message }, { status: 500 });
    }

    if (!batch || batch.length === 0) break;
    projects.push(...batch);
    if (batch.length < pageSize) break;
    page++;
  }

  // Get roads with geometry
  const { data: roadsGeoJSON, error: roadsError } = await supabase.rpc('get_roads_geojson');

  if (roadsError) {
    return NextResponse.json({ error: roadsError.message }, { status: 500 });
  }

  // Pre-index: build normalized name -> project map for O(1) exact lookups
  const projectByNormalized = new Map<string, typeof projects[0]>();
  const unmatchedProjects = new Map<number, typeof projects[0]>();
  for (const p of projects) {
    const normalized = normalizeRoadName(p.road_name);
    projectByNormalized.set(normalized, p);
    unmatchedProjects.set(p.id, p);
  }

  // Pre-compute all normalized project names for fuzzy fallback
  const normalizedProjectNames = Array.from(projectByNormalized.keys());

  const FUZZY_THRESHOLD = 0.5;

  // Enhance GeoJSON features with project/disruption data
  const enhancedFeatures = roadsGeoJSON.features.map((feature: any) => {
    const roadName = feature.properties.name || '';
    const normalized = normalizeRoadName(roadName);

    let project: typeof projects[0] | undefined;
    let matchConfidence = 0;

    // Try exact normalized match first (O(1))
    project = projectByNormalized.get(normalized);
    if (project) {
      matchConfidence = 1;
    }

    // Fuzzy match fallback - check all normalized project names
    if (!project && normalized.length > 0) {
      let bestScore = 0;
      let bestName = '';
      for (const pName of normalizedProjectNames) {
        // Quick substring check first
        if (normalized.includes(pName) || pName.includes(normalized)) {
          const score = 0.85;
          if (score > bestScore) {
            bestScore = score;
            bestName = pName;
          }
          continue;
        }
        // Token Jaccard similarity
        const score = tokenJaccardSimilarity(normalized, pName);
        if (score > bestScore) {
          bestScore = score;
          bestName = pName;
        }
      }
      if (bestScore >= FUZZY_THRESHOLD && bestName) {
        project = projectByNormalized.get(bestName);
        matchConfidence = bestScore;
      }
    }

    // Mark matched projects so we can find unmatched ones
    if (project) {
      unmatchedProjects.delete(project.id);
    }

    return {
      ...feature,
      properties: {
        ...feature.properties,
        has_project: !!project,
        match_confidence: matchConfidence,
        project_status: project?.status || null,
        disruption_status: project?.disruption_status || null,
        days_overdue: project?.days_overdue || 0,
        contractor_name: project?.contractor_name || feature.properties.contractor_name,
        start_date: project?.start_date || null,
        end_date: project?.end_date || null,
        road_project_id: project?.id || null,
      },
    };
  });

  // Add unmatched projects as point markers at Mumbai center
  const unmatchedFeatures = Array.from(unmatchedProjects.values()).map(p => ({
    type: 'Feature' as const,
    geometry: {
      type: 'Point' as const,
      coordinates: MUMBAI_CENTER,
    },
    properties: {
      name: p.road_name,
      has_project: true,
      match_confidence: 0,
      project_status: p.status,
      disruption_status: p.disruption_status,
      days_overdue: p.days_overdue || 0,
      contractor_name: p.contractor_name,
      start_date: p.start_date,
      end_date: p.end_date,
      road_project_id: p.id,
      ward: p.ward,
      unmatched: true,
    },
  }));

  return NextResponse.json({
    type: 'FeatureCollection',
    features: [...enhancedFeatures, ...unmatchedFeatures],
  });
}
