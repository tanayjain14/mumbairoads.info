# Pre-publish adversarial review — 2026-07-11 (verified)

Three independent GPT-5.6-sol (xhigh) reviews via Codex CLI, read-only sandbox, each with a
different lens: (A) calculations & data accuracy, (B) application logic & bugs, (C) publish-
readiness under desktop traffic. Snapshot examined: 2,237 projects (58 Deleted), scraped
2026-07-06.

**Verification pass:** every finding was then independently re-checked against the source of
truth by five parallel verification agents — re-reading the cited code in full, recomputing all
quantitative claims with node scripts over `public/data`, and recounting log evidence in
`~/Library/Logs/mrm-refresh.log`. Verdicts and corrections are inline per finding.

**Post-verification totals: 0 critical · 12 high · 15 medium · 6 low** (33 findings).
Scorecard: 29 confirmed (most with exact number matches), 3 partially confirmed/downgraded
(A6, A8, A12), 1 largely refuted (C10).

Reviewer C's verdict stands after verification: *"Not publish-ready for a wide traffic spike."*

Raw reviewer outputs: session scratchpad `review-calculations.md`, `review-logic-bugs.md`,
`review-publish-readiness.md`.

---

## A. Calculations & data accuracy

### A1. HIGH — completion-photo path overrides contradictory PQC progress
**Verdict: CONFIRMED (headline numbers exact; one sub-count corrected).**
`src/lib/data/derive.ts:42-76` — a past-deadline In Progress road is reclassified
`overdue` → `awaiting_closeout` if `pqcPercentProgress===100` OR `pqcCompletedOn!=null` OR
`imagePath!=null`; a photo alone suffices. Recomputed: of 142 would-be-overdue roads, **83 are
reclassified (58.504 km)**, leaving 59 overdue — so the rule removes 58% of would-be-overdue
roads from overdue and the monsoon report. 48 are photo-only. Correction: **6** have known
PQC < 50% (not 8; 9 if counting photo-only roads with no PQC data). Masjid Yasin Marg (5.38%
PQC) reproduces exactly. Fix: require internally consistent evidence — PQC 100% or a non-future
completion date; accept photo alone only when PQC is null/100; classify conflicts separately.

### A2. HIGH — "on-time rate" never compares completion date to deadline
**Verdict: CONFIRMED.** `src/lib/data/aggregate.ts:103-142` — `on_time_rate =
completed/(completed+overdue)` where `completed` is every raw `Completed` with zero date
comparison; no code path anywhere lowers the rate for late delivery. The metric structurally
cannot detect a project finishing 406 days late. Fix: use an actual completion/status-transition
date, or rename to something factual ("completed vs currently overdue share").

### A3. HIGH — impossible temporal records enter accountability aggregates
**Verdict: CONFIRMED (all three numbers exact).** `src/lib/data/validation.ts:50-54` checks only
that status is a known BMC value; no date-consistency check exists. Recomputed: 16 `Completed`
projects (4.499 km) start after the scrape date; 10 future-start `In Progress` projects
(2.405 km) derive as active; 7th Road Khar (start 2026-11-01 > end 2026-05-30) adds 0.35
delivered km. Fix: validate `startDate <= endDate`, flag status-inconsistent future starts,
quarantine from aggregates.

### A4. HIGH — displayed 99.9% join rate is features/features, not project coverage
**Verdict: CONFIRMED.** `src/lib/data/pipeline.ts:489` computes 2403/2405 features = 99.92%;
`DataProvenance.tsx:122` renders it as "Road records are joined … at a 99.9% match rate."
Recomputed real project coverage: 1918/2237 = **85.74%** (88.02% non-Deleted).
`projectsWithGeometry` exists in `meta.counts` but is never rendered. Fix: show both rates,
explain the denominator, enforce a minimum project-coverage rate.

### A5. HIGH — tier-2 join silently drops start date from the composite key
**Verdict: CONFIRMED (one nuance).** Tier-1 key `name|ward|startDate`, tier-2 key `name|ward`
(`pipeline.ts:453-455`); tier-2 fires only when tier-1 fails and requires a *unique* name+ward
match — not a blind guess, but no date corroboration. 291/2403 = 12.1% of joins. Contradicts
README's single-composite-key claim. Nuance: tier counts *are* recorded in `meta.json` notes and
console output — just absent from the UI and README. Fix: refuse mismatched non-null dates;
require corroboration (work code/contractor); surface tier-2 count.

