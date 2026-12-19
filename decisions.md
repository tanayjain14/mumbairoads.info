# Decision register

Dated product and engineering decisions with rationale. **Any audit, review, or refactor must
read this file first** and treat these as intentional choices — a finding that contradicts a
decision here should argue against the decision's *reasoning* (with data), not report the
behavior as an oversight. New decisions get an entry when made; superseded ones are marked, not
deleted.

Format: status is `active`, `under-review`, or `superseded (by D-n)`.

---

## D-1 · Static data files instead of a database — active (2026-06)

Dashboard reads committed JSON under `public/data`; Supabase removed. No runtime spatial
queries are needed; static JSON + a daily refresh avoids database availability and free-tier
issues, and makes every snapshot reviewable in git history.

## D-2 · Composite-key geometry joins; ambiguous joins refused — active (2026-06)

Road geometry joins to projects on normalized road name + ward + start date. When that fails,
a tier-2 fallback matches on name + ward only, and only if the match is unique; ambiguity is
refused rather than guessed. Tier counts are recorded in `meta.json` notes.
**Revision (2026-12-19):** two missing dates cannot distinguish namesakes. They now take the
unique-only fallback. In either tier, conflicting explicit work codes veto a join, including
the transfer of a location's progress. Compare against the project feed, never a code copied
from another line earlier in the loop. The README and methodology explain the fallback.

## D-3 · Disruption-first product focus — active (2026-06)

The app tracks road-work disruption and which contractor is responsible, not pothole complaints or
general civic issues.

## D-4 · Leaflet + CARTO tiles over Mapbox — active, revised 2026-10-01 (orig. 2026-06)

Leaflet avoids a Mapbox account and billing. *The original risk (2026-07-11 review, finding C3)
materialized:* since 23 Sep 2026 CARTO serves an "API key required" watermark to anonymous
`dark_all`/`light_all` requests, so the live map lost its streets. **Revision:** use a free CARTO
basemap key (non-commercial tier: 5M tile requests/month, no billing) via
`NEXT_PUBLIC_CARTO_BASEMAP_KEY`, read at build time. The key is visible in every tile URL by
design; CARTO's domain restriction protects it, not secrecy. Without a key the map falls back
to tile.openstreetmap.org, desaturated (inverted in dark mode) so status colours stay legible.
That fallback is governed by OSMF's tile usage policy, which allows normal interactive use.

## D-5 · Tender data is auxiliary — active, revised 2026-10-01 (orig. 2026-06)

Tender data must never prevent the dashboard from building or rendering. **Revision:** the
tender-PDF summarizer (`tenders.json`) never reached production: mahatenders CAPTCHA-gates
documents, so it ran only on hand-downloaded PDFs and its output was gitignored. It is archived
in `archive/tender-pdf-pipeline/` with restore notes. The live Tenders tab reads
`tenders-active.json` from the separate listing scraper; a missing or malformed file renders an
empty tab.

## D-6 · Search is a navigator, not a filter — active (2026-07)

The search box acts (select road, open dossier, pan to place); free text never filters the map
or lists, and `FilterState` has no `search` field. Prevents "empty map because of a typo"
states. Search is English-only, matching BMC's source data. Places geocode via public Photon
(OSM), not Google — Google's terms prohibit displaying its results on a non-Google map.

## D-7 · Dossier scoping: area filters scope, status filters don't — active (2026-07)

Ward and contractor filters narrow a contractor dossier; disruption-status and monsoon filters
never change dossier numbers. Rationale: a status-derived metric over a status-filtered subset
would be circular. (The StatsBar contractor KPI aligning to the visible filtered set is a
separate display concern, per 2026-07-11 finding A11.)

## D-8 · Daily refresh from a local Mac via launchd — superseded (by D-15) (2026-06)

BMC blocks GitHub-hosted runner access to the source API, so the daily refresh runs locally and
pushes to main + deploys via Vercel CLI. `.github/workflows/refresh-data.yml` stays
manual-dispatch. *Known risks (2026-07-11 review, findings C1/C2): single-machine freshness SLA,
local-only failure alerts, and false failure notifications from Vercel CLI polling timeouts.*

## D-15 · Cloud-only refresh through Mumbai compute — active (2026-08-15)

