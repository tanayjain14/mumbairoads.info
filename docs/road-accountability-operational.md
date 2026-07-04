# Operational Reference: BMC Road Contract Accountability

Operational (not technical) reference for the Mumbai Roads Monitor project: how BMC awards
and supervises road contracts, and how far a road can be attributed to a responsible
**office** using only public data. Separate from `docs/government-data-gaps.md` (which is
strictly about technical data gaps).

This is a research/feasibility record, not a shipped feature. All URLs verified **2026-07-04**.
Claims are **[verified]** (primary source read) or **[inference]**.

---

## Headline feasibility verdict

The BMC roads API exposes **no responsible-official field** — only the contractor. Per-road
attribution to a *named individual* is **not possible** from public data without RTI or
manual PDF mining, and publishing junior officers' names carries doxxing/defamation risk.

But per-road attribution to a responsible **office** is feasible and defensible, because
every road has a ward and BMC publishes an official ward-office directory.

### Granularity ladder (what a citizen site can defensibly publish)

| Level | Attribution | Public source? | Recommend |
|---|---|---|---|
| 1 | Contractor + package code (`W-`/`E-`) | In our data | ✅ have it |
| 2 | Ward Assistant Commissioner office (`ac.<code>@mcgm.gov.in` + address) | Official PDF directory | ✅ add |
| 3 | Zone Dy. Chief Engineer (Roads) — City / E-Suburbs / W-Suburbs | By designation only | ⚠️ office-level ok |
| 4 | Program owners: CE (Roads & Traffic), AMC (Projects) | By designation | ⚠️ fixed footer |
| 5 | Named per-package Executive Engineer for a specific road | Not machine-mapped | ❌ don't |

