// @vitest-environment-options {"url":"https://mumbairoads.info"}
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { inject, pageview } from "@vercel/analytics";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "../Dashboard";
import { dashboardProjectsJson } from "@/lib/data/road-evidence";
import metaFixtureJson from "@/lib/data/fixtures/meta.fixture.json";
import projectsFixtureJson from "@/lib/data/fixtures/projects.fixture.json";
import type { ContractorDossier, Meta, Project } from "@/lib/data/types";

vi.mock("@vercel/analytics", () => ({ inject: vi.fn(), pageview: vi.fn() }));

const navigationStore = vi.hoisted(() => {
  let search = "";
  let cachedKey: string | null = null;
  let cachedValue: URLSearchParams | null = null;
  const listeners = new Set<() => void>();

  const notify = () => listeners.forEach((listener) => listener());
  const setSearch = (next: string) => {
    search = next;
    notify();
  };
  const getSnapshot = () => {
    if (cachedKey !== search || cachedValue === null) {
      cachedKey = search;
      cachedValue = new URLSearchParams(search);
    }
    return cachedValue;
  };

  return {
    getSnapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setSearch,
    reset: () => {
      search = "";
      cachedKey = null;
      cachedValue = null;
      listeners.clear();
    },
  };
});

vi.mock("next/navigation", async () => {
  const React = await import("react");

  return {
    useSearchParams: () =>
      React.useSyncExternalStore(navigationStore.subscribe, navigationStore.getSnapshot, navigationStore.getSnapshot),
  };
});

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
          data-overdue-share={contractor.overdue_share ?? "null"}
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

vi.mock("@/lib/search/geocode", async () => {
  const actual = await vi.importActual<typeof import("@/lib/search/geocode")>("@/lib/search/geocode");

  return { ...actual, geocodeMumbai: vi.fn().mockResolvedValue([]) };
});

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

let dashboardProjects: Project[] = [knownProject];

function mockDashboardData(projects: Project[] = [knownProject]) {
  dashboardProjects = projects;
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
  const queryIndex = path.indexOf("?");
  navigationStore.setSearch(queryIndex >= 0 ? path.slice(queryIndex + 1) : "");
  window.history.replaceState(null, "", path);
  render(
    <Dashboard
      projectsJson={dashboardProjectsJson(dashboardProjects)}
      meta={metaFixture}
      renderedTodayIST="2026-07-04"
      roadsUrl="/data/roads.geojson?v=test"
    />,
  );

  await waitFor(() => {
    expect(statsSummary()).toBeInTheDocument();
  });
}

function currentUrl() {
  return `${window.location.pathname}${window.location.search}`;
}

