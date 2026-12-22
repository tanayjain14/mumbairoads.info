# Road evidence, 19 December 2026

Baseline Git tree: `36b6714a1d4efd6753cd8c418d64983ed1e1818f`,
03:33:25.352 UTC (09:03 IST). Git pins projects, shapes, ledger and metadata. Compare **the
same scrape** and calendar day. Do not compare the latest feed with an older day's labels.
The city cohort is all 2,184 projects not marked Deleted at baseline; retain all 100 tombstones
for integrity checks. Keep B, F/N, H/W, K/E, M/E, P/S, R/N and T aside for the final spatial
check. This is a grouped check, not a blind human trial. No tuning on held-out scores.

## What counts

* Primary independent check: one vote per project in `streets.ndjson`, including unmapped
  projects. Does every mapped part follow the named street? Sample both ends and at most
  20 m apart along every edge, including bends. Require every sample within 35 m of the
  named centreline network (allows carriageway offsets and drawing error). A missing or
  collapsed line earns no credit. Report missing separately from disagreement. A street
  is not the limits of a contract. Passing does not verify the precise works endpoints.
* No promotion for exclusions, duplicate ids, changed labels, disappearing dates or geometry,
  shorter traces (under 90% of baseline drawable length) or losing a previous pass. Review
  these separately. Measure valid drawn coverage from shapes, never from the `hasGeometry`
  flag. Report paired gains/losses, counts by original ward and status, unreferenced projects,
  and 95% Wilson intervals for agreement. The intervals illustrate small samples, not citywide
  precision: exact English names select easier streets, and neighbourhood errors can cluster.
  Tenfold means reducing non-passes by at least 90% on fixed references without coverage
  loss, including on holdout. Do not infer general accuracy from one metric, or pool checks.
* `observations.json` records separate public reports and police orders. Compare reported
  activity within seven days to the listed stage as a weak corridor signal. Compare scheduled
  windows to order windows for overlap only. A closure order is not evidence of breaking
  ground, opening, a contract deadline or continuous closure. Keep unknowns. None establishes
  an actual completion date or a road-specific guarantee expiry.
* Secondary scope check: all rows of two 2024 tender lists. Exact unique road name and ward
  on both sides, ignoring case and punctuation. Ambiguity, absence and missing codes stay in
  the denominator. This is agreement with a different BMC document, not independent evidence
  of the final award. Any correction based on this material is in-sample. Never feed street
  references or police orders to the matcher. Never count warnings or synthetic cases as
  corrections to independent outcomes.

## Sources and selection

