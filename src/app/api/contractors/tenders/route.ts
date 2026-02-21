import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { normalizeContractorName, tokenJaccardSimilarity } from '@/lib/fuzzy-match';

// GET /api/contractors/tenders?name=ContractorName
// Returns tenders linked to a contractor via fuzzy name matching
export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;
  const contractorName = searchParams.get('name');

  if (!contractorName) {
    return NextResponse.json({ error: 'Missing required parameter: name' }, { status: 400 });
  }

  // Fetch all completed tenders with summaries
  const { data: tenders, error } = await supabase
    .from('tender_documents')
    .select(`
      id,
      filename,
      tender_title,
      contractor_name,
      estimated_cost_rupees,
      status,
      page_count,
      created_at,
      tender_summaries (
        executive_summary,
        key_facts,
        scope_of_work
      )
    `)
    .eq('status', 'completed');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!tenders || tenders.length === 0) {
    return NextResponse.json([]);
  }

  const THRESHOLD = 0.5;
  const normalizedSearch = normalizeContractorName(contractorName);

  // Find tenders whose contractor_name fuzzy-matches the requested contractor
  const matched = tenders.filter(t => {
    if (!t.contractor_name) return false;
    const normalizedTender = normalizeContractorName(t.contractor_name);

    // Exact normalized match
    if (normalizedTender === normalizedSearch) return true;

    // Substring check
    if (normalizedTender.includes(normalizedSearch) || normalizedSearch.includes(normalizedTender)) return true;

    // Jaccard similarity
    return tokenJaccardSimilarity(normalizedSearch, normalizedTender) >= THRESHOLD;
  });

  const formatted = matched.map(t => ({
    id: t.id,
    filename: t.filename,
    tender_title: t.tender_title,
    contractor_name: t.contractor_name,
    estimated_cost_rupees: t.estimated_cost_rupees,
    status: t.status,
    page_count: t.page_count,
    created_at: t.created_at,
    summary: (t.tender_summaries as any)?.[0] || null,
  }));

  return NextResponse.json(formatted);
}
