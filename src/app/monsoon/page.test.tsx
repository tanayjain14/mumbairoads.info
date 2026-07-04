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

  it("frames the report as BMC-listed In Progress records and excludes photo-only closeout roads", () => {
    render(<MonsoonReportPage />);

    expect(
      screen.getByRole("heading", {
        name: "1 roads BMC still lists as In Progress past the pre-monsoon deadline",
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/BMC's records do not yet show completion evidence/)).toBeInTheDocument();
    expect(screen.getByText(/Roads whose BMC records show completion/)).toBeInTheDocument();
    expect(screen.getByText("BMC-listed roads").parentElement).toHaveTextContent("1");
    expect(screen.getByRole("heading", { name: "Roads BMC lists In Progress" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Missed Road" })).toBeInTheDocument();
    expect(screen.queryByText("Photo-only Closeout Road")).not.toBeInTheDocument();
  });

  it("uses BMC-listed wording in metadata", () => {
    const metadata = generateMetadata();

    expect(metadata.description).toContain(
      "1 roads BMC still lists as In Progress past the pre-monsoon deadline"
    );
  });
});
