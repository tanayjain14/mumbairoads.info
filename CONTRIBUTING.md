# Contributing and development

This is the technical guide to Mumbai Roads Monitor: how to run it, how it is built, and how
the daily data refresh works. For what the project is and what its numbers mean, start with the
[README](README.md) and the [methodology](docs/methodology.md).

## How to contribute

- **Data problems** (a road that looks wrong, a number that does not add up): open an issue with
  the road's `?road=` link from the site and what you expected. Most surprises trace back to
  BMC's own records, which the site shows as published; [docs/bmc-data-gaps.md](docs/bmc-data-gaps.md)
  lists the known ones.
- **Code changes**: fork the repository, make the change on a branch, and open a pull request
  against `main`. `main` is protected: every change goes through a pull request and needs an
  approving review from the code owner (see [.github/CODEOWNERS](.github/CODEOWNERS)). Pushing
  new commits dismisses earlier approvals.
- **Counting rules**: read [decisions.md](decisions.md) first. Each entry is a deliberate choice
  with its reasoning and data. A pull request that changes a rule must engage that reasoning
  with data. It must also update [docs/methodology.md](docs/methodology.md), the public
  methodology served at `/methodology`, and add or revise the decision entry.
- Do not commit generated data under `public/data/` by hand. The daily refresh job owns those files.

Before opening a pull request, run the same checks CI runs:

```bash
npm run lint
npx tsc --noEmit
npm run test:run
npm run build
```

