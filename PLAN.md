# Mumbai Roads Monitor — Rebuild, Clean, Ship

## Context

The app (civic accountability dashboard: which Mumbai roads are dug up, which BMC contractor is responsible, are they late) is currently **dead**: its Supabase project was deleted after months of free-tier pause (DNS NXDOMAIN). All data is reproducible — the BMC API is alive (verified today: 2,237 projects, 6.6MB geometry layer) and 5 tender PDFs exist locally.

Goal this session: thermonuclear cleanup → rebuild on a radically simpler architecture → ship features → taste-driven UI overhaul → **live public Vercel URL** with daily-refreshing data. Hard requirements: data complete/accurate/robust/regularly-updating, mobile-friendly, visible data-source transparency.

**Operating model:** Claude (Fable) = manager/planner/reviewer only — writes no product code. Codex CLI agents (`gpt-5.5`, `xhigh` — the configured default) execute in **separate git worktrees**, one per work package. Fable adversarially reviews every package diff before merge, and runs a full **thermo-nuclear-code-quality-review** (skill absorbed as rubric: ambitious structural simplification, delete complexity, no spaghetti) at milestone gates. README/CLAUDE.md updated continuously; commits pushed to GitHub (`tanayjain14/mumbai-roads-monitor`, gh authed) as milestones land.

## Key verified facts driving the design

- BMC road-layer features **embed the full project record** (locationName, workCode, ward, contractor, dates, status, roadType) → the entire fuzzy road↔project matching system is deletable. 100% of the layer's 1,915 unique names appear verbatim in the projects endpoint — but 2,403 named features share those 1,915 names, so joins must use **composite keys** (workCode where present, else name+ward+startDate), never name alone.
- 562/2,237 projects have work-code suffixes in contractorName ("M/s NCC Ltd. W-421") fragmenting contractor identity → canonicalize (strip `/\s*W-\d+/` into `workCode` field). Fixes dossier accuracy.
- No real spatial queries exist anywhere → PostGIS/DB unnecessary. **Decision (user-approved): delete Supabase entirely; static data files in `public/data/`, daily GitHub Action refresh → commit → Vercel auto-redeploy.**
- Geometry payload after stripping bloat (properties duplicate the whole geometry!) + 5–6dp rounding: ~1MB raw, ~250–450KB brotli — fine on 4G.
- Codex CLI 0.142.4 authed, repo trusted. `gh` authed. No vercel CLI (use `npx vercel`; user has account). Taste skill = `npx skills add Leonxlnx/taste-skill` (not yet installed).

## Session setup (first, before any milestone)

1. **Ghostty notifications**: configure a `Notification` hook in `~/.claude/settings.json` via the update-config skill — run `osascript` (or `terminal-notifier` if present) to post a macOS notification whenever Claude waits for input, bypassing tmux's OSC swallowing.
2. **Memory**: save note — thermo-nuclear-code-quality-review skill is run by Fable as reviewer in this project's workflow.
3. Install taste skill (`npx skills add Leonxlnx/taste-skill`) so it's ready for M2.
4. Codex smoke test: one trivial `codex exec` in a scratch worktree to verify sandbox/network flags (`--sandbox workspace-write` + network access config; fallback `danger-full-access` since everything is reviewed).
5. Baseline: `npm ci && npm run test:run && npm run build` (expect green build; runtime is dead — that's M0's job). Create task list (TaskCreate) mirroring milestones.

## M0 — Thermonuclear foundation reset

Fable authors the findings/spec (largely done via recon); Codex executes as 4 packages.

**WP0 — Data contract (single Codex agent on branch, Fable reviews, merge to main first).**
`src/lib/data/types.ts` (Project, RoadFeatureProps, Meta, Tender, DisruptionStatus — trimmed from `src/lib/types.ts`), `src/lib/data/fixtures/` (hand-written 10-project/5-feature fixture pair, incl. deliberate duplicate names), CLAUDE.md paragraph declaring the new architecture so later agents don't resurrect Supabase patterns. This makes WP-A/B/C truly independent.

