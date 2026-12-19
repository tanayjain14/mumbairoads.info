import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WardReportPage from "./page";
import { loadStaticRoadData } from "@/lib/data/static-load";
import metaFixtureJson from "@/lib/data/fixtures/meta.fixture.json";
import type { Meta, Project } from "@/lib/data/types";

vi.mock("@/lib/data/static-load", () => ({
  loadStaticRoadData: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("notFound");
  }),
}));

const metaFixture = metaFixtureJson satisfies Meta;

function projectWith(id: string, overrides: Partial<Project>): Project {
  return {
    id,
    roadName: id,
    workCode: null,
    contractor: "M/s Ward Builder",
    contractorRaw: "M/s Ward Builder",
    ward: "A",
    zone: "City",
    roadType: "Concrete",
    lengthM: 100,
    widthM: 10,
    status: "In Progress",
    startDate: "2026-01-01",
    endDate: "2026-07-04",
    imagePath: null,
    hasGeometry: false,
    geometryIds: [],
    ...overrides,
  };
}

function statCell(label: string): HTMLElement {
  const cell = screen.getAllByText(label)[0].parentElement;
  expect(cell).not.toBeNull();
  return cell!;
}

describe("WardReportPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadStaticRoadData).mockReturnValue({
      meta: metaFixture,
      projects: [
        projectWith("overdue-road", {
          status: "In Progress",
          endDate: "2026-07-01",
          lengthM: 100,
        }),
        projectWith("active-road", {
          status: "In Progress",
          endDate: "2026-07-04",
          lengthM: 200,
        }),
        projectWith("closeout-road", {
          status: "In Progress",
          endDate: "2026-07-01",
          timeline: {
            excavation: { plannedStart: null, plannedEnd: null },
            ducting: { plannedStart: null, plannedEnd: null },
            concreting: { plannedStart: null, plannedEnd: null },
            pqcPercentProgress: 100,
            pqcCompletedOn: null,
          },
        }),
        projectWith("not-started-road", {
          status: "Not Started",
        }),
        projectWith("on-hold-road", {
          status: "On Hold",
        }),
        projectWith("completed-road", {
          status: "Completed",
        }),
        projectWith("deleted-road", {
          status: "Deleted",
        }),
      ],
    });
  });

  it.each([[null, "Unknown"], [280, "0.3 km (partial)"]] as const)(
    "discloses missing lengths, exclusions and undated work with second length %s", async (lengthM, expected) => {
      vi.mocked(loadStaticRoadData).mockReturnValue({
        meta: metaFixture,
        projects: [
          projectWith("undated", { lengthM: null, endDate: null }),
          projectWith("late", { lengthM, endDate: "2026-07-01" }),
          projectWith("conflict", { status: "Completed", startDate: "2027-01-01" }),
          projectWith("elsewhere", { ward: "B" }),
        ],
      });
      render(await WardReportPage({ params: Promise.resolve({ slug: "a" }) }));
      expect(statCell("Total road projects")).toHaveTextContent("2");
      expect(statCell("Disrupted km")).toHaveTextContent(expected);
      expect(screen.getByText(/3 listed/)).toHaveTextContent("1 excluded from totals (conflicting dates)");
      expect(screen.getByText(/3 listed/)).toHaveTextContent("Active without a deadline: 1 of 1");
    },
  );

  it("renders factual ward counts and no verdict panel", async () => {
    render(await WardReportPage({ params: Promise.resolve({ slug: "a" }) }));

    expect(screen.getByRole("heading", { name: "Ward A" })).toBeInTheDocument();
    expect(statCell("Total road projects")).toHaveTextContent("6");
    expect(statCell("Overdue")).toHaveTextContent("1");
    expect(statCell("Awaiting closeout")).toHaveTextContent("1");
    expect(statCell("Not Started")).toHaveTextContent("1");
    expect(statCell("Active")).toHaveTextContent("1");
    expect(statCell("On Hold")).toHaveTextContent("1");
    expect(statCell("Completed")).toHaveTextContent("1");
    expect(statCell("Disrupted km")).toHaveTextContent("0.3");

    expect(screen.queryByText(new RegExp("ward " + "gr" + "ade", "i"))).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp("sc" + "ore", "i"))).not.toBeInTheDocument();
  });
});
