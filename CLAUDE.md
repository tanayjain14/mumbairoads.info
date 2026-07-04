# Mumbai Roads Monitor

Citizen activism tool to track Mumbai road conditions, **contractor accountability**, and public spending. Now focuses on **disruption tracking** - showing which roads are dug up, who's getting paid, and whether they're late.

## Tech Stack
- **Frontend**: Next.js 14 (App Router), Tailwind CSS
- **Map**: Leaflet + react-leaflet with CartoDB dark tiles (switched from Mapbox due to 503 errors)
- **Data Contract**: `src/lib/data/types.ts`

## Architecture (v2 — static data)
Supabase is REMOVED. `public/data/{projects.json,roads.geojson,meta.json,tenders.json}`
are the only data sources, produced by `scripts/refresh-data.ts` (daily GitHub Action)
and the tender CLI. `src/lib/data/types.ts` is the binding contract. Disruption status
is derived at render time from raw BMC status plus `todayIST`; it is never stored.

## Database Schema (Supabase)

### Core Tables
- `contractors` - Contractor records with performance stats
- `roads` - 2,437 real Mumbai roads with PostGIS LINESTRING geometry
- `potholes` - Pothole complaints (currently generated, future: real data)
- `repairs` - Repair records with cost_rupees

### NEW: road_projects Table
Stores real BMC road construction/repair project data with disruption status.
```sql
CREATE TABLE road_projects (
  id SERIAL PRIMARY KEY,
  road_name TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  ward TEXT,
  length_m NUMERIC,
  width_m NUMERIC,
  status TEXT NOT NULL,           -- 'In Progress', 'Completed', 'Not Started', 'On Hold'
  disruption_status TEXT NOT NULL, -- 'overdue', 'neglected', 'active', 'completed', 'on_hold'
  source TEXT,
  start_date DATE,
  end_date DATE,
  days_overdue INTEGER DEFAULT 0,
  image_path TEXT,
  bmc_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_road_projects_ward ON road_projects(ward);
CREATE INDEX idx_road_projects_contractor ON road_projects(contractor_name);
CREATE INDEX idx_road_projects_disruption ON road_projects(disruption_status);
```

### Tender Processing Tables (NEW - Jan 19, 2026)
For PDF tender document analysis with LLM summarization.
```sql
-- Run scripts/sql/tender-tables.sql in Supabase SQL Editor
CREATE TABLE tender_documents (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  file_size_bytes BIGINT,
  page_count INTEGER,
  status TEXT DEFAULT 'pending',  -- pending/processing/completed/completed_with_errors/failed
  tender_title TEXT,
  contractor_name TEXT,
  estimated_cost_rupees BIGINT,
  raw_metadata JSONB,
  file_hash TEXT,                  -- SHA-256 hash for idempotent reprocessing
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_tender_documents_hash ON tender_documents(file_hash);

CREATE TABLE tender_chunks (
  id SERIAL PRIMARY KEY,
  tender_id INTEGER REFERENCES tender_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  page_start INTEGER,
  page_end INTEGER,
  raw_text TEXT NOT NULL,
  summary TEXT,
  chunk_type TEXT,  -- cover/scope/specs/pricing/terms/other
  token_count INTEGER,
  extracted_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE tender_summaries (
  id SERIAL PRIMARY KEY,
  tender_id INTEGER REFERENCES tender_documents(id) ON DELETE CASCADE UNIQUE,
  executive_summary TEXT,
  key_facts JSONB,
  scope_of_work TEXT,
  model_used TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### Key Database Functions (RPC)
- `get_roads_geojson()` - Returns roads as GeoJSON FeatureCollection
- `get_potholes_geojson(p_status, p_road_id)` - Returns potholes as GeoJSON
- `get_total_spent()` - Sum of repairs.cost_rupees
- `get_avg_resolution_days()` - Average pothole resolution time

## Project Structure
```
src/
├── app/
│   ├── page.tsx                    # Main dashboard with contractor dossiers
│   ├── layout.tsx                  # Root layout with next/font (JetBrains Mono)
│   └── api/
│       ├── roads/route.ts          # GET /api/roads?format=geojson
│       ├── roads/[id]/route.ts
│       ├── projects/route.ts       # GET /api/projects?format=stats
│       ├── projects/geojson/route.ts # Roads + disruption data (fuzzy matched)
│       ├── contractors/route.ts
│       ├── contractors/dossiers/route.ts # Contractor accountability data
│       ├── contractors/tenders/route.ts  # Tenders linked to contractor (fuzzy match)
│       ├── tenders/route.ts        # Tender documents API
│       ├── search/route.ts         # Unified search across projects/contractors/tenders
│       ├── export/route.ts         # CSV export with filters
│       ├── potholes/route.ts
│       └── stats/route.ts
├── components/
│   ├── Map/MumbaiMap.tsx           # Leaflet map with disruption heatmap (React.memo)
│   ├── SearchFilterBar.tsx         # Search + filter controls (debounced, chips, dropdowns)
│   ├── RoadDetailPanel.tsx         # Side panel with disruption data + linked tenders
│   ├── StatsBar.tsx                # Top stats bar with clickable filters (React.memo)
│   ├── TenderPanel.tsx             # Tender summaries with sort + contractor linking
│   └── __tests__/                  # Component tests (Vitest + @testing-library/react)
└── lib/
    ├── supabase.ts                 # Supabase client (with env validation)
    ├── types.ts                    # TypeScript types (FilterState, DisruptionStatus, etc.)
    ├── fuzzy-match.ts              # Road/contractor name fuzzy matching (Jaccard similarity)
    ├── __tests__/                  # Unit tests for lib modules
    └── pdf/                        # PDF processing pipeline
        ├── index.ts                # Exports all utilities
        ├── types.ts                # PDF-specific types
        ├── extractor.ts            # Page-by-page text extraction (async, with cleanup)
        ├── chunker.ts              # Semantic chunking with section detection + validation
        └── summarizer.ts           # Claude API MapReduce with retry + backoff

