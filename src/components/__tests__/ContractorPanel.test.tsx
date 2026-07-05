import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ContractorPanel, { type ContractorSort } from "../ContractorPanel";
import type { ContractorDossier } from "@/lib/data/types";

function dossierWith(name: string, overrides: Partial<ContractorDossier> = {}): ContractorDossier {
  return {
    name,
    total_projects: 1,
    completed_projects: 0,
    in_progress_projects: 1,
    not_started_projects: 0,
    overdue_projects: 0,
    awaiting_closeout_projects: 0,
    total_length_km: 1,
    delivered_km: 0,
    in_progress_km: 1,
    on_time_rate: null,
    wards: ["A"],
    avg_days_overdue: 0,
    linked_tenders_count: 0,
    total_tender_value: 0,
    ...overrides,
  };
}

describe("ContractorPanel", () => {
  const headlineCases: Array<{
    sort: ContractorSort;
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
      sort: "onTimeRate",
      overrides: { completed_projects: 3, overdue_projects: 1, on_time_rate: 75 },
      value: "75%",
      sublabel: "on-time rate",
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

      if (sort === "onTimeRate") {
        expect(screen.getByRole("button", { name: "About On-time rate" })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole("button", { name: "About On-time rate" })).not.toBeInTheDocument();
      }
    },
  );

  it("renders an em dash and explanation when no due work exists for on-time rate", () => {
    render(
      <ContractorPanel
        panelId="contractors"
        labelledBy="contractors-tab"
        sortedContractors={[dossierWith("M/s Not Yet Due Builder")]}
        selectedContractor={null}
        showAllContractors={false}
        contractorSort="onTimeRate"
        onContractorSortChange={vi.fn()}
        onContractorSelect={vi.fn()}
        onShowAllContractorsChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("option", { name: "Sort: On-time rate" })).toBeInTheDocument();
    expect(screen.getByText("\u2014")).toBeInTheDocument();
    expect(screen.getByText("\u2014")).toHaveClass("text-text-muted");
    expect(screen.getByText("on-time rate")).toBeInTheDocument();

    fireEvent.focus(screen.getByRole("button", { name: "About On-time rate" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("completed + overdue");
    expect(screen.getByRole("tooltip")).toHaveTextContent("awaiting closeout are not counted");
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Status filters on the dashboard don't change these figures; search, ward, and contractor filters do.",
    );
  });
});
