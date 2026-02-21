# Next Steps — Feb 21, 2026

## Immediate (before next coding session)

1. **Flush DNS** — `sudo killall -HUP mDNSResponder` then verify `curl https://vczkvyayragmxjagnvun.supabase.co`
2. **Run `scripts/sql/fix-security.sql`** in Supabase SQL Editor — enables RLS, fixes function search_path, adds `file_hash` column
3. **Verify Supabase** — `npm run dev` then hit `http://localhost:3000/api/projects?format=stats` and confirm JSON response

## Phase 4 Integration Testing (blocked on Supabase)

4. **Fuzzy match quality audit** — hit `/api/projects/geojson`, count features with `match_confidence > 0` vs total. Target: >70% match rate
5. **End-to-end filter flow** — search bar → map updates → stats bar reflects → side panel shows filtered data
6. **Export verification** — `/api/export?format=csv&disruption=overdue` returns valid CSV matching filtered view
7. **Cron test** — `npm run refresh` completes without error, verify UPSERT (no duplicate rows)
8. **Playwright screenshots** — `npm run screenshot` captures final dashboard state

## Code Quality (optional)

9. **Final Codex review** — run GPT Codex on the full diff (`git diff 79590a6..HEAD`) for a holistic pass
10. **Fix low match rate** — if fuzzy match <70%, tune threshold in `src/lib/fuzzy-match.ts` or add road name aliases
11. **Pre-existing TS errors in scripts** — consider adding `"downlevelIteration": true` to tsconfig if scripts need to use Map/Set spread

## Features (future sessions)

12. **mahatenders.gov.in scraping** — auto-download tender PDFs for cost verification against road_projects
13. **Real pothole data** — Twitter/X scraping or RTI requests for actual complaint data
14. **Deploy** — Vercel deployment with env vars, test production build