### A6. ~~HIGH~~ LOW — snapshot publish is not atomic on the local filesystem
**Verdict: code CONFIRMED, production impact REFUTED — downgraded.**
`scripts/refresh-data.ts:255-257` does rename files individually. But production is served from
a git commit + Vercel deploy, not the local FS: a mid-rename crash exits non-zero,
`set -euo pipefail` aborts before any commit/deploy, and the next run's dirty-tree guard
(`refresh-and-deploy.sh:24-44`) blocks until manual cleanup. A mixed snapshot cannot reach
production; the exposure is a wedged local working tree. Fix (hygiene): rename atomically or
roll back on failure. (Related freshness/caching concerns live in C5.)

### A7. HIGH — validation cannot catch a semantically corrupt source
**Verdict: CONFIRMED (enumeration corrected).** validation.ts actually checks: project/feature
count floors (2000/2200), known statuses, exact feature property keys, MultiLineString type,
Mumbai bbox, join rate ≥ 0.95, and matched+unmatched ≡ features (the last two were omitted by
the reviewer). Genuinely absent: required-text, date validity, positive lengths, reciprocal
project↔feature references, meta-count recomputation. Deltas exact: floors permit silently
losing **237 projects / 205 features** vs the committed snapshot. Fix: schema + semantic
validation, reciprocal references, recomputed meta assertions, bounded deltas vs previous
snapshot.

### A8. ~~MEDIUM~~ LOW — date normalization applies UTC conversion to civil dates
**Verdict: PARTIAL — latent, downgraded.** The code pattern is real
(`normalization.ts:141-142`: `new Date(text).toISOString().slice(0,10)`), but the committed
data shows no shift signature: 875/2237 start dates land on the 1st of the month — a real
IST→UTC shift would push them to the prior 30th/31st. Test fixtures model BMC dates as
UTC-midnight Z-suffixed, which slices harmlessly. The unparseable→null→active-forever path is
real (quantified in A9). Fix (hardening): parse source formats explicitly, preserve calendar
dates, reject rollovers.

### A9. MEDIUM — In Progress with no end date is classified `active`
**Verdict: CONFIRMED (exact).** `derive.ts:43` — 14 non-Deleted roads / 10.056 km presented as
within deadline when no deadline is known. Fix: add an `unknown_deadline` state.

### A10. MEDIUM — delivered-km excludes awaiting_closeout roads the product calls finished
**Verdict: CONFIRMED (exact).** `aggregate.ts:103-129` — delivered km sums raw `Completed` only.
NCC: 75.66 km delivered (233 roads) + 20 awaiting-closeout roads worth 12.439 km excluded
(~16% understatement). Fix: include verified closeout roads or relabel "BMC status: Completed
km". Decide completion semantics once, jointly with A1.

### A11. MEDIUM — StatsBar contractor KPI contradicts its own tooltip
**Verdict: CONFIRMED (example reproduced exactly).** Contractor KPI feeds from dossier scope
(ward+contractor filters only, `page.tsx:131-150`); all other KPIs feed from fully filtered
projects. With Overdue-only selected: 59 visible projects, 6 contractors — KPI shows 9. Tooltip
says "currently in view." Fix: compute from `filteredProjects`.

### A12. ~~MEDIUM~~ LOW — empty/one-point lines accepted as joined geometry
**Verdict: PARTIAL — downgraded.** Pipeline/validation do accept zero-line MultiLineStrings and
one-point lines, and such features can join. Correction: near-me distance is Infinity only for
*empty* geometries; one-point lines yield a finite haversine. Current data verified clean (min
1 line/feature, min 2 points/line). Fix (hardening): require ≥2 distinct finite points per line.

## B. Application logic & bugs

### B1. HIGH — tenders are always labeled "Open"; closing dates never checked
**Verdict: CONFIRMED.** `TenderPanel.tsx:21-30` renders "Open tenders" with `tenders.length`;
no closing-date or age check anywhere; `load.ts:77` discards `scrapedAt`. Shipped tender
`2026_MCGM_1299887_2` closed 2026-07-06, still counted (the other two close today, 07-11).
Fix: keep the timestamp, parse closing dates as IST, filter or label expired tenders.

### B2. HIGH — `?road=` deep links open Deleted projects as "ON HOLD"
**Verdict: CONFIRMED (one nuance).** `page.tsx:271-283` reads `?road=` with no Deleted check;
`projectById` includes all 58 Deleted projects — all deep-linkable; `deriveDisruption` maps
Deleted → `on_hold` → prominent ON HOLD badge. Nuance: the panel's "BMC Status" detail row still
shows raw "Deleted." Fix: reject Deleted IDs before selection; make Deleted non-displayable in
`deriveDisruption`.

