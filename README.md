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
- open BMC Roads tenders scraped from mahatenders.gov.in
- ward road reports at /ward/[slug]
- a monsoon deadline report at `/monsoon`
- every road BMC has deleted since tracking began, as it stood before deletion, at `/deleted`
- road detail panels with BMC progress photos and phase timelines where BMC provides them

How every number is defined: [docs/methodology.md](docs/methodology.md) (also at `/methodology`).
What BMC's own data does not tell the public: [docs/bmc-data-gaps.md](docs/bmc-data-gaps.md)
(also at `/bmc-data-gaps`).

## Architecture

- Static data files live in `public/data`:
  - `projects.json`: normalized BMC project records
  - `roads.geojson`: slim road geometries with project ids, one feature per distinct geometry
  - `meta.json`: scrape provenance, counts, and validation notes
  - `tenders-active.json`: open BMC Roads tenders; may be missing without breaking the build
  - `ledger.json`: daily history since 4 July 2026 — permanent road ids, every status and date
    change, and each deleted road's last record
- Every page is prerendered at build time, and every daily data commit triggers a rebuild. The
  dashboard's HTML already contains the stats, filters, and contractor dossiers. Projects and
  meta ship inside the page, so the browser does not fetch them separately.
- Road geometry is the one client-side fetch. Its URL carries a content hash
  (`/data/roads.geojson?v=…`), it is preloaded from the document head, and a failed load retries
  without affecting the lists or statistics.
- After hydration the client re-derives statuses against the viewer's IST date, so views
  between IST midnight and the next deploy stay correct.
- The map uses Leaflet. Road polylines are built once and restyled in place when filters,
  selection, theme, or date change.
- Basemap: CARTO dark/light raster tiles when `NEXT_PUBLIC_CARTO_BASEMAP_KEY` is set; otherwise
  OpenStreetMap tiles, desaturated to match the theme.

The binding data contract is [src/lib/data/types.ts](src/lib/data/types.ts).

## Data Provenance

Project and road geometry data comes from BMC's public dashboard endpoints:

- projects: `https://roads.mcgm.gov.in:3000/api/publicdashboard`
- road layer: `https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`

The refresh pipeline joins projects to road geometry with a composite key based on normalized
road name, ward, and start date. The match rate is recorded in meta.json on every refresh and
displayed on the dashboard. Ambiguous joins are refused instead of guessed. BMC repeats
identical geometry for the same project (about 450 features); the pipeline keeps one copy and
records the dropped count in `meta.json`.

BMC updates its data irregularly. `meta.roadLayerLastEditedAt` records the newest edit BMC itself
made to the road layer (shapes, phase timelines, PQC progress); the dashboard shows it next to our
refresh time. BMC's project list (statuses) carries no edit timestamps.

Deleted projects are kept in `projects.json` for provenance, but every view and aggregation
excludes them. Disruption status is not stored in data files; it is derived at render time from
`status`, `endDate`, and the current IST date.

Open-tender data is auxiliary: a missing or malformed `tenders-active.json` shows the Tenders tab
as unavailable rather than failing the build.

BMC rewrites start dates, renames roads, and deletes records without a change log. The refresh
merges each snapshot into `ledger.json`, which gives every road a permanent id (so `?road=` links
survive BMC edits) and keeps the record of every deleted road. `scripts/backfill-ledger.ts`
rebuilds it from the git history of `projects.json`.

## Data Notes

- `roadName` and `contractorRaw` are as sent by BMC, with surrounding whitespace trimmed.
- `workCode` comes from two BMC sources: a trailing code in the `contractorName` text, or the joined road-layer record. A blank work code means BMC's records for that project carried none because the project had no name-suffix code and no mapped geometry with a code; it does not indicate a problem with contractor attribution.
- Work codes are contract-level values, so blank codes must not be backfilled from other projects by the same contractor.

## Data Refresh

The daily refresh is cloud-only:

1. Vercel Cron calls `/api/cron/refresh` between 08:07 and 09:07 IST (the Hobby plan runs crons
   within the scheduled hour), which dispatches
   `.github/workflows/refresh-data.yml`. The workflow's own GitHub schedule is a fallback that
   skips days already refreshed; it can also be dispatched manually.
2. The workflow requests a validated snapshot from `/api/cloud-refresh/bmc`.
3. That Vercel Function is pinned to the `bom1` Mumbai region, so BMC access does not depend on a maintainer IP or computer.
4. GitHub Actions refreshes active tenders, commits the five generated data files, and pushes `main`.
5. Vercel's Git integration deploys the committed snapshot; no deploy CLI or local checkout is involved.

`.github/workflows/freshness-monitor.yml` checks both production timestamps every six hours and
fails if either is older than 36 hours. `.github/workflows/ci.yml` runs lint, typecheck, and tests
on pushes to `main` and on pull requests.

## Commands

```bash
npm run dev
npm run test:run
npm run build
npm run lint
npx tsc --noEmit
```

Current expected test count: 272 passing tests.

Refresh BMC static data from the current checkout (development fallback; production refreshes in
the cloud):

```bash
npm run refresh-data
```

## Environment Variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CARTO_BASEMAP_KEY` | Vercel (build time) | Free CARTO basemap key from carto.com/basemaps/apikey. Without it the map uses OpenStreetMap tiles. |
| `CLOUD_REFRESH_TOKEN` | Vercel and GitHub Actions | Shared secret that authorizes the Mumbai-region refresh function. Local direct refreshes do not need it. |
| `CRON_SECRET` | Vercel | Vercel sends it with cron calls; `/api/cron/refresh` rejects requests without it. |
| `GITHUB_DISPATCH_TOKEN` | Vercel | Fine-grained token, this repository only, Actions read/write; lets the cron start the refresh workflow. |

## Development Notes

- Tests run with Vitest and `happy-dom`.
- `src/app/page.tsx` loads the snapshot at build time; `src/components/Dashboard.tsx` is the client dashboard.
- `src/lib/data/refresh-server.ts` owns bounded/retried BMC and cloud-proxy fetching.
- `scripts/refresh-data.ts` writes either a direct local snapshot or the validated cloud-proxy snapshot.
- `src/lib/data/derive.ts` owns disruption derivation.
- `src/lib/data/normalization.ts` owns contractor and ward canonicalization.
- `src/lib/data/validation.ts` rejects incomplete or low-quality refresh output before files are written.
- `src/components/Map/NearMeRoadsControl.tsx` owns the geolocation control; `src/components/Map/distance.ts` owns distance calculations.
- `src/components/report/ReportPrimitives.tsx` owns shared report-page stats and date formatting.
- `archive/tender-pdf-pipeline/` holds the unshipped tender-PDF summarizer, excluded from the build; its README explains how to restore it.
