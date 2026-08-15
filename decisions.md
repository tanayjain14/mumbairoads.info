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
*Known gap (2026-07-11 review, finding A5): tier-2 drops the date silently from the user-facing
story; README describes only the full composite key. Surfacing tier-2 counts is on the fix list.*

## D-3 · Disruption-first product focus — active (2026-06)

The app tracks road-work disruption and contractor accountability, not pothole complaints or
general civic issues.

## D-4 · Leaflet + CartoDB tiles over Mapbox — active (2026-06)

No API key requirement and no billing account. *Known risk (2026-07-11 review, finding C3):
anonymous CARTO tile usage has no documented grant and may not survive a traffic spike —
revisit before wide publication.*

## D-5 · Tender data is auxiliary — active (2026-06)

Missing `public/data/tenders.json` must never prevent the dashboard from rendering; tender
reprocessing is a separate pipeline from the BMC refresh.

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

## D-9 · Overdue is measured against BMC's own endDate — active (2026-07)

`endDate` is often a shared programme deadline (e.g. the pre-monsoon target) rather than an
individual contract date; the UI carries this caveat (`DAYS_OVERDUE_CAVEAT` in derive.ts).
Monsoon deadline is defined as 31 May of the current year — the last pre-onset day.

## D-10 · Deleted projects kept in data, excluded from all views — active (2026-06)

`Deleted` rows stay in `projects.json` for provenance; every caller must exclude them before
deriving disruption. (2026-07-11 finding B2 found the `?road=` deep link bypassing this — on
the fix list, which strengthens rather than changes this decision.)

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
Evidence: `docs/government-data-gaps.md` §9, `docs/adversarial-review-2026-07-11.md` A1.

## D-12 · startDate/endDate are scheduled windows, not observed work dates — active (2026-07-11)

BMC's dates describe the *currently planned* work window and are rescheduled in place: 131 of
279 projects with phase timelines show physical activity (excavation/ducting/concreting)
predating their own `startDate`, and 26 roads carry Oct–Nov 2026 start dates (next construction
season) while already being physically complete or in progress. Future-start `Completed` roads
are therefore early delivery against a rescheduled window, not corrupt data. Records where
`startDate > endDate` (2 known) are genuine inconsistencies to quarantine. Display and
aggregation code must not treat `startDate` as "when work began."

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
