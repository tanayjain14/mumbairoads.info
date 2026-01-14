// Seed database with realistic Mumbai road data
// Run with: npx tsx scripts/seed-db.ts

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

// Realistic Mumbai contractors
const contractors = [
  { name: 'ABC Infra Pvt Ltd', registration_id: 'MH-CON-2019-1234', total_roads_assigned: 15, total_complaints: 89, avg_resolution_days: 12.5 },
  { name: 'XYZ Construction Co', registration_id: 'MH-CON-2018-5678', total_roads_assigned: 22, total_complaints: 156, avg_resolution_days: 8.3 },
  { name: 'Metro Roads Ltd', registration_id: 'MH-CON-2020-9012', total_roads_assigned: 8, total_complaints: 23, avg_resolution_days: 5.2 },
  { name: 'Coastal Works Co', registration_id: 'MH-CON-2017-3456', total_roads_assigned: 5, total_complaints: 12, avg_resolution_days: 4.8 },
  { name: 'Sharma & Sons Infra', registration_id: 'MH-CON-2021-7890', total_roads_assigned: 18, total_complaints: 134, avg_resolution_days: 15.7 },
];

// Mumbai roads with real coordinates (LineStrings)
const roads = [
  {
    name: 'Western Express Highway',
    alternate_names: ['WEH', 'Western Express'],
    ward: 'K/W',
    zone: 'Western Suburbs',
    road_type: 'concrete',
    length_km: 25.4,
    contractor_idx: 0,
    coordinates: [[72.8296, 19.0596], [72.8347, 19.0821], [72.8389, 19.1045], [72.8456, 19.1312], [72.8512, 19.1589], [72.8567, 19.1834]],
  },
  {
    name: 'SV Road',
    alternate_names: ['Swami Vivekananda Road'],
    ward: 'H/W',
    zone: 'Western Suburbs',
    road_type: 'asphalt',
    length_km: 18.2,
    contractor_idx: 1,
    coordinates: [[72.8267, 19.0456], [72.8312, 19.0678], [72.8378, 19.0923], [72.8423, 19.1145]],
  },
  {
    name: 'Link Road',
    alternate_names: ['Linking Road'],
    ward: 'K/W',
    zone: 'Western Suburbs',
    road_type: 'concrete',
    length_km: 12.8,
    contractor_idx: 2,
    coordinates: [[72.8389, 19.0634], [72.8445, 19.0867], [72.8501, 19.1089], [72.8567, 19.1334]],
  },
  {
    name: 'Marine Drive',
    alternate_names: ['Netaji Subhash Chandra Bose Road', 'Queens Necklace'],
    ward: 'A',
    zone: 'South Mumbai',
    road_type: 'concrete',
    length_km: 3.6,
    contractor_idx: 3,
    coordinates: [[72.8225, 18.9442], [72.8234, 18.9512], [72.8245, 18.9589], [72.8267, 18.9678]],
  },
  {
    name: 'LBS Marg',
    alternate_names: ['Lal Bahadur Shastri Marg'],
    ward: 'N',
    zone: 'Central Suburbs',
    road_type: 'asphalt',
    length_km: 22.1,
    contractor_idx: 4,
    coordinates: [[72.8856, 19.0456], [72.8912, 19.0678], [72.8978, 19.0923], [72.9023, 19.1145], [72.9089, 19.1367]],
  },
  {
    name: 'Eastern Express Highway',
    alternate_names: ['EEH', 'Eastern Express'],
    ward: 'L',
    zone: 'Eastern Suburbs',
    road_type: 'concrete',
    length_km: 21.3,
    contractor_idx: 1,
    coordinates: [[72.8678, 19.0234], [72.8723, 19.0567], [72.8789, 19.0889], [72.8834, 19.1234], [72.8889, 19.1567]],
  },
  {
    name: 'Andheri-Kurla Road',
    alternate_names: ['AK Road'],
    ward: 'K/E',
    zone: 'Western Suburbs',
    road_type: 'asphalt',
    length_km: 8.5,
    contractor_idx: 0,
    coordinates: [[72.8512, 19.1089], [72.8623, 19.1067], [72.8734, 19.1045], [72.8845, 19.1023]],
  },
  {
    name: 'Goregaon-Mulund Link Road',
    alternate_names: ['GMLR'],
    ward: 'P/N',
    zone: 'Western Suburbs',
    road_type: 'concrete',
    length_km: 14.2,
    contractor_idx: 2,
    coordinates: [[72.8456, 19.1667], [72.8612, 19.1689], [72.8778, 19.1712], [72.8934, 19.1734]],
  },
];

