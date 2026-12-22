# Archived: tender PDF pipeline

Archived on 2026-10-01. The code is kept here so the feature can come back; nothing in the
live app, build, tests, lint, or Vercel deploy reads this folder.

## What it did

This local CLI extracted estimates and proposed work from BMC tender PDFs. The estimates
did not establish what BMC awarded or paid a contractor.

1. `scripts/process-tender-pdf.ts <pdf>` extracted text page by page with `pdfjs-dist`.
2. `src/lib/pdf/chunker.ts` split the pages into semantic sections.
3. `src/lib/pdf/summarizer.ts` summarized each section with Claude using structured outputs,
   then reduced the section summaries into one record: tender number, title, issuing
   authority, contractor, estimated cost, EMD, completion period, bid deadline, work
   location, key specifications, an executive summary, and the scope of work.
4. The record was appended to `public/data/tenders.json`, idempotent by the PDF's SHA-256.

The dashboard linked tenders to projects by canonical contractor name
(`canonicalizeContractor` in `src/lib/data/normalization.ts`):

- contractor dossiers showed "N linked tenders" and summed estimated costs
  (`linked_tenders_count`, `total_tender_value` on `ContractorDossier`);
- the road detail panel listed the contractor's tenders with the AI-generated summary.

## Why it was archived

Mahatenders required a CAPTCHA to download documents. The CLI ran only on PDFs downloaded
by hand. Git ignored the generated `tenders.json`, so the live site's requests returned 404.

We retired the separate **Open tenders** listing on 19 December 2026 after repeated download
failures (D-23 in the [decision register](../../decisions.md)). The daily refresh covers
roads only. A [separate importer](../../scripts/sources/import-bids.py) builds the index
that road panels use to cite [dated BMC bids](../../docs/methodology.md#bids-and-traffic-orders)
as evidence of proposed work.

## Contents

- `scripts/process-tender-pdf.ts` and its test
- `src/lib/pdf/` (extractor, chunker, summarizer, types)
- `src/lib/data/tender-types.ts`: the `Tender`, `TenderKeyFacts`, and `TendersFile` types
  removed from `src/lib/data/types.ts`
- `src/lib/data/fixtures/tenders.fixture.json`

## Restoring it

1. Move the files back to the same paths under the repo root and merge
   `tender-types.ts` back into `src/lib/data/types.ts`.
2. Reinstall the dependencies it used (versions at archive time):
   `@anthropic-ai/sdk@0.71.2`, `pdfjs-dist@5.4.530`, `canvas@3.2.1`, `dotenv@17.2.3`.
3. Re-add the dashboard integration. Use the Git tree just before the pipeline was archived:
   `git show 5a8e18cdb3f7a025052fe4e9353d7363c0cf7d20:src/lib/data/load.ts` (`loadOptionalTenders`),
   `src/lib/data/aggregate.ts` (tender stats in `computeDossiers`),
   `src/components/RoadDetailPanel.tsx` (Linked Tenders section), and
   `src/components/ContractorPanel.tsx` (linked tender count).
4. Decide how `tenders.json` reaches production; it is gitignored and `.vercelignore`d today.
