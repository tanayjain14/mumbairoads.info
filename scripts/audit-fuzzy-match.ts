/**
 * Fuzzy Match Quality Audit
 *
 * Fetches GeoJSON from the local dev server and reports on match quality
 * between road projects and road geometry.
 *
 * Usage: npx tsx scripts/audit-fuzzy-match.ts
 * Requires: npm run dev running on localhost:3000
 */

const API_URL = 'http://localhost:3000/api/projects/geojson';

interface GeoJSONFeature {
  type: string;
  properties: {
    name?: string;
    has_project?: boolean;
    match_confidence?: number;
    disruption_status?: string;
    contractor_name?: string;
    road_project_id?: number;
    unmatched?: boolean;
    ward?: string;
  };
}

interface GeoJSONCollection {
  type: string;
  features: GeoJSONFeature[];
}

async function main() {
  console.log('Fuzzy Match Quality Audit');
  console.log('========================\n');

  let data: GeoJSONCollection;
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    data = await res.json();
  } catch (err) {
    console.error(`Failed to fetch from ${API_URL}`);
    console.error('Make sure the dev server is running: npm run dev\n');
    console.error(err);
    process.exit(1);
  }

  const total = data.features.length;
  const withProject = data.features.filter(f => f.properties.has_project);
  const matched = data.features.filter(f => f.properties.match_confidence && f.properties.match_confidence > 0);
  const exactMatches = data.features.filter(f => f.properties.match_confidence === 1);
  const fuzzyMatches = matched.filter(f => f.properties.match_confidence! > 0 && f.properties.match_confidence! < 1);
  const unmatched = data.features.filter(f => f.properties.unmatched);

  const matchRate = total > 0 ? ((matched.length / total) * 100) : 0;
  const projectMatchRate = withProject.length > 0 ? ((matched.length / withProject.length) * 100) : 0;

  console.log('Summary');
  console.log('-------');
  console.log(`Total GeoJSON features:   ${total}`);
  console.log(`Features with project:    ${withProject.length}`);
  console.log(`Matched (confidence > 0): ${matched.length}`);
  console.log(`  - Exact matches:        ${exactMatches.length}`);
  console.log(`  - Fuzzy matches:        ${fuzzyMatches.length}`);
  console.log(`Unmatched projects:       ${unmatched.length}`);
  console.log(`\nMatch rate (all):         ${matchRate.toFixed(1)}%`);
  console.log(`Match rate (projects):    ${projectMatchRate.toFixed(1)}%\n`);

  // Confidence distribution
  const buckets = { '0.9-1.0': 0, '0.7-0.9': 0, '0.5-0.7': 0, '<0.5': 0 };
  for (const f of fuzzyMatches) {
    const c = f.properties.match_confidence!;
    if (c >= 0.9) buckets['0.9-1.0']++;
    else if (c >= 0.7) buckets['0.7-0.9']++;
    else if (c >= 0.5) buckets['0.5-0.7']++;
    else buckets['<0.5']++;
  }

  console.log('Fuzzy Match Confidence Distribution');
  console.log('-----------------------------------');
  for (const [range, count] of Object.entries(buckets)) {
    console.log(`  ${range}: ${count}`);
  }

  // Top 20 unmatched projects
  if (unmatched.length > 0) {
    console.log(`\nTop ${Math.min(20, unmatched.length)} Unmatched Projects`);
    console.log('----------------------------');
    for (const f of unmatched.slice(0, 20)) {
      const p = f.properties;
      console.log(`  - ${p.name || 'Unknown'} (${p.ward || '?'}) [${p.disruption_status || '?'}] — ${p.contractor_name || 'no contractor'}`);
    }
    if (unmatched.length > 20) {
      console.log(`  ... and ${unmatched.length - 20} more`);
    }
  }

  // Warning
  if (matchRate < 70) {
    console.log('\n*** WARNING: Match rate is below 70% ***');
    console.log('Consider tuning the fuzzy match threshold in src/app/api/projects/geojson/route.ts');
    console.log('Current threshold: 0.5 (Jaccard similarity)');
  }

  console.log('\nDone.');
}

main();