BMC still rejects GitHub-hosted runner egress, so GitHub Actions does not contact BMC directly.
Instead, the daily Action calls an authenticated Vercel Function pinned to `bom1` (Mumbai); the
function fetches, normalizes, and validates the BMC snapshot, and the Action commits it to `main`.
Vercel deploys from Git, eliminating the local checkout, launchd job, personal IP, and deploy CLI.
A separate Action checks production road and tender timestamps every six hours with a 36-hour SLA.
The shared `CLOUD_REFRESH_TOKEN` is fail-closed and exists only in Vercel production and GitHub
Actions secrets. Local `npm run refresh-data` remains a development fallback, never the scheduler.

**2026-12-19:** Since 29 November, GitHub's daily tender fetch has failed at the mahatenders
organisation listing. Use the same Mumbai region for a separate authenticated tender request.
If the portal is unreachable or its page format changes, fail the refresh and retain the last
good tender file. Never publish a new timestamp for an unsuccessful read.

## D-9 · Overdue is measured against BMC's own endDate — active (2026-07)

`endDate` is often a shared programme deadline (e.g. the pre-monsoon target) rather than an
individual contract date; the UI carries this caveat (`DAYS_OVERDUE_CAVEAT` in derive.ts).
Monsoon deadline is defined as 31 May of the current year — the last pre-onset day.

## D-10 · Deleted projects kept in data, excluded from all views — active (2026-06)

`Deleted` rows stay in `projects.json` for provenance; every caller must exclude them before
deriving disruption. (2026-07-11 finding B2 found the `?road=` deep link bypassing this — on
the fix list, which strengthens rather than changes this decision.) *2026-10-19:* deleted roads are
still excluded from every count, but the ledger keeps their pre-deletion record and `/deleted`
lists them (D-20).

## D-11 · Completion-evidence rule for overdue roads — active, revised 2026-07-11 (orig. 2026-07-04)

**Decision as made:** an In Progress road past its endDate is shown as `awaiting_closeout`
(blue) instead of `overdue` (red) when any BMC-owned completion signal exists: PQC progress
100%, a `pqcCompletedOn` date, or a completion photo (`imagePath`).

**Rationale at the time:** completion photos and PQC=100 suggested the physical work was done
and only BMC's status flip lagged (admin delay); counting such roads as overdue was judged
unfairly harsh on contractors.

**Revision (2026-07-11, decided):** joint Fable/GPT-5.6-sol investigation found the photo signal
unreliable — photos are batch-uploaded (all between 2025-07-01 and 2025-08-29, median 311 days
before the road's end date), appear on 38% of active roads, 45% of on-hold roads, and even one
Not Started road — and 12 of 14 `pqcCompletedOn` values contradict their own PQC percentage.
PQC=100 was the only internally consistent signal. **Revised rule: overdue → awaiting_closeout
only on PQC=100, or a recorded `pqcCompletedOn` that is not in the future and is corroborated
by PQC ≥ 95 or unreported (adds 1 road today).** Photos and uncorroborated completion dates
render a visible "conflicting BMC evidence" note on overdue roads but never reclassify.
Evidence: internal review notes of 2026-07-11, removed from the working tree on 2026-10-19 (still in git history).

## D-12 · startDate/endDate are scheduled windows, not observed work dates — active (2026-07-11)

BMC's dates describe the *currently planned* work window and are rescheduled in place: 131 of
279 projects with phase timelines show physical activity (excavation/ducting/concreting)
predating their own `startDate`, and 26 roads carry Oct–Nov 2026 start dates (next construction
season) while already being physically complete or in progress. Future-start `Completed` roads
are therefore early delivery against a rescheduled window, not malformed data. Records where
`startDate > endDate` (2 known) are genuine inconsistencies to quarantine. Display and
aggregation code must not treat `startDate` as "when work began."
*Refined 2026-10-19 (D-20):* 23 daily snapshots show start dates change only together with a status
change — filled in, backdated, on In Progress/Completed; cleared on On Hold/Deleted — and end dates
never change.

## D-14 · Date-conflicted Completed records are excluded from statistics — active (2026-07-11)

A record whose status claims physical work (`Completed`/`In Progress`) while its start date is
in the future — or whose start date follows its end date — contradicts itself (see D-12).
**Completed** conflicted records (17 today, ~4.6 km) are excluded from all statistics and
contractor dossiers but stay on the map and in detail views with a "BMC date/status conflict"
note. **In Progress** conflicted records keep counting: the physical disruption is real; they
carry the same note. Implemented via `hasBmcDateConflict`/`isQuarantinedFromStats` in derive.ts.

## D-13 · "Overdue share" replaces "on-time rate" in contractor dossiers — active (2026-07-11)

The former on-time rate (`completed / (completed + overdue)`) could not measure lateness: BMC
publishes no completion dates, so a road finished 400 days late still counted as on time the
moment its status flipped. Replaced with `overdue_share` (`overdue / (completed + overdue)`),
labeled "currently overdue" — an honest statement of today's backlog. Same denominator, worst-
first sorting preserved, tones inverted. Forward path (not yet built): derive
`completedObservedAt` per project by diffing daily snapshots in the refresh pipeline, which
would enable a true on-time metric for roads completing after tracking begins.

## D-16 · Dashboard server-rendered from the snapshot at build time — active (2026-10-01)

The dashboard used to be a client-only page: empty HTML, then ~220 KB of JS, then fetches of
projects, meta, and tenders. On a throttled phone, stats appeared at ~3.2 s. The page is now
prerendered with the snapshot: stats, filters, and dossiers are in the HTML, and road geometry
is the only snapshot file the browser fetches (content-hashed URL, preloaded). The
build-time IST date seeds the first render; the client switches to its own IST date after
hydration and rechecks every minute. Rationale for build time over ISR: every data commit
already rebuilds the site, and client re-derivation covers the hours between IST midnight and
the next deploy without runtime function invocations.

*2026-12-19:* Keep inline script blocks for static Next.js hydration and pre-paint preferences.
Per-request nonces would require dynamic rendering. Block inline event handlers, forms, frames
and base URL changes separately. Treat feed values as data, never as trusted HTML.

**2026-12-19:** Send the dashboard projects as one JSON string so the browser can parse them
without React reconstructing each field. Omit the reverse list of geometry ids from that string:
the map and Near me share a join by `projectId` when the GeoJSON arrives. Keeping geometry
separate preserves independent caching and retries while residents use search and the lists.
The public files retain their ids. Production builds now use Next's default Turbopack bundler
instead of forcing webpack; both prerender the same reports and dashboard.

## D-17 · Duplicate road geometry is dropped in the pipeline — active (2026-10-01)

BMC's road layer repeats identical geometry for the same location (456 of 2,405 features on
2026-10-01), so roads were drawn up to six times and "road segments shown" overcounted. The
join keeps the lowest-id feature per (project, geometry), counts the rest in
`joinStats.duplicates`, and notes it in `meta.json`. Features with the same shape but different
projects are kept. The feature-count validation floor moved from 2,200 to 1,800 because it now
applies to deduplicated output (1,949 on 2026-10-01).

