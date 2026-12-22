# Gaps in BMC's road data

A recent download tells you when Mumbai Roads Monitor read the Brihanmumbai Municipal
Corporation's records. BMC gives no date for its last inspection of your street. Its
project list and its map layer can change at different times.

## When did work start or finish?

On 6 December 2026, we first saw [8th Road in Santacruz West](https://mumbairoads.info/?road=8th-road-santacruz-west-sv-rd-to-linking-rd-h-w-x)
change from Not Started to In Progress. The same record gained a start date of 3 October
2025. Neither date tells us when the crew arrived.

Backdated starts are common. From 4 July to 22 December 2026, we saw 83 projects leave
Not Started and gain their first start date. In 40 of them, that date was more than six
months before the day we first saw it. Our longest gap between downloads was 42 days.

BMC can report 100% progress on the concrete surface while the project remains In Progress.
That percentage says nothing about drains or footpaths. Even when BMC marks the project
Completed, the record has no handover date. We cannot tell whether the contractor finished
on time or when a guarantee expires.

## Why is a project late or on hold?

Roads at different stages can share one end date. The public record gives no reason for
a delay or a pause, and no history of approved extensions. A missed date alone cannot
tell you who caused a delay.

From 4 July to 22 December 2026, we did not see BMC change an end date it had already
listed. If BMC approved extensions in that time, the end dates do not show them. BMC's
phase plans can run later. [Manmala Tank Road](https://mumbairoads.info/?road=manmala-tank-road-g-n-2024-12-07)
in ward G/N has an end date of 31 March 2026, but BMC plans excavation, ducting, and
concreting there until 31 March 2027. We go by the end date, so the site marks it Overdue.
On 22 December, 16 of the 131 projects we counted as Overdue had a concreting plan that
had not yet ended.

A deadline can appear after it has passed. On 22 December 2026, we first saw an end date
for [Subhash Road in Bhandup West](https://mumbairoads.info/?road=subhash-road-bhandup-west-s-x):
30 November 2026. The project went from no deadline to 22 days overdue in one download.
That day, 94 of 2,184 listed projects still had no usable end date.

## Why is my street missing or in the wrong place?

BMC may list a project without a map line we can match. The two sources can disagree on
the scheduled start or use different names. Even a matched line can cover more of a
street than the work does. Search by road name and check the ward and endpoints.
An empty map does not rule out construction nearby.

## Did a deleted project get cancelled?

The [history ledger](../public/data/ledger.json) shows why deletion alone cannot answer
that question. On 18 October 2026, we saw BMC mark the side strip on P D'Mello Road in
ward B as Deleted. On 20 October it was In Progress again. On 22 October it read Completed.
BMC gave no reason for those changes.

## What did the work cost, and did it last?

The road records give no price or payment history. A tender estimate cannot tell you what
BMC paid for one stretch. The records also lack pothole complaints and follow-up inspections,
so a Completed label tells you nothing about the condition of the road today.

See [how we match map lines](methodology.md#map-shapes) and
[which projects count as overdue](methodology.md#road-statuses).