Then three parallel worktrees:

**WP-A — Data pipeline + Action.** New `scripts/refresh-data.ts`: fetch both BMC endpoints (TLS bypass scoped via undici Agent dispatcher, not global env; 3 retries, 90s timeouts), validate strictly (count floors ≥2,000 projects/≥2,200 features, status enum, bbox in Mumbai, join-match ≥95% — **fail loudly, no partial writes**: temp dir → atomic move), canonicalize contractors + wards, composite-key join, write `public/data/roads.geojson` (slim: geometry + stable feature id only, 5–6dp coords), `projects.json` (all records incl. geometry-less and Deleted-flagged, with `geometryIds`), `meta.json` (scrapedAt, counts, validation report). Extract derivation (`computeDisruptionStatus`/`daysOverdue` from `scripts/cron-refresh.ts:44-71`) into pure `src/lib/data/derive.ts` taking `todayIST` as parameter (IST convention via `Intl` — deterministic on UTC servers) + tests. `.github/workflows/refresh-data.yml`: daily cron 01:30 UTC + workflow_dispatch, `permissions: contents: write`, **unconditional commit** (meta.json always changes → guaranteed daily deploy → derived statuses never freeze; no `[skip ci]` — Vercel must see the push), actions pinned to SHAs. One real run commits live data. Deletes: all old scripts (scrape-bmc, scrape-road-projects, cron-refresh, generate-potholes, seed-db, test-db, audit-fuzzy-match), `scripts/sql/`, `supabase/`, `"refresh"` npm script, `next.config.mjs` experimental block, deps `@supabase/supabase-js`, `mapbox-gl`, `@types/mapbox-gl`, `zustand`, `pdf-lib`. **Sole owner of package.json.**

**WP-B — Frontend cutover.** `page.tsx` + components fetch `/data/*.json` client-side (map: `fetch('/data/roads.geojson')`; never JSON-import the geojson). All filtering/search/sort/dossier-aggregation/CSV-export client-side over ~2.2k records (case-insensitive road+contractor search preserving current semantics; CSV via Blob + UTF-8 BOM, proper quoting). `MumbaiMap`: `preferCanvas: true`, keep keyed-remount pattern (restyle-via-ref only if it janks — no gold-plating), delete "unmatched points at Mumbai center" hack. `RoadDetailPanel`: rebuild as project-detail-from-props (fake potholes/repairs history dies). `TenderPanel` → takes tenders as props. Real "last updated" from `meta.json.scrapedAt` (kill the fake `toLocaleTimeString` at `page.tsx:56`). Delete `src/app/api/**` (+ their tests), `src/lib/supabase.ts`, `src/lib/fuzzy-match.ts` (+test), old `src/lib/types.ts`. Adapt component tests to fixtures; add tests for filter/aggregate/CSV logic. **Must not touch package.json/deps.** Works against WP0 fixtures until merge.

**WP-C — Tender CLI (small).** `scripts/process-tender-pdf.ts` drops Supabase, writes/merges `public/data/tenders.json` (idempotent via existing SHA-256). `src/lib/pdf/summarizer.ts:7` model → **`claude-sonnet-5`**, and handle Sonnet 5 adaptive thinking: `thinking: {type: "disabled"}` for extraction calls or raise `max_tokens` to 4096/8192; sanity-check chunker estimates (~30% more tokens on new tokenizer). Keep tender↔contractor linking via canonicalized names (client-side, WP-B consumes). Reprocess the 5 local PDFs once (verify ANTHROPIC_API_KEY validity first), commit `tenders.json`. **No dep/config changes.**

**Merge order: WP0 → WP-A → WP-C → WP-B** (Fable adversarial review at each merge; B last, rebases over data-only changes).

**Gate 1 — full thermonuclear review by Fable** over the merged tree (rubric: dead concepts remaining? file sizes? spaghetti conditionals? types honest? orchestration minimal?) → fix-list → one Codex fix pass → re-review.