## D-18 · Vercel Cron starts the daily refresh; GitHub schedule is a fallback — active (2026-10-01)

From late August 2026 GitHub started the 08:07 IST `schedule` run around 13:00–14:30 IST.
Vercel Cron now calls `/api/cron/refresh` at 02:37 UTC (within that hour on the Hobby plan). The
route checks `CRON_SECRET` and dispatches `refresh-data.yml` using `GITHUB_DISPATCH_TOKEN`, a
fine-grained token limited to this repository's Actions. The GitHub schedule remains as a
fallback. **Revised 2026-12-19:** Skip each source independently when `main` has its snapshot
for the current IST day. Checking roads alone let the fallback report success while tenders
were three weeks old. An explicit dispatch on `main` still refreshes both.

## D-19 · BMC's own last-edit date is shown beside our refresh time — active (2026-10-01)

"Refreshed daily" describes our scrape, not BMC's data. BMC's road layer (shapes, phase
timelines, PQC progress) was last edited on 10 Jun 2026 per its `modifiedOn` fields, while its
project list still changes occasionally (about 30 status changes from mid-August to 1 October).
The pipeline records the newest road-layer edit as `meta.roadLayerLastEditedAt`, and the
provenance bar shows it so readers can judge how current progress figures are.

## D-20 · A history ledger gives every road a permanent id and remembers deletions — active (2026-10-19)

BMC rewrites a road's start date whenever its status changes (all 29 start-date changes in 23
snapshots, 4 Jul–19 Oct 2026, came with a status change), and project ids embedded the start date,
so 14 shared `?road=` links broke in one week. BMC also deletes records without notice (34 since
July, one overdue at 52%; 5 later returned as Completed), which erased them from every view.
`public/data/ledger.json` now records every project ever seen with a permanent public id, every
change to status, start/end date, contractor, name, and ward (dated by first observation), and
the record as it stood before each deletion. The daily refresh merges each snapshot into it and
rewrites the snapshot to permanent ids; old ids resolve as aliases. Matching uses end dates, which
BMC has never changed, before names, and only pairs keys unique on both sides. Work code and length
are not logged as changes because the pipeline can take them from a joined road-layer record.
Backfilled from git history by `scripts/backfill-ledger.ts`. Deleted roads stay out of all counts
(D-10) but are listed on `/deleted`.

