"use client";

import type { CSSProperties, ReactNode } from "react";

export const SIDE_PANEL_HANDLE_WIDTH = "1.75rem";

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
  const shellStyle = {
    "--side-panel-handle-width": SIDE_PANEL_HANDLE_WIDTH,
    "--side-panel-tab-top": `calc(50% - ${SIDE_PANEL_HANDLE_WIDTH})`,
  } as CSSProperties;
  const inertProps = collapsed ? ({ inert: "" } as Record<"inert", string>) : {};

  return (
    <div
      className={`side-panel-collapsible-shell pointer-events-none absolute inset-y-0 right-0 z-[1100] hidden w-96 transition-transform duration-200 ease-out md:block ${
        collapsed ? "translate-x-[calc(100%-var(--side-panel-handle-width))]" : "translate-x-0"
      }`}
      style={shellStyle}
    >
      <div
        id={panelId}
        aria-hidden={collapsed}
        {...inertProps}
        className="side-panel-collapsible-content pointer-events-auto h-full w-full"
      >
        {children}
      </div>

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 z-[999] w-[var(--side-panel-handle-width)] border-l border-r border-border bg-surface-elevated transition-opacity duration-200 ${
          collapsed ? "opacity-100" : "opacity-0"
        }`}
      />

      <button
        type="button"
        aria-controls={panelId}
        aria-expanded={expanded}
        aria-label={`${action} ${label}`}
        onClick={() => onCollapsedChange(expanded)}
        className="pressable pointer-events-auto absolute left-0 top-[var(--side-panel-tab-top)] z-[1000] flex h-14 w-[var(--side-panel-handle-width)] items-center justify-center border border-border bg-surface-elevated text-civic shadow-ledger transition-colors before:absolute before:-inset-x-2 before:inset-y-0 hover:border-civic hover:bg-paper hover:text-text-primary"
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
