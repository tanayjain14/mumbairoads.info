import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ContractorPanel from "../ContractorPanel";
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
  it("renders on-time rate and an em dash when no due work exists", () => {
    render(
      <ContractorPanel
        panelId="contractors"
        labelledBy="contractors-tab"
        sortedContractors={[
          dossierWith("M/s Timely Builder", {
            completed_projects: 3,
            overdue_projects: 1,
            on_time_rate: 75,
          }),
          dossierWith("M/s Not Yet Due Builder"),
        ]}
        selectedContractor={null}
        showAllContractors={false}
        contractorSort="onTimeRate"
        onContractorSortChange={vi.fn()}
        onContractorSelect={vi.fn()}
        onShowAllContractorsChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("option", { name: "Sort: On-time rate" })).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByText("\u2014")).toBeInTheDocument();
    expect(screen.getAllByText("on-time rate")).toHaveLength(2);

    fireEvent.focus(screen.getAllByRole("button", { name: "About On-time rate" })[0]);

    expect(screen.getByRole("tooltip")).toHaveTextContent("completed + overdue");
    expect(screen.getByRole("tooltip")).toHaveTextContent("awaiting closeout are not counted");
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Status filters on the dashboard don't change these figures; search, ward, and contractor filters do.",
    );
  });
});