**Revision (2026-12-19):** A truncated response with 48 projects missing passed the old size
checks and recorded 48 false removals in replay. Across 66 snapshots from 20 Oct to 19 Dec,
the largest drops were four listed projects and three map features. Stop if more than 1% of
known projects disappear or listed, mapped, feature or populated field counts fall by more
than 1%. Compare PQC progress only for work still in progress. Reject a layer whose latest edit
disappears or goes backwards. Publish roads, ledger, geometry and metadata together. A complete
retry recovers automatically. Review genuine large reductions against BMC before changing the limit.

## D-21 · "Not Started, deadline passed" is a flag, not overdue — active (2026-10-19)

49 Not Started roads (11.0 km) are past their end date. They are flagged in the road panel,
dossiers, the Not Started tooltip, and the CSV, but not counted as overdue or in overdue share.
Reasons, from the data: end dates are season targets shared by batches whose roads are at very
different stages, so a passed batch deadline does not show this road was due; BMC's Not Started
status is often stale (of 9 such roads whose status later changed, 7 had backdated starts before
their deadline); and BMC publishes no reason for a road not starting. In Progress roads with no
end date (15) stay Active, with a panel note that there is no deadline to be late against.

## D-22 · Malformed BMC dates are excluded, and id collisions no longer halt the refresh — active (2026-10-19)

Dates with a year before 2015 or more than three years after the scrape (BMC has sent 0206-03-28
and 0001-01-01) become null for all calculations, with the raw value kept in
`Project.malformedDates` and listed in `meta.json` notes; validation rejects any that slip through.
Two BMC records deriving the same pipeline id get their end date appended instead of throwing,
because a throw froze the whole site until a code change.

## D-23 · Tenders: honest scraping, open-only summaries, empty days are written — active (2026-10-19)

The scraper identifies itself (it sent a desktop Chrome user agent) and reads only public listing
pages, about ten requests a day; mahatenders' `robots.txt` disallows all crawling, and the
methodology says so and commits to stopping if asked. A listing with zero Roads tenders is now
written as an empty list with its timestamp (a listing with no rows at all still fails as a broken
page). The panel counts, totals, and "next close" cover open tenders only; closed ones are grouped
separately, a stale list (over 36 h) is labelled, and a load failure reads "unavailable" rather
than "none".

**Revision (2026-12-19):** All eight deadlines in the 28 November snapshot had passed, so the
stale tab reported zero openings even though new notices could have appeared. After 36 hours,
keep the dated notices for reference, link to the official listing and withhold current counts,
totals and next close. Only a fresh list can establish that no tenders are open.
For a partial sum, show how many open notices supplied an estimate. No estimates means
unknown, distinct from a listed value of zero.

A partial page can contain hundreds of valid rows and omit every Roads tender. Require consecutive
rows matching the organisation page's MCGM count and a matching detail page for each Roads tender.
An incomplete listing, missing MCGM or a failed detail fetch keeps the last verified file and date.

## D-24 · Disable install scripts and scope refresh secrets to their steps — active (2026-10-19)

Use `npm ci --ignore-scripts` and no persisted checkout credential. **Revised 2026-12-19:**
Only the two cloud fetch steps receive the refresh token. Only `main` runs can publish data,
using a Git credential helper so the push token stays out of the remote URL. Only separate
failure-reporting jobs can write issues. A failed source still fails the run, but the other
source can refresh and publish independently (D-5).

*2026-12-19:* Disable npm install scripts by default. Refresh commands use the installed `tsx`
instead of letting `npx` download a missing tool. Code run by those commands can still see the
step's environment. Keep upstream bodies and exception text out of API logs and reject redirects
when dispatching to GitHub.

`cheerio-select@2.1.0` requires `css-what` 6, which has no patched release. Override that subtree
to 8.1.0 rather than downgrade Cheerio. All three tender fixtures parsed identically on Node 24.
Remove the override when the selector dependency accepts a patched release.

## D-25 · The contractors/tenders side panel starts collapsed — active (2026-10-30)

First-time visitors see the full map; the panel opens from its toggle, by selecting a road, or by
opening a contractor dossier. Once a visitor opens or closes it, that choice persists in
localStorage (`sidePanelCollapsed`), so only an explicit "false" keeps it open on load.

