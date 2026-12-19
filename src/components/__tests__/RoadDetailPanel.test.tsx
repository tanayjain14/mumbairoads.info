import { fireEvent, render, screen, waitForElementToBeRemoved } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RoadDetailPanel from "../RoadDetailPanel";
import type { DisruptionStatus, Project } from "@/lib/data/types";

const baseProject: Project = {
  id: "test-road",
  roadName: "Test Road",
  workCode: "W-001",
  contractor: "M/s Test Contractor",
  contractorRaw: "M/s Test Contractor W-001",
  ward: "M/E",
  zone: "Eastern Suburbs",
  roadType: "Concrete",
  lengthM: 250,
  widthM: 12,
  status: "In Progress",
  startDate: "2026-06-01",
  endDate: "2026-08-01",
  imagePath: null,
  hasGeometry: true,
  geometryIds: ["road-1"],
};

function renderPanel(
  project: Project,
  disruptionStatus: DisruptionStatus = "active",
  daysOverdue = 0,
) {
  return render(
    <RoadDetailPanel
      project={project}
      disruptionStatus={disruptionStatus}
      daysOverdue={daysOverdue}
      currentTodayIST="2026-07-11"
      onClose={vi.fn()}
    />,
  );
}

describe("RoadDetailPanel", () => {
  it("explains the missing map location only for a project without a matched road", () => {
    const { unmount } = renderPanel({ ...baseProject, hasGeometry: false, geometryIds: [] });
    expect(screen.getByText(/No map location/)).toBeInTheDocument();
    unmount();
    renderPanel(baseProject);
    expect(screen.queryByText(/No map location/)).not.toBeInTheDocument();
  });

  it("renders the verified ward office mailto link for a known ward", () => {
    renderPanel(baseProject);

    expect(screen.getByText("Contractor and ward office")).toBeInTheDocument();
    expect(screen.getByText("M/s Test Contractor W-001")).toBeInTheDocument();
    expect(screen.getByText("Ward office of record:").closest("div")).toHaveTextContent(
      "Ward office of record: M/E — Assistant Commissioner ac.meast@mcgm.gov.in",
    );
    expect(screen.getByRole("link", { name: "ac.meast@mcgm.gov.in" })).toHaveAttribute(
      "href",
      "mailto:ac.meast@mcgm.gov.in",
    );
    expect(screen.getByText(/not the specific engineer on this contract/)).toBeInTheDocument();
  });

  it("omits the ward office claim when the project has no ward", () => {
    renderPanel({ ...baseProject, ward: null });

    expect(screen.queryByText("Ward office of record:")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /@mcgm\.gov\.in/ })).not.toBeInTheDocument();
  });

  it("does not turn a scheduled end date into a contractor guarantee", () => {
    renderPanel({ ...baseProject, status: "Completed", endDate: "2025-03-31" }, "completed");

    expect(screen.queryByText(/2035/)).not.toBeInTheDocument();
    expect(screen.getByText(/does not publish the actual completion date/)).toHaveTextContent(/finished on time/);
    expect(screen.getByText(/cannot establish when the contractor guarantee expires/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "How road work happens in Mumbai →" })).toHaveAttribute(
      "href",
      "/how-road-work-happens",
    );
  });

  it("cites the conflicting tender only for the affected stretch and retains BMC's code", () => {
    const road = { ...baseProject, ward: "S", workCode: "C-322",
      roadName: "Trolly Line Road, Bhandup Post office to Culvert, Bhandup East" };
    const { unmount } = renderPanel(road);
    expect(screen.getByText("C-322")).toBeInTheDocument();
    expect(screen.getByText(/E-322 bid/)).toHaveTextContent("p. 70, row 192");
    expect(screen.queryByRole("link", { name: /E-322/ })).toBeNull();
    unmount();
    renderPanel({ ...road, workCode: "E-322" });
    expect(screen.queryByText(/E-322 bid/)).toBeNull();
  });

  it("distinguishes separated map segments from a length discrepancy", () => {
    const { unmount } = renderPanel({ ...baseProject, geometryWarning: "separated" });
    expect(screen.getByText(/segments are unusually far apart/)).toBeInTheDocument();
    unmount();
    renderPanel({ ...baseProject, geometryWarning: "length" });
    expect(screen.getByText(/mapped distance differs/)).toBeInTheDocument();
  });

  it("qualifies the location even if the only line agrees with the listed length", () => {
    renderPanel({ ...baseProject, distantGeometryIds: ["road-1"] });
    expect(screen.getByText(/cannot verify the work site/)).toHaveTextContent("outside Ward M/E on an older ward map");
    expect(screen.queryByText(/unusually far apart/)).toBeNull();
  });

  it("separates unknown lateness, invalid deadlines and missing progress", () => {
    const { unmount } = renderPanel({ ...baseProject, endDate: null });
    expect(screen.getByText(/lists no deadline/)).toHaveTextContent("cannot tell whether it is late");
    expect(screen.getByText(/does not mean zero progress/)).toBeInTheDocument();
    unmount();
    renderPanel({ ...baseProject, endDate: null, malformedDates: { endDate: "0001-01-01" } });
    expect(screen.getByText(/deadline is invalid/)).toBeInTheDocument();
    expect(screen.queryByText(/lists no deadline/)).toBeNull();
  });

  it("explains a passed deadline on a paused project only after the due day", () => {
    const project = { ...baseProject, status: "On Hold" } as const;
    const { unmount } = renderPanel({ ...project, endDate: "2026-07-11" }, "on_hold");
    expect(screen.queryByText(/deadline has passed/)).toBeNull();
    unmount();
    renderPanel({ ...project, endDate: "2026-07-10" }, "on_hold");
    expect(screen.getByText(/deadline has passed/)).toHaveTextContent(/On Hold.*overdue/);
    expect(screen.queryByText(/\d+d overdue/)).toBeNull();
  });

  it("flags reversed phases and future concrete dates before a project's deadline", () => {
    renderPanel({ ...baseProject, timeline: {
      excavation: { plannedStart: "2026-04-06", plannedEnd: "2026-02-26" },
      ducting: { plannedStart: null, plannedEnd: null },
      concreting: { plannedStart: null, plannedEnd: null },
      pqcPercentProgress: 12.5,
      pqcCompletedOn: "2027-01-21",
    } });
    expect(screen.getByText(/BMC-listed dates are inconsistent/)).toBeInTheDocument();
    expect(screen.getByText("21 Jan 2027").parentElement).toHaveTextContent(/in the future/);
    expect(screen.getByText("12.5%")).toBeInTheDocument();
  });

  it("shows the reported surface date without inferring a project finish date", () => {
    renderPanel({ ...baseProject, endDate: null, timeline: {
      excavation: { plannedStart: null, plannedEnd: null },
      ducting: { plannedStart: null, plannedEnd: null },
      concreting: { plannedStart: null, plannedEnd: null },
      pqcPercentProgress: 95.83,
      pqcCompletedOn: "2026-07-09",
    } });
    expect(screen.getByText("9 Jul 2026").parentElement).toHaveTextContent(/does not confirm the whole project/);
    expect(screen.getByText("95.83%")).toBeInTheDocument();
    expect(screen.getByText(/cannot tell whether it is late/)).toBeInTheDocument();
  });

  it.each([
    [0, /0% for the concrete surface/],
    [99.99, null],
    [100, /does not confirm the whole project is finished/],
  ] as const)("keeps the reported %s%% distinct from missing progress and overall status", (progress, caveat) => {
    renderPanel({ ...baseProject, timeline: {
      excavation: { plannedStart: null, plannedEnd: null },
      ducting: { plannedStart: null, plannedEnd: null },
      concreting: { plannedStart: null, plannedEnd: null },
      pqcPercentProgress: progress,
      pqcCompletedOn: null,
    } });
    expect(screen.getByText(`${progress}%`)).toBeInTheDocument();
    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.queryByText(/does not mean zero progress/)).toBeNull();
    if (caveat) expect(screen.getByText(caveat)).toBeInTheDocument();
    else expect(screen.queryByText(/whole project is finished|0% for the concrete surface/)).toBeNull();
  });

  it("explains PQC progress from the timeline block", () => {
    renderPanel({
      ...baseProject,
      timeline: {
        excavation: { plannedStart: null, plannedEnd: null },
        ducting: { plannedStart: null, plannedEnd: null },
        concreting: { plannedStart: null, plannedEnd: null },
        pqcPercentProgress: 100,
        pqcCompletedOn: null,
      },
    });

    const pqcInfo = screen.getByRole("button", { name: "About PQC progress" });
    fireEvent.focus(pqcInfo);

    expect(screen.getByRole("tooltip")).toHaveTextContent("Pavement Quality Concrete");
    expect(screen.getByRole("tooltip")).toHaveTextContent("the actual concrete road surface");
  });

  it("shows the awaiting closeout badge and names the matching completion evidence", () => {
    renderPanel(
      {
        ...baseProject,
        endDate: "2026-07-01",
        imagePath: "LocationCompletedRoads/test-road-complete.jpg",
        timeline: {
          excavation: { plannedStart: null, plannedEnd: null },
          ducting: { plannedStart: null, plannedEnd: null },
          concreting: { plannedStart: null, plannedEnd: null },
          pqcPercentProgress: 100,
          pqcCompletedOn: null,
        },
      },
      "awaiting_closeout",
    );

    expect(screen.getByText("Awaiting closeout")).toBeInTheDocument();
    expect(screen.getByText(/PQC 100%/)).toHaveTextContent(/does not confirm the whole project is finished/);
    expect(screen.getByText(/counted separately from overdue roads/)).toBeInTheDocument();
  });

  it("lets residents retry a failed BMC photo without leaving the road", async () => {
    renderPanel({ ...baseProject, imagePath: "LocationCompletedRoads/test-road.jpg" });
    const photo = screen.getByRole("img", { name: "BMC progress photo for Test Road" });
    fireEvent.error(photo);
    expect(screen.getByText("M/s Test Contractor W-001")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry photo" }));
    const retried = screen.getByRole("img", { name: "BMC progress photo for Test Road" });
    expect(retried).toHaveAttribute("src", photo.getAttribute("src"));
    const loading = screen.getByText(/Loading photo/);
    fireEvent.load(retried);
    await waitForElementToBeRemoved(loading);
    expect(screen.queryByRole("button", { name: "Retry photo" })).not.toBeInTheDocument();
  });

  it("renders malformed BMC dates as N/A with the raw value in the title", () => {
    renderPanel({ ...baseProject, startDate: "0206-03-28" });

    const malformedDate = screen.getByText("N/A (malformed source date)");

    expect(malformedDate).toBeInTheDocument();
    expect(malformedDate).toHaveAttribute("title", "0206-03-28");
  });

  it("renders BMC's inconsistent date-pair flag when start date is after end date", () => {
    renderPanel({ ...baseProject, startDate: "2026-11-01", endDate: "2026-05-30" });

    expect(screen.getByText("BMC-listed dates are inconsistent for this record.")).toBeInTheDocument();
  });

  it("does not render the inconsistent date-pair flag for ordered dates", () => {
    renderPanel({ ...baseProject, startDate: "2026-01-01", endDate: "2026-05-30" });

    expect(screen.queryByText("BMC-listed dates are inconsistent for this record.")).not.toBeInTheDocument();
  });

  it("explains the days-overdue caveat from the overdue badge", () => {
    renderPanel({ ...baseProject, endDate: "2026-05-31" }, "overdue", 34);

    expect(screen.getByText("34d overdue by BMC dates")).toBeInTheDocument();
    expect(screen.getByText(/records do not confirm completion/)).toBeInTheDocument();
    fireEvent.focus(screen.getByRole("button", { name: "About Days overdue" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("BMC's own end date");
    expect(screen.getByRole("tooltip")).toHaveTextContent("pre-monsoon target");
  });

  it("shows the not-in-filter-view chip only when the selection is excluded", () => {
    const { rerender } = render(
      <RoadDetailPanel
        project={baseProject}
        disruptionStatus="active"
        daysOverdue={0}
        currentTodayIST="2026-07-11"
        onClose={vi.fn()}
        notInFilterView={false}
      />,
    );

    expect(screen.queryByText("Not in current filter view")).not.toBeInTheDocument();

    rerender(
      <RoadDetailPanel
        project={baseProject}
        disruptionStatus="active"
        daysOverdue={0}
        currentTodayIST="2026-07-11"
        onClose={vi.fn()}
        notInFilterView
      />,
    );

    expect(screen.getByText("Not in current filter view")).toBeInTheDocument();
  });

  it("flags a BMC date/status conflict on completed roads with future start dates", () => {
    renderPanel(
      { ...baseProject, status: "Completed", startDate: "2026-10-01", endDate: "2027-05-31" },
      "completed",
    );

    expect(screen.getByText(/dates for this road contradict its status/)).toBeInTheDocument();
    expect(screen.getByText(/excluded from statistics and contractor totals/)).toBeInTheDocument();
  });

  it("flags in-progress date conflicts as still counting toward disruption", () => {
    renderPanel(
      { ...baseProject, status: "In Progress", startDate: "2026-10-01", endDate: "2027-05-31" },
      "active",
    );

    expect(screen.getByText(/still counts as active disruption/)).toBeInTheDocument();
  });

  it("shows no date-conflict note for consistent records", () => {
    renderPanel(baseProject);

    expect(screen.queryByText(/contradict its status/)).not.toBeInTheDocument();
  });
});
