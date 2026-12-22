# Mumbai Roads Monitor

[Look up your road](https://mumbairoads.info) to find the contractor, check the deadline
and see what progress the Brihanmumbai Municipal Corporation (BMC) reports.

**The map can’t tell you whether a road is open today.** One job can be complete
while another crew is still digging up the same street.

## Find your stretch

Search by name, even if the road has no line on the map. Check the cross streets:
[8th Road in Santacruz West](https://mumbairoads.info/?road=8th-road-santacruz-west-sv-rd-to-linking-rd-h-w-x)
and 8th Road in Khar are both in [ward H/W](https://mumbairoads.info/ward/h-w).
Choose the right stretch, then copy the link from your browser to share it.

- Search for a place or tap the location icon (**Near me**) for up to six Active or
  Overdue projects within 3 km. We measure distance to the mapped line and ignore filters.
- Tap a neighbourhood on the map to see its whole ward. **City view** clears the ward
  and keeps your other filters.
- Open **Contractors** to compare firms by project count or overdue work.
- Filter by ward, contractor or status. **Export CSV** (**CSV** on phones) downloads the
  filtered list, including projects without a map location.

## What we count about visits

[Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy) counts visitors
and page views by page or shared road link, referring site, device and country without cookies.
It never receives your searches or **Near me** coordinates. Your browser calculates nearby
roads and sends search text to Photon for place suggestions.

## What the map colours mean

BMC lists red, blue and green projects as **In Progress**. We use today’s date in India
to check the deadline. Once it passes, we check whether the concrete surface is finished.

| Map legend | What BMC’s records tell us |
| --- | --- |
| Overdue (red) | Past the deadline. The records don’t show that the surface is finished. |
| Awaiting closeout (blue) | Past the deadline. The surface appears finished, but other work may remain. |
| Active work (green) | The deadline hasn’t passed, or BMC gives no usable date. |
| Not Started (orange) | BMC says work hasn’t started. We flag missed deadlines but don’t count them as overdue. |
| On Hold (yellow) | BMC says work has paused. We don’t count it as overdue. |
| Completed (teal) | BMC marks the project complete without saying when it finished. |
| No matched project (grey) | We couldn’t match this line to a project. |

BMC calls the final concrete layer **PQC**. We count it as finished if BMC reports 100%.
We also accept a PQC completion date of today or earlier if BMC reports at least 95%
or gives no percentage. A photo alone doesn’t count.

The selected road turns black on the light map and white on the dark map.
Its status still appears in the project details.

## How to read the totals

**Disrupted** adds up the reported lengths of Active and Overdue projects.
Those kilometres may still be open to traffic.

**Trend** shows weekly totals for the whole city, even when you filter the map.
The figure labelled **in 4 weeks** compares the latest total with the total 28 days earlier.
The dots beside the main totals compare each week with the first available week in the chart.

We check BMC’s records daily. **Last refreshed** tells you when we downloaded them.
BMC doesn’t say when it last updated your road’s status. A project can turn red
simply because its deadline passed.

See [how we count projects](https://mumbairoads.info/methodology), the
[Monsoon report](https://mumbairoads.info/monsoon) and [roads BMC deleted](https://mumbairoads.info/deleted).

## Report a problem

For a problem on the street, call BMC on **1916**. Give the road name and ward, and keep
your complaint number. You’ll find the ward office email under **Contractor and ward office**.

For a mistake on the map, [open a GitHub issue](https://github.com/tanayjain14/mumbairoads.info/issues).
Include the project link, what you saw and the date. If a line is in the wrong place,
name a nearby landmark.

## Contribute

The repository includes the road data. [Run the site with Node.js 24 and npm](CONTRIBUTING.md)
or [see how the map compares with OpenStreetMap](scripts/accuracy/README.md).
