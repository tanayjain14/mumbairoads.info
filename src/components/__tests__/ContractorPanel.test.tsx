import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ContractorPanel from "../ContractorPanel";
import type { DossierSort } from "@/lib/data/aggregate";
import type { ContractorDossier } from "@/lib/data/types";

function dossierWith(name: string, overrides: Partial<ContractorDossier> = {}): ContractorDossier {
  return {
    name,
    total_projects: 1,
    completed_projects: 0,
    in_progress_projects: 1,
    not_started_projects: 0,
    not_started_past_deadline_projects: 0,
    overdue_projects: 0,
    awaiting_closeout_projects: 0,
    total_length_km: 1,
    missing_lengths: 0,
    completed_missing_lengths: 0,
    delivered_km: 0,
    in_progress_km: 1,
    overdue_share: null,
    wards: ["A"],
    avg_days_overdue: 0,
    ...overrides,
  };
}

describe("ContractorPanel", () => {
  const headlineCases: Array<{
    sort: DossierSort;
    overrides: Partial<ContractorDossier>;
    value: string;
    sublabel: string;
  }> = [
    {
      sort: "overdue",
      overrides: { overdue_projects: 1 },
      value: "1",
      sublabel: "overdue roads",
    },
    {
      sort: "overdueShare",
      overrides: { completed_projects: 3, overdue_projects: 1, overdue_share: 25 },
      value: "25%",
      sublabel: "currently overdue",
    },
    {
      sort: "projects",
      overrides: { total_projects: 1234 },
      value: "1,234",
      sublabel: "projects",
    },
    {
      sort: "volume",
      overrides: { total_length_km: 12.34 },
      value: "12.3",
      sublabel: "km listed",
    },
    {
      sort: "volume",
      overrides: { total_length_km: 0, missing_lengths: 1 },
      value: "Unknown",
      sublabel: "km listed · 1 missing",
    },
  ];

  it.each(headlineCases)(
    "renders the headline metric for $sort sort",
    ({ sort, overrides, value, sublabel }) => {
      render(
        <ContractorPanel
          panelId="contractors"
          labelledBy="contractors-tab"
          sortedContractors={[dossierWith("M/s Metric Builder", overrides)]}
          selectedContractor={null}
          showAllContractors={false}
          contractorSort={sort}
          onContractorSortChange={vi.fn()}
          onContractorSelect={vi.fn()}
          onShowAllContractorsChange={vi.fn()}
        />,
      );

      expect(screen.getByText(value)).toBeInTheDocument();
      expect(screen.getByText(sublabel)).toBeInTheDocument();

      if (sort === "overdueShare") {
        expect(screen.getByRole("button", { name: "About Overdue share" })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole("button", { name: "About Overdue share" })).not.toBeInTheDocument();
      }
    },
  );

  it("renders an em dash and explanation when no due work exists for overdue share", () => {
    render(
      <ContractorPanel
        panelId="contractors"
        labelledBy="contractors-tab"
        sortedContractors={[dossierWith("M/s Not Yet Due Builder")]}
        selectedContractor={null}
        showAllContractors={false}
        contractorSort="overdueShare"
        onContractorSortChange={vi.fn()}
        onContractorSelect={vi.fn()}
        onShowAllContractorsChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("option", { name: "Sort: Overdue share" })).toBeInTheDocument();
    expect(screen.getByText("\u2014")).toBeInTheDocument();
    expect(screen.getByText("\u2014")).toHaveClass("text-text-muted");
    expect(screen.getByText("currently overdue")).toBeInTheDocument();

    fireEvent.focus(screen.getByRole("button", { name: "About Overdue share" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("completed + overdue");
    expect(screen.getByRole("tooltip")).toHaveTextContent("awaiting closeout are not counted");
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Status filters on the dashboard don't change these figures; ward and contractor filters do.",
    );
  });
});
