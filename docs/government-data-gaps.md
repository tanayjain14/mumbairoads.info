# Gaps in Mumbai's Public Road Infrastructure Data

A running field report of the **technical gaps** in BMC's (Brihanmumbai Municipal
Corporation) public road-data architecture — what is broken, stale, undocumented, or
missing at the data/plumbing level. Every claim was verified against a live source on the
date noted, so it can be checked again.

Scope note: this document is about **technical** gaps in how BMC publishes road data —
dead endpoints, undocumented APIs, missing fields, broken domains. Operational questions
(who awards contracts, which official is accountable, how tenders are run) live in a
separate operational reference, not here.

Maintained alongside the Mumbai Roads Monitor dashboard
(<https://mumbairoadsmonitor.vercel.app>) and updated whenever we find a new gap.

**Last updated:** 2026-07-11

---

## How to read this

Each gap has: what we expected, what actually exists, the exact link, the date we last
verified it, and why it matters for a citizen trying to hold the city accountable.

Severity is from a citizen's point of view, not a technical one:

- **Blocking** — a citizen simply cannot get this information anywhere public.
- **Broken** — the information is supposed to be public but the access point is dead,
  wrong, or unusable.
- **Partial** — some of it is public, but not enough to act on.

---

## 1. There is no public map or list of reported potholes

**Severity: Blocking**

- **Expected:** A public "all potholes in Mumbai" view — reported, in-progress, fixed —
  given BMC's repeated promises of a "live public dashboard."
- **Actual:** Pothole reporting was folded into the **MyBMC MARG** app (which absorbed the
  earlier *Pothole QuickFix* app). It is **app-only** (Android/iOS). A citizen can see the
  status of *their own* complaint inside the app; there is no public, city-wide view of all
  potholes.
- **The "Pothole QuickFix Dashboard"** advertised on BMC's portal shows an "under
  maintenance" banner and has no reachable public URL.
- **Report a pothole (this works):** MyBMC MARG app, or WhatsApp chatbot **+91 8999228999**
  (send "Pothole" / "खड्डा"), or helpline **1916**.

Verified 2026-07-04:
- `marg.mcgm.gov.in` → serves only a default Apache Tomcat install page (no web app).
- `potholes.mcgm.gov.in` → does not resolve (DNS).
- Pothole QuickFix app: <https://play.google.com/store/apps/details?id=com.bmc.potholequickfix>

**Why it matters:** Without a public feed there is no way to independently measure how many
potholes are reported vs. fixed, or how long repairs actually take against BMC's promised
48-hour SLA. Accountability depends on the very data that is locked inside an app.

---

## 2. A former official pothole-complaint domain has lapsed

**Severity: Broken**

- **Expected:** `mybmcpotholefixit.com` — BMC's 2019 pothole-complaint portal, cited in
  press as an official channel and reportedly used again during the 2024 monsoon — to be a
  government site or a clean redirect.
- **Actual:** The domain no longer serves BMC content. It immediately redirects to a
  generic parked "/lander" page. This is a lapsed government-branded domain: a citizen
  following an old link or press reference lands on a non-government page, and the domain
  could be re-registered by anyone.

Verified 2026-07-04: `https://www.mybmcpotholefixit.com/` → HTTP 200, body is
`window.location.href="/lander"` (domain-parking lander), no BMC content.

**Why it matters:** Dead official domains are a phishing and misinformation risk. Citizens
cannot tell a lapsed government link from a live one.

---

## 3. The roads dashboard is served from an unconfigured domain root

**Severity: Broken (cosmetic, but confusing)**

- **Expected:** Visiting `roads.mcgm.gov.in` to show BMC's road dashboard.
- **Actual:** The bare domain root returns the **default "IIS Windows Server" welcome
  page** — the placeholder page a web server shows when nothing has been configured. The
  real dashboard lives one path deeper.
- **Correct public dashboard:** <https://roads.mcgm.gov.in/publicdashboard/>
  (titled "Roads Monitoring System").

Verified 2026-07-04:
- `https://roads.mcgm.gov.in/` → IIS default page.
- `https://roads.mcgm.gov.in/publicdashboard` → 301 redirect to `/publicdashboard/`,
  which serves the actual dashboard.

**Why it matters:** A citizen who types the obvious address sees a blank server page and
reasonably concludes there is no dashboard at all. The useful URL is undiscoverable from
the root.

---

## 4. The roads API is undocumented, unversioned, and served over a self-signed certificate

**Severity: Partial**

- **What exists:** The public dashboard is backed by a JSON API on a non-standard port.
- **The gaps:**
  - It is served on port `:3000` with a **self-signed TLS certificate**, so standard
    clients reject it without disabling certificate validation.
  - There is **no documentation, no version, no stated update cadence, and no terms of
    use** — the endpoint route name is the only "spec" there is.
  - There is no obvious change log; consumers must diff snapshots to detect updates.

Verified 2026-07-04: the projects endpoint returns a `{status, message, count, data:[...]}`
envelope with 2,237 records.

**Why it matters:** An undocumented endpoint on a self-signed port can be changed or
retired without notice, and its very fragility discourages the independent reuse that would
create accountability. (For that reason this dashboard deliberately does not advertise the
raw endpoint — it links citizens to BMC's human dashboard page instead.)

---

## 5. Road records omit financials — no cost, no contract value

**Severity: Blocking (for financial accountability)**

- **Expected:** For a road project you would expect at least an estimated cost or awarded
  contract value, enabling basic metrics like rupees-per-kilometre.
- **Actual:** Each project record contains **only** these fields:
  `roadName, contractorName, ward, length, width, status, startDate, endDate,
  estimatedCompletionDate, completedRaodImagePath, source`. There is **no cost, budget,
  tender value, or work-order amount anywhere in the roads dataset.**
- The money exists in a *different* silo — tender and work-order documents on the
  procurement portals — which are not linked to the dashboard's road records by any shared
  identifier that is exposed publicly.

Verified 2026-07-04 against the live projects API (full field list above; zero cost-like
fields).

**Why it matters:** You can see *which* road a contractor is building and whether it's
late, but not *how much public money* it costs. Cost-per-km comparison across contractors —
a key accountability metric — is impossible from the published road data alone. (The `contractorName` field even carries a trailing contract/work code like `W-421`,
hinting the money data exists internally keyed to these codes; it is just not published
alongside the road.)

---

## 6. Awarded-contract values are not published in machine-readable form

**Severity: Partial**

- **What exists:** BMC road tenders are published on the Maharashtra Government
  e-procurement portal, mahatenders.gov.in (NIC eProcurement). Active/open tender listings
  and their estimated values are publicly retrievable.
- **The gap:** the **Award-of-Contract (AOC) data** — who won, at what final value — is
  CAPTCHA-gated with no machine-readable path, and the tender document PDFs (NIT/BOQ) are
  likewise CAPTCHA-gated. So the final rupee value actually paid per contract is not
  publicly machine-readable.

**Why it matters:** Award value per contract package is exactly the number needed to compute
cost-per-kilometre. Citizens can see what's being tendered, but not what the city ultimately
paid — that figure stays behind a CAPTCHA.

Verified 2026-07-04. (Retrieval mechanics and worked examples are feature research, kept in
`docs/tender-scraping-findings.md`, not here.)

---

## 7. Upstream data-entry errors flow straight through, unlabelled

**Severity: Partial**

BMC's own data contains occasional entry errors that any consumer inherits. These are BMC's
errors, not the dashboard's, but BMC provides no error flags or corrections:

- A road ("Trolly Line Road", Bhandup East) is tagged with a work code (`C-322`) that
  belongs to a **different contractor** everywhere else in the dataset — an apparent
  data-entry slip in BMC's records.
- At least one project carries an impossible start year (`0206`).
- ~29 road names carry stray leading/trailing whitespace in BMC's records.

Verified 2026-07-04 during the Mumbai Roads Monitor data-integrity audit (full-population
check of 2,237 projects).

**Why it matters:** Small upstream errors can misattribute a contract to the wrong party.
Because BMC publishes no corrections mechanism, every downstream user must detect and
handle these independently.

---

## 8. Project dates are bulk programme milestones, and status lags physical completion

**Severity: Partial (distorts how "late" reads)**

Two related data-quality issues in BMC's project records, both of which a naive reading gets
wrong:

- **End dates are administrative deadlines, not per-road estimates.** Among 340 In-Progress
  roads, **90 (26%) end exactly on 31 May 2026** (the monsoon deadline), with further clusters
  on 31 May 2027 (49), 31 Dec 2026 (38), and 31 Mar 2027 (21). BMC stamps roads with programme
  milestone dates en masse rather than estimating each road.
- **Phase windows aren't real sequential sub-schedules.** The excavation and ducting planned
  windows are *identical* on ~17% of roads (50/291) and heavily overlap on most of the rest —
  the same coarse outer window repeated across phases. So a phase showing "30 Nov 2023 → 30 Nov
  2025" does not mean excavation physically takes two years.
- **Status lags physical completion.** 34 In-Progress roads report **PQC (Pavement Quality
  Concrete — the final concrete road surface) at 100%**; of those, 28 are already past their end
  date and 32 carry no recorded completion date. The concrete is laid, but BMC still lists the
  project as In Progress.

Verified 2026-07-04 against the served snapshot.

**Why it matters:** deriving "overdue" purely from status + end date can **over-state a
contractor's delay** for roads whose concrete is already down — a road can read "overdue by 400
days" while its PQC is 100%. This dashboard therefore distinguishes those cases (concrete laid,
pending BMC closeout) rather than lumping them with genuinely delayed work.

---

## 9. Completion evidence is self-contradictory: photos are bulk uploads, progress fields disagree

**Severity: Partial (poisons any completion heuristic)**

BMC publishes three signals that look like completion evidence. Audited against the full
2026-07-06 snapshot, only one of them survives:

- **Completion photos are bulk uploads, not completion records.** The upload timestamp is
  embedded in each photo filename (epoch milliseconds). Every photo in the dataset was
  uploaded between **1 Jul and 29 Aug 2025** — 920 of the 1,298 photos on Completed roads in
  July 2025 alone, and a median of **311 days before the road's own end date**. Photos also
  appear on **38% of active (not-yet-due) roads, 45% of on-hold roads, and one Not Started
  road**. A photo correlates with completion but does not mean *this* road is finished.
- **`completionDateOfPQC` contradicts its own progress field.** Of 14 roads carrying the
  date, **12 report PQC below 100%** (one as low as 8.33%), and **3 dates were in the future**
  at scrape time. Conversely, only 2 of 34 PQC=100 roads carry the date at all — the fields
  are maintained asynchronously.
- **`pqcPercentProgress` = 100 is the one reliable signal** — no internal contradictions
  found across the dataset.
- **No actual completion date is published anywhere.** The schema has planned windows and an
  *estimated* completion date, but no field records when a road actually finished (or when
  its status flipped to Completed). On-time delivery is therefore **unmeasurable** from the
  published data — any "on-time rate" computed from it is fiction.

Verified 2026-07-11 (full-population audit of 2,237 projects; photo timestamps parsed from
all 1,455 image filenames).

**Why it matters:** any consumer that treats a photo or a completion date as proof of finished
work will systematically under-count late roads. This dashboard now accepts only PQC=100 as
completion evidence and flags the other signals as "conflicting BMC evidence."

---

## 10. Start dates are rescheduled planning windows, not work-start records

**Severity: Partial (silently rewrites history)**

- **Expected:** `startDate` records when work on a road began.
- **Actual:** BMC reschedules the official window *in place*, overwriting prior dates. In the
  2026-07-06 snapshot, **131 of 279 roads with phase timelines show planned or completed
  phase activity predating their own `startDate`**. 26 roads carry Oct–Nov 2026 start dates
  (the next construction season) while their status says `Completed` (16) or `In Progress`
  with real recorded progress (8 of 10, up to 100% PQC) — the work happened, then the window
  was moved under it. Two records even have `startDate` after `endDate`, and one timeline
  carries the year `0025`.

Verified 2026-07-11 against the served snapshot; per-workCode analysis confirmed dates are
road-level values, not package-level blankets.

**Why it matters:** a naive reader computes "completed before it started" or treats a
future-start road as not yet underway. Dates must be read as *the currently scheduled
window*; the actual history is silently destroyed on each reschedule, and only snapshot
diffing can recover it.

---

## What works well (for balance)

Not everything is broken. Credit where due, verified 2026-07-04:

- The **road projects API is genuinely open** and returns the full ~2,237-project dataset
  with contractor, ward, dates, status, and dimensions — richer than most Indian civic
  data.
- It includes **completion photographs** (`completedRaodImagePath`) for finished work — a
  real transparency feature.
- The data appears to **refresh daily** and, in our audit window, showed **zero drift**
  between BMC's live source and the served snapshot.
- Contractor names, though messy (work-code suffixes, punctuation variants), are
  **internally consistent** enough to canonicalize reliably.

The core road-progress data is trustworthy. The gaps are around **money, potholes, and the
fragile/undocumented plumbing** that makes the good data hard to reach.

---

## Change log

- **2026-07-11** — Added §9 (contradictory completion evidence: bulk-uploaded photos,
  `completionDateOfPQC` vs PQC% conflicts, no published completion date) and §10 (start dates
  are rescheduled planning windows), from the pre-publish adversarial audit.
- **2026-07-04** — Initial report. Technical gaps 1–7 documented and verified. Section 6
  (tenders) flagged as under active investigation. (Officials/procurement attribution is an
  *operational* question and lives in a separate reference, not in this technical report.)
