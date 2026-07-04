"use client";

import type { ReactNode } from "react";

interface SidePanelShellProps {
  panelId: string;
  label: string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  children: ReactNode;
}

export default function SidePanelShell({
  panelId,
  label,
  collapsed,
  onCollapsedChange,
  children,
}: SidePanelShellProps) {
  const expanded = !collapsed;
  const action = collapsed ? "Show" : "Hide";

  return (
    <div
      className={`side-panel-collapsible-shell pointer-events-none absolute inset-y-0 right-0 z-[1100] hidden w-96 transition-transform duration-200 ease-out md:block ${
        collapsed ? "translate-x-full" : "translate-x-0"
      }`}
    >
      <div
        id={panelId}
        aria-hidden={collapsed}
        inert={collapsed ? true : undefined}
        className="side-panel-collapsible-content pointer-events-auto h-full w-full"
      >
        {children}
      </div>

      <button
        type="button"
        aria-controls={panelId}
        aria-expanded={expanded}
        aria-label={`${action} ${label}`}
        onClick={() => onCollapsedChange(expanded)}
        className="pressable pointer-events-auto absolute left-0 top-1/2 z-[1000] flex h-28 w-9 -translate-x-full -translate-y-1/2 items-center justify-center border-2 border-r-0 border-border bg-surface-elevated text-civic shadow-ledger transition-colors hover:bg-paper hover:text-text-primary"
      >
        <span className="sr-only">{`${action} ${label}`}</span>
        <svg className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d={collapsed ? "M15 19l-7-7 7-7" : "M9 5l7 7-7 7"}
          />
        </svg>
      </button>
    </div>
  );
}
