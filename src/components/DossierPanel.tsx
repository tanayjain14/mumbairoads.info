"use client";

import ContractorPanel from "@/components/ContractorPanel";
import TenderPanel from "@/components/TenderPanel";
import type { DossierSort } from "@/lib/data/aggregate";
import type { ActiveTender, ContractorDossier } from "@/lib/data/types";

export type DossierTab = "contractors" | "tenders";

export interface DossierPanelProps {
  idPrefix: string;
  className: string;
  activeTab: DossierTab;
  onActiveTabChange: (tab: DossierTab) => void;
  sortedContractors: ContractorDossier[];
  selectedContractor: string | null;
  showAllContractors: boolean;
  contractorSort: DossierSort;
  onContractorSortChange: (sort: DossierSort) => void;
  onContractorSelect: (name: string | null) => void;
  onShowAllContractorsChange: (show: boolean) => void;
  activeTenders: ActiveTender[];
  activeTendersScrapedAt: string | null;
  roads?: React.ReactNode;
}

export default function DossierPanel({
  idPrefix,
  className,
  activeTab,
  onActiveTabChange,
  activeTenders,
  activeTendersScrapedAt,
  ...contractorPanelProps
}: DossierPanelProps) {
  const contractorTabId = `${idPrefix}-tab-contractors`;
  const tenderTabId = `${idPrefix}-tab-tenders`;
  const contractorPanelId = `${idPrefix}-tabpanel-contractors`;
  const tenderPanelId = `${idPrefix}-tabpanel-tenders`;

  return (
    <aside className={`w-full flex-col overflow-hidden border-border bg-surface md:w-96 md:border-l-2 ${className}`}>
      <div className="grid grid-cols-2 border-b-2 border-border bg-paper" role="tablist" aria-label="Dossier sections">
        <DossierTabButton
          id={contractorTabId}
          controls={contractorPanelId}
          selected={activeTab === "contractors"}
          onSelect={() => onActiveTabChange("contractors")}
          className="border-r border-border"
        >
          Contractors
        </DossierTabButton>
        <DossierTabButton
          id={tenderTabId}
          controls={tenderPanelId}
          selected={activeTab === "tenders"}
          onSelect={() => onActiveTabChange("tenders")}
        >
          Tenders
        </DossierTabButton>
      </div>

      {activeTab === "contractors" ? (
        <ContractorPanel panelId={contractorPanelId} labelledBy={contractorTabId} {...contractorPanelProps} />
      ) : (
        <div
          role="tabpanel"
          id={tenderPanelId}
          aria-labelledby={tenderTabId}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <TenderPanel tenders={activeTenders} scrapedAt={activeTendersScrapedAt} />
        </div>
      )}
    </aside>
  );
}

function DossierTabButton({
  id,
  controls,
  selected,
  onSelect,
  className = "",
  children,
}: {
  id: string;
  controls: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
  children: string;
}) {
  return (
    <button
      role="tab"
      id={id}
      aria-selected={selected}
      aria-controls={controls}
      className={`min-h-12 px-4 py-3 text-sm font-semibold transition-colors ${className} ${
        selected
          ? "tab-active-shadow bg-surface-elevated text-civic"
          : "text-text-muted hover:bg-surface hover:text-text-secondary"
      }`}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}
