# Mumbai Roads Monitor

Mumbai Roads Monitor is a Next.js dashboard for BMC road project data. Live site:
https://mumbairoadsmonitor.vercel.app

It shows:

- Mumbai road projects from the BMC public dashboard API
- disruption status derived from raw BMC status and the current IST date
- road geometry on a Leaflet map
- a "near me" control that finds disrupted roads within 3 km of the user's location
- contractor-level accountability metrics
- contractor cost checks from linked tender value and delivered kilometres when tender data exists
- ward report cards with factual counts at `/ward/[slug]`
- a monsoon deadline report at `/monsoon`
- road detail panels with completion photos and phase timelines where BMC provides them
- optional tender summaries when `public/data/tenders.json` exists

## Architecture

- Static data files live in `public/data`.
- `public/data/projects.json` contains normalized BMC project records.
- `public/data/roads.geojson` contains slim road geometries with project ids.
- `public/data/meta.json` contains scrape provenance, counts, and validation notes.
- `public/data/tenders.json` is produced separately by the tender PDF CLI and may be absent.
- The app is a Next.js static build. Client code loads JSON files directly from `/data/...`.
- The map uses Leaflet with CartoDB tiles.

The binding data contract is [src/lib/data/types.ts](src/lib/data/types.ts).

## Data Provenance

Project and road geometry data comes from BMC's public dashboard endpoints:

- projects: `https://roads.mcgm.gov.in:3000/api/publicdashboard`
- road layer: `https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`

The refresh pipeline joins projects to road geometry with a composite key based on normalized road name, ward, and start date. The current generated data has a 99.9% geometry match rate. Ambiguous joins are refused instead of guessed.

Deleted projects are kept in `projects.json` for provenance, but default views and aggregations exclude them. Disruption status is not stored in data files; it is derived at render time from `status`, `endDate`, and the current IST date.

Tender data is auxiliary. The dashboard renders without `public/data/tenders.json`.

## Data Notes

- `roadName` and `contractorRaw` are as sent by BMC, with surrounding whitespace trimmed.
- `workCode` comes from two BMC sources: a trailing code in the `contractorName` text, or the joined road-layer record. A blank work code means BMC's records for that project carried none because the project had no name-suffix code and no mapped geometry with a code; it does not indicate a problem with contractor attribution.
- Work codes are contract-level values, so blank codes must not be backfilled from other projects by the same contractor.

## Data Refresh

Daily refresh runs on a local machine via `launchd`, not on GitHub-hosted runners. BMC currently blocks GitHub-hosted runner access to the source API.

The daily job runs [scripts/refresh-and-deploy.sh](scripts/refresh-and-deploy.sh). It:

1. checks that `public/data` has no local uncommitted changes
2. pulls `origin/main`
3. runs `npx tsx scripts/refresh-data.ts`
4. commits changed `public/data` files
5. pushes to `main`
6. deploys production with `npx vercel --prod --yes`

Set `MRM_REPO` to point the script at a different checkout. If unset, it uses `$HOME/.local/share/mrm-autorefresh`.

`.github/workflows/refresh-data.yml` remains manual-dispatch only. It is not the daily refresh mechanism.

## Commands

```bash
npm run dev
npm run test:run
npm run build
npm run refresh-data

npx tsc --noEmit
npx vitest run
npx next build
npm run lint
```

Current expected test count: 138 passing tests.

Refresh BMC static data from the current checkout:

```bash
npm run refresh-data
```

Run the same refresh/deploy command used by the daily `launchd` job:

```bash
scripts/refresh-and-deploy.sh
```

Process a tender PDF:

```bash
npx tsx scripts/process-tender-pdf.ts data/tenders/example.pdf
npx tsx scripts/process-tender-pdf.ts --dry-run data/tenders/example.pdf
```

The tender CLI appends to `public/data/tenders.json` by default. It is idempotent by PDF SHA-256 hash.

## Environment Variables

Only tender processing needs an environment variable:

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

The dashboard and BMC data refresh do not require app runtime secrets.

## Development Notes

- Tests run with Vitest and `happy-dom`.
- `scripts/refresh-data.ts` includes the BMC TLS workaround needed for the source API's self-signed certificate.
- `scripts/refresh-and-deploy.sh` is the version-controlled copy of the daily local refresh/deploy command.
- `src/lib/data/derive.ts` owns disruption derivation.
- `src/lib/data/normalization.ts` owns contractor and ward canonicalization.
- `src/lib/data/validation.ts` rejects incomplete or low-quality refresh output before files are written.
- `src/components/Map/NearMeRoadsControl.tsx` owns the geolocation control; `src/components/Map/distance.ts` owns distance calculations.
- `src/components/report/ReportPrimitives.tsx` owns shared report-page stats and date formatting.
