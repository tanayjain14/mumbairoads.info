import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const supabase = createServerClient();
  const searchParams = request.nextUrl.searchParams;
  const status = searchParams.get('status');
  const format = searchParams.get('format');

  // Build query for tender documents with summaries
  let query = supabase
    .from('tender_documents')
    .select(`
      id,
      filename,
      file_size_bytes,
      page_count,
      status,
      tender_title,
      contractor_name,
      estimated_cost_rupees,
      created_at,
      tender_summaries (
        executive_summary,
        key_facts,
        scope_of_work,
        model_used
      )
    `)
    .order('created_at', { ascending: false });

  if (status) {
    query = query.eq('status', status);
  }

  const { data: tenders, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Format for stats summary
  if (format === 'stats') {
    const completed = tenders?.filter(t => t.status === 'completed') || [];
    const totalCost = completed.reduce((sum, t) => sum + (t.estimated_cost_rupees || 0), 0);

    return NextResponse.json({
      total_documents: tenders?.length || 0,
      completed: completed.length,
      processing: tenders?.filter(t => t.status === 'processing').length || 0,
      failed: tenders?.filter(t => t.status === 'failed').length || 0,
      total_estimated_cost: totalCost,
      total_pages_processed: completed.reduce((sum, t) => sum + (t.page_count || 0), 0),
    });
  }

  // Flatten the response for easier consumption
  const formattedTenders = tenders?.map(t => ({
    id: t.id,
    filename: t.filename,
    file_size_mb: t.file_size_bytes ? Math.round(t.file_size_bytes / 1024 / 1024 * 100) / 100 : null,
    page_count: t.page_count,
    status: t.status,
    tender_title: t.tender_title,
    contractor_name: t.contractor_name,
    estimated_cost_rupees: t.estimated_cost_rupees,
    created_at: t.created_at,
    // Flatten summary (it's an array with one item due to the join)
    summary: t.tender_summaries?.[0] || null,
  })) || [];

  return NextResponse.json(formattedTenders);
}
