import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RoadDetailPanel from "../RoadDetailPanel";
import type { DisruptionStatus, Project, Tender } from "@/lib/data/types";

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
  linkedTenders: Tender[] = []
) {
  return render(
    <RoadDetailPanel
      project={project}
      linkedTenders={linkedTenders}
      disruptionStatus={disruptionStatus}
      daysOverdue={daysOverdue}
      currentTodayIST="2026-07-11"
      onClose={vi.fn()}
    />,
  );
}

describe("RoadDetailPanel", () => {
  it("renders the verified ward office mailto link for a known ward", () => {
    renderPanel(baseProject);

    expect(screen.getByText("Accountability")).toBeInTheDocument();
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

  it("renders the estimated contractor guarantee window for a completed road with an end date", () => {
    renderPanel({ ...baseProject, status: "Completed", endDate: "2025-03-31" }, "completed");

    expect(screen.getByText("Likely under contractor guarantee until ~2035.")).toBeInTheDocument();
    expect(
      screen.getByText(/BMC's concretisation contracts carry a roughly 10-year defect-liability period/)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "How road work happens in Mumbai →" })).toHaveAttribute(
      "href",
      "/how-road-work-happens",
    );
  });

  it("omits the contractor guarantee window for non-completed roads", () => {
    renderPanel({ ...baseProject, status: "In Progress", endDate: "2025-03-31" });

    expect(screen.queryByText(/Likely under contractor guarantee/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "How road work happens in Mumbai →" })).not.toBeInTheDocument();
  });

  it("omits the contractor guarantee window for completed roads without a usable end date", () => {
    renderPanel({ ...baseProject, status: "Completed", endDate: null }, "completed");

    expect(screen.queryByText(/Likely under contractor guarantee/)).not.toBeInTheDocument();

    renderPanel({ ...baseProject, status: "Completed", endDate: "0206-03-28" }, "completed");

    expect(screen.queryByText(/Likely under contractor guarantee/)).not.toBeInTheDocument();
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
    expect(screen.getByText(/BMC's records report this road finished \(PQC 100%\)/)).toBeInTheDocument();
    expect(screen.getByText(/counted separately from overdue roads/)).toBeInTheDocument();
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

    fireEvent.focus(screen.getByRole("button", { name: "About Days overdue" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("BMC's own end date");
    expect(screen.getByRole("tooltip")).toHaveTextContent("pre-monsoon target");
  });

  it("shows the not-in-filter-view chip only when the selection is excluded", () => {
    const { rerender } = render(
      <RoadDetailPanel
        project={baseProject}
        linkedTenders={[]}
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
        linkedTenders={[]}
        disruptionStatus="active"
        daysOverdue={0}
        currentTodayIST="2026-07-11"
        onClose={vi.fn()}
        notInFilterView
      />,
    );

    expect(screen.getByText("Not in current filter view")).toBeInTheDocument();
  });

  it("labels linked tender executive summaries as AI-generated", () => {
    const tender: Tender = {
      id: "tender-1",
      filename: "tender.pdf",
      pageCount: 3,
      title: "Road tender",
      contractor: baseProject.contractor,
      contractorRaw: baseProject.contractorRaw,
      estimatedCostRupees: 1000000,
      executiveSummary: "Tender summary text.",
      scopeOfWork: "Road work",
      keyFacts: {},
      processedAt: "2026-07-04T00:00:00.000Z",
    };

    renderPanel(baseProject, "active", 0, [tender]);

    expect(screen.getByText("AI-generated summary")).toBeInTheDocument();
    expect(screen.getByText("Tender summary text.")).toBeInTheDocument();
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
