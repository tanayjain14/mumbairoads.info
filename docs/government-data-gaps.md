# Gaps in Mumbai's Public Road Infrastructure Data

A running field report of what BMC (Brihanmumbai Municipal Corporation) publishes about its
roads, what it does *not*, and where the public data is broken, stale, or misleading. Every
claim here was verified against a live source on the date noted, so it can be checked again.

This document is maintained alongside the Mumbai Roads Monitor dashboard
(<https://mumbairoadsmonitor.vercel.app>) and is updated whenever we find a new gap.

**Last updated:** 2026-07-04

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

- **What exists:** The public dashboard is backed by a JSON API:
  - Projects: `https://roads.mcgm.gov.in:3000/api/publicdashboard`
  - Road geometry: `.../api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`
- **The gaps:**
  - It is served on a non-standard port (`:3000`) with a **self-signed TLS certificate**,
    so standard clients reject it without disabling certificate validation.
  - There is **no documentation, no version, no stated update cadence, and no terms of
    use** — the endpoint shape (e.g. the literal
    `getpublicdashboardwithstartedafter01oct2025roadlayer` route name) is the only
    "spec" there is.
  - There is no obvious change log; consumers must diff snapshots to detect updates.

Verified 2026-07-04: both endpoints return data; the projects endpoint returns a
`{status, message, count, data:[...]}` envelope.

**Why it matters:** An undocumented endpoint on a self-signed port can be changed or
retired without notice, and its very fragility discourages the independent reuse that would
create accountability.

---

## 5. Road records omit financials — no cost, no contract value

**Severity: Blocking (for financial accountability)**

- **Expected:** For a road project you would expect at least an estimated cost or awarded
  contract value, enabling basic metrics like rupees-per-kilometre.
- **Actual:** Each project record contains **only** these fields:
  `roadName, contractorName, ward, length, width, status, startDate, endDate,
  completedRaodImagePath, source`. There is **no cost, budget, tender value, or work-order
  amount anywhere in the roads dataset.**
- The money exists in a *different* silo — tender and work-order documents on the
  procurement portals (mahatenders.gov.in, BMC tenders) — which are not linked to the
  dashboard's road records by any shared identifier that is exposed publicly.

Verified 2026-07-04 against the live projects API (full field list above; zero cost-like
fields).

**Why it matters:** You can see *which* road a contractor is building and whether it's
late, but not *how much public money* it costs. Cost-per-km comparison across contractors —
the single most powerful accountability metric — is impossible from the published road data
alone. (The `contractorName` field even carries a trailing contract/work code like
`W-421`, hinting the money data exists internally keyed to these codes; it is just not
published alongside the road.)

---

## 6. Tender documents are browsable but not machine-readable; downloads are CAPTCHA-gated

**Severity: Partial**

- **What exists:** BMC road tenders are published on the Maharashtra Government
  e-procurement portal, mahatenders.gov.in (NIC eProcurement).
- **The gaps (from our own scraping attempt — see `docs/tender-scraping-findings.md`):**
  tender *listings* are browsable, but the actual tender **PDF downloads are behind a
  CAPTCHA**, so there is no reliable automated path to the detailed scope/value of each
  tender. Award-of-contract data (who won, at what value) is not published in an easily
  machine-readable form linked to the road projects.

**Why it matters:** The open-tender pipeline (what work is coming, at what estimated cost)
and the award pipeline (who won each contract) are the two things a citizen most needs to
follow the money — and both are gated behind a portal designed for one-off human browsing,
not transparency at scale.

*(Under active investigation — this section will be updated with verified fetch results.)*

---

## 7. No public link from a road to the official responsible for it

**Severity: Blocking**

- **Expected:** For each road (or at least each ward), a way to reach the specific BMC
  official or ward office accountable for the work — the people a citizen would email or
  petition.
- **Actual:** The roads dataset names the *contractor* but never a *BMC official or office*.
  There is no published mapping from a road/contract package to the Executive Engineer,
  ward Assistant Commissioner, or nodal officer responsible for it.

**Why it matters:** Contractors answer to BMC, and BMC officials answer to citizens. Naming
only the contractor stops the accountability chain one link short of the public servants
who award and supervise the work.

*(Under active investigation — feasibility of ward-office-level attribution from public
directories is being verified; this section will be updated with what is actually
publicly available.)*

---

## 8. Upstream data-entry errors flow straight through, unlabelled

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
handle these independently — most won't, and will silently repeat the error.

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

The core road-progress data is trustworthy. The gaps are around **money, potholes,
officials, and the fragile/undocumented plumbing** that makes the good data hard to reach.

---

## Change log

- **2026-07-04** — Initial report. Gaps 1–8 documented and verified. Sections 6 and 7 flagged
  as under active investigation.
