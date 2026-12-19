# Road evidence, 19 December 2026

Freeze before changing the pipeline: `786c36ceb91fa27b846a64bc6295b0740d0a536d`,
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
are for matching BMC's labels only. Neither the map extract date nor the latest edit on one
BMC shape measures the age of individual road observations.

`scopes.tsv` is code, serial number, ward and road, in PDF order (line wraps joined,
F/South written F/S). Verify against BMC's [E-322, 1 Feb 2024, pp. 65–71](https://www.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_8000061452_200224.pdf#page=65)
and [C-322, 14 Mar 2024, pp. 67–73](https://www.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_8000064294_Draft%20Tender.pdf#page=67).
E-322 p. 175 distinguishes 10 years for concrete at least 280 mm thick from 5 for side
strips and 2 for some resurfacing. No project-level guarantee dates follow from a scheduled end.
