// BMC Roads Dashboard Scraper
// Run with: npx tsx scripts/scrape-bmc.ts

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
  roadLayer: 'https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer',
};

interface BMCRoadFeature {
  type: 'Feature';
  geometry: {
    type: 'MultiLineString';
    coordinates: number[][][];
  };
  properties: {
    _id: string;
    location?: {
      _id: string;
      locationName: string;
      wardName?: {
        wardName: string;
        zoneName: string;
        Zone: string;
      };
      zoneName: string;
      contractorName: string;
      length: number;
      status: string;
      roadType: string;
      pqcPercentProgress: number;
      endDate?: string;
    };
  };
}

async function fetchBMCRoads(): Promise<{ features: BMCRoadFeature[] }> {
  console.log('Fetching roads from BMC API...');
  const response = await fetch(BMC_API.roadLayer);
  if (!response.ok) {
    throw new Error(`BMC API error: ${response.status}`);
  }
  return response.json();
}

function convertMultiLineStringToLineString(coordinates: number[][][]): string | null {
  const firstLine = coordinates?.[0];
  if (!firstLine || firstLine.length < 2) return null;
  return `LINESTRING(${firstLine.map(c => `${c[0]} ${c[1]}`).join(', ')})`;
}

async function scrapeAndStore() {
  console.log('Starting BMC scrape...\n');

  const roadData = await fetchBMCRoads();
  console.log(`Fetched ${roadData.features.length} roads from BMC\n`);

  // Filter valid roads (has location and name)
  const validFeatures = roadData.features.filter(f =>
    f.properties.location?.locationName &&
    f.geometry?.coordinates?.length > 0
  );
  console.log(`${validFeatures.length} roads have valid data\n`);

  // Clear existing data
  console.log('Clearing existing data...');
  for (const table of ['potholes', 'repairs', 'roads', 'contractors'] as const) {
    const { error: delErr } = await supabase.from(table).delete().neq('id', 0);
    if (delErr) {
      console.error(`Failed to clear ${table}:`, delErr.message);
      process.exit(1);
    }
  }

  // Extract unique contractors
  const uniqueContractors = new Map<string, number>();
  for (const feature of validFeatures) {
    const name = feature.properties.location?.contractorName;
    if (name && !uniqueContractors.has(name)) {
      uniqueContractors.set(name, 0);
    }
  }

  // Insert contractors in batch
  console.log(`Inserting ${uniqueContractors.size} contractors...`);
  const contractorsToInsert = Array.from(uniqueContractors.keys()).map(name => ({
    name,
    total_roads_assigned: 0,
    total_complaints: 0,
  }));

  const { data: insertedContractors, error: contractorError } = await supabase
    .from('contractors')
    .insert(contractorsToInsert)
    .select();

  if (contractorError) {
    console.error('Error inserting contractors:', contractorError);
    return;
  }

  // Build contractor lookup
  const contractorMap = new Map<string, number>();
  for (const c of insertedContractors) {
    contractorMap.set(c.name, c.id);
  }
  console.log(`✅ Inserted ${insertedContractors.length} contractors`);

  // Prepare roads for batch insert
  console.log('Preparing roads for batch insert...');
  const roadsToInsert: Array<{
    name: string;
    geometry: string;
    ward: string | null;
    zone: string | null;
    road_type: string;
    length_km: number | null;
    contractor_id: number | null;
    last_repair_date: string | null;
  }> = [];

  for (const feature of validFeatures) {
    const loc = feature.properties.location!;
    const geometry = convertMultiLineStringToLineString(feature.geometry.coordinates);

    if (!geometry) continue;

    roadsToInsert.push({
      name: loc.locationName,
      geometry,
      ward: loc.wardName?.wardName || null,
      zone: loc.zoneName || null,
      road_type: loc.roadType || 'concrete',
      length_km: loc.length ? Math.round(loc.length) / 1000 : null,
      contractor_id: contractorMap.get(loc.contractorName) || null,
      last_repair_date: (() => {
        if (!loc.endDate) return null;
        const d = new Date(loc.endDate);
        return Number.isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
      })(),
    });
  }

  // Insert roads in batches of 100
  console.log(`Inserting ${roadsToInsert.length} roads in batches...`);
  const batchSize = 100;
  let inserted = 0;
  let errors = 0;

  for (let i = 0; i < roadsToInsert.length; i += batchSize) {
    const batch = roadsToInsert.slice(i, i + batchSize);
    const { error } = await supabase.from('roads').insert(batch);

    if (error) {
      console.error(`Batch ${Math.floor(i/batchSize) + 1} error:`, error.message);
      errors += batch.length;
    } else {
      inserted += batch.length;
    }

    // Progress update
    if ((i + batchSize) % 500 === 0 || i + batchSize >= roadsToInsert.length) {
      console.log(`  Progress: ${Math.min(i + batchSize, roadsToInsert.length)}/${roadsToInsert.length}`);
    }
  }

  console.log(`✅ Inserted ${inserted} roads`);
  if (errors > 0) console.log(`⚠️  ${errors} roads failed`);

  // Update contractor road counts
  console.log('Updating contractor stats...');
  for (const [name, id] of Array.from(contractorMap)) {
    const { count } = await supabase
      .from('roads')
      .select('*', { count: 'exact', head: true })
      .eq('contractor_id', id);

    await supabase
      .from('contractors')
      .update({ total_roads_assigned: count || 0 })
      .eq('id', id);
  }

  // Final summary
  const { count: totalRoads } = await supabase.from('roads').select('*', { count: 'exact', head: true });
  const { count: totalContractors } = await supabase.from('contractors').select('*', { count: 'exact', head: true });

  console.log(`\n✅ Scrape complete!`);
  console.log(`Summary:`);
  console.log(`- Roads: ${totalRoads}`);
  console.log(`- Contractors: ${totalContractors}`);
}

scrapeAndStore().catch((e) => {
  console.error(e);
  process.exit(1);
});