beforeEach(() => {
  navigationStore.reset();
  window.history.replaceState(null, "", "/");
});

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

  it("counts only the published landing road, even if the visitor changes the selection before analytics loads", async () => {
    const path = `/road/${knownFixtureId}`;
    await renderDashboardAt(`/?road=${knownFixtureId}&q=private-place#private`);
    act(() => navigationStore.setSearch(""));

    expect(pageview).toHaveBeenCalledExactlyOnceWith({ path, route: path });
    const options = vi.mocked(inject).mock.calls[0][0];
    expect(options?.disableAutoTrack).toBe(true);
    expect(options?.beforeSend?.({ type: "pageview", url: window.location.href })).toEqual({
      type: "pageview", url: `https://mumbairoads.info${path}`,
    });
    expect(options?.beforeSend?.({ type: "event", url: window.location.href })).toBeNull();
  });

  it("skips analytics when the referring page could disclose private information", async () => {
    using referrer = vi.spyOn(document, "referrer", "get").mockReturnValue("https://example.org/private?q=secret");
    await renderDashboardAt("/");
    expect(inject).not.toHaveBeenCalled();
    expect(pageview).not.toHaveBeenCalled();
  });

  it("reconciles listed, counted and unmapped records when filtering On Hold", async () => {
    mockDashboardData([
      projectWith("conflict", { status: "Completed", startDate: "2026-08-01", endDate: "2026-07-01" }),
      projectWith("hold", { status: "On Hold", startDate: null, endDate: "2026-06-01" }),
      projectWith("missing", { endDate: null, hasGeometry: true, geometryIds: ["line"] }),
    ]);
    await renderDashboardAt("/");
    const coverage = screen.getByLabelText("Project coverage");
    expect(coverage).toHaveTextContent("3 listed");
    expect(coverage).toHaveTextContent("1 excluded from totals");
    expect(coverage).toHaveTextContent("2 without a map location");
    expect(coverage).toHaveTextContent("1 without a deadline");
    fireEvent.click(screen.getByRole("button", { name: "On Hold" }));
    expect(coverage).toHaveTextContent("1 listed");
    expect(coverage).toHaveTextContent("1 without a map location");
    expect(coverage).not.toHaveTextContent("excluded");
    expect(coverage).not.toHaveTextContent("without a deadline");
  });

  it("clears an unknown road id from the URL without throwing", async () => {
    await renderDashboardAt("/?road=missing-road&ref=share");

    await waitFor(() => {
      expect(currentUrl()).toBe("/?ref=share");
    });
    expect(pageview).toHaveBeenCalledExactlyOnceWith({ path: "/", route: "/" });
    expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "");

    expect(screen.queryByLabelText("Selected road details")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { name: knownProject.roadName })).toHaveLength(0);
  });

  it("does not open a panel for a deep link to a Deleted project", async () => {
    mockDashboardData([projectWith("deleted-road", { roadName: "Deleted Road", status: "Deleted" })]);

    await renderDashboardAt("/?road=deleted-road");

    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "");
    });

    expect(screen.queryByLabelText("Selected road details")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { name: "Deleted Road" })).toHaveLength(0);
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
    expect(unfiltered).toHaveAttribute("data-overdue-share", "50");
    expect(unfiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(unfiltered).toHaveAttribute("data-total-projects", "4");

    fireEvent.click(
      within(screen.getByRole("region", { name: "Road project filters" })).getByRole("button", {
        name: "Completed",
      }),
    );

    const completedFiltered = getDossier(fixtureContractor);
    expect(completedFiltered).toHaveAttribute("data-overdue-share", "50");
    expect(completedFiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(completedFiltered).toHaveAttribute("data-total-projects", "4");
    expect(getDossier("M/s Other Builder")).toHaveAttribute("data-total-projects", "1");
  });

  it("keeps dossier metrics unchanged when the missed monsoon filter is active", async () => {
    await renderDashboardAt("/");

    const unfiltered = getDossier(fixtureContractor);
    expect(unfiltered).toHaveAttribute("data-overdue-share", "50");
    expect(unfiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(unfiltered).toHaveAttribute("data-total-projects", "4");

    fireEvent.click(
      within(screen.getByRole("region", { name: "Road project filters" })).getByRole("button", {
        name: /^Past monsoon deadline \(\d+\)$/,
      }),
    );

    const monsoonFiltered = getDossier(fixtureContractor);
    expect(monsoonFiltered).toHaveAttribute("data-overdue-share", "50");
    expect(monsoonFiltered).toHaveAttribute("data-overdue-projects", "2");
    expect(monsoonFiltered).toHaveAttribute("data-total-projects", "4");
    expect(getDossier("M/s Other Builder")).toHaveAttribute("data-total-projects", "1");
  });

  it("still scopes dossier metrics when a ward filter is active", async () => {
    await renderDashboardAt("/");

    fireEvent.change(screen.getByLabelText("Filter by ward"), { target: { value: "A" } });

    const wardFiltered = getDossier(fixtureContractor);
    expect(wardFiltered).toHaveAttribute("data-overdue-share", "50");
    expect(wardFiltered).toHaveAttribute("data-overdue-projects", "1");
    expect(wardFiltered).toHaveAttribute("data-total-projects", "2");
    expect(wardFiltered).toHaveAttribute("data-wards", "A");
    expect(within(screen.getByTestId("contractor-panel")).queryByText("M/s Other Builder")).not.toBeInTheDocument();
  });
});

describe("Dashboard StatsBar contractor KPI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.className = "";
    mockDashboardData(dossierScopeProjects());
  });

  it("counts distinct contractors across the fully filtered projects", async () => {
    await renderDashboardAt("/");

    expect(contractorKpiValue()).toBe("2");

    fireEvent.click(within(statsSummary()).getByText("Overdue"));

    // Both overdue roads belong to one contractor, unlike the area-scoped dossier list.
    expect(contractorKpiValue()).toBe("1");
    expect(getDossier("M/s Other Builder")).toHaveAttribute("data-total-projects", "1");
  });
});

describe("Dashboard selection versus filters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.className = "";
    mockDashboardData([
      projectWith("panel-road", { roadName: "Panel Road", status: "In Progress", endDate: "2026-12-31" }),
      projectWith("overdue-road", { roadName: "Overdue Road", status: "In Progress", endDate: "2026-05-31" }),
    ]);
  });

  it("keeps the selected panel open and flags it when a filter excludes the road", async () => {
    await renderDashboardAt("/?road=panel-road");

    expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "panel-road");
    expect(screen.queryByText("Not in current filter view")).not.toBeInTheDocument();

    fireEvent.click(within(statsSummary()).getByText("Overdue"));

    // Selection persists on the map, the panel stays open, and the mismatch is flagged.
    expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "panel-road");
    expect(screen.getAllByRole("heading", { name: "Panel Road" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Not in current filter view").length).toBeGreaterThan(0);
  });

  it("does not flag the selected road when it matches the active filter", async () => {
    await renderDashboardAt("/?road=panel-road");

    fireEvent.click(within(statsSummary()).getByText("Active Work"));

    expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "panel-road");
    expect(screen.queryByText("Not in current filter view")).not.toBeInTheDocument();
  });
});

