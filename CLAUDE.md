# Mumbai Roads Monitor

Citizen activism tool to track Mumbai road conditions, **contractor accountability**, and public spending. Now focuses on **disruption tracking** - showing which roads are dug up, who's getting paid, and whether they're late.

## Tech Stack
- **Frontend**: Next.js 14 (App Router), Tailwind CSS
- **Map**: Leaflet + react-leaflet with CartoDB dark tiles (switched from Mapbox due to 503 errors)
- **Database**: Supabase with PostGIS extension
- **Data Source**: BMC roads.mcgm.gov.in API (real road project data)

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
  status TEXT DEFAULT 'pending',  -- pending/processing/completed/failed
  tender_title TEXT,
  contractor_name TEXT,
  estimated_cost_rupees BIGINT,
  raw_metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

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

### Key Database Functions
- `get_roads_geojson()` - Returns roads as GeoJSON FeatureCollection

## Project Structure
```
src/
├── app/
│   ├── page.tsx                    # Main dashboard with contractor dossiers
│   └── api/
│       ├── roads/route.ts          # GET /api/roads?format=geojson
│       ├── roads/[id]/route.ts
│       ├── projects/route.ts       # NEW: GET /api/projects?format=stats
│       ├── projects/geojson/route.ts # NEW: Roads + disruption data
│       ├── contractors/route.ts
│       ├── contractors/dossiers/route.ts # Contractor accountability data
│       └── tenders/route.ts        # NEW: Tender documents API
├── components/
│   ├── Map/MumbaiMap.tsx           # Leaflet map with disruption heatmap
│   ├── RoadDetailPanel.tsx         # Side panel on road click
│   ├── StatsBar.tsx                # Top stats bar (disruption-focused)
│   └── TenderPanel.tsx             # NEW: Tender summaries panel
└── lib/
    ├── supabase.ts                 # Supabase client
    ├── types.ts                    # TypeScript types (updated with tender types)
    └── pdf/                        # NEW: PDF processing pipeline
        ├── index.ts                # Exports all utilities
        ├── types.ts                # PDF-specific types
        ├── extractor.ts            # Page-by-page text extraction (pdfjs-dist)
        ├── chunker.ts              # Semantic chunking with section detection
        └── summarizer.ts           # Claude API MapReduce summarization

scripts/
├── scrape-bmc.ts                   # Scrapes roads from BMC API
├── scrape-road-projects.ts         # Scrapes road project/disruption data
├── generate-potholes.ts            # Generates pothole data (legacy)
├── process-tender-pdf.ts           # NEW: Process tender PDFs end-to-end
└── sql/
    └── tender-tables.sql           # NEW: SQL for tender tables

data/
└── tenders/                        # Place tender PDFs here for processing
```

## Running the Project
```bash
npm run dev  # Starts at http://localhost:3000

# Scrape latest road project data
npx tsx scripts/scrape-road-projects.ts

# Process a tender PDF (NEW)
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
- `GET /api/projects` - List all road projects
- `GET /api/projects?format=stats` - Disruption stats summary
- `GET /api/projects?ward=K/W` - Filter by ward
- `GET /api/projects?disruption=overdue` - Filter by disruption status
- `GET /api/projects/geojson` - GeoJSON with disruption overlay

### Contractor Dossiers API
- `GET /api/contractors/dossiers` - All contractor dossiers
- `GET /api/contractors/dossiers?sort=overdue` - Sort by most overdue
- `GET /api/contractors/dossiers?sort=efficiency` - Sort by efficiency (worst first)
- `GET /api/contractors/dossiers?name=M/s%20NCC%20Ltd` - Single contractor

### Tenders API (NEW)
- `GET /api/tenders` - All processed tender documents with summaries
- `GET /api/tenders?status=completed` - Only completed tenders
- `GET /api/tenders?format=stats` - Stats summary (count, pages, total value)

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

## Current State (Jan 19, 2026)
- [x] Map displays roads color-coded by **disruption status** (not just potholes)
- [x] Stats bar shows: projects, overdue, neglected, active, disrupted km, contractors
- [x] Contractor Dossiers panel with efficiency scores and overdue tracking
- [x] Real BMC road project data (2,129 projects scraped and stored)
- [x] Hover tooltips show project status, expected dates, contractor
- [x] Supabase `road_projects` table created and populated
- [x] Pagination implemented to handle Supabase 1000-row limit
- [x] **PDF tender processing pipeline** - Extract, chunk, summarize with Claude API
- [x] Database tables for tender documents, chunks, and summaries
- [x] **Tested on real BMC tender** - CCTV Surveillance System at Tansa Dam (156 pages, 28 chunks)
- [x] **Tenders API endpoint** - `/api/tenders` returns processed tenders with summaries
- [x] **Tenders Dashboard Panel** - Tabbed UI with Contractors & Tenders views
- [x] **6 tenders processed** - Total value ~₹38 Cr (CCTV, Medical, Water mains, Infrastructure)

## Remaining Work
- [ ] Link tender contractors to road_projects (fuzzy name matching)
- [ ] Match road projects to road geometry (fuzzy name matching) - currently shows gray for unmatched
- [ ] Add search/filter functionality for roads by ward/contractor
- [ ] Add cron job for daily BMC data refresh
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
