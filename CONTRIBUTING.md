# Contribute to Mumbai Roads Monitor

## Run the site locally

Use Git, Node.js 24 and npm. To contribute, fork the repository and use your fork's URL
in the first command. To try the site locally, run these commands as written:

```sh
git clone https://github.com/tanayjain14/mumbairoads.info.git
cd mumbairoads.info
npm ci --ignore-scripts
npm run dev
```

If you already have a checkout, run just the two npm commands from its root.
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

## How the live site refreshes its data

[Vercel Cron](vercel.json) schedules the [dispatch route](src/app/api/cron/refresh/route.ts)
for 08:07 India time. The start time can vary. The route starts
[Refresh static data](.github/workflows/refresh-data.yml) on `main`. The GitHub schedule acts
as a fallback. It [checks the download time](scripts/refreshed-today.mjs) and skips the run
if `main` already has a snapshot from today in India.

GitHub runners can have trouble reaching BMC. The workflow calls an authenticated
[Vercel function in Mumbai](src/app/api/cloud-refresh/bmc/route.ts). It validates the
snapshot before publishing the road files, history and trend together. Vercel builds
the site from that commit.

To test a refresh locally, use a disposable checkout. `npm run refresh-data` contacts BMC
directly by default and replaces the road files and history. For parser changes, run
the [data tests](src/lib/data) instead of making repeated requests.

## Investigate a stale feed

The [freshness monitor](.github/workflows/freshness-monitor.yml) runs every six hours.
Run the same check locally. A stale file returns a nonzero exit code.

```sh
node scripts/check-data-freshness.mjs https://mumbairoads.info/data/meta.json
```

1. Compare production `scrapedAt` with [meta.json](public/data/meta.json) on `main`. The limit is 36 hours.
   `roadLayerLastEditedAt` dates BMC's newest map edit. It does not measure refresh health.
2. If `main` is newer, check the Vercel deployment for that commit. Otherwise open the
   failed Actions run from the issue and identify the failed step.
3. Compare any [validation error](src/lib/data/validation.ts) with the previous
   snapshot. A drop of more than 1% in a tracked count, such as mapped projects, stops
   publication. Keep the last good files. Never advance a timestamp to clear an alert.
4. After fixing the cause, run **Refresh static data** manually on `main`. This can publish
   new data. Repeat the check after deployment before closing the issue.

## Configure a deployment

For a separate deployment, point the dispatch route at your GitHub repository and the
refresh and freshness workflows at your domain. Forking alone leaves those URLs unchanged.

For visitor counts, open **Analytics** in the Vercel project and click **Enable** before
deploying. Only the [production origin](src/lib/site.ts) sends page views. In **Production →
Pages**, a visit to `/?road=<id>` appears as `/road/<id>`. That’s a report label, not a new
link to share. See [D-31](decisions.md) for what we exclude.

Keep secrets out of the repository. Set the following values in the indicated services:

| Variable | Where | Purpose |
| --- | --- | --- |
| `CLOUD_REFRESH_TOKEN` | Vercel production and GitHub Actions secrets | Use the same value in both services. Only the road fetch step receives it in Actions. |
| `CRON_SECRET` | Vercel production | Authenticate the scheduled call to `/api/cron/refresh`. |
| `GITHUB_DISPATCH_TOKEN` | Vercel production | Allow the cron route to start the workflow. Limit the token to this repository with Actions read and write access. |
| `NEXT_PUBLIC_CARTO_BASEMAP_KEY` | Optional at build time | Enable CARTO tiles. Restrict the key by domain because tile URLs expose it. |
