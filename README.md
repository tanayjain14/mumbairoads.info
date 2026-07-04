# Mumbai Roads Monitor

Mumbai Roads Monitor is a Next.js dashboard for BMC road project data. It shows:

- Mumbai road projects from the BMC public dashboard API
- contractor-level accountability metrics
- disruption status derived in the browser from raw BMC status and the current IST date
- road geometry on a Leaflet map
- optional tender summaries when `public/data/tenders.json` exists

## Architecture

- Static data files live in `public/data`.
- `public/data/projects.json` contains normalized BMC project records.
- `public/data/roads.geojson` contains slim road geometries with project ids.
- `public/data/meta.json` contains scrape provenance, counts, and validation notes.
- `public/data/tenders.json` is produced separately by the tender PDF CLI and may be absent.
- A daily GitHub Action runs `scripts/refresh-data.ts`, fetches BMC data, validates it, commits changed static files, and lets Vercel rebuild.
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

## Commands

```bash
npm run dev
npm run test:run
npm run build
npm run refresh-data

npx tsc --noEmit
npx vitest run
npx next build
```

Refresh BMC static data:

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

Only tender processing needs an environment variable:

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

The dashboard and BMC data refresh do not require app runtime secrets.

## Development Notes

- Tests run with Vitest and `happy-dom`.
- `scripts/refresh-data.ts` includes the BMC TLS workaround needed for the source API's self-signed certificate.
- `src/lib/data/derive.ts` owns disruption derivation.
- `src/lib/data/normalization.ts` owns contractor and ward canonicalization.
- `src/lib/data/validation.ts` rejects incomplete or low-quality refresh output before files are written.
