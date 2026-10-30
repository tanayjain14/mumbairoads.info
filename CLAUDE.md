# Mumbai Roads Monitor

Dashboard of BMC road projects in Mumbai. The app shows which BMC road projects exist, where matched road geometry is available, which contractors are responsible, and whether active work is late.

`decisions.md` at the repo root is the decision register. Read it before any review, audit, or refactor — entries there are deliberate choices, and a finding that contradicts one must engage its recorded rationale (with data) rather than report the behavior as an oversight. Record new deliberate decisions there when they are made.

`docs/methodology.md` is the public methodology (served at `/methodology`); update it whenever a counting rule changes.

Live site: https://mumbairoads.info

`README.md` is the public explainer for non-developers; keep it consistent with the methodology. Developer setup, architecture, the refresh pipeline, and environment variables live in `CONTRIBUTING.md`.

## Tech Stack

- Frontend: Next.js 16 App Router, React 19, TypeScript 6, Tailwind CSS 4 (theme tokens in `src/app/globals.css`; no tailwind.config)
- Map: Leaflet + react-leaflet; CARTO raster tiles with `NEXT_PUBLIC_CARTO_BASEMAP_KEY`, OpenStreetMap tiles without it
- Tests: Vitest with `happy-dom`, Testing Library
- Static data contract: `src/lib/data/types.ts`

## Current State

M0 through M3 are shipped. The app uses committed static data under `public/data`, excludes `Deleted` projects from every view, and tolerates a missing `tenders-active.json` because the tender scraper can fail independently of the BMC refresh.

Current gate baseline: 282 passing tests, TypeScript clean, lint clean, and `npm run build` generating the dashboard, `/monsoon`, `/deleted`, `/methodology`, `/bmc-data-gaps`, `/how-road-work-happens`, ward report pages, link-preview image, robots/sitemap, and the authenticated cloud-refresh route. `.github/workflows/ci.yml` runs lint, typecheck, and tests on pushes to `main` and on PRs.

The dashboard is server-rendered at build time (decisions.md D-16): `src/app/page.tsx` reads the snapshot and passes non-Deleted projects, meta, and open tenders to the client `Dashboard`. Only road geometry is fetched in the browser, from a content-hashed URL preloaded in the head. `useSearchParams` lives only in the small `RoadParamSync` component behind its own Suspense boundary; using it anywhere else in the dashboard would opt the whole page out of static rendering. Date formatting in `src/lib/format.ts` is hand-rolled rather than `Intl` so server and browser render identical text.

Contractor dossier metrics use the "area filters scope, status filters don't" rule: ward and contractor filters narrow a dossier, but disruption-status and monsoon filters never change dossier numbers (a status-derived metric over a status-filtered subset would be circular).

Search is a navigator, not a filter. The search box shows a grouped typeahead (roads, contractors, places); picking a result acts: select a road, open a contractor dossier with the contractor filter set, or pan the map to a geocoded place and list nearest disrupted roads. Free text never filters the map or lists, and `FilterState` has no `search` field. Places are geocoded with the public Photon instance (OSM data, Mumbai-bounded), allowed by the `connect-src` CSP entry in `next.config.mjs`. Google geocoding is deliberately not used: Google's terms prohibit displaying its results on a non-Google map.

The stats, filter, and data bars collapse together for a full-map view (`TopBarsToggle`, persisted via the `top-bars-collapsed` class on `<html>`, applied before paint like the side panel); `MapResizeSync` calls Leaflet's `invalidateSize` when the map grows. `.pressable:active` sets `translate`, so never centre a pressable control with a translate utility.

The desktop side panel overlays the map's right edge, so right-anchored map overlays (Near me, nearest-roads panel, segment count, Leaflet attribution) shift left via `html:not(.side-panel-collapsed)` rules in `globals.css` while the panel is expanded.

## Architecture V2: Static Data

Supabase is removed. The dashboard reads static files from `public/data`:

