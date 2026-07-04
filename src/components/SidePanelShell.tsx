"use client";

import type { ReactNode } from "react";

interface SidePanelShellProps {
  panelId: string;
  label: string;
  reopenLabel?: string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  children: ReactNode;
}

export default function SidePanelShell({
  panelId,
  label,
  reopenLabel = label,
  collapsed,
  onCollapsedChange,
  children,
}: SidePanelShellProps) {
  const expanded = !collapsed;
  const inertProps = collapsed ? ({ inert: "" } as Record<"inert", string>) : {};

  return (
    <>
      <div
        className={`side-panel-collapsible-shell pointer-events-none absolute inset-y-0 right-0 z-[1100] hidden w-96 transition-transform duration-200 ease-out md:block ${
          collapsed ? "translate-x-full" : "translate-x-0"
        }`}
      >
        <div
          id={panelId}
          aria-hidden={collapsed}
          {...inertProps}
          className="side-panel-collapsible-content pointer-events-auto flex h-full w-full flex-col"
        >
          <div className="flex min-h-11 shrink-0 items-center justify-end border-l-2 border-b border-border bg-surface px-3 py-1.5">
            <button
              type="button"
              aria-controls={panelId}
              aria-expanded={expanded}
              aria-label={`Hide ${label}`}
              onClick={() => onCollapsedChange(true)}
              className="pressable inline-flex min-h-11 items-center gap-2 border border-border bg-surface-elevated px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic"
            >
              <span>Hide</span>
              <svg className="h-4 w-4 text-civic" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1">
            {children}
          </div>
        </div>
      </div>

      {collapsed && (
        <div className="pointer-events-none absolute right-3 top-20 z-[1100] hidden md:block">
          <button
            type="button"
            aria-controls={panelId}
            aria-expanded={expanded}
            aria-label={`Show ${label}`}
            onClick={() => onCollapsedChange(false)}
            className="map-control-card pressable pointer-events-auto inline-flex min-h-11 max-w-[calc(100vw-1.5rem)] items-center gap-2 bg-surface px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] text-text-secondary transition-colors hover:border-civic hover:text-civic"
          >
            <svg className="h-4 w-4 shrink-0 text-civic" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span className="truncate">{reopenLabel}</span>
          </button>
        </div>
      )}
    </>
  );
}
