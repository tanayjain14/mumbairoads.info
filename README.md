# Mumbai Roads Monitor

[Find your road on the map](https://mumbairoads.info) to check the contractor, deadline,
and progress the Brihanmumbai Municipal Corporation (BMC) reports for your street.
The map tracks BMC road projects. It cannot tell you whether a street is open to traffic.

## Find and share a project

- Search for a road and choose a result. Several streets share a name. For example,
  [8th Road in Santacruz West](https://mumbairoads.info/?road=8th-road-santacruz-west-sv-rd-to-linking-rd-h-w-x)
  and 8th Road in Khar are both in [ward H/W](https://mumbairoads.info/ward/h-w).
  Check the stretch, then copy the address from your browser to share it.
- Choose a place or use **Near me** to find nearby Active and Overdue projects. If a street
  has no coloured line, search by name. BMC lists some projects without a usable map location.
  When a line falls well outside the listed ward on an older map, we show a warning and
  ignore that line when estimating your ward. The distance is to the line on the map.
- Select a neighbourhood on the map to highlight its whole ward. Zoom in to see individual
  streets. Open a project to find its BMC target, contractor and ward office. To report a
  problem to BMC, call 1916 and keep your complaint number.
- Open **Contractors** to compare project totals and overdue work. Select a contractor to
  browse the roads it handles, including projects with no map location.
- Filter by ward, contractor, or status. Use **Export CSV** for the filtered list, including
  projects without a line on the map.

**Mumbai trend** compares weekly citywide records. Changes on the cards compare the latest
download with exactly four weeks earlier. Projects can enter or leave BMC's list, and a
deadline can pass without an update. [How we count](docs/methodology.md#numbers-on-the-dashboard).

## What the colours mean

The dashboard compares BMC's end date with today's date in India.

| Map status | How to read it |
| --- | --- |
| Overdue (red) | In Progress past the end date, without enough evidence that the concrete surface is complete. |
| Awaiting closeout (blue) | In Progress past the end date, with evidence that the concrete surface is complete. Other work may remain. |
| Active (green) | In Progress with an end date today or later, or no usable end date. |
| Not Started (orange) | BMC reports no start. A missed deadline gets a flag but does not count as Overdue. |
| On Hold (yellow) | BMC lists the work as paused. It stays out of the Overdue count. |
| Completed (cyan) | BMC marks the project complete without giving a completion date. |

Grey lines have no matching current project. [Deleted projects](https://mumbairoads.info/deleted)
do not count towards current totals.

**100% concrete can still mean In Progress.** Drains or footpaths may need work.
BMC often sets one deadline for many roads, so an Overdue label cannot establish a contract
breach. See the [monsoon report](https://mumbairoads.info/monsoon) and
[counting rules](docs/methodology.md) for the 31 May cut-off and contractor comparisons.

## How recent are the records?

The site tries to refresh both sources daily. Either check can fail while the other succeeds.

- BMC's public roads dashboard supplies the projects, map lines, and progress reports.
  The dates on the dashboard and in the [road data summary](https://mumbairoads.info/data/meta.json)
  show when we downloaded the records and when BMC last edited the map layer anywhere in Mumbai.
  Neither date tells you when BMC updated progress on your road.
- Maharashtra's procurement portal supplies the [saved tender notices](https://mumbairoads.info/data/tenders-active.json).
  Check the date in **Tenders**. If the list is more than 36 hours old, the number of
  current openings is unknown.

Some road panels also cite [BMC bids and traffic police orders](docs/methodology.md#bids-and-traffic-orders).
A bid describes proposed work. An order gives dates and restrictions. Check local signs
before you travel.

## Report a problem or contribute

If a record looks wrong, check the [gaps in BMC's data](docs/bmc-data-gaps.md).
[Open an issue](https://github.com/tanayjain14/mumbairoads.info/issues) with the road link,
what you saw, and the date. Include a source or a nearby landmark for a misplaced line.

To work on the site, [run it locally and test a change](CONTRIBUTING.md). The repository
includes the data, so you can start with Node.js 24 and npm alone. See the
[dated map comparison](scripts/accuracy/README.md) for checks against independent street data.
