// Daily refresh cron script for BMC road projects
// Run with: npx tsx scripts/cron-refresh.ts
// Add to crontab: 0 6 * * * cd /path/to/project && npx tsx scripts/cron-refresh.ts >> logs/cron.log 2>&1

// Disable SSL verification for BMC API (self-signed cert)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

const BMC_API_URL = 'https://roads.mcgm.gov.in:3000/api/publicdashboard';

interface BMCProject {
  contractorName: string;
  roadName: string;
  length: number;
  width: number;
  status: 'In Progress' | 'Completed' | 'Not Started' | 'On Hold' | 'Deleted';
  ward: string;
  source: string;
  completedRaodImagePath?: string;
  startDate: string;
  endDate: string;
}

interface RefreshStats {
  fetched: number;
  upserted: number;
  skipped: number;
  errors: number;
  statusUpdated: number;
}

type DisruptionStatus = 'overdue' | 'neglected' | 'active' | 'completed' | 'on_hold';

function computeDisruptionStatus(status: string, endDate: string | null): DisruptionStatus {
  const now = new Date();

  switch (status) {
    case 'Completed':
      return 'completed';
    case 'On Hold':
    case 'Deleted':
      return 'on_hold';
    case 'Not Started':
      return 'neglected';
    case 'In Progress':
      if (endDate && new Date(endDate) < now) {
        return 'overdue';
      }
      return 'active';
    default:
      return 'active';
  }
}

function computeDaysOverdue(status: string, endDate: string | null): number {
  if (status !== 'In Progress' || !endDate) return 0;
  const now = new Date();
  const end = new Date(endDate);
  if (end >= now) return 0;
  return Math.floor((now.getTime() - end.getTime()) / (1000 * 60 * 60 * 24));
}

async function fetchBMCProjects(): Promise<BMCProject[]> {
  console.log(`[${new Date().toISOString()}] Fetching from BMC API...`);
  const response = await fetch(BMC_API_URL);
  if (!response.ok) {
    throw new Error(`BMC API error: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
  console.log(`  Received ${data.count} projects from API`);
  return data.data;
}

async function upsertProjects(projects: BMCProject[]): Promise<RefreshStats> {
  const stats: RefreshStats = { fetched: projects.length, upserted: 0, skipped: 0, errors: 0, statusUpdated: 0 };

  // Filter out deleted
  const valid = projects.filter(p => p.status !== 'Deleted');
  stats.skipped = projects.length - valid.length;

  const now = new Date();
  const batchSize = 100;

  for (let i = 0; i < valid.length; i += batchSize) {
    const batch = valid.slice(i, i + batchSize);

    const records = batch.map(p => ({
      road_name: p.roadName,
      contractor_name: p.contractorName,
      ward: p.ward || null,
      length_m: p.length || null,
      width_m: p.width || null,
      status: p.status,
      disruption_status: computeDisruptionStatus(p.status, p.endDate),
      source: p.source || null,
      start_date: p.startDate ? new Date(p.startDate).toISOString().split('T')[0] : null,
      end_date: p.endDate ? new Date(p.endDate).toISOString().split('T')[0] : null,
      days_overdue: computeDaysOverdue(p.status, p.endDate),
      image_path: p.completedRaodImagePath || null,
      bmc_data: p,
      updated_at: now.toISOString(),
    }));

    // Upsert on road_name + contractor_name composite
    const { error } = await supabase
      .from('road_projects')
      .upsert(records, {
        onConflict: 'road_name,contractor_name',
        ignoreDuplicates: false,
      });

    if (error) {
      console.error(`  Batch ${Math.floor(i / batchSize) + 1} error: ${error.message}`);
      stats.errors += batch.length;
    } else {
      stats.upserted += batch.length;
    }
  }

  return stats;
}

async function recomputeDisruptionStatus(): Promise<number> {
  console.log('  Recomputing disruption_status and days_overdue for all projects...');

  // Fetch all non-deleted projects in pages
  const allProjects: any[] = [];
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('road_projects')
      .select('id, status, end_date, disruption_status, days_overdue')
      .neq('status', 'Deleted')
      .order('id', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error(`  Fetch error during recompute: ${error.message}`);
      break;
    }
    if (!data || data.length === 0) break;
    allProjects.push(...data);
    if (data.length < pageSize) break;
    page++;
  }

  let updated = 0;

  // Check each project and update if status changed
  for (const p of allProjects) {
    const newDisruption = computeDisruptionStatus(p.status, p.end_date);
    const newDaysOverdue = computeDaysOverdue(p.status, p.end_date);

    if (p.disruption_status !== newDisruption || p.days_overdue !== newDaysOverdue) {
      const { error } = await supabase
        .from('road_projects')
        .update({
          disruption_status: newDisruption,
          days_overdue: newDaysOverdue,
          updated_at: new Date().toISOString(),
        })
        .eq('id', p.id);

      if (!error) updated++;
    }
  }

  return updated;
}

async function main() {
  const startTime = Date.now();
  console.log(`\n${'='.repeat(50)}`);
  console.log(`Mumbai Roads Monitor - Daily Refresh`);
  console.log(`Started: ${new Date().toISOString()}`);
  console.log(`${'='.repeat(50)}\n`);

  try {
    // Step 1: Fetch from BMC API
    const projects = await fetchBMCProjects();

    // Step 2: Upsert into database
    console.log('\n  Upserting projects...');
    const stats = await upsertProjects(projects);

    // Step 3: Recompute disruption status for all existing projects
    // (handles date-based status changes even if BMC data didn't change)
    const statusUpdated = await recomputeDisruptionStatus();
    stats.statusUpdated = statusUpdated;

    // Report
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n${'='.repeat(50)}`);
    console.log(`Refresh complete in ${elapsed}s`);
    console.log(`  Fetched:        ${stats.fetched}`);
    console.log(`  Upserted:       ${stats.upserted}`);
    console.log(`  Skipped:        ${stats.skipped} (deleted)`);
    console.log(`  Status updated: ${stats.statusUpdated}`);
    if (stats.errors > 0) {
      console.log(`  Errors:         ${stats.errors}`);
    }
    console.log(`${'='.repeat(50)}\n`);
  } catch (err) {
    console.error(`\nRefresh FAILED: ${err}`);
    process.exit(1);
  }
}

main();
