import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "../page";
import { loadDashboardData } from "@/lib/data/load";
import metaFixtureJson from "@/lib/data/fixtures/meta.fixture.json";
import projectsFixtureJson from "@/lib/data/fixtures/projects.fixture.json";
import type { ContractorDossier, Meta, Project } from "@/lib/data/types";

vi.mock("next/dynamic", () => ({
  default: () => {
    function MockMumbaiMap({ selectedProjectId }: { selectedProjectId?: string | null }) {
      return <div data-testid="mock-map" data-selected-project-id={selectedProjectId ?? ""} />;
    }

    return MockMumbaiMap;
  },
}));

vi.mock("@/components/ContractorPanel", () => ({
  default: ({ sortedContractors }: { sortedContractors: ContractorDossier[] }) => (
    <div data-testid="contractor-panel">
      {sortedContractors.map((contractor) => (
        <div
          key={contractor.name}
          data-testid="contractor-dossier"
          data-on-time-rate={contractor.on_time_rate ?? "null"}
          data-overdue-projects={contractor.overdue_projects}
          data-total-projects={contractor.total_projects}
          data-wards={contractor.wards.join("|")}
        >
          {contractor.name}
        </div>
      ))}
    </div>
  ),
}));

vi.mock("@/lib/data/load", () => ({
  loadDashboardData: vi.fn(),
}));

vi.mock("@/lib/data/derive", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/derive")>();

  return {
    ...actual,
    todayIST: vi.fn(() => "2026-07-04"),
  };
});

const knownFixtureId = "subhash-road-bhandup-west-s-x";
const metaFixture = metaFixtureJson satisfies Meta;
const projectsFixture = projectsFixtureJson as Project[] satisfies Project[];
const knownProject = projectsFixture.find((project) => project.id === knownFixtureId) as Project;
const fixtureContractor = "M/s Fixture Builder";

function mockDashboardData(projects: Project[] = [knownProject]) {
  vi.mocked(loadDashboardData).mockResolvedValue({
    projects,
    meta: metaFixture,
    tenders: [],
    activeTenders: [],
  });
}

function projectWith(id: string, overrides: Partial<Project>): Project {
  return {
    ...knownProject,
    id,
    roadName: id,
    workCode: null,
    contractor: fixtureContractor,
    contractorRaw: fixtureContractor,
    ward: "A",
    zone: null,
    status: "In Progress",
    endDate: "2026-07-01",
    imagePath: null,
    hasGeometry: false,
    geometryIds: [],
    timeline: undefined,
    ...overrides,
  };
}

function dossierScopeProjects(): Project[] {
  return [
    projectWith("fixture-completed-a", {
      status: "Completed",
      ward: "A",
      endDate: "2026-05-15",
    }),
    projectWith("fixture-completed-b", {
      status: "Completed",
      ward: "B",
      endDate: "2026-06-10",
    }),
    projectWith("fixture-monsoon-overdue", {
      status: "In Progress",
      ward: "A",
      endDate: "2026-05-31",
    }),
    projectWith("fixture-nonmonsoon-overdue", {
      status: "In Progress",
      ward: "B",
      endDate: "2026-06-15",
    }),
    projectWith("other-active-road", {
      contractor: "M/s Other Builder",
      contractorRaw: "M/s Other Builder",
      status: "In Progress",
      ward: "C",
      endDate: "2026-12-31",
    }),
  ];
}

async function renderDashboardAt(path: string) {
  window.history.pushState({}, "", path);
  render(<Dashboard />);

  await waitFor(() => {
    expect(screen.queryByText("Loading dashboard data")).not.toBeInTheDocument();
  });
}

function getDossier(name: string) {
  const panel = screen.getByTestId("contractor-panel");
  const dossier = within(panel).getByText(name).closest("[data-testid='contractor-dossier']");
  expect(dossier).not.toBeNull();
  return dossier as HTMLElement;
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

describe("Dashboard contractor dossier scoping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.className = "";
    mockDashboardData(dossierScopeProjects());
  });

  it("keeps dossier metrics unchanged when a disruption status filter is active", async () => {
    await renderDashboardAt("/");

    const unfiltered = getDossier(fixtureContractor);
    expect(unfiltered).toHaveAttribute("data-on-time-rate", "50");
    expect(unfiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(unfiltered).toHaveAttribute("data-total-projects", "4");

    fireEvent.click(
      within(screen.getByRole("region", { name: "Road project filters" })).getByRole("button", {
        name: "Completed",
      }),
    );

    const completedFiltered = getDossier(fixtureContractor);
    expect(completedFiltered).toHaveAttribute("data-on-time-rate", "50");
    expect(completedFiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(completedFiltered).toHaveAttribute("data-total-projects", "4");
    expect(getDossier("M/s Other Builder")).toHaveAttribute("data-total-projects", "1");
  });

  it("keeps dossier metrics unchanged when the missed monsoon filter is active", async () => {
    await renderDashboardAt("/");

    const unfiltered = getDossier(fixtureContractor);
    expect(unfiltered).toHaveAttribute("data-on-time-rate", "50");
    expect(unfiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(unfiltered).toHaveAttribute("data-total-projects", "4");

    fireEvent.click(
      within(screen.getByRole("region", { name: "Road project filters" })).getByRole("button", {
        name: /^Past monsoon deadline \(\d+\)$/,
      }),
    );

    const monsoonFiltered = getDossier(fixtureContractor);
    expect(monsoonFiltered).toHaveAttribute("data-on-time-rate", "50");
    expect(monsoonFiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(monsoonFiltered).toHaveAttribute("data-total-projects", "4");
    expect(getDossier("M/s Other Builder")).toHaveAttribute("data-total-projects", "1");
  });

  it("still scopes dossier metrics when a ward filter is active", async () => {
    await renderDashboardAt("/");

    fireEvent.change(screen.getByLabelText("Filter by ward"), { target: { value: "A" } });

    const wardFiltered = getDossier(fixtureContractor);
    expect(wardFiltered).toHaveAttribute("data-on-time-rate", "50");
    expect(wardFiltered).toHaveAttribute("data-overdue-projects", "1");
    expect(wardFiltered).toHaveAttribute("data-total-projects", "2");
    expect(wardFiltered).toHaveAttribute("data-wards", "A");
    expect(within(screen.getByTestId("contractor-panel")).queryByText("M/s Other Builder")).not.toBeInTheDocument();
  });
});
