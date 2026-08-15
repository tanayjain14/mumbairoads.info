# Mumbai Roads Monitor

Mumbai Roads Monitor is a Next.js dashboard for BMC road project data. Live site:
https://mumbairoadsmonitor.vercel.app

It shows:

- Mumbai road projects from the BMC public dashboard API
- disruption status derived from raw BMC status and the current IST date
- road geometry on a Leaflet map
- a "near me" control that finds active or overdue road works within 3 km of the user's location
- contractor-level accountability metrics
- contractor dossiers with delivered kilometres and currently-overdue shares
- ward road reports at /ward/[slug]
- a monsoon deadline report at `/monsoon`
- road detail panels with completion photos and phase timelines where BMC provides them
- optional tender summaries when `public/data/tenders.json` exists

## Architecture

- Static data files live in `public/data`.
- `public/data/projects.json` contains normalized BMC project records.
- `public/data/roads.geojson` contains slim road geometries with project ids.
- `public/data/meta.json` contains scrape provenance, counts, and validation notes.
- `public/data/tenders.json` is produced separately by the tender PDF CLI and may be absent.
- The app is a Next.js static build. Client code loads project and geometry JSON concurrently from `/data/...`.
- The map uses Leaflet with CartoDB tiles.

The binding data contract is [src/lib/data/types.ts](src/lib/data/types.ts).

## Data Provenance

Project and road geometry data comes from BMC's public dashboard endpoints:

- projects: `https://roads.mcgm.gov.in:3000/api/publicdashboard`
- road layer: `https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`

The refresh pipeline joins projects to road geometry with a composite key based on normalized road name, ward, and start date. The match rate is recorded in meta.json on every refresh and displayed on the dashboard. Ambiguous joins are refused instead of guessed.

Deleted projects are kept in `projects.json` for provenance, but default views and aggregations exclude them. Disruption status is not stored in data files; it is derived at render time from `status`, `endDate`, and the current IST date.

Tender data is auxiliary. The dashboard renders without `public/data/tenders.json`.

## Data Notes

- `roadName` and `contractorRaw` are as sent by BMC, with surrounding whitespace trimmed.
- `workCode` comes from two BMC sources: a trailing code in the `contractorName` text, or the joined road-layer record. A blank work code means BMC's records for that project carried none because the project had no name-suffix code and no mapped geometry with a code; it does not indicate a problem with contractor attribution.
- Work codes are contract-level values, so blank codes must not be backfilled from other projects by the same contractor.

## Data Refresh

The daily refresh is cloud-only:

1. `.github/workflows/refresh-data.yml` runs at 08:07 IST and can also be dispatched manually.
2. The workflow requests a validated snapshot from `/api/cloud-refresh/bmc`.
3. That Vercel Function is pinned to the `bom1` Mumbai region, so BMC access does not depend on a maintainer IP or computer.
4. GitHub Actions refreshes active tenders, commits the four generated data files, and pushes `main`.
5. Vercel's Git integration deploys the committed snapshot; no deploy CLI or local checkout is involved.

`.github/workflows/freshness-monitor.yml` checks both production timestamps every six hours and fails if either is older than 36 hours. The Vercel project and GitHub Actions repository must contain the same `CLOUD_REFRESH_TOKEN` secret.

## Commands

```bash
npm run dev
npm run test:run
npm run build
npm run refresh-data

npx tsc --noEmit
npx vitest run
npm run lint
```

Current expected test count: 247 passing tests.

Refresh BMC static data from the current checkout:

```bash
npm run refresh-data
```

Process a tender PDF:

```bash
npx tsx scripts/process-tender-pdf.ts data/tenders/example.pdf
npx tsx scripts/process-tender-pdf.ts --dry-run data/tenders/example.pdf
```

The tender CLI appends to `public/data/tenders.json` by default. It is idempotent by PDF SHA-256 hash.

## Environment Variables

Tender PDF processing uses:

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

The production cloud refresh uses one shared secret named `CLOUD_REFRESH_TOKEN` in Vercel and GitHub Actions. Local direct BMC refreshes do not require it.

## Development Notes

- Tests run with Vitest and `happy-dom`.
- `src/lib/data/refresh-server.ts` owns bounded/retried BMC and cloud-proxy fetching.
- `scripts/refresh-data.ts` writes either a direct local snapshot or the validated cloud-proxy snapshot.
- `src/lib/data/derive.ts` owns disruption derivation.
- `src/lib/data/normalization.ts` owns contractor and ward canonicalization.
- `src/lib/data/validation.ts` rejects incomplete or low-quality refresh output before files are written.
- `src/components/Map/NearMeRoadsControl.tsx` owns the geolocation control; `src/components/Map/distance.ts` owns distance calculations.
- `src/components/report/ReportPrimitives.tsx` owns shared report-page stats and date formatting.
