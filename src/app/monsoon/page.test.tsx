import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MonsoonReportPage, { generateMetadata } from "./page";
import { loadStaticRoadData } from "@/lib/data/static-load";
import metaFixtureJson from "@/lib/data/fixtures/meta.fixture.json";
import type { Meta, Project } from "@/lib/data/types";

vi.mock("@/lib/data/static-load", () => ({
  loadStaticRoadData: vi.fn(),
}));

const metaFixture = metaFixtureJson satisfies Meta;

function projectWith(id: string, overrides: Partial<Project>): Project {
  return {
    id,
    roadName: id,
    workCode: null,
    contractor: "M/s Monsoon Builder",
    contractorRaw: "M/s Monsoon Builder",
    ward: "A",
    zone: "City",
    roadType: "Concrete",
    lengthM: 100,
    widthM: 10,
    status: "In Progress",
    startDate: "2026-01-01",
    endDate: "2026-05-31",
    imagePath: null,
    hasGeometry: false,
    geometryIds: [],
    timeline: {
      excavation: { plannedStart: null, plannedEnd: null },
      ducting: { plannedStart: null, plannedEnd: null },
      concreting: { plannedStart: null, plannedEnd: null },
      pqcPercentProgress: 50,
      pqcCompletedOn: null,
    },
    ...overrides,
  };
}

describe("MonsoonReportPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadStaticRoadData).mockReturnValue({
      meta: metaFixture,
      projects: [
        projectWith("missed-road", {
          roadName: "Missed Road",
        }),
        projectWith("photo-only-closeout", {
          roadName: "Photo-only Closeout Road",
          imagePath: "LocationCompletedRoads/photo-only-closeout.jpg",
        }),
        projectWith("completed-road", {
          roadName: "Completed Road",
          status: "Completed",
        }),
      ],
    });
  });

  it("frames the report as BMC-listed In Progress records and counts photo-only roads as missed", () => {
    render(<MonsoonReportPage />);

    expect(
      screen.getByRole("heading", {
        name: "2 roads past the pre-monsoon deadline with no completion evidence in BMC's records",
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/BMC's records do not yet show completion evidence/)).toBeInTheDocument();
    expect(screen.getByText(/final concrete \(PQC\) at 100%/)).toBeInTheDocument();
    expect(screen.getByText(/no longer exempts a road/)).toBeInTheDocument();
    expect(screen.getByText(/This count reflects the dated snapshot/)).toHaveTextContent(
      "It is not a historical tally of every road that missed the deadline."
    );
    expect(screen.getByText("Past deadline").parentElement).toHaveTextContent("2");
    expect(screen.getByRole("heading", { name: "Roads BMC lists In Progress" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Missed Road" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Photo-only Closeout Road" })).toBeInTheDocument();
  });

  it("distinguishes incomplete totals, contractors with no lengths and projects with no deadline", () => {
    vi.mocked(loadStaticRoadData).mockReturnValue({
      meta: metaFixture,
      projects: [
        projectWith("known", { lengthM: 730 }),
        projectWith("unknown", { lengthM: null, contractor: "Other" }),
        projectWith("undated", { endDate: null }),
      ],
    });
    render(<MonsoonReportPage />);
    expect(screen.getByText("BMC-listed km").parentElement).toHaveTextContent("0.7 km (partial)");
    expect(screen.getByRole("row", { name: /^Other 1/ })).toHaveTextContent("Unknown");
    expect(screen.getByText(/1 In Progress with no usable deadline/)).toBeInTheDocument();
  });

  it("uses BMC-listed wording in metadata", () => {
    const metadata = generateMetadata();

    expect(metadata.description).toContain(
      "2 roads past the 31 May 2026 pre-monsoon deadline with no completion evidence in BMC's records"
    );
  });

  it("excludes pre-monsoon roads with completion evidence even before their end date", () => {
    vi.mocked(loadStaticRoadData).mockReturnValue({
      meta: {
        ...metaFixture,
        scrapedAt: "2026-05-01T00:30:00+05:30",
      },
      projects: [
        projectWith("pqc-evidence-road", {
          roadName: "PQC Evidence Road",
          endDate: "2026-05-15",
          timeline: {
            excavation: { plannedStart: null, plannedEnd: null },
            ducting: { plannedStart: null, plannedEnd: null },
            concreting: { plannedStart: null, plannedEnd: null },
            pqcPercentProgress: 100,
            pqcCompletedOn: null,
          },
        }),
        projectWith("no-evidence-road", {
          roadName: "No Evidence Road",
          endDate: "2026-05-15",
        }),
      ],
    });

    render(<MonsoonReportPage />);

    expect(
      screen.getByRole("heading", {
        name: "1 roads BMC lists as due before the monsoon with no completion evidence on file",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("Due before monsoon").parentElement).toHaveTextContent("1");
    expect(screen.getByRole("link", { name: "No Evidence Road" })).toBeInTheDocument();
    expect(screen.queryByText("PQC Evidence Road")).not.toBeInTheDocument();
  });
});
