// Quick database connection test
// Run with: npx tsx scripts/test-db.ts

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

async function testConnection() {
  console.log('Testing Supabase connection...\n');

  // Test 1: Check if tables exist
  const tables = ['contractors', 'roads', 'potholes', 'repairs'];

  for (const table of tables) {
    const { data, error } = await supabase.from(table).select('*').limit(1);
    if (error) {
      console.log(`❌ ${table}: ${error.message}`);
    } else {
      console.log(`✅ ${table}: exists`);
    }
  }

  // Test 2: Check PostGIS
  const { data: postgis, error: postgisError } = await supabase.rpc('postgis_version');
  if (postgisError) {
    console.log(`\n❌ PostGIS: ${postgisError.message}`);
  } else {
    console.log(`\n✅ PostGIS: ${postgis}`);
  }

  console.log('\nDone!');
}

testConnection();
