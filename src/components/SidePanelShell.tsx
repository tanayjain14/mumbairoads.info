"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface SidePanelShellProps {
  panelId: string;
  label: string;
  reopenLabel?: string | null;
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
  const hideRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!expanded || !hideRef.current?.offsetWidth) return;
    const previous = document.activeElement;
    hideRef.current.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [expanded]);

  return (
    <>
      <div
        className={`side-panel-collapsible-shell pointer-events-none absolute inset-y-0 right-0 z-1100 hidden w-96 transition-transform duration-200 ease-out md:block ${
          collapsed ? "translate-x-full" : "translate-x-0"
        }`}
      >
        <div
          id={panelId}
          aria-hidden={collapsed}
          inert={collapsed}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !e.defaultPrevented) onCollapsedChange(true);
          }}
          className="side-panel-collapsible-content pointer-events-auto flex h-full w-full flex-col"
        >
          <div className="flex shrink-0 items-center justify-end border-l-2 border-b border-border bg-surface px-3 py-1">
            <button
              ref={hideRef}
              type="button"
              aria-controls={panelId}
              aria-expanded={expanded}
              aria-label={`Hide ${label}`}
              onClick={() => onCollapsedChange(true)}
              className="pressable inline-flex items-center gap-1.5 border border-border bg-surface-elevated px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic"
            >
              <span>Hide panel</span>
              <svg className="h-3.5 w-3.5 text-civic" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1">
            {children}
          </div>
        </div>
      </div>

      {collapsed && reopenLabel && (
        <div className="pointer-events-none absolute left-3 top-28 z-1100 hidden md:block">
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