scripts/
├── scrape-bmc.ts                   # Scrapes roads from BMC API
├── scrape-road-projects.ts         # Scrapes road project/disruption data
├── cron-refresh.ts                 # Daily BMC data refresh with UPSERT
├── generate-potholes.ts            # Generates pothole data (legacy)
├── process-tender-pdf.ts           # Process tender PDFs (idempotent via SHA-256 hash)
├── screenshot.ts                   # Playwright screenshot utility
└── sql/
    └── tender-tables.sql           # SQL for tender tables

data/
└── tenders/                        # Place tender PDFs here for processing
```

## Running the Project
```bash
npm run dev        # Starts at http://localhost:3000
npm run refresh    # Daily BMC data refresh (UPSERT, no data loss)
npm run test       # Run Vitest in watch mode
npm run test:run   # Run Vitest once
npm run screenshot # Playwright full-page screenshot

# Scrape latest road project data
npx tsx scripts/scrape-road-projects.ts

# Process a tender PDF (idempotent - skips if already processed)
npx tsx scripts/process-tender-pdf.ts data/tenders/sample.pdf
```

## Environment Variables
```bash
# .env.local
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=eyJ...
SUPABASE_SECRET_KEY=eyJ...
ANTHROPIC_API_KEY=sk-ant-...  # NEW: Required for PDF processing
```

## API Endpoints

### Projects API
- `GET /api/projects` - List all road projects (paginated, filterable)
- `GET /api/projects?format=stats` - Disruption stats summary
- `GET /api/projects?ward=K/W&contractor=NCC&disruption=overdue&search=text` - Filter params
- `GET /api/projects/geojson` - GeoJSON with fuzzy-matched disruption overlay
- `GET /api/projects/geojson?disruption=overdue&contractor=NCC&ward=K/W` - Filtered GeoJSON

### Contractor APIs
- `GET /api/contractors` - All contractors with stats (batch-fetched, no N+1)
- `GET /api/contractors/dossiers` - All contractor dossiers with linked tender counts
- `GET /api/contractors/dossiers?sort=overdue|efficiency|projects|volume` - Sorted
- `GET /api/contractors/dossiers?name=M/s%20NCC%20Ltd` - Single contractor
- `GET /api/contractors/dossiers?ward=K/W&search=text` - Filtered
- `GET /api/contractors/tenders?name=M/s%20NCC%20Ltd` - Tenders linked via fuzzy match

### Tenders API
- `GET /api/tenders` - All processed tender documents with summaries
- `GET /api/tenders?status=completed` - Only completed tenders
- `GET /api/tenders?format=stats` - Stats summary (count, pages, total value)

### Search & Export APIs
- `GET /api/search?q=text` - Unified search across projects, contractors, tenders
- `GET /api/export?format=csv` - CSV export with all filter params (ward, contractor, disruption, search)

## Disruption Intensity Heatmap Logic
Map colors represent road disruption status, not just pothole counts:

| Color | Status | Meaning |
|-------|--------|---------|
| Red | `overdue` | In Progress but past expected end date |
| Orange | `neglected` | Approved (Not Started) but work hasn't begun |
| Green | `active` | In Progress and on schedule |
| Cyan | `completed` | Recently completed |
| Gray | none | No active project |

## Contractor Dossier Data
For each contractor, we track:
- **Total Volume**: km of roads they're handling
- **Efficiency Score**: % of projects completed
- **Overdue Count**: Projects past deadline
- **Ward Cluster**: Which wards they operate in
- **Avg Days Overdue**: How late they typically are
- **Linked Tenders**: Count and total value (fuzzy matched)

## Fuzzy Matching System
`src/lib/fuzzy-match.ts` provides name normalization and token-based Jaccard similarity for:
- **Road-project linking**: Matches road_projects to road geometry in GeoJSON endpoint
- **Tender-contractor linking**: Matches tender contractor names to road_projects contractors
- Configurable threshold (default 0.5), 3-phase matching: exact normalized, substring, Jaccard

## Testing
- **83 tests** across 6 test files, all passing
- `src/lib/__tests__/fuzzy-match.test.ts` - 30 tests (normalization, similarity, edge cases)
- `src/app/api/__tests__/export.test.ts` - 7 tests (CSV escaping, headers, filters)
- `src/app/api/__tests__/search.test.ts` - 7 tests (query handling, response structure)
- `src/components/__tests__/StatsBar.test.tsx` - 11 tests (rendering, clicks, keyboard)
- `src/components/__tests__/SearchFilterBar.test.tsx` - 12 tests (debounce, chips, dropdowns)
- `src/components/__tests__/TenderPanel.test.tsx` - 16 tests (sort, expand, callbacks)

## Current State (Feb 21, 2026)
- [x] Map displays roads color-coded by **disruption status**
- [x] Stats bar shows: projects, overdue, neglected, active, disrupted km, contractors
- [x] **Stats bar cards are clickable** - toggle disruption filters directly
- [x] Contractor Dossiers panel with efficiency scores and overdue tracking
- [x] **Contractor list with sort dropdown** (Overdue/Efficiency/Projects/Volume) and Show More
- [x] Real BMC road project data (2,129 projects scraped and stored)
- [x] Hover tooltips show project status, expected dates, contractor (XSS-safe)
- [x] Supabase `road_projects` table created and populated
- [x] Pagination implemented to handle Supabase 1000-row limit (all endpoints)
- [x] **N+1 queries eliminated** - batch fetching across all API routes
- [x] **PDF tender processing pipeline** - Extract, chunk, summarize with Claude API
- [x] **PDF pipeline hardened** - retry with backoff, idempotent via SHA-256, resource cleanup
- [x] Database tables for tender documents, chunks, and summaries
- [x] **6 tenders processed** - Total value ~₹38 Cr
- [x] **Tenders API endpoint** with sort (Newest/Value/Pages/Contractor)
- [x] **Tenders Dashboard Panel** - Tabbed UI with Contractors & Tenders views
- [x] **Fuzzy matching** - road-project linking and tender-contractor linking
- [x] **SearchFilterBar** - debounced text search, disruption chips, ward/contractor dropdowns
- [x] **Map filter controls** - filters applied to GeoJSON, "Filtered view" indicator
- [x] **Unified search API** - `/api/search?q=text` across projects/contractors/tenders
- [x] **CSV export** - `/api/export?format=csv` with all filter params
- [x] **Daily refresh cron** - `npm run refresh` with UPSERT (no data loss)
- [x] **RoadDetailPanel** - disruption data, linked tenders, full repair history
- [x] **Contractor-tender linking** - clickable contractor names, linked tender counts
- [x] **Accessibility** - WAI-ARIA tabs, keyboard nav, aria-labels, role=button
- [x] **React.memo optimization** - MumbaiMap and StatsBar wrapped, stats memoized
- [x] **83 Vitest tests passing** - components + API routes + fuzzy matching
- [x] **Zero TypeScript errors** - all pre-existing TS2802/TS2345 errors fixed
- [x] **next/font** - JetBrains Mono loaded via next/font (no render-blocking CSS import)

## Remaining Work
- [ ] Scrape tender data from mahatenders.gov.in for cost verification
- [ ] **Future: Real pothole complaint data** from Twitter/X or RTI requests

## Key Decisions

### 1. Pivot from Potholes to Disruption
BMC pothole API (MyBMC Pothole FixIt, Pothole QuickFix) is not publicly accessible. Instead, we found the BMC publicdashboard API which has **real road project data** with statuses, dates, and contractors.

### 2. Disruption-First Approach
Rather than showing "this road has X potholes", we now show "this road is dug up, contractor Y is getting paid, and they're Z days late." This is more actionable for accountability.

### 3. Leaflet over Mapbox
Mapbox GL JS was returning 503 errors from browser despite valid token. Switched to Leaflet with CartoDB dark tiles.

### 4. Supabase over Vercel Postgres
Needed PostGIS for geospatial queries and GeoJSON functions.

### 5. Supabase Row Limit
Supabase has a **1000 row default limit** per request that cannot be overridden with `.limit()`. Must use `.range()` pagination to fetch all records. See `/api/projects/route.ts` for pagination pattern.

## BMC API Reference
- **Road Projects**: `https://roads.mcgm.gov.in:3000/api/publicdashboard`
  - Returns 2,166 road construction/repair projects
  - Fields: contractorName, roadName, length, width, status, ward, startDate, endDate
  - Statuses: 'In Progress', 'Completed', 'Not Started', 'On Hold', 'Deleted'

