# Session Log

## Session 1 - Jan 14, 2026

### What We Did
1. **Researched pothole data sources**
   - MyBMC Pothole FixIt and Pothole QuickFix apps don't have public APIs
   - Found BMC publicdashboard API with real road project data

2. **Pivoted from "pothole complaints" to "disruption tracking"**
   - New concept: Track which roads are dug up, who's getting paid, and if they're late
   - More actionable for contractor accountability

3. **Built the scraper** (`scripts/scrape-road-projects.ts`)
   - Fetches 2,129 road projects from BMC API
   - Computes disruption status: overdue, neglected, active, completed
   - Generates contractor dossiers with efficiency scores

4. **Created database schema**
   - New `road_projects` table in Supabase
   - Stores contractor, status, dates, ward, disruption status

5. **Built new APIs**
   - `/api/projects` - List projects, get stats
   - `/api/projects/geojson` - Roads with disruption overlay
   - `/api/contractors/dossiers` - Contractor accountability data

6. **Updated frontend**
   - Map colors now show disruption status (red=overdue, orange=neglected, green=active)
   - Stats bar shows: projects, overdue, neglected, active, disrupted km
   - Contractor Dossiers panel with expandable cards

7. **Fixed Supabase 1000-row limit**
   - Implemented pagination with `.range()` in API routes

### Key Data Points
- **2,129 road projects** total
- **196 overdue** (contractors past deadline)
- **414 neglected** (approved but not started)
- **707 active** (on schedule)
- **~493 km disrupted**
- **11 contractors** tracked

### Worst Contractors (by efficiency)
| Contractor | Efficiency | Overdue |
|------------|------------|---------|
| M/s. GHV (India) Pvt Ltd. | 6.9% | 57 |
| M/s N.C.C Ltd | 4.3% | 15 |
| M/s. Gawar Construction Ltd. | 17.8% | 10 |

### Ideas for Next Session
1. **PDF tender analysis with LLMs** - Extract contractor details, payment terms from tender documents
2. **Improve road matching** - Fuzzy match project names to road geometry
3. **Add filters** - Search by ward, contractor, status
4. **Daily cron** - Auto-refresh BMC data
5. **Twitter/X integration** - Real pothole complaints
6. **Cost verification** - Cross-reference tender data from mahatenders.gov.in

### Technical Notes
- Supabase has 1000-row default limit - must use `.range()` pagination
- BMC API requires `NODE_TLS_REJECT_UNAUTHORIZED=0` for SSL bypass
- Dev server runs on port 3000 (or 3001 if 3000 is busy)

### Commands to Resume
```bash
# Start dev server
cd "/Users/tanayjain/Desktop/PropellerHeads/code experiments/mumbai_roads_monitor"
npm run dev

# Re-scrape BMC data
npx tsx scripts/scrape-road-projects.ts
```
