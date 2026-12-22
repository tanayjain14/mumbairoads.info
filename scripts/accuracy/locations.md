# Location review, 19 December 2026

Two older ward maps disagree with the same eight of 2,023 drawable linked lines. No evidence
establishes replacement endpoints. Keep the lines and listed wards, flag the individual
features and exclude only those features from estimating a visitor's ward. Only Jain Derasar
Road also appears in the [frozen street check](README.md). Its result remains a disagreement.

## What the eight lines show

The table gives the minimum distance to the listed ward on OpenCity's map, rounded to 0.1 km.
The intersected ward describes the map, not a proposed correction. The final column gives
the BMC tender code, PDF page and row supporting the listed name and ward.

| Road | Listed | Intersects | Gap | Another line in listed ward? | Tender, p./row |
| --- | --- | --- | ---: | --- | --- |
| Billibong School Lane | K/W | H/W | 2.4 km | No | W-446, 109/58 |
| Jain Derasar Road | F/N | H/W | 4.4 km | No | C-322, 71/171 |
| Garden Road | K/W | N | 7.1 km | Yes | W-446, 111/94 |
| Link Road South Side Service Road | R/N | R/S | 3.0 km | Yes | W-447, 118/208 |
| Sant Gora Kumbhar Road | R/N | R/C | 1.3 km | Yes | W-447, 118/215 |
| Road opp. Universal school | R/N | P/N | 5.4 km | Yes | W-447, 118/217 |
| Savitribai Phule Marg | M/E | N | 1.7 km | Yes | E-322, 67/96 |
| Shamrao Vitthal Marg | D | F/S | 1.9 km | Yes | C-320, 70/147 |

W-446 and W-447 are road codes in the water mains schedules HE-C-WS-CCRD-08
(file 8000073411, 14 Aug 2024) and HE-C-WS-CCRD-09 (8000077527, 11 Oct 2024).
Road tenders C-320 and E-322 are dated 1 Feb 2024 and C-322 is dated 14 Mar 2024.
These are other BMC records, not independent site observations or signed final awards.

**Source or join?** In each of the 29 committed geometry revisions from 4 July through the
frozen snapshot, each disputed line linked to a unique project by normalized name and ward.
For each project the features shared one source id stem within each revision. The pipeline
uses the BMC location id for this stem when available. The six pairs look more like two
drawings under one source location than a join of two different locations. The normalized
history cannot prove which raw field supplied the id or reproduce the original candidate
set. A new join rule would risk discarding the in-ward drawing too.

**Street names can mislead.** In the pinned 12 December OpenStreetMap extract, the F/N
reference is Jain Derasar Road (way 22848174 v5). The disputed line follows Jain Derasar
Marg in H/W (22859949 v5). The dashboard also carries **Jain Daresar Road** in H/W,
Completed under W-421. Every vertex of either drawing is within 9 m of the other line,
but the road names, wards, codes and source ids differ. Do not merge the projects or
transfer the H/W completion to the F/N project listed In Progress under C-322.

Billibong's line follows 1st Road (39360983 v14). Shamrao's
two lines follow Shamrao Vithal Road and Dr S S Rao Marg respectively (22853526 v6 and
1135394090 v7). Gora Kumbhar has similar names in both wards (212592709 v9 and 212416680
v14). A matching name or a nearby school cannot identify the contract.

## Reference selection can also cause disagreement

We inspected all 54 disagreements against nearby named streets. Six have candidate networks
within 8 m of every sample when checked at 5 m intervals, including the ends. These are
post hoc leads, selected after seeing the lines. They earn no credit in the frozen score.

* 30th Road H/W: Dr KS Hedgewar Road (30th Road) and the reversed name order.
* Bhulabhai Desai Marg D: Warden Road (Bhula Bhai Desai Marg).
* Mumbai Samachar Marg A: Bombay Samachar Marg.
* Shuklaji Street D: ways 658655417 v13 and 789834355 v7 intersect both D and E. A
  midpoint test can omit part of a street on a boundary.
* Road No. 3 and Road No. 13 M/W: Road 3 and Road 13 (122303823 v8 and 22854108 v7).
  Multiple streets can have the same number in one ward.

Resolve the remaining ambiguity with the original paired BMC feeds including location and
feature ids, a current administrative map, and dated work orders or site plans giving
endpoints or chainages. Check those against independent dated site evidence before moving
any line. Do not use these reviewed cases as a new blind test.

## Repeat the ward check

Use [OpenCity's Mumbai Wards Map](https://data.opencity.in/dataset/mumbai-wards-map/resource/0318c3e8-1530-4bf4-b29b-7281573dee8a)
(Vaidyanathan R, BMC, public domain, published 25 Nov 2025) via the [Bharat Atlas mirror](https://bharatlas.com/view/wards_mumbai).
The mirror describes the old 24 wards. The publication date does not date the boundaries.
OpenCity and DataMeet may share underlying maps. Their agreement is not two independent
confirmations. For the distances above use the same planar scale as `wards.py` (105,000 m
per degree longitude, 111,200 m per degree latitude), measuring to the full polygons.

Production uses only the outer rectangles, in west, south, east, north order. We require
every vertex of a feature to lie over 0.01° beyond the same edge. Crossings, near misses
and unknown wards stay unflagged. This deliberately misses some possible errors. The rule
requires no runtime map download.

First [extract the 19 December files](README.md#reproduce-the-19-december-comparison) and
[run the DataMeet check](README.md#check-the-frozen-ward-boundaries). In the same Bash shell,
verify the OpenCity rectangles and compare the eight flagged project and feature pairs with
DataMeet. The generator checks the download hash. Both `cmp` and `diff` should print nothing.

```bash
curl -fsSL https://data.bharatlas.com/admin/wards-mumbai/wards_mumbai.geojson -o "$frozen/wards_mumbai.geojson"
python scripts/accuracy/ward_bounds.py "$frozen/wards_mumbai.geojson" | cmp - src/lib/data/ward-bounds.json
diff -u <(jq -r '.after.exceptions[] | [.project,.feature] | @tsv' "$frozen/wards.json" | sort) \
        <(jq -r '.[] | .id as $id | .distantGeometryIds[]? | [$id,.] | @tsv' "$frozen/projects.json" | sort)
```
