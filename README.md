# Mumbai Roads Monitor

**Live site: [mumbairoads.info](https://mumbairoads.info)**

Mumbai Roads Monitor is a public map of road works run by the Brihanmumbai Municipal
Corporation (BMC). It shows the roads BMC is building or repairing, the contractor responsible for
each one, and whether the work has passed the deadline BMC set for it.

## Why it exists

BMC publishes its road-works records on a public dashboard. This site presents the same data on a
map, so anyone can see what road work is happening in their area, who is carrying it out, and
when BMC expects it to finish. It reads BMC's data every day, applies simple published rules to it,
and keeps a daily history, so every number can be checked against BMC's own records.

The site tracks road-work disruption, meaning roads that are dug up, late, or stalled. It does
not track pothole complaints; BMC publishes no complaint data.

## What you can do on the site

- **See every road project on a map**, coloured by status, and open any road for its contractor,
  ward, dates, BMC's progress figures, phase timeline, and progress photos where BMC has them.
- **Filter** by ward, contractor, status, or the monsoon deadline.
- **Search** for a road, a contractor, or a place. Picking a place shows the nearest disrupted
  roads, and **Near me** does the same for your current location.
- **Read contractor dossiers**: each contractor's completed kilometres, overdue roads, and
  overdue share.
- **Browse open BMC road tenders** from the state procurement portal.
- **Share a link to a single road.** The link keeps working when BMC renames the road or
  changes its dates.
- **Read the reports**: the [monsoon deadline report](https://mumbairoads.info/monsoon),
  report cards for each ward, the [roads BMC has deleted](https://mumbairoads.info/deleted),
  and a plain-language guide to [how road work happens](https://mumbairoads.info/how-road-work-happens).

## What the colours mean

Each road gets one status, worked out from BMC's own status and dates and the date in India.

| Colour | Status | Meaning |
| --- | --- | --- |
| Red | **Overdue** | BMC says the work is in progress, and its deadline has passed. |
| Blue | **Awaiting closeout** | Past the deadline, but BMC's own progress data shows the final concrete layer finished. The work looks done; BMC has not yet marked it Completed. |
| Green | **Active** | In progress and still within its deadline, or BMC gave it no deadline. |
| Orange | **Not Started** | BMC says work has not started. If the deadline has also passed, the road is flagged "deadline passed" but not counted as overdue. |
| Cyan | **Completed** | BMC says the work is complete. |
| Yellow | **On Hold** | BMC says the work is on hold. |
| Gray | — | A road shape BMC published that is not linked to a current project. |

A few rules matter for reading these numbers fairly:

- **"Overdue" is measured against BMC's own deadline.** That deadline is usually a season target
  shared by many roads, often 31 May, the pre-monsoon cut-off. It is not necessarily the date in
  the contractor's contract, and the site does not claim it is.
- **"Not Started" roads past their deadline are flagged, not counted as overdue.** BMC's Not
  Started label is often out of date, and a passed season target does not show that one road
  was due.
- **A progress photo does not count as finished.** BMC uploaded its photos in bulk, so a photo
  shows a site visit, not completion.
- **Overdue share** is a contractor's overdue roads divided by its completed plus overdue roads.
  It describes today's backlog. It is not an on-time rate, because BMC publishes no completion
  dates.
- **Deleted roads** are left out of every count and map, but the site keeps their last record and
  lists them on the [deleted roads page](https://mumbairoads.info/deleted).

The full rules, with the data behind each one, are in the
**[methodology](https://mumbairoads.info/methodology)**.

## Where the data comes from

- **Road projects and road shapes** come from BMC's public roads dashboard at
  `roads.mcgm.gov.in`. Each project is one stretch of road with a contractor, ward, length,
  status, start date, and end date.
- **Open tenders** come from the BMC Roads & Traffic Department listing on
  [mahatenders.gov.in](https://mahatenders.gov.in), the Maharashtra government's procurement portal.
  If the last check was over 36 hours ago, the tab shows saved notices without claiming a current count.

The site tries to refresh both every day at about 08:00 India time. It does not edit BMC's values. It
only standardises contractor names and ward codes, so that one company counts as one company,
and sets aside dates that are obviously wrong, such as the year 0001. The page shows when the site
last refreshed and when BMC last edited its own road data.

## How it works

1. Every morning, an automated job fetches BMC's data through a server in Mumbai, checks it, and
   matches each road shape to its project by road name, ward, and start date. A shape that could
   match more than one project is left unmatched rather than guessed.
2. The job adds the day's records to a history ledger that started on 4 July 2026. The ledger
   gives every road a permanent id and records each change BMC makes to a road's status, dates,
   contractor, name, or ward.
3. The results are saved as plain data files in this repository. Every daily snapshot is in the
   git history, so anyone can check what BMC published on a given day.
4. The website is rebuilt from those files. There is no database. Statuses are worked out when
   you load the page, so "overdue" is always measured against today's date in India.

## Limitations

The site can only be as good as BMC's records. It cannot tell you:

- **whether a finished road was finished on time.** BMC publishes no completion dates.
- **why a road is late, on hold, not started, or deleted.** BMC publishes no reasons.
- **what a road cost.** BMC's road records carry no amounts.
- **whether a finished road stays free of potholes.** BMC publishes no complaint data.

Also:

- BMC updates its records irregularly. A road can be finished on the ground and still listed
  as In Progress, or the reverse.
- About one in ten projects has no road shape that can be matched to it. These projects
  appear in lists and counts but not on the map.
- Deadlines are BMC's season targets, so a road can be overdue against BMC's deadline even if
  it met an extension BMC never published.

For the gaps in BMC's own reporting, see
**[What BMC's data does not tell you](https://mumbairoads.info/bmc-data-gaps)**.

## Contributing

Corrections and contributions are welcome.

- **Found a wrong number or a road that looks wrong?** Open an issue with the road's link from
  the site and what you expected to see. Check the [methodology](https://mumbairoads.info/methodology)
  first: many surprises come from BMC's own records, which the site shows as published.
- **Want to change the code?** Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, architecture,
  the data pipeline, and how pull requests are reviewed.
- **Want to change a counting rule?** Rules are deliberate and recorded in
  [decisions.md](decisions.md) with their reasons. A proposal to change one should argue against
  that reasoning with data.

## Further reading

- [Methodology](https://mumbairoads.info/methodology) ([source](docs/methodology.md)): how every
  number on the site is defined
- [Gaps in BMC's road data](https://mumbairoads.info/bmc-data-gaps)
  ([source](docs/bmc-data-gaps.md)): which details BMC's public data does not include
- [Decision register](decisions.md): dated product and engineering decisions with their reasons