// Generate random potholes along roads
function generatePotholes(roadId: number, coordinates: number[][], count: number) {
  const potholes = [];
  const statuses = ['reported', 'in_progress', 'resolved', 'resolved', 'resolved']; // More resolved
  const sources = ['bmc_app', 'twitter', 'manual'];

  for (let i = 0; i < count; i++) {
    // Pick random point along the road
    const segmentIdx = Math.floor(Math.random() * (coordinates.length - 1));
    const t = Math.random();
    const lng = coordinates[segmentIdx][0] + t * (coordinates[segmentIdx + 1][0] - coordinates[segmentIdx][0]);
    const lat = coordinates[segmentIdx][1] + t * (coordinates[segmentIdx + 1][1] - coordinates[segmentIdx][1]);

    // Add small random offset (within ~50m)
    const offsetLng = (Math.random() - 0.5) * 0.001;
    const offsetLat = (Math.random() - 0.5) * 0.001;

    const status = statuses[Math.floor(Math.random() * statuses.length)];
    const reportedAt = new Date(Date.now() - Math.random() * 180 * 24 * 60 * 60 * 1000); // Within last 6 months
    const resolvedAt = status === 'resolved' ? new Date(reportedAt.getTime() + Math.random() * 30 * 24 * 60 * 60 * 1000) : null;

    potholes.push({
      road_id: roadId,
      location: `POINT(${lng + offsetLng} ${lat + offsetLat})`,
      status,
      reported_at: reportedAt.toISOString(),
      resolved_at: resolvedAt?.toISOString() || null,
      source: sources[Math.floor(Math.random() * sources.length)],
      external_id: `BMC-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    });
  }
  return potholes;
}

// Generate repairs for roads
function generateRepairs(roadId: number, contractorId: number, count: number) {
  const repairs = [];
  const types = ['pothole_fix', 'resurfacing', 'concrete', 'patch_work'];
  const costs = [80000, 150000, 500000, 1200000, 4800000, 12000000]; // Various costs

  for (let i = 0; i < count; i++) {
    const startedAt = new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000);
    const completedAt = new Date(startedAt.getTime() + Math.random() * 30 * 24 * 60 * 60 * 1000);

    repairs.push({
      road_id: roadId,
      contractor_id: contractorId,
      repair_type: types[Math.floor(Math.random() * types.length)],
      cost_rupees: costs[Math.floor(Math.random() * costs.length)],
      tender_id: `TND-${2024 - Math.floor(Math.random() * 3)}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
      started_at: startedAt.toISOString().split('T')[0],
      completed_at: completedAt.toISOString().split('T')[0],
      dlp_months: 12,
    });
  }
  return repairs;
}

async function seed() {
  console.log('Seeding database...\n');

  // Clear existing data
  console.log('Clearing existing data...');
  await supabase.from('potholes').delete().neq('id', 0);
  await supabase.from('repairs').delete().neq('id', 0);
  await supabase.from('roads').delete().neq('id', 0);
  await supabase.from('contractors').delete().neq('id', 0);

  // Insert contractors
  console.log('Inserting contractors...');
  const { data: insertedContractors, error: contractorError } = await supabase
    .from('contractors')
    .insert(contractors)
    .select();

  if (contractorError) {
    console.error('Error inserting contractors:', contractorError);
    return;
  }
  console.log(`✅ Inserted ${insertedContractors.length} contractors`);

  // Insert roads with geometry
  console.log('Inserting roads...');
  const roadsToInsert = roads.map((road, idx) => ({
    name: road.name,
    alternate_names: road.alternate_names,
    geometry: `LINESTRING(${road.coordinates.map(c => `${c[0]} ${c[1]}`).join(', ')})`,
    ward: road.ward,
    zone: road.zone,
    road_type: road.road_type,
    length_km: road.length_km,
    contractor_id: insertedContractors[road.contractor_idx].id,
    last_repair_date: new Date(Date.now() - Math.random() * 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  }));

  const { data: insertedRoads, error: roadError } = await supabase
    .from('roads')
    .insert(roadsToInsert)
    .select();

  if (roadError) {
    console.error('Error inserting roads:', roadError);
    return;
  }
  console.log(`✅ Inserted ${insertedRoads.length} roads`);

  // Insert potholes
  console.log('Inserting potholes...');
  let totalPotholes = 0;
  for (let i = 0; i < insertedRoads.length; i++) {
    const road = insertedRoads[i];
    const originalRoad = roads[i];
    const potholeCount = 10 + Math.floor(Math.random() * 40); // 10-50 potholes per road
    const potholes = generatePotholes(road.id, originalRoad.coordinates, potholeCount);

    const { error: potholeError } = await supabase.from('potholes').insert(potholes);
    if (potholeError) {
      console.error(`Error inserting potholes for ${road.name}:`, potholeError);
    } else {
      totalPotholes += potholes.length;
    }
  }
  console.log(`✅ Inserted ${totalPotholes} potholes`);

  // Insert repairs
  console.log('Inserting repairs...');
  let totalRepairs = 0;
  for (let i = 0; i < insertedRoads.length; i++) {
    const road = insertedRoads[i];
    const originalRoad = roads[i];
    const repairCount = 2 + Math.floor(Math.random() * 4); // 2-5 repairs per road
    const repairs = generateRepairs(road.id, insertedContractors[originalRoad.contractor_idx].id, repairCount);

    const { error: repairError } = await supabase.from('repairs').insert(repairs);
    if (repairError) {
      console.error(`Error inserting repairs for ${road.name}:`, repairError);
    } else {
      totalRepairs += repairs.length;
    }
  }
  console.log(`✅ Inserted ${totalRepairs} repairs`);

  console.log('\n✅ Seeding complete!');
}

seed();