describe("Dashboard URL-backed selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.className = "";
    mockDashboardData([projectWith("panel-road", { roadName: "Panel Road" })]);
  });

  it("writes ?road= to the URL when a road is selected via search", async () => {
    await renderDashboardAt("/");

    fireEvent.change(searchCombobox(), { target: { value: "panel" } });
    fireEvent.click(screen.getByRole("option", { name: /Panel Road/ }));

    expect(currentUrl()).toBe("/?road=panel-road");
    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "panel-road");
    });
  });

  it("preserves unrelated query params when writing the road param", async () => {
    await renderDashboardAt("/?ref=twitter");

    fireEvent.change(searchCombobox(), { target: { value: "panel" } });
    fireEvent.click(screen.getByRole("option", { name: /Panel Road/ }));

    expect(currentUrl()).toBe("/?ref=twitter&road=panel-road");
  });

  it("drops ?road= from the URL when the panel is closed", async () => {
    await renderDashboardAt("/?road=panel-road");

    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "panel-road");
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Close road details" })[0]);

    expect(currentUrl()).toBe("/");
    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "");
    });
  });

  it("follows external searchParams changes for back/forward navigation", async () => {
    await renderDashboardAt("/");

    expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "");

    act(() => {
      navigationStore.setSearch("road=panel-road");
    });

    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "panel-road");
    });

    act(() => {
      navigationStore.setSearch("");
    });

    await waitFor(() => {
      expect(screen.getByTestId("mock-map")).toHaveAttribute("data-selected-project-id", "");
    });
  });
});

describe("Dashboard server-rendered data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.className = "";
  });

  it("keeps dated city comparisons off filtered totals and leaves missing weeks blank", () => {
    const meta = { ...metaFixture, scrapedAt: "2026-07-04T00:00:00Z", trend: [
      { date: "2026-06-06", projects: 4, completed: 1, overdue: 1, km: 0.2 },
      { date: "2026-07-04", projects: 5, completed: 2, overdue: 2, km: 0.5 },
    ] };
    render(
      <Dashboard
        projectsJson={dashboardProjectsJson(dossierScopeProjects())}
        meta={meta}
        renderedTodayIST="2026-07-04"
        roadsUrl="/data/roads.geojson?v=test"
      />,
    );
    expect(statsSummary()).toHaveTextContent("+0.3 km in 4 weeks");
    const trend = screen.getByLabelText("Trend");
    expect(trend).toHaveTextContent("+1 in 4 weeks");
    const figures = within(trend).getAllByRole("button").map((week) => week.textContent);
    expect(figures).toEqual(["–9 May", "–", "–", "–", "16 Jun", "–", "–", "–", "24 Jul"]);
    fireEvent.click(screen.getByRole("button", { name: /Colaba \(A\)/ }));
    expect(statValue("Overdue")).toBe("1");
    expect(statsSummary()).not.toHaveTextContent("in 4 weeks");
    expect(trend).toHaveTextContent("+1 in 4 weeks");
    const road = screen.getByRole("button", { name: /fixture-monsoon-overdue/ });
    expect(road).toHaveTextContent(fixtureContractor);
    fireEvent.click(road);
    expect(currentUrl()).toBe("/?road=fixture-monsoon-overdue");
  });

  it("renders statistics and contractor dossiers on the first pass, without a loading state", () => {
    render(
      <Dashboard
        projectsJson={dashboardProjectsJson(dossierScopeProjects())}
        meta={metaFixture}
        renderedTodayIST="2026-07-04"
        roadsUrl="/data/roads.geojson?v=test"
      />,
    );

    expect(contractorKpiValue()).toBe("2");
    expect(getDossier(fixtureContractor)).toHaveAttribute("data-total-projects", "4");
    expect(screen.getByRole("heading", { name: "Mumbai Roads Monitor" })).toBeInTheDocument();
  });

  it("moves from the server-rendered date to the viewer's IST date after hydration", async () => {
    render(
      <Dashboard
        projectsJson={dashboardProjectsJson([projectWith("due-yesterday", { status: "In Progress", endDate: "2026-07-03" })])}
        meta={metaFixture}
        renderedTodayIST="2026-07-02"
        roadsUrl="/data/roads.geojson?v=test"
      />,
    );

    // todayIST() is mocked to 2026-07-04, a day after the road's end date.
    await waitFor(() => {
      expect(statValue("Overdue")).toBe("1");
    });
    expect(statValue("Active Work")).toBe("0");
  });
});

function searchCombobox() {
  return screen.getByRole("combobox", { name: "Search roads, contractors, places" });
}

function statsSummary() {
  return screen.getByRole("region", { name: "Road disruption summary" });
}

function contractorKpiValue() {
  const card = within(statsSummary()).getByText("Contractors").closest(".stat-card") as HTMLElement;
  return card.querySelector(".stat-value")?.textContent;
}

function statValue(label: string) {
  const card = within(statsSummary()).getByText(label).closest(".stat-card") as HTMLElement;
  return card.querySelector(".stat-value")?.textContent;
}