- **Roads GeoJSON**: `https://roads.mcgm.gov.in:3000/api/publicdashboard/getpublicdashboardwithstartedafter01oct2025roadlayer`
  - Returns road geometry as GeoJSON

- Requires `NODE_TLS_REJECT_UNAUTHORIZED=0` for SSL bypass (self-signed cert)

## Contractor Data (from API)
Top contractors by project count:
1. M/s. GHV (India) Pvt Ltd. - 295 projects
2. M/s. Gawar Construction Ltd. - 261 projects
3. M/s. BSCPL Infrastructure Ltd. - 250 projects
4. M/s. RPS Infraprojects Pvt. Ltd. - 239 projects
5. M/s NCC Ltd. W-421 - 221 projects

## PDF Tender Processing Pipeline (NEW)

### Overview
MapReduce-style pipeline to process large tender PDFs without loading them fully into LLM context:
1. **Extract** - Page-by-page text extraction with pdfjs-dist
2. **Chunk** - Semantic chunking into 1500-3000 token segments with section detection
3. **MAP** - Summarize each chunk with Claude API, extract key data
4. **REDUCE** - Combine chunk summaries into final executive summary

### Chunk Types Detected
- `cover` - Tender notice, invitation to bid
- `scope` - Scope of work, project description
- `specs` - Technical specifications, material requirements
- `pricing` - Bill of quantities, price schedules, estimated costs
- `terms` - Terms & conditions, eligibility, EMD, payment terms
- `other` - Unclassified content

### Key Facts Extracted
- Tender number and title
- Issuing authority (BMC/MCGM)
- Contractor name (if pre-selected)
- Estimated cost (INR)
- Earnest Money Deposit (EMD)
- Completion period (days)
- Bid submission deadline
- Work location
- Key specifications

### Usage
```bash
# 1. Create tables in Supabase (one-time)
# Copy contents of scripts/sql/tender-tables.sql to Supabase SQL Editor

# 2. Add API key to .env.local
ANTHROPIC_API_KEY=sk-ant-...

# 3. Process a PDF
npx tsx scripts/process-tender-pdf.ts data/tenders/your-tender.pdf
```

### Dependencies
- `pdfjs-dist` - PDF text extraction (uses legacy build for Node.js)
- `canvas` - Required polyfills for pdfjs-dist in Node.js (DOMMatrix, ImageData)
- `@anthropic-ai/sdk` - Claude API for summarization
- `pdf-lib` - PDF manipulation (optional, for future use)

## Future Ideas
- **Twitter/X Integration**: Scrape pothole complaints with geolocation
- **RTI Data**: Request official complaint data via RTI
- **Cost Verification**: Cross-reference repair costs with tender amounts
- **Tender Scraping**: Auto-download tenders from mahatenders.gov.in
