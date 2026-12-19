# Methodology

Mumbai Roads Monitor counts projects. The Brihanmumbai Municipal Corporation (BMC) can list
several projects on one street. The [same counting rules](#numbers-on-the-dashboard) apply
whether BMC draws one line, several lines, or none for a project.

## Road statuses

Only projects BMC calls **In Progress** can be overdue. The dashboard compares the end date
with today's date in India. An In Progress project due on 31 May stays **Active** through
that day. If BMC still lists it as In Progress on 1 June, we check the final concrete
layer, which BMC calls PQC.

| Status | Rule after the end date |
| --- | --- |
| Awaiting closeout | BMC reports 100% PQC. We also accept a PQC completion date on or before today if progress is at least 95% or BMC gives no percentage. |
| Overdue | Neither condition holds. We count whole days since the end date. |

**100% PQC covers only the concrete surface.** Other work may remain. A missing percentage
means progress is unknown. A photo alone never changes the status because BMC also posts
photos for unfinished projects.

Without a usable end date, an In Progress project stays Active because we cannot assess
lateness. **Not Started** and **On Hold** stay out of the overdue count even after the
deadline. We flag Not Started projects past their deadline. **Completed** means BMC marked
the project complete.

## Dates

BMC's start and end dates describe the schedule. Many roads share a pre-monsoon target.
The listed deadline may differ from a contract deadline or an extension. Phase dates are
plans for excavation, ducting, and concreting. None of these dates establishes when the
contractor handed over the road.

We keep calendar dates as written. For timestamps with a time zone, we use the day in India.
We exclude ambiguous dates, impossible days such as 31 April, years before 2015, and years
more than three years beyond the download year. The road panel flags reversed phase dates
and PQC completion dates in the future or with less than 95% reported progress.

## Numbers on the dashboard

**Listed projects** exclude records BMC marks Deleted. **Counted projects** also exclude
Completed records with a start date in the future or after their end date. You can still
find those records in search and on the map where a line exists. In Progress records with
the same conflict count because the schedule alone cannot rule out ongoing work.

We count missing deadlines and map locations across all listed projects that match your
filters. We check for missing PQC percentages only on In Progress projects.

**Disrupted kilometres** add up the reported lengths of Active and Overdue projects.
The total is partial if some lengths are missing and unknown if all are missing. No matching
projects means zero kilometres. These totals cannot measure how much of a street is dug up
or closed. **Near me** uses the distance to mapped lines for these two statuses, regardless
of the filters you selected.

**Mumbai trend** shows citywide totals every seven days back from the latest download.
We apply the same rules to each day's saved BMC records, using that date in IST. Four-week
changes compare the latest totals with exactly 28 days earlier. We subtract lengths before
rounding. We leave gaps for missing dates or incomplete length totals. A change is net:
projects can enter or leave the list, and a deadline can pass without BMC editing a record.

Filters narrow the cards and the road list. The trend stays citywide. We show changes on
the cards only with no filters and on the day of the download. **Most overdue projects**
ranks wards or contractors by the number of overdue projects, not the length of the delay.
Neighbourhood names on the map select whole municipal wards, which can include other areas.

## Contractor dossiers

We group contractor names after removing work codes at the end, full stops, and extra
spaces. The dashboard counts distinct named contractors in the filtered list. A blank name
means the assignment is unknown. Ward and contractor
filters narrow each dossier. Status and monsoon filters leave its figures unchanged so you
can compare a contractor's backlog with its completed work.

**Overdue share** divides Overdue projects by the sum of Completed and Overdue projects.
For example, two Overdue and eight Completed give 20%, regardless of how many are Active
or Awaiting closeout. With neither Completed nor Overdue projects, the share is undefined.
It measures the current backlog. BMC gives no completion date for the whole project, so we
cannot calculate an on-time rate.

**Delivered kilometres** include only Completed projects that pass the date checks.
We average days overdue across Overdue projects only.

## Monsoon deadline

The dashboard's monsoon filter uses 31 May of the current year. Through 31 May it has no
matches. From 1 June it selects Overdue projects due on or before that cut-off.

The [monsoon report](https://mumbairoads.info/monsoon) and ward reports use the date we
downloaded the road data, in India time. Through 31 May the monsoon report shows In Progress
projects due by the cut-off that lack [evidence of concrete completion](#road-statuses).
After that, it uses the same rule as the filter. Projects leave the report as their records change.

## Map shapes

BMC publishes a project list and a separate map layer. We first match the road name, ward,
and scheduled start date. If the date is missing or the dates disagree, the name and ward
must identify a single project. We reject ambiguous matches and conflicting work codes.

We round coordinates to five decimal places and remove consecutive repeats. We skip lines
with fewer than two distinct points but keep the project's progress. We count each line
once per project, even if BMC draws it again in reverse. Two projects can share a stretch.

The road panel flags a mapped length under one third or over three times the listed length.
We also check the distance from each point BMC supplied on one line to the other line,
in both directions. We flag the pair if every distance exceeds both 1 km and three times
the listed length. A warning does not move either line on the map.

We check each shape against the older 24 wards on [OpenCity's map](https://data.opencity.in/dataset/mumbai-wards-map/resource/0318c3e8-1530-4bf4-b29b-7281573dee8a),
published in November 2025. We flag a shape only if every point lies more than 0.01°
(just over 1 km in Mumbai) beyond the same edge of the rectangle around its listed ward.
This rough check misses some errors and cannot confirm today's boundaries. **Near me**
keeps the distance to the flagged line, warns that the work site is uncertain and skips
that line when estimating your ward. Project counts still use BMC's listed ward.

The **match rate** tells you what share of map shapes link to a project. **Map coverage**
tells you what share of listed projects have a shape. Neither verifies the location on the
ground. The [road data summary](https://mumbairoads.info/data/meta.json) gives the counts
and explains how many matches used each rule.

## History ledger

Since 4 July 2026, the [history ledger](../public/data/ledger.json) has recorded changes we
observe in status, scheduled dates, contractor, road name, and ward. We date a change when
we first see it. We can miss changes between downloads.

We match records across downloads only when the match is unique on both sides. We try the
record ID first, then the road name and ward. We require the same end date on the first
pass and drop that requirement on the second. For a rename or ward correction we compare
contractor, end date, length, and the unchanged name or ward.
Matched records keep a permanent ID so older links can still open the project.

The [deleted projects page](https://mumbairoads.info/deleted) shows the last known record for
projects now marked Deleted or missing from BMC's list. We need a prior record to show a
deletion. If a project returns, it leaves this list and its history stays in the ledger.

## How fresh are the sources?

We try to download BMC's roads and Maharashtra's tender notices daily. Each source has its
own last successful download time. The dashboard flags road downloads and the newest edit
anywhere in BMC's map layer separately when either is more than 36 hours old. An edit to
one road tells us nothing about progress on another. BMC's project list gives no edit date
for each status.

## Bids and traffic orders

Some road panels cite a page and row from a BMC bid for road work or water mains.
Before applying filters, we require a unique match on work code, ward, and full road name
in both the bid schedule and the project list. We ignore case and extra spaces in names.
These bids describe proposed work. They cannot confirm an award or a guarantee expiry date.

We match selected orders signed by the traffic police to a project ID, road name, and ward.
We show each order from its first through its last day in India. An order may concern other
work on the same street. It does not change BMC's project status. The absence of an order
does not mean the street is open.

## Tenders

On [Maharashtra's procurement portal](https://mahatenders.gov.in/nicgep/app?page=FrontEndTendersByOrganisation&service=page),
we look under Municipal Corporation of Greater Mumbai for the Roads and Traffic Department.
We exclude ward offices and the Traffic sub-department. A notice invites bids. It does not
identify the winning contractor or what BMC paid.

The [saved list](https://mumbairoads.info/data/tenders-active.json) can include notices that
have since closed. The tab checks closing times in India and groups expired notices separately.
If only some open notices give an estimated value, we show their subtotal and how many
notices it covers. If none give an estimate, the value is unknown.
We show no open count if a deadline is unclear, the list is missing, or the download time
is invalid, in the future, or more than 36 hours ago. **Unknown does not mean zero.** Check
the portal before relying on a deadline.

Our automated requests identify the site and read only public listings and notice details.
We wait half a second between detail requests. The portal's `robots.txt` disallows crawling.
We do not bypass a login or CAPTCHA and will stop if the portal asks.

See [Gaps in BMC's road data](bmc-data-gaps.md) for examples from the records.
