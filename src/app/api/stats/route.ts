import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';

export async function GET() {
  const supabase = createServerClient();

  // Get all stats in parallel using count queries and RPC functions
  const [
    roadsResult,
    activePotholesResult,
    contractorsResult,
    totalSpentResult,
    avgResolutionResult,
  ] = await Promise.all([
    // Total roads count
    supabase.from('roads').select('*', { count: 'exact', head: true }),
    // Active potholes count (status = 'reported')
    supabase.from('potholes').select('*', { count: 'exact', head: true }).eq('status', 'reported'),
    // Contractors count
    supabase.from('contractors').select('*', { count: 'exact', head: true }),
    // Total spent via RPC function (handles all rows)
    supabase.rpc('get_total_spent'),
    // Avg resolution via RPC function
    supabase.rpc('get_avg_resolution_days'),
  ]);

  const totalRoads = roadsResult.count || 0;
  const activePotholes = activePotholesResult.count || 0;
  const totalContractors = contractorsResult.count || 0;
  const totalSpent = totalSpentResult.data || 0;
  const avgResolutionDays = Math.round(avgResolutionResult.data || 0);

  // Format total spent
  const formatCurrency = (amount: number): string => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
    return `₹${amount.toLocaleString('en-IN')}`;
  };

  return NextResponse.json({
    total_roads: totalRoads,
    active_potholes: activePotholes,
    total_spent: totalSpent,
    total_spent_formatted: formatCurrency(totalSpent),
    contractors: totalContractors,
    avg_resolution_days: avgResolutionDays,
    avg_resolution_formatted: `${avgResolutionDays} days`,
  });
}