### B3. HIGH — filter changes don't reconcile the open road selection
**Verdict: CONFIRMED (both paths).** Selection is only cleared when the id vanishes from
`projectById` (`page.tsx:278-283`), which filtering never causes. Filtered-out selected roads
disappear from the map while the panel stays open; Near Me receives *unfiltered* roads data
(`MumbaiMap.tsx:263`) and can select an excluded road. Fix: close or explicitly mark
out-of-filter selections.

### B4. MEDIUM — tender outage indistinguishable from "no tenders published"
**Verdict: CONFIRMED.** `load.ts:65-87` catches all non-abort errors → `[]` + console.warn;
dashboard `dataError` covers only projects/meta. Same empty state for outage and genuine
absence. Fix: per-dataset availability metadata; render "unavailable" distinctly.

### B5. MEDIUM — road deep links are one-way
**Verdict: CONFIRMED.** `?road=` read once on mount; zero URL writes anywhere in app code
(rg: no router.push/replace or pushState outside tests). Selection change and close never touch
the URL. Fix: URL-backed selection via `router.replace`.

### B6. MEDIUM — search ignores IME composition
**Verdict: CONFIRMED.** `SearchNavigator.tsx:225-253` — no `isComposing`/`keyCode 229` guard;
arrows and Enter hijack the dropdown mid-composition. Relevant for Marathi/Hindi input. Fix:
bail on composition events.

### B7. MEDIUM — geolocation race overwrites newer place-search selection
**Verdict: CONFIRMED.** `NearMeRoadsControl.tsx:192-213` — success callback unconditionally
overwrites the active point; only guards are `isLocating` (concurrency, not staleness) and a
pre-async dismiss. Race window up to the 10 s geolocation timeout. Fix: generation token; ignore
stale callbacks.

### B8. MEDIUM — "inside Greater Mumbai" is a rectangle that includes Vashi
**Verdict: CONFIRMED.** `NearMeRoadsControl.tsx:25-30,481-488` — bbox lng 72.7–73.2, lat
18.8–19.4; Vashi (19.077, 72.999) passes. Fix: municipal-boundary polygon; rectangle only as
fast rejection.

### B9. MEDIUM — tender rows have no source links
**Verdict: CONFIRMED (caveat).** Scraper extracts and fetches `detailHref`
(`refresh-tenders.ts:39,79,266`) but `mergeActiveTender` drops it; `ActiveTender` has no URL
field; TenderPanel renders zero anchors. Caveat: the dropped href is session-scoped (`sp=`
token) — persist a stable tender-ID search URL instead of the raw href.

### B10. LOW — status rollover happens up to an hour after IST midnight
**Verdict: CONFIRMED.** `page.tsx:117-123` — hourly interval anchored to mount; no
midnight alignment, no visibilitychange recheck. Fix: schedule at IST midnight +
`visibilitychange` refresh.

## C. Publish-readiness under traffic

### C1. HIGH — deploy is not an idempotent, verifiable release transaction
**Verdict: CONFIRMED — with an important extra insight.** `refresh-and-deploy.sh:55-67` —
push retried 3× with no fetch/reconcile (theoretical for a single pusher), then an unbounded
`vercel --prod` with no commit-to-deploy verification or health check. Log recount confirms:
39 build starts across 7 refresh commits, 4 `read ETIMEDOUT` on api.vercel.com + 55 polling
errors, only 2 "refresh + deploy complete" markers. Key insight: 37/39 builds *completed on
Vercel's side* — the CLI's event-polling timeouts make successful deploys exit non-zero, so the
script fires **false failure notifications on deploys that actually succeeded**. Fix: single
release authority (push, then poll Vercel for that SHA, then verify production `meta.json`),
bounded timeout, treat polling failure as unknown-not-failed.

### C2. HIGH — daily-freshness SLA rests on one Mac with local-only alerts
**Verdict: CONFIRMED (stronger than claimed).** `notify_failure` is only a local `osascript`
notification; no remote alerting anywhere. And the UI *does* advertise freshness:
`AboutPanel.tsx:173` and `DataProvenance.tsx:87-89` say "refreshed daily · last refreshed."
Fix: external freshness monitor on production `meta.scrapedAt`, remote alerting, visible
stale-data banner after 36–48 h.

### C3. HIGH — CARTO basemap tiles used without a documented license/grant
**Verdict: CONFIRMED.** `MumbaiMap.tsx:36-39,311-315` — anonymous `basemaps.cartocdn.com`, no
key/token/config anywhere, no `tileerror` handler → blank basemap on failure with no recovery.
Fix: obtain a grant or switch provider; add tile-error handling and fallback.