**Deploy v0:** user runs `! npx vercel login`, link project, connect git integration, deploy; **day-one `workflow_dispatch` run of the Action** to prove BMC is reachable from GitHub runners (top risk — fallback: documented local `npx tsx scripts/refresh-data.ts` + push). Push everything to GitHub; README updated to reflect reality.

## M1 — Features (parallel worktrees, after Gate 1)

**F1 — Cost-verification view.** Per-contractor accountability panel: linked tender ₹ vs delivered km vs overdue record ("₹X in tenders, Y km delivered, Z projects late by avg N days"). Pure client-side synthesis of projects.json + tenders.json.

**F2 — Ward report cards.** SSG pages `/ward/[slug]` via `generateStaticParams` from meta ward list; **slug = ward code lowercased, `/`→`-`** (`K/W` → `k-w`) with pure `wardToSlug/slugToWard` in data lib. Content: factual project counts, worst contractors, overdue roads list, "as of <date> IST" (SSG freeze acceptable with guaranteed daily rebuild — no client re-derivation, avoids hydration mismatch). Shareable URLs + OG meta tags; `@vercel/og` images only if time remains.

**F3 — mahatenders.gov.in scraper (timeboxed ~60 min).** Exploratory: discover + download BMC road-works tender PDFs into `data/tenders/`, feed existing pipeline. Government portal, CAPTCHA likely → go/no-go decision with user at timebox end; failure is acceptable, defer gracefully.

Each: own worktree, Fable adversarial review, merge (F1/F2 independent; F3 touches only scripts+data).

## M2 — Taste UI overhaul (single worktree, all features in place)

Direction chosen by the taste skill's principles (user delegated; current dark theme not sacred). Codex brief includes the installed skill's files verbatim + hard constraints: **mobile-first** (side panel → bottom sheet, touch targets, map perf), **data-source transparency** (footer/about: "Data: BMC roads.mcgm.gov.in public dashboard · last updated {meta.scrapedAt}", methodology note, BMC-deleted-projects honesty), dataviz-skill-compliant charts, accessibility preserved (existing ARIA patterns are good — keep them). Fable reviews against the skill rubric with Playwright screenshots (desktop + mobile viewports) before merge.

## M3 — Final gate + ship

Full thermonuclear review of the entire repo → final fix pass → README + CLAUDE.md rewritten to match reality (architecture, commands, data contract; delete nextsteps.md, fold sessions/ into a line or leave) → `npm run test:run` + `npm run build` green, zero lint warnings → production deploy → live-URL verification (see below) → final push.

## Verification

- Per WP: Codex runs relevant tests + `tsc --noEmit`; Fable re-runs `npm run test:run`, `npm run build`, and reads the full diff before merge.
- Data quality (user's hard requirement): refresh script's validation report in meta.json (counts, join-match %, ambiguity, unmatched lists); fixture tests with duplicate-name traps; derivation unit tests with IST boundary cases.
- App: `npm run dev` + Playwright screenshot after M0/M2; manual flows — filter chips → map recolors → stats agree → CSV downloads and opens in Excel (BOM); road click → detail panel; tender tab → contractor link.
- Ops: Action `workflow_dispatch` green run + verify commit lands + Vercel redeploys + site shows new scrapedAt.
- Live URL: map renders on mobile viewport, ward page `k-w` resolves, data timestamp visible.

## Top risks

1. **Join mis-attribution** (duplicate names) → composite keys + validation thresholds + fixture traps. Wrong contractor blamed publicly = credibility-ending.
2. **BMC blocked from GitHub runners** → prove on day one; local-run fallback documented.
3. **Frozen derived statuses** → unconditional daily commit; IST-pinned pure derivation.
4. **Worktree merge collisions** → WP0 contract first, package.json single-owner, fixed merge order.
5. **BMC schema drift** → strict fail-loud validation, no warn-and-continue, atomic writes.

## User-assist moments (I'll prompt at the time)

- `! npx vercel login` + connecting the GitHub repo in Vercel (M0 deploy).
- ANTHROPIC_API_KEY validity check before tender reprocessing (WP-C).
- mahatenders go/no-go at timebox end (F3).