`streets.ndjson` contains way ids, versions and coordinates © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [BBBike Bombay](https://download.bbbike.org/osm/bbbike/Bombay/)
PBF replication timestamp 12 Dec 2026 00:00 UTC, SHA-256 `551bda589fae5e0e2c799828b379e26bdbacf2668e4ebd5f442a4cf18975db68`.
The rolling download changes; rerun with the committed extract, not today's map. Selection
used only project names, wards and deletion status, never the BMC coordinates. Require one
project per normalized name and ward (lowercase ASCII letters/digits, at least six characters).
Select exactly matching `name` on `highway` ways except path, footway, steps, cycleway,
pedestrian and track, whose halfway point by planar length lies in the legacy ward. Require
one connected corridor after buffering each way by 0.00025°. Ward selector:
[DataMeet Pune, 19 Aug 2016](https://github.com/datameet/Municipal_Spatial_Data/blob/c0e247f8e2ea3222965c445154122ab06ff49857/Mumbai/BMC_Wards.geojson)
([CC BY-SA 2.5 India](https://creativecommons.org/licenses/by-sa/2.5/in/)). These legacy wards
are for matching and screening only. Neither the map extract date nor the latest edit on one
BMC shape measures the age of individual road observations.

`scopes.tsv` is code, serial number, ward and road, in PDF order (line wraps joined,
F/South written F/S). BMC bid files: `ETH_8000061452_200224.pdf` (E-322, 1 Feb 2024,
pp. 65–71) and `ETH_8000064294_Draft Tender.pdf` (C-322, 14 Mar 2024, pp. 67–73).
E-322 p. 175 distinguishes 10 years for concrete at least 280 mm thick from 5 for side
strips and 2 for some resurfacing. No project-level guarantee dates follow from a scheduled end.

## Reproduce the 19 December comparison

Run from the repository root with Node 24 and `npm ci --ignore-scripts`. In a shallow
clone, fetch the history first with `git fetch --unshallow origin main`.
The scripts and the command below use Git tree IDs, which identify the files even if
commit messages change. The scripts read the baseline above. Extract the corrected files
from the last snapshot before the next download. Both snapshots must have the same
`scrapedAt`. Leave the current `public/data` untouched.

```sh
frozen=$(mktemp -d)
git archive c529ce519fa3ae504e17fc168fd7097d80403d10:public/data projects.json roads.geojson meta.json | tar -x -C "$frozen"
npx tsx scripts/accuracy/compare.ts "$frozen"
npx vitest run scripts/__tests__/accuracy.test.ts src/lib/data/__tests__
```

Expect 110 of 177 streets aligned in both versions and an empty `regressions` list.
Keep this shell open for the ward check below. To test today's geometry cleanup on the
original snapshot in memory instead, run `npx tsx scripts/accuracy/compare.ts` without a directory.

Pass `--development` to withhold the eight wards from street scoring. The coverage and
public document checks still use the full snapshot. The command emits JSON, including
unresolved ids and maximum sampled offsets, and exits nonzero for regressions. The six
disruption filters must partition the listed ids citywide and within every ward. Only
date-conflicted Completed projects can explain differences between listings and counts.
The raw BMC feeds were not archived. The replay cannot reconstruct discarded candidates,
retime source instants or score the new join vetoes. The pipeline tests exercise those cases
separately. No test fixture counts as a field observation.

For a new source, compare the same input with and without it. Keep this round immutable.
If the new source supplies the answer, it cannot also validate it. For another date, freeze
both feeds and independent, dated references first. Pin new hashes, keep new wards or a
later round unseen, and review changed ids, codes, status and scope before accepting gains.
We have reviewed the held-out results. Do not treat this set as blind again.

## No measurable street improvement on 19 December

Two runs against the corrected files and an in-memory replay yielded identical results.
No drawable line moved. No project gained or lost a pass. The 10× target would require
reducing 67 non-passes to at most 6 overall and 36 to at most 3 on the held-out wards.

| Cohort | Before | After | 95% Wilson, both | Disagree | No line |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development | 60/91 | 60/91 | 55.7–74.8% | 29 | 2 |
| Held out | 50/86 | 50/86 | 47.6–68.0% | 25 | 11 |
| All named references | 110/177 | 110/177 | 54.8–69.0% | 54 | 13 |

References cover 20/24 wards. The other 2,007 listed projects have no independent named
reference, including every On Hold road. Alignment by listed status: Completed 73/110,
In Progress 22/42, Not Started 15/25. Disagreement can mean a namesake, a partial OSM
name or a BMC error. Recheck the exact line, name and ward before citing a discrepancy.
Neither source establishes the precise endpoints of works.

The secondary screen checks all 2,023 drawable linked lines across 1,996 projects in 24
wards, including 18/21 On Hold projects. Eight lines lie entirely over 1 km outside the
listed legacy ward in **both** versions. For example, a Garden Road line is about 7 km
outside K/W and Jain Derasar Road about 4 km outside F/N. Treat these as review leads.

## Check the frozen ward boundaries

This separate check uses the same `$frozen` directory, Python 3 with Shapely 2.2.0 and
`jq`. The script verifies the DataMeet file hash. Expect eight exceptions in each version.

```sh
curl -fsSL https://raw.githubusercontent.com/datameet/Municipal_Spatial_Data/c0e247f8e2ea3222965c445154122ab06ff49857/Mumbai/BMC_Wards.geojson -o "$frozen/BMC_Wards.geojson"
python scripts/accuracy/wards.py "$frozen/BMC_Wards.geojson" "$frozen" > "$frozen/wards.json"
jq '.before.exceptions, .after.exceptions | length' "$frozen/wards.json"
```

The [location review](locations.md) cross-checks those eight features against a second map,
bid lists and the history of joins. It also documents possible reference gaps among the 54
street disagreements. The review changes no reference, denominator or result above.

## Coverage and evidence limits

* Mapped claims fell from 1,999 to 1,996 of 2,184. Drawable coverage stayed at 1,996.
  Three point-only features and 154 repeated vertices disappeared. The panel flags 24 length
  discrepancies and 7 widely separated traces. Neither warnings nor removals are street gains.
* 2,182 projects count. Two of 1,650 Completed records have inverted schedules. In Progress:
  253 active (36 lack a deadline), 130 past deadline without sufficient completion evidence
  (19 lack PQC progress), 13 awaiting closeout. Separately, 31/117 Not Started and 8/21 On
  Hold are past deadline. These are administrative labels. No current physical stage is proven.
* 96 deadlines and 232 starts are unusable, including one invalid start. 143 work codes are
  absent. 316/396 In Progress projects have a PQC percentage. Of 11 recorded surface dates,
  2 are future and 8 others have progress below 95%. One of 943 phase windows is inverted.
  The newest layer edit was 18 Dec 2026 11:13 UTC. The status list has no per-road edit time.
* Of seven [dated reports and orders](observations.json), one supports corridor activity
  (P. Y. Thorat Marg, 15 Dec). Two of three orders overlap scheduled windows and one lacks a
  start to compare. No actual start, handover or completion date was independently established.
* 368/496 bid rows agree on code, 107 remain unpaired, 20 lack a code and one conflicts:
  Trolly Line Road, S ward, C-322 on the dashboard versus E-322 p. 70 row 192. Preserve the
  discrepancy. Neither an award nor the applicable guarantee follows from this comparison.