## D-26 · main is protected by rulesets; only the refresh bot pushes directly — prepared (2026-10-30), applied when the repo goes public

Before the repository went public, `main` got two rulesets. The first blocks force pushes and
deletion with no bypass for anyone. The second requires a pull request with one approving review,
code-owner review (`.github/CODEOWNERS`), and dismissal of stale approvals. The GitHub Actions app
may always bypass the second ruleset, so `refresh-data.yml` keeps committing the daily snapshot to
`main` with `GITHUB_TOKEN` (D-15). Routing the snapshot through a pull request would need a
non-bot approver every day and would stop the site's daily freshness. The repository admin role
bypasses it only when merging a pull request, because GitHub does not let authors approve their
own PRs and the maintainer is the only code owner. Admin direct pushes stay blocked. Trade-off:
any workflow running with a write-scoped `GITHUB_TOKEN` can push to `main`. So contributors work
from forks, whose pull-request workflows get read-only tokens, rather than with write access. If
write collaborators are ever added, move the push to a deploy key held in a `main`-only
environment and make that key the bypass actor instead.

## D-27 · Separate road records from bid terms and traffic orders (2026-12-19)

Only show a bid citation for a unique work code, ward and full road name on both sides of
the match. Resolve before user filters. Keep the lookup on the server. To rebuild it, run
`uv run scripts/sources/import-bids.py <five authorised BMC PDFs>` using the editions named
in `road-sources.ts`. Cite files, pages and serials as text. BMC requires permission to link
or cache documents. These proposed works establish neither an award nor a warranty end date.

Show a reviewed police order only for its permanent road id, exact name and ward during its
stated dates in IST. Keep the review date and restrictions separate from the BMC status: the
culvert order on Nanepada Road concerns a different job from the completed paving project.
Neither source establishes current traffic conditions. A missing order does not mean a road is open.

## D-28 · Report shape and schedule uncertainty without inventing corrections (2026-12-19)

Extend D-17 to repeated vertices, reversed copies and repeated parts of a feature within one
project. Three projects on 19 December had only a point after rounding. Keep the reports and
their progress, but count only drawable lines as mapped. Keep separate unmatched features
separate. Flag length ratios outside 1:3 to 3:1 and parts far apart relative to the listed
length (over three times it and over 1 km). These are review thresholds, not verified errors:
the drawn street may be longer than the contract. The independent comparison and limitations
are in `scripts/accuracy/README.md`. Its reference streets never supply production geometry.

Eight lines lie over 1 km outside their listed ward on two older maps. Six projects also
have a local line. Flag individual features outside the buffered OpenCity ward rectangle
and omit them only from visitor ward inference. A historic boundary cannot establish the
work site, so preserve the original features, project ward, counts and frozen score. See
`scripts/accuracy/locations.md` for the evidence and limits.

Extend D-22 to invalid calendar days, with explicit instants interpreted in IST. Never infer
zero progress from a blank or boolean. The D-11 closeout rule concerns the surface only. The
E-322 bid (1 February 2024, file 8000061452, p. 175) gives different defect periods for
different work. A scheduled end plus ten years cannot establish a guarantee expiry. Row 192
on p. 70 conflicts with Trolly Line Road's C-322 code. Show both claims without applying
terms or overriding the dashboard: a bid list is not a final award.

Count missing coverage across the filtered list before D-14 exclusions. Label sums of
known project lengths as partial when measurements are missing, or unknown if none are
available. An empty selection still totals zero. Flag a latest citywide layer edit outside
the same 36-hour window as the download separately: even a recent edit cannot date a
particular project's status.

## D-29 · Put the map first and compare observed city totals (2026-12-19)

Keep the map and the report side by side on desktop. Dossiers and road details take the
report's place so they never cover a selected street. On phones the map precedes the
report. Use the light map by default and honour saved theme choices. Selecting a ward
zooms to its mapped streets in one step. Ignore outlying lines flagged in D-28 only when
choosing the frame. Changing status filters keeps the current zoom. City view clears the
ward and keeps other filters.

Keep the last eight weeks of daily city totals in `meta.json`. Compute each observation
using its own download date in IST, including days when a deadline passed without an edit.
Use exact seven-day intervals and a 28-day baseline, never the nearest available date. A
filtered count or a count recomputed on a later day cannot carry a city snapshot delta.
The ledger alone cannot reconstruct all historical concrete progress, so a counting rule
change needs a replay of saved project files (`npx tsx scripts/backfill-trend.ts` in a full
checkout). The daily refresh needs no Git history.
