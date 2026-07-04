import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "../page";
import { loadDashboardData } from "@/lib/data/load";
import metaFixtureJson from "@/lib/data/fixtures/meta.fixture.json";
import projectsFixtureJson from "@/lib/data/fixtures/projects.fixture.json";
import type { Meta, Project } from "@/lib/data/types";

vi.mock("next/dynamic", () => ({
  default: () => {
    function MockMumbaiMap({ selectedProjectId }: { selectedProjectId?: string | null }) {
      return <div data-testid="mock-map" data-selected-project-id={selectedProjectId ?? ""} />;
    }

    return MockMumbaiMap;
  },
}));

vi.mock("@/lib/data/load", () => ({
  loadDashboardData: vi.fn(),
}));

const knownFixtureId = "subhash-road-bhandup-west-s-x";
const metaFixture = metaFixtureJson satisfies Meta;
const projectsFixture = projectsFixtureJson as Project[] satisfies Project[];
const knownProject = projectsFixture.find((project) => project.id === knownFixtureId) as Project;

function mockDashboardData(projects: Project[] = [knownProject]) {
  vi.mocked(loadDashboardData).mockResolvedValue({
    projects,
    meta: metaFixture,
    tenders: [],
    activeTenders: [],
  });
}

async function renderDashboardAt(path: string) {
  window.history.pushState({}, "", path);
  render(<Dashboard />);

  await waitFor(() => {
    expect(screen.queryByText("Loading dashboard data")).not.toBeInTheDocument();
  });
}

describe("Dashboard road deep links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.className = "";
    mockDashboardData();
  });

  it("selects a known road from the road query param", async () => {
    await renderDashboardAt(`/?road=${knownFixtureId}`);

    expect(screen.getAllByRole("heading", { name: knownProject.roadName }).length).toBeGreaterThan(0);
    expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", knownFixtureId);
  });

  it("clears an unknown road id after data loads without throwing", async () => {
    await renderDashboardAt("/?road=missing-road");

    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "");
    });

    expect(screen.queryByLabelText("Selected road details")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { name: knownProject.roadName })).toHaveLength(0);
  });
});
