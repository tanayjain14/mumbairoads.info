import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

// GET /api/search?q=text - Unified search across projects, contractors, and tenders
export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const q = request.nextUrl.searchParams.get('q');

  if (!q || q.trim().length === 0) {
    return NextResponse.json({ error: 'Missing required parameter: q' }, { status: 400 });
  }

  const searchTerm = `%${q.trim()}%`;

  // Search road_projects by road_name and contractor_name
  const projectsPromise = supabase
    .from('road_projects')
    .select('id, road_name, contractor_name, ward, status, disruption_status, days_overdue')
    .neq('status', 'Deleted')
    .or(`road_name.ilike.${searchTerm},contractor_name.ilike.${searchTerm}`)
    .order('days_overdue', { ascending: false })
    .limit(50);

  // Search tender_documents by tender_title and contractor_name
  const tendersPromise = supabase
    .from('tender_documents')
    .select('id, tender_title, contractor_name, estimated_cost_rupees, status')
    .or(`tender_title.ilike.${searchTerm},contractor_name.ilike.${searchTerm}`)
    .limit(20);

  const [projectsResult, tendersResult] = await Promise.all([projectsPromise, tendersPromise]);

  if (projectsResult.error) {
    return NextResponse.json({ error: projectsResult.error.message }, { status: 500 });
  }
  if (tendersResult.error) {
    return NextResponse.json({ error: tendersResult.error.message }, { status: 500 });
  }

  // Deduplicate contractor names from projects
  const contractorNames = new Set<string>();
  for (const p of projectsResult.data || []) {
    if (p.contractor_name) contractorNames.add(p.contractor_name);
  }

  return NextResponse.json({
    projects: projectsResult.data || [],
    contractors: Array.from(contractorNames).sort(),
    tenders: tendersResult.data || [],
  });
}