### C4. MEDIUM — Next.js 14 is out of support
**Verdict: CONFIRMED.** `next@14.2.35` + matching eslint-config-next pinned. Fix: upgrade to a
supported major; evaluate `output: "export"`.

### C5. MEDIUM — data files fetched via independent, unversioned URLs
**Verdict: CONFIRMED (materiality mild).** Five unversioned `/data/*.json` fetches
(`load.ts:43-79`); `next.config.mjs` headers are security-only, `vercel.json` is framework-only
— default must-revalidate caching applies. Mixed-deployment snapshots possible around alias
changes. Fix: versioned `/data/<snapshot-id>/` + immutable caching + tiny `current.json`
manifest.

### C6. MEDIUM — every filter/selection/theme change rebuilds all Leaflet layers
**Verdict: CONFIRMED.** `filterKey` includes filters + selected road + date + theme
(`MumbaiMap.tsx:131-141`) and is the `<GeoJSON key>` (line 257) — clicking a road remounts the
entire layer set (2,405 features recounted) even though per-feature styling exists. Fix: build
the layer once, restyle incrementally by project ID.

### C7. MEDIUM — public Photon demo server can't take burst traffic
**Verdict: CONFIRMED.** `geocode.ts:19-24,191-200` — direct client calls to photon.komoot.io,
50-entry per-tab Map cache, 6 s timeout, no backoff/429 handling, no shared cache. Fix: private
Photon instance or contracted geocoder; if proxying, shared cache + rate limits.

### C8. MEDIUM — transient data-fetch failures are permanent for the session
**Verdict: CONFIRMED.** `load.ts:15-47` (Promise.all, no retry), `page.tsx:93-115,357-360`
(one-shot effect, error state with no Retry button), `MumbaiMap.tsx:95-110,240-248` (same for
geometry); no online/visibilitychange recovery anywhere in the runtime path. Fix: bounded retry
with jitter + "Try again" + online/visibility recovery.

### C9. MEDIUM — JS failure leaves an infinite "Loading dashboard data"
**Verdict: CONFIRMED (wording corrected).** No `error.tsx`/`global-error.tsx`/`<noscript>`
anywhere in `src/app`; the dynamic map import has a loading fallback but no error fallback.
Correction: header chrome does SSR — but the entire data view is client-only, so JS failure
still yields a permanent loading state. Fix: server-render a status summary + links to static
reports; add `app/error.tsx` and `<noscript>`.

### C10. ~~MEDIUM~~ LOW — build-only tooling ships in the app package
**Verdict: LARGELY REFUTED — downgraded.** The claim "only imported by scripts/, never by src/"
is false for 3 of 5 packages: `@anthropic-ai/sdk`, `pdfjs-dist`, and `canvas` are imported by
`src/lib/pdf/*` (which is itself consumed only by the tender PDF CLI). None of the five reach
the client bundle (verified). What survives: `@types/leaflet` belongs in devDependencies, and
splitting script tooling into a separate package remains reasonable hygiene. Materiality low —
moving deps wouldn't change the shipped bundle or install behavior.

### C11. LOW — production CSP allows `'unsafe-inline'` scripts
**Verdict: CONFIRMED (nuance).** `next.config.mjs:3-6` — prod `script-src 'self'
'unsafe-inline'`; `'unsafe-eval'` is dev-only. A code comment documents the two inline bootstrap
scripts (theme + side-panel) that motivate it. Fix: nonce/hash those two scripts; add violation
reporting.

---

## Verified correct under attack

The reviewers' claimed-correct areas were spot-checked during verification and held:

- **Deleted exclusion** is consistent across dashboard, StatsBar, dossiers, ward reports,
  monsoon report, CSV/search, and near-me (sole gap: the B2 deep-link path).
- **Dossier filter invariant** ("area filters scope, status filters don't") implemented as
  documented; A11's StatsBar KPI is the one exception.
- **Distance/IST/monsoon math**: haversine, local projection, inclusive 3 km, IST today via
  `Intl.DateTimeFormat` Asia/Kolkata, inclusive end-date day, 31 May monsoon boundary — all
  independently re-verified correct.
- **XSS containment** of BMC-sourced strings; **Photon request hygiene** (abort + isCurrent
  guard); **ward slugs/hydration**; **no client/data leakage** (no script-only deps in client
  chunks, no keys in data, `noopener noreferrer` on `_blank` links, attributions present).