The repository also has a [prek](https://github.com/j178/prek) / pre-commit configuration
(`.pre-commit-config.yaml`) that runs these checks plus actionlint and zizmor on workflows.

## Setup

Requirements: Node.js 24 (see `engines` in `package.json`).

```bash
npm ci
npm run dev        # http://localhost:3000
```

The app reads the committed snapshot in `public/data`, so it runs without any credentials or
network access to BMC. Without `NEXT_PUBLIC_CARTO_BASEMAP_KEY` the map uses OpenStreetMap tiles.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run test:run` | Run the Vitest suite once (`npm test` watches) |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Typecheck |
| `npm run build` | Production build |
| `npm run screenshot` | Playwright screenshots of the dashboard |
| `npm run refresh-data` | Refresh BMC data from this machine (development fallback, see below) |
| `npm run refresh-tenders` | Refresh open tenders from mahatenders.gov.in |

## Tech stack

- Next.js App Router, React, TypeScript, and Tailwind CSS 4. Theme tokens are in
  `src/app/globals.css`; there is no Tailwind config.
- Leaflet with react-leaflet. CARTO raster tiles when `NEXT_PUBLIC_CARTO_BASEMAP_KEY` is set;
  otherwise OpenStreetMap tiles, desaturated to match the theme.
- Vitest with `happy-dom` and Testing Library.
- Hosted on Vercel; no database.

## Architecture

Static data files live in `public/data`:

- `projects.json`: normalized BMC project records
- `roads.geojson`: road geometry with project ids, one feature per distinct geometry
- `meta.json`: scrape provenance, counts, join quality, and validation notes
- `tenders-active.json`: open BMC Roads tenders; may be missing without breaking the build
- `ledger.json`: daily history since 4 July 2026, with permanent road ids, every status and date
  change, and each deleted road's last record. Each entry is on its own line.

The binding data contract is [src/lib/data/types.ts](src/lib/data/types.ts).

- Every page is prerendered at build time, and every daily data commit triggers a rebuild. The
  dashboard's HTML already contains the stats, filters, and contractor dossiers; projects and
  meta ship inside the page.
- Road geometry is the one client-side fetch. Its URL carries a content hash
  (`/data/roads.geojson?v=…`), it is preloaded from the document head, and a failed load retries
  without affecting the lists or statistics.
- Disruption status is never stored. It is derived at render time from BMC's `status`,
  `endDate`, and the current IST date. After hydration the client re-derives against the
  viewer's IST date, so views between IST midnight and the next deploy stay correct.
- `Deleted` projects stay in `projects.json` for provenance; every view and aggregation must
  exclude them before deriving status.
- Search is a navigator, not a filter: picking a result selects a road, opens a contractor
  dossier, or pans to a geocoded place. Free text never filters the map or lists. Places are
  geocoded with the public Photon instance (OpenStreetMap data); Google geocoding is not used
  because its terms prohibit showing results on a non-Google map.
- Map polylines are built once and restyled in place when filters, selection, theme, or date
  change.

### Where things live

- `src/app/page.tsx`: static server entry; loads the snapshot and preloads road geometry
- `src/components/Dashboard.tsx`: client dashboard: filters, road selection (`?road=`), dossiers
- `src/components/Map/`: Leaflet map, geometry fetching, basemap, Near me control, distances
- `src/lib/data/pipeline.ts`: builds normalized snapshots and joins geometry to projects
- `src/lib/data/normalization.ts`: contractor, ward, status, date, and id normalization
- `src/lib/data/derive.ts`: render-time disruption status
- `src/lib/data/aggregate.ts`: stats and contractor dossiers
- `src/lib/data/ledger.ts`: snapshot-to-ledger merge, permanent ids, deleted-road records
- `src/lib/data/validation.ts`: rejects incomplete or low-quality refresh output before files are written
- `src/lib/data/refresh-server.ts`: bounded, retried BMC and cloud-proxy fetching
- `src/lib/search/`: typeahead matching and the Photon geocoding client
- `src/app/methodology`, `src/app/bmc-data-gaps`: render `docs/*.md` at build time; edit the
  markdown, not the pages
- `scripts/refresh-data.ts`, `scripts/refresh-tenders.ts`: refresh entry points
- `scripts/backfill-ledger.ts`: rebuilds the ledger from the git history of `projects.json`
- `archive/tender-pdf-pipeline/`: the unshipped tender-PDF summarizer, excluded from the build;
  its README explains how to restore it

## Data sources

- Projects: `https://roads.mcgm.gov.in:3000/api/publicdashboard`
- Road layer: `https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`
- Tenders: the MCGM Roads & Traffic listing on `mahatenders.gov.in`. Only public listing pages
  are read, about ten requests a day, with an honest user agent (decisions.md D-23).

Projects are joined to road geometry on normalized road name, ward, and start date, with a
unique-only fallback on name and ward. Ambiguous joins are refused rather than guessed, and
identical repeated geometry is dropped. Match counts are recorded in `meta.json` on every
refresh. `meta.roadLayerLastEditedAt` records the newest edit BMC itself made to the road layer.

Field notes:

- `roadName` and `contractorRaw` are as sent by BMC, with surrounding whitespace trimmed.
- `workCode` comes from a trailing code in BMC's `contractorName` text or from the joined
  road-layer record. A blank work code means BMC's records carried none; it does not indicate a
  problem with contractor attribution. Work codes are contract-level values, so blank codes
  must not be backfilled from other projects by the same contractor.
- Project ids from the pipeline are only join keys. The ids users see come from the ledger, so
  never derive a public id from BMC fields elsewhere.

## Daily refresh

The production refresh runs in the cloud only:

1. Vercel Cron calls `/api/cron/refresh` at 02:37 UTC (08:07 IST; the Hobby plan runs crons
   within the scheduled hour). The route checks `CRON_SECRET` and dispatches
   `.github/workflows/refresh-data.yml`. The workflow's own GitHub schedule is a fallback that
   retries only the feeds missing today's IST snapshot. Dispatch manually on `main` to run both.
2. The workflow requests validated road and tender snapshots from `/api/cloud-refresh/bmc` and
   `/api/cloud-refresh/tenders`. Both Vercel Functions run in Mumbai (`bom1`). GitHub runners
   have had trouble reaching both sources directly.
3. The workflow merges road changes into the ledger, commits the files for each successful
   feed and pushes `main` with the workflow's `GITHUB_TOKEN`. A failed feed keeps its previous
   snapshot and still fails the run. The ruleset on `main` lets the GitHub Actions app bypass
   the pull-request requirement for this push only;
   force pushes and deletion stay blocked for everyone.
4. Vercel's Git integration deploys the new commit.

The repository disables npm install scripts by default. Only the two fetch steps receive the
refresh token, which is visible to dependencies those commands run.
Git reads the push token through the GitHub CLI without saving it in the remote URL. Only the
failure-reporting jobs have permission to write issues (decisions.md D-24).

`.github/workflows/freshness-monitor.yml` checks both production timestamps every six hours and
fails if either is older than 36 hours. `.github/workflows/ci.yml` runs lint, typecheck, and
tests on pushes to `main` and on pull requests.

`npm run refresh-data` refreshes from the current machine. It is a development fallback, never the
scheduler, and BMC may refuse requests from outside India.

## Environment variables

None are needed for local development. Copy `.env.example` to `.env.local` if you want a CARTO
basemap locally. Never commit `.env` files.

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CARTO_BASEMAP_KEY` | Vercel (build time) | Free CARTO basemap key. It is visible in every tile URL by design; CARTO's domain restriction protects it. Without it the map uses OpenStreetMap tiles. |
| `CLOUD_REFRESH_TOKEN` | Vercel and GitHub Actions | Shared secret for both Mumbai refresh functions. Actions passes it to `npm run refresh-tenders -- --cloud` as `TENDERS_REFRESH_PROXY_TOKEN`. Direct local refreshes do not need it. |
| `CRON_SECRET` | Vercel | Sent by Vercel with cron calls; `/api/cron/refresh` rejects requests without it. |
| `GITHUB_DISPATCH_TOKEN` | Vercel | Fine-grained token for this repository only, with Actions read/write; lets the cron start the refresh workflow. |
