# Contribute to Mumbai Roads Monitor

## Run the site locally

Use Node.js 24 and npm from the root of your checkout. [package.json](package.json) defines
the Node version and scripts. Install the locked dependencies and start Next.js:

```sh
npm ci --ignore-scripts
npm run dev
```

Open `http://localhost:3000` or the address Next.js prints. Search for `8th Road` and select
the Santacruz West result. Check that the road panel opens and the address includes `?road=`.

The app reads [the committed snapshot](public/data). You need no credentials, database,
or refresh job. Map tiles, BMC photos, and place suggestions from Photon need network access.
Without a CARTO key the map uses OpenStreetMap tiles.

## Test a change

Stop the development server. Run the [CI checks](.github/workflows/ci.yml) in order:

```sh
npm run lint
npx tsc --noEmit
npm run test:run
npm run build
```

For a focused Vitest run, append a test path, for example `npm run test:run -- src/lib/data/derive.test.ts`.
After the build, run `npm start` to check the production pages. If you change public docs,
open `/methodology` and `/bmc-data-gaps` and follow their links. The [page renderer](src/components/report/MarkdownDoc.tsx)
turns unsupported repository links into plain text.

## Find the code behind a number

Start with a road's `?road=` ID. Look it up in [projects.json](public/data/projects.json)
and compare the status, dates, and progress with the [counting rules](docs/methodology.md).

| Question | Where to look |
| --- | --- |
| Why is the status different from BMC's? | [derive.ts](src/lib/data/derive.ts) calculates it at display time. The dashboard checks today's date in India. The ward and monsoon reports use the snapshot date. |
| Why do the totals differ? | [Dashboard.tsx](src/components/Dashboard.tsx) selects the projects for each view. [aggregate.ts](src/lib/data/aggregate.ts) computes the totals and contractor figures. |
| Why is there no line for this road? | [pipeline.ts](src/lib/data/pipeline.ts) joins the BMC feeds. Compare `geometryIds` with [roads.geojson](public/data/roads.geojson) and read the match notes in [meta.json](public/data/meta.json). |
| Why does the panel flag the map location? | [road-geometry.ts](src/lib/data/road-geometry.ts) checks line lengths and separation. Use the [dated comparison](scripts/accuracy/README.md) to check a change against the same streets. |
| Why does an older link still work? | [ledger.ts](src/lib/data/ledger.ts) assigns permanent IDs and resolves earlier IDs. Never build a public ID from a road name or date. |
| Why is a work code blank? | [normalization.ts](src/lib/data/normalization.ts) reads codes from contractor text. The map layer can supply a missing code. Never copy a code from another project by the same firm. |
| Where did a bid or police order come from? | [road-evidence.ts](src/lib/data/road-evidence.ts) matches bids before filtering. [road-sources.ts](src/lib/data/road-sources.ts) lists the documents and dates. Follow [D-27](decisions.md) when updating citations. |

Next.js builds [the dashboard](src/app/page.tsx) from the snapshot. The browser downloads
the map lines separately and matches them to projects by ID for the map and **Near me**.
The totals still work if the map download fails. Check [the data types](src/lib/data/types.ts)
before changing a file format.

## Submit a change

Work on a branch in your fork. Open a pull request against `main` for
[maintainer review](.github/CODEOWNERS). Describe how to reproduce the problem and test the
fix. For a data issue, include the project link and observation date. Do not edit generated
files in `public/data` by hand.

Before changing a counting rule, read the [decision register](decisions.md). Show which
records the current rule gets wrong and test the new rule at its boundary. Record the
decision and update the [public methodology](docs/methodology.md) in the same pull request.

## Maintain the daily refresh

[Vercel Cron](vercel.json) schedules the [dispatch route](src/app/api/cron/refresh/route.ts)
for 08:07 India time. The start time can vary. The route starts
[Refresh static data](.github/workflows/refresh-data.yml) on `main`. The GitHub schedule acts
as a fallback. It [checks each source](scripts/refreshed-today.mjs) and retries only those
without a snapshot from today in India.

GitHub runners can have trouble reaching both sources. The workflow calls authenticated
Vercel functions in Mumbai for [roads](src/app/api/cloud-refresh/bmc/route.ts) and
[tenders](src/app/api/cloud-refresh/tenders/route.ts). It commits the files for each
successful source. A failed run can still publish new roads or tenders. Vercel builds
the site from the commit.

To test a refresh locally, use a disposable checkout. `npm run refresh-data` replaces the
road files and history. `npm run refresh-tenders` replaces the saved notices. Both commands
contact the sources directly by default. For parser changes, use [the test fixtures](scripts/__tests__/fixtures)
instead of making repeated requests.

## Investigate a stale feed

The [freshness monitor](.github/workflows/freshness-monitor.yml) runs every six hours.
Run both checks separately. A stale file returns a nonzero exit code.

```sh
node scripts/check-data-freshness.mjs https://mumbairoads.info/data/meta.json
node scripts/check-data-freshness.mjs https://mumbairoads.info/data/tenders-active.json
```

1. Compare each production `scrapedAt` with its file on `main`. The limit is 36 hours.
   `roadLayerLastEditedAt` dates BMC's newest map edit. It does not measure refresh health.
2. If `main` is newer, check the Vercel deployment for that commit. Otherwise open the
   failed Actions run from the issue and identify the failed source.
3. For roads, compare the [validation error](src/lib/data/validation.ts) with the previous
   snapshot. A drop of more than 1% in a tracked count, such as mapped projects, stops
   publication. For tenders, check the [listing parser](scripts/refresh-tenders.ts) against
   the portal. It rejects an incomplete municipal listing. Keep the last good files.
   Never advance a timestamp to clear an alert.
4. After fixing the cause, run **Refresh static data** manually on `main`. This retries both
   sources and can publish new data. Repeat both checks after deployment before closing the issue.

## Configure a deployment

Keep secrets out of the repository. Set the following values in the indicated services:

| Variable | Where | Purpose |
| --- | --- | --- |
| `CLOUD_REFRESH_TOKEN` | Vercel production and GitHub Actions secrets | Use the same value for both Mumbai functions. Only the two fetch steps receive it. |
| `CRON_SECRET` | Vercel production | Authenticate the scheduled call to `/api/cron/refresh`. |
| `GITHUB_DISPATCH_TOKEN` | Vercel production | Allow the cron route to start the workflow. Limit the token to this repository with Actions read and write access. |
| `NEXT_PUBLIC_CARTO_BASEMAP_KEY` | Optional at build time | Enable CARTO tiles. Restrict the key by domain because tile URLs expose it. |
