// Generate realistic pothole data for existing roads
// Run with: npx tsx scripts/generate-potholes.ts

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

// Pothole generation parameters
const POTHOLE_PROBABILITY = 0.6; // 60% of roads have potholes
const MAX_POTHOLES_PER_ROAD = 25;
const ACTIVE_PROBABILITY = 0.4; // 40% of potholes are still active

const REPAIR_TYPES = [
  'Pothole filling',
  'Surface patching',
  'Full resurfacing',
  'Crack sealing',
  'Emergency repair',
];

const SOURCES = ['bmc_app', 'twitter', 'manual'];

function randomDate(start: Date, end: Date): Date {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

function randomCost(): number {
  // Random cost between 5k and 200k
  return Math.round(5000 + Math.random() * 195000);
}

async function generatePotholes() {
  console.log('Generating realistic pothole data...\n');

  // Clear existing potholes and repairs
  console.log('Clearing existing pothole data...');
  await supabase.from('repairs').delete().neq('id', 0);
  await supabase.from('potholes').delete().neq('id', 0);

  // Get all roads with their contractors
  const { data: roads, error: roadsError } = await supabase
    .from('roads')
    .select('id, name, contractor_id');

  if (roadsError || !roads) {
    console.error('Error fetching roads:', roadsError);
    return;
  }

  console.log(`Found ${roads.length} roads\n`);

  const potholesToInsert: any[] = [];
  const repairsToInsert: any[] = [];

  const now = new Date();
  const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);

  for (const road of roads) {
    // Randomly decide if this road has potholes
    if (Math.random() > POTHOLE_PROBABILITY) continue;

    // Number of potholes based on road (some roads worse than others)
    const numPotholes = Math.floor(Math.random() * Math.random() * MAX_POTHOLES_PER_ROAD) + 1;

    for (let i = 0; i < numPotholes; i++) {
      const isActive = Math.random() < ACTIVE_PROBABILITY;
      const reportedAt = randomDate(oneYearAgo, now);
      const resolvedAt = isActive ? null : randomDate(reportedAt, now);

      // Schema: id, location (POINT), road_id, status, reported_at, resolved_at, source, external_id
      const pothole = {
        road_id: road.id,
        status: isActive ? 'reported' : 'resolved',
        reported_at: reportedAt.toISOString(),
        resolved_at: resolvedAt?.toISOString() || null,
        source: SOURCES[Math.floor(Math.random() * SOURCES.length)],
        external_id: `BMC-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      };

      potholesToInsert.push(pothole);

      // If resolved, create a repair record
      if (!isActive && road.contractor_id) {
        repairsToInsert.push({
          road_id: road.id,
          contractor_id: road.contractor_id,
          repair_type: REPAIR_TYPES[Math.floor(Math.random() * REPAIR_TYPES.length)],
          cost_rupees: randomCost(),
          completed_at: resolvedAt?.toISOString().split('T')[0],
        });
      }
    }
  }

  // Insert potholes in batches
  console.log(`Inserting ${potholesToInsert.length} potholes...`);
  const batchSize = 100;
  let insertedPotholes = 0;

  for (let i = 0; i < potholesToInsert.length; i += batchSize) {
    const batch = potholesToInsert.slice(i, i + batchSize);
    const { error } = await supabase.from('potholes').insert(batch);
    if (error) {
      console.error(`Pothole batch error:`, error.message);
    } else {
      insertedPotholes += batch.length;
    }
  }
  console.log(`✅ Inserted ${insertedPotholes} potholes`);

  // Insert repairs in batches
  console.log(`Inserting ${repairsToInsert.length} repairs...`);
  let insertedRepairs = 0;

  for (let i = 0; i < repairsToInsert.length; i += batchSize) {
    const batch = repairsToInsert.slice(i, i + batchSize);
    const { error } = await supabase.from('repairs').insert(batch);
    if (error) {
      console.error(`Repair batch error:`, error.message);
    } else {
      insertedRepairs += batch.length;
    }
  }
  console.log(`✅ Inserted ${insertedRepairs} repairs`);

  // Calculate stats
  const activePotholes = potholesToInsert.filter(p => p.status === 'reported').length;
  const resolvedPotholes = potholesToInsert.filter(p => p.status === 'resolved').length;
  const totalSpent = repairsToInsert.reduce((sum, r) => sum + r.cost_rupees, 0);

  console.log(`\n✅ Generation complete!`);
  console.log(`Summary:`);
  console.log(`- Total potholes: ${potholesToInsert.length}`);
  console.log(`- Active: ${activePotholes}`);
  console.log(`- Resolved: ${resolvedPotholes}`);
  console.log(`- Total repairs: ${repairsToInsert.length}`);
  console.log(`- Total spent: ₹${(totalSpent / 10000000).toFixed(2)} Cr`);
}

generatePotholes().catch(console.error);