- `projects.json`: normalized BMC road projects
- `roads.geojson`: road geometry with stable feature ids and `projectId`; identical repeats are dropped (D-17)
- `meta.json`: scrape provenance, counts, join quality, validation notes
- `tenders-active.json`: BMC Roads & Traffic tenders scraped from mahatenders.gov.in; an empty list means none were open
- `ledger.json`: history of every project since 4 Jul 2026 — permanent public ids, dated changes, and pre-deletion records (D-20); one entry per line

`src/lib/data/refresh-server.ts` fetches and validates BMC snapshots. `scripts/refresh-data.ts` merges the snapshot into the ledger, rewrites it to permanent ids, and writes everything via a temporary directory, failing rather than committing partial output. Project ids from the pipeline are only join keys; the ids users see come from the ledger, so never derive a public id from BMC fields elsewhere.

Daily refresh is cloud-only. Vercel Cron dispatches the GitHub Actions job at 08:07 IST (GitHub's own schedule is a fallback that skips already-refreshed days, D-18), fetches the BMC snapshot through the authenticated `/api/cloud-refresh/bmc` Vercel Function in the `bom1` Mumbai region, refreshes active tenders, commits the generated files, and lets Vercel's Git integration deploy them. A second cloud workflow checks production freshness every six hours.

The app derives disruption status at render time from raw BMC status plus `todayIST`. It is never stored in the data files.

## Project Structure

- `src/app/page.tsx`: static server entry; loads the snapshot and preloads road geometry
- `src/components/Dashboard.tsx`: client dashboard: filters, road selection (`?road=`), dossier and side-panel state
- `src/components/DossierPanel.tsx`: contractors/tenders tabs shared by the desktop panel and phone sheet
- `src/app/monsoon/page.tsx`: static monsoon deadline report
- `src/app/ward/[slug]/page.tsx`: static ward report cards with factual counts
- `src/app/deleted/page.tsx`: static list of roads BMC deleted since tracking began, from the ledger
- `src/app/methodology/page.tsx`, `src/app/bmc-data-gaps/page.tsx`: render `docs/methodology.md` and `docs/bmc-data-gaps.md` at build time (`MarkdownDoc`); edit the markdown, not the pages
- `src/app/opengraph-image.tsx`: link-preview card with live headline numbers; `robots.ts`, `sitemap.ts`, `icon.svg`, `favicon.ico`
- `src/app/how-road-work-happens/page.tsx`: static educational guide (tendering chain, monsoon rhythm, contractor guarantee), linked from the About panel's Further reading section
- `src/components/StatsBar.tsx`: top dashboard KPI bar
- `src/components/SearchFilterBar.tsx`: filter row (ward, contractor, disruption, monsoon) hosting the search navigator
- `src/components/SearchNavigator.tsx`: grouped roads/contractors/places typeahead combobox
- `src/components/ContractorPanel.tsx`: contractor dossier tab
- `src/components/TenderPanel.tsx`: tender dossier tab
- `src/components/RoadDetailPanel.tsx`: selected-road details, BMC progress photos, phase timeline
- `src/components/DataProvenance.tsx`: scrape metadata display
- `src/components/Map/MumbaiMap.tsx`: Leaflet map; road polylines built once and restyled in place
- `src/components/Map/useRoadsGeoJson.ts`: geometry fetch with one automatic retry, manual retry, and online retry
- `src/components/Map/basemap.ts`: keyed CARTO tiles or the OpenStreetMap fallback
- `src/components/Map/NearMeRoadsControl.tsx`: nearest disrupted roads for a point (geolocation or a searched place)
- `src/components/Map/distance.ts`: point-to-road distance helpers
- `src/components/report/ReportPrimitives.tsx`: shared report stats grid, stat cell, and date formatter
- `src/lib/data/types.ts`: binding data contract
- `src/lib/data/pipeline.ts`: builds normalized snapshots
- `src/lib/data/validation.ts`: validates refresh output
- `src/lib/data/refresh-server.ts`: BMC fetch, cloud-proxy fetch, snapshot serialization
- `src/lib/data/normalization.ts`: contractor, ward, status, date, and id normalization
- `src/lib/data/derive.ts`: render-time disruption derivation, including the "Not Started, deadline passed" flag (D-21)
- `src/lib/data/ledger.ts`: snapshot-to-ledger merge, permanent ids and aliases, deleted-road records (D-20)
- `src/lib/data/filter.ts`: default view filtering, including `Deleted` exclusion
- `src/lib/data/aggregate.ts`: stats and contractor dossiers
- `src/lib/data/ward-slug.ts`: ward route slug conversion
- `src/lib/search/match.ts`: punctuation-insensitive road/contractor typeahead matching
- `src/lib/search/geocode.ts`: Photon geocoding client (Mumbai bbox, abort/timeout, small cache)

## Running The Project

```bash
npm run dev        # http://localhost:3000
npm run test:run   # Vitest once
npm run build      # Next production build
npm run refresh-data
npm run screenshot
```

One-off checks:

```bash
npx tsc --noEmit
npx vitest run
npx next build
npm run lint
```

## Environment Variables

Production refresh requires the same `CLOUD_REFRESH_TOKEN` value in Vercel and GitHub Actions. `NEXT_PUBLIC_CARTO_BASEMAP_KEY` (Vercel, read at build time) enables CARTO's basemap; it ends up in every tile URL, so CARTO's domain restriction is its protection. The dashboard needs no database.

## BMC API Reference

Projects:

`https://roads.mcgm.gov.in:3000/api/publicdashboard`

- returns BMC road construction and repair projects
- fields include contractorName, roadName, length, width, status, ward, startDate, endDate
- statuses: `In Progress`, `Completed`, `Not Started`, `On Hold`, `Deleted`

Road geometry:

`https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`

- returns road geometry as GeoJSON-like data
- refresh code rounds coordinates and strips duplicate BMC geometry fields
- BMC now serves a publicly trusted DigiCert chain; refresh uses standard TLS verification

## BMC Field Normalization Notes

- `roadName` and `contractorRaw` are as sent by BMC, with surrounding whitespace trimmed.
- `workCode` comes from two BMC sources: a trailing code in the `contractorName` text, or the joined road-layer record. A blank work code means BMC's records for that project carried none because the project had no name-suffix code and no mapped geometry with a code; it does not indicate a problem with contractor attribution.
- Contractor canonicalization strips W-code suffixes and normalizes names for grouping. Work codes are contract-level values, so blank codes must not be backfilled from other projects by the same contractor.

## Disruption Color Table

| Color | Status | Meaning |
| --- | --- | --- |
| Red | `overdue` | `In Progress` and past expected end date |
| Blue | `awaiting_closeout` | `In Progress`, past expected end date, and PQC 100% or a past `pqcCompletedOn` corroborated by PQC ≥95/unreported (decisions.md D-11); display: `Awaiting closeout` |
| Orange | `neglected` | Display: `Not Started`; internal key remains `neglected`; flagged "deadline passed" when past `endDate`, never counted overdue (D-21) |
| Green | `active` | `In Progress` and not past expected end date, or no end date at all |
| Cyan | `completed` | `Completed` |
| Yellow | `on_hold` | `On Hold` |
| Gray | none | No matched active project |

`Deleted` projects are kept in source data for provenance but callers must exclude them before deriving disruption status.

## Key Decisions

1. Static files instead of a database.
   The app does not need runtime spatial queries. Static JSON plus a daily refresh is simpler and avoids Supabase availability and free-tier issues.

2. Composite-key joins.
   Road geometry is matched to projects with normalized road name, ward, and start date. Ambiguous joins are refused rather than guessed.

3. Disruption-first status.
   The app tracks road-work disruption and which contractor is responsible, not pothole complaints.

4. Leaflet over Mapbox.
   Leaflet with keyed CARTO tiles (OpenStreetMap fallback) is the current map implementation.

5. Tender data is auxiliary.
   A missing `public/data/tenders-active.json` must not prevent the dashboard from building or rendering.

## Archived: PDF Tender Pipeline

The tender-PDF summarizer never reached production (mahatenders CAPTCHA-gates documents) and is archived in `archive/tender-pdf-pipeline/`, excluded from tsc, lint, tests, and deploys. Its README describes what it did and how to restore it.
