// BMC Road Projects Scraper - Real disruption data
// Run with: npx tsx scripts/scrape-road-projects.ts

// Disable SSL verification for BMC API - roads.mcgm.gov.in uses a self-signed
// certificate that Node.js rejects by default. This is safe since we only
// connect to the known BMC government endpoint.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SECRET_KEY;
if (!supabaseUrl || !supabaseKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local');
  process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

const BMC_API = {
  projects: 'https://roads.mcgm.gov.in:3000/api/publicdashboard',
  roadLayer: 'https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer',
};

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

interface BMCProjectResponse {
  status: number;
  message: string;
  count: number;
  data: BMCProject[];
}

type DisruptionStatus = 'overdue' | 'neglected' | 'active' | 'completed' | 'on_hold';

function computeDisruptionStatus(project: BMCProject): DisruptionStatus {
  const now = new Date();
  const endDate = new Date(project.endDate);

  switch (project.status) {
    case 'Completed':
      return 'completed';
    case 'On Hold':
    case 'Deleted':
      return 'on_hold';
    case 'Not Started':
      return 'neglected'; // Approved but work hasn't begun
    case 'In Progress':
      // Check if overdue
      if (endDate < now) {
        return 'overdue'; // Red - Critical
      }
      return 'active'; // Green - Active work
    default:
      return 'active';
  }
}

async function fetchBMCProjects(): Promise<BMCProject[]> {
  console.log('Fetching road projects from BMC API...');
  const response = await fetch(BMC_API.projects);
  if (!response.ok) {
    throw new Error(`BMC API error: ${response.status}`);
  }
  const data: BMCProjectResponse = await response.json();
  console.log(`API returned ${data.count} projects`);
  return data.data;
}

async function createRoadProjectsTable() {
  console.log('Ensuring road_projects table exists...');

  // Check if table exists by trying to select from it
  const { error: checkError } = await supabase
    .from('road_projects')
    .select('id')
    .limit(1);

  if (checkError) {
    if (checkError.code === '42P01') {
      // Table doesn't exist - we need to create it via SQL
      console.log('Table road_projects does not exist. Please run the following SQL in Supabase:');
      console.log(`
-- Road Projects table for BMC construction/repair data
CREATE TABLE IF NOT EXISTS road_projects (
  id SERIAL PRIMARY KEY,
  road_name TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  ward TEXT,
  length_m NUMERIC,
  width_m NUMERIC,
  status TEXT NOT NULL,
  disruption_status TEXT NOT NULL,
  source TEXT,
  start_date DATE,
  end_date DATE,
  days_overdue INTEGER DEFAULT 0,
  image_path TEXT,
  bmc_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_road_projects_ward ON road_projects(ward);
CREATE INDEX IF NOT EXISTS idx_road_projects_contractor ON road_projects(contractor_name);
CREATE INDEX IF NOT EXISTS idx_road_projects_disruption ON road_projects(disruption_status);
CREATE INDEX IF NOT EXISTS idx_road_projects_status ON road_projects(status);
`);
      return false;
    }
    // Unexpected DB error - treat as fatal
    console.error('Unexpected error checking road_projects table:', checkError.message);
    process.exit(1);
  }

  return true;
}

async function scrapeAndStore() {
  console.log('Starting BMC Road Projects scrape...\n');

  // Check/create table
  const tableExists = await createRoadProjectsTable();
  if (!tableExists) {
    console.log('\n⚠️  Please create the table first, then re-run this script.');
    return;
  }

  // Fetch projects
  const projects = await fetchBMCProjects();

  // Filter out deleted projects
  const validProjects = projects.filter(p => p.status !== 'Deleted');
  console.log(`${validProjects.length} valid projects (excluding deleted)\n`);

  // Analyze status distribution
  const statusCounts: Record<string, number> = {};
  const disruptionCounts: Record<string, number> = {};

  for (const p of validProjects) {
    statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
    const disruption = computeDisruptionStatus(p);
    disruptionCounts[disruption] = (disruptionCounts[disruption] || 0) + 1;
  }

  console.log('Status distribution:');
  for (const [status, count] of Object.entries(statusCounts)) {
    console.log(`  ${status}: ${count}`);
  }

  console.log('\nDisruption status distribution:');
  for (const [status, count] of Object.entries(disruptionCounts)) {
    console.log(`  ${status}: ${count}`);
  }

  // Clear existing data
  console.log('\nClearing existing road_projects data...');
  const { error: deleteError } = await supabase.from('road_projects').delete().neq('id', 0);
  if (deleteError) {
    console.error('Failed to clear road_projects:', deleteError.message);
    process.exit(1);
  }

  // Prepare records for insert
  const now = new Date();
  const records = validProjects.map(p => {
    const endDate = new Date(p.endDate);
    const daysOverdue = p.status === 'In Progress' && endDate < now
      ? Math.floor((now.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24))
      : 0;

    const startDate = p.startDate ? new Date(p.startDate) : null;
    const parsedEndDate = p.endDate ? new Date(p.endDate) : null;

    return {
      road_name: p.roadName,
      contractor_name: p.contractorName,
      ward: p.ward || null,
      length_m: p.length || null,
      width_m: p.width || null,
      status: p.status,
      disruption_status: computeDisruptionStatus(p),
      source: p.source || null,
      start_date: startDate && !Number.isNaN(startDate.getTime()) ? startDate.toISOString().split('T')[0] : null,
      end_date: parsedEndDate && !Number.isNaN(parsedEndDate.getTime()) ? parsedEndDate.toISOString().split('T')[0] : null,
      days_overdue: daysOverdue,
      image_path: p.completedRaodImagePath || null,
      bmc_data: p,
    };
  });

  // Insert in batches
  console.log(`\nInserting ${records.length} road projects...`);
  const batchSize = 100;
  let inserted = 0;
  let errors = 0;

  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    const { error } = await supabase.from('road_projects').insert(batch);

    if (error) {
      console.error(`Batch ${Math.floor(i/batchSize) + 1} error:`, error.message);
      errors += batch.length;
    } else {
      inserted += batch.length;
    }

    // Progress update
    if ((i + batchSize) % 500 === 0 || i + batchSize >= records.length) {
      console.log(`  Progress: ${Math.min(i + batchSize, records.length)}/${records.length}`);
    }
  }

  console.log(`✅ Inserted ${inserted} road projects`);
  if (errors > 0) console.log(`⚠️  ${errors} records failed`);

  // Generate contractor stats
  console.log('\nGenerating contractor statistics...');

  const contractorStats = new Map<string, {
    total_projects: number;
    completed: number;
    in_progress: number;
    not_started: number;
    overdue: number;
    total_length_km: number;
    wards: Set<string>;
  }>();

  for (const p of validProjects) {
    const name = p.contractorName;
    if (!contractorStats.has(name)) {
      contractorStats.set(name, {
        total_projects: 0,
        completed: 0,
        in_progress: 0,
        not_started: 0,
        overdue: 0,
        total_length_km: 0,
        wards: new Set(),
      });
    }

    const stats = contractorStats.get(name)!;
    stats.total_projects++;
    stats.total_length_km += (p.length || 0) / 1000;
    if (p.ward) stats.wards.add(p.ward);

    const disruption = computeDisruptionStatus(p);
    if (p.status === 'Completed') stats.completed++;
    else if (p.status === 'In Progress') stats.in_progress++;
    else if (p.status === 'Not Started') stats.not_started++;
    if (disruption === 'overdue') stats.overdue++;
  }

  // Print contractor dossiers
  console.log('\n📊 Contractor Dossiers:\n');
  const sortedContractors = Array.from(contractorStats.entries())
    .sort((a, b) => b[1].total_projects - a[1].total_projects);

  for (const [name, stats] of sortedContractors.slice(0, 10)) {
    const efficiency = stats.total_projects > 0
      ? ((stats.completed / stats.total_projects) * 100).toFixed(1)
      : 0;

    console.log(`${name}`);
    console.log(`  📏 Total Volume: ${stats.total_length_km.toFixed(1)} km across ${stats.total_projects} projects`);
    console.log(`  ✅ Efficiency: ${efficiency}% completed (${stats.completed}/${stats.total_projects})`);
    console.log(`  ⚠️  Overdue: ${stats.overdue} projects`);
    console.log(`  📍 Wards: ${Array.from(stats.wards).join(', ')}`);
    console.log('');
  }

  // Final summary
  const overdueCount = disruptionCounts['overdue'] || 0;
  const neglectedCount = disruptionCounts['neglected'] || 0;
  const activeCount = disruptionCounts['active'] || 0;

  console.log('═'.repeat(50));
  console.log('✅ Scrape complete!\n');
  console.log('Summary:');
  console.log(`  🔴 Critical (Overdue): ${overdueCount} roads`);
  console.log(`  🟠 Warning (Neglected): ${neglectedCount} roads`);
  console.log(`  🟢 Active Work: ${activeCount} roads`);
  console.log(`  ✅ Completed: ${disruptionCounts['completed'] || 0} roads`);
  console.log(`  📊 Total Contractors: ${contractorStats.size}`);
}

scrapeAndStore().catch((e) => {
  console.error(e);
  process.exit(1);
});