**Recommended:** per road, show the contractor + package code we already have, plus the
ward Assistant Commissioner *office* contact as the accountable escalation point ("office of
record"), plus a fixed footer naming city-level owners by **designation**. Optionally
annotate the zone (City/ES/WS) inferred from ward + package prefix. Never publish individual
junior engineers' names.

---

## Procurement & supervision chain

Statutory frame: Mumbai Municipal Corporation Act, 1888. [verified]

```
PROCUREMENT (award)
  Ward/Zone Executive Engineer (Roads)  → prepares estimate, floats e-tender (SRM 3-packet)
        │
  Dy. Chief Engineer (Roads) — zone: City / Eastern Suburbs / Western Suburbs → tech scrutiny
        │
  Chief Engineer (Roads & Traffic)  → consolidates, recommends
        │
  Additional Municipal Commissioner (Projects)  → [Abhijit Bangar, 2025] program owner
        │
  Municipal Commissioner  → [Bhushan Gagrani, 2025] approves up to statutory limit
        │
  Standing Committee  → approves above Commissioner's limit
  (councillor body dissolved since 2022; Commissioner/Administrator exercises its powers [inference])

SUPERVISION (execution)
  Central axis:  CE (Roads & Traffic) ─ Dy.Ch.E.(Roads, by zone) ─ Executive Engineer ─ AE ─ Sub Engineer
       (the ₹17,000cr concretisation runs on THIS central axis, not ward maintenance staff)
  Ward axis:     Assistant Commissioner (ward) ─ ward EE ─ AE (Maintenance & Repair) ─ sub-engineer
       (routine roads/potholes AND the citizen-facing escalation point)
```

Approval threshold: historically Commissioner up to ~₹20 lakh, above → Standing Committee
[verified secondary]; the current crore-level limit is **unconfirmed** from a primary
source — treat the exact number as unverified. The 3-packet SRM e-tender mechanics, Class
I(A) contractor registration, 2% security deposit are **[verified]** from BMC tender PDFs.

Cleanest public statement of where accountability sits: BMC's March 2025 digging-ban order
was addressed to "the **Chief Engineer (Roads) and the Assistant Municipal Commissioners of
all 25 ward offices**." [verified — Business Standard / Moneylife]

---

## Per-ward contact data (official, published)

Source PDF (dated 19.09.2017, still the linked directory): "Address & E-mail ID's of Ward
Assistant Commissioner/CFC" —
`portal.mcgm.gov.in/.../CFC/Address and E-mail ID's of Ward Assistant Commissioner & CFC(Modified File).pdf`

Pattern `ac.<code>@mcgm.gov.in`, with irregular codes for a few wards. All 24 wards
[verified]:

| Ward | AC email | Ward | AC email |
|---|---|---|---|
| A | ac.a@mcgm.gov.in | K/W | ac.kw@mcgm.gov.in |
| B | ac.b@mcgm.gov.in | P/S | ac.ps@mcgm.gov.in |
| C | ac.c@mcgm.gov.in | P/N | ac.pn@mcgm.gov.in |
| D | ac.d@mcgm.gov.in | R/S | ac.rs@mcgm.gov.in |
| E | ac.e@mcgm.gov.in | R/C | ac.rc@mcgm.gov.in |
| F/S | ac.fs@mcgm.gov.in | R/N | ac.rn@mcgm.gov.in |
| F/N | ac.fn@mcgm.gov.in | L | ac.l@mcgm.gov.in |
| G/S | ac.gs@mcgm.gov.in | M/E | ac.meast@mcgm.gov.in |
| G/N | ac.gn@mcgm.gov.in | M/W | ac.mw@mcgm.gov.in |
| H/E | ac.heast@mcgm.gov.in | N | ac.n@mcgm.gov.in |
| H/W | ac.hw@mcgm.gov.in | S | ac.s@mcgm.gov.in |
| K/E | ac.ke@mcgm.gov.in | T | ac.t@mcgm.gov.in |

Our ward codes (`M/E`, `H/W`, `K/W` …) map cleanly, but the email exceptions (`heast`,
`meast`) must be **hard-coded, not templated**. The PDF also carries each ward office's
full street address.

Ward-level *engineer* emails exist but are **not road-specific** (e.g. K/West lists
`ae01maint.kw@mcgm.gov.in` Maintenance engineers, no "Roads" section — concretisation roads
are run centrally). Central contacts: helpline **1916**; Municipal Commissioner
**mc@mcgm.gov.in** [verified]. Named per-ward officers live on `qlac<ward>ward` portal pages
that fail to render ("iView not compatible") — names are not reliably machine-fetchable.

---

## Contractor / package codes in our data

The `contractorName` field embeds a Western/Eastern package code for several prime firms:
`M/s NCC Ltd. W-421`, `M/s Megha Engineering... W-414`, `M/s Dineshchandra Ramchandra
Agrawal Infracon... W-415`, `M/s. Eagle Infra India... E-289`. `W`/`E` = Western/Eastern
package; corroborates the zone. The 10 distinct contractor strings are essentially the
prime contractors across both concretisation phases. [verified]

---

## Sources (all verified 2026-07-04)

- Roads dashboard API field inspection: `roads.mcgm.gov.in:3000/api/publicdashboard` — [verified, primary]
- Ward AC address/email directory PDF (19.09.2017) — [verified, text-extracted]
- Ward K/West location-wise employee email list PDF — [verified]
- BMC e-tender PDFs showing Dy.Ch.E.(Roads)/CE(Roads & Tr.) signature block — [verified]
- Standing Committee / Commissioner threshold: bmcelections.com "Know Your BMC"; Wikipedia BMC — [verified secondary; exact current limit unconfirmed]
- AMC(Projects) Abhijit Bangar / concretisation program: @mybmc; constructionworld.in — [verified secondary]
- Digging ban → CE(Roads) + all ward ACs: business-standard.com, moneylife.in (2025-03) — [verified secondary]
- Escalation ladder (AE Maint. → EE → Lokshahi Din → RTI PIO → First Appellate Authority → State IC): ward RTI manuals; complainthub.org — [verified]

**Portal caveat:** individual ward officer pages (`qlac<ward>ward`) and the CE Roads office
page (`qlroadmainoffice`) return "iView not compatible" and cannot be scraped — current
*named* officers/phones are not reliably machine-fetchable; only office emails/addresses
(from the PDFs) are.
