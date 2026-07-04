import { fireEvent, render, screen } from "@testing-library/react";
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

function renderPanel(project: Project, disruptionStatus: DisruptionStatus = "active", daysOverdue = 0) {
  return render(
    <RoadDetailPanel
      project={project}
      linkedTenders={[]}
      disruptionStatus={disruptionStatus}
      daysOverdue={daysOverdue}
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

  it("shows the awaiting closeout badge and administrative closeout note", () => {
    renderPanel(
      {
        ...baseProject,
        endDate: "2026-07-01",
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
    expect(screen.getByText(/Concrete laid \(PQC 100%\)/)).toBeInTheDocument();
    expect(screen.getByText(/not active delay/)).toBeInTheDocument();
  });

  it("renders malformed BMC dates as N/A with the raw value in the title", () => {
    renderPanel({ ...baseProject, startDate: "0206-03-28" });

    const malformedDate = screen.getByText("N/A (malformed source date)");

    expect(malformedDate).toBeInTheDocument();
    expect(malformedDate).toHaveAttribute("title", "0206-03-28");
  });

  it("explains the days-overdue caveat from the overdue badge", () => {
    renderPanel({ ...baseProject, endDate: "2026-05-31" }, "overdue", 34);

    fireEvent.focus(screen.getByRole("button", { name: "About Days overdue" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("BMC's own end date");
    expect(screen.getByRole("tooltip")).toHaveTextContent("pre-monsoon target");
  });
});
