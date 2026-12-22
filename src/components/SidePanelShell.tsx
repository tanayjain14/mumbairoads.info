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
          <div className="flex shrink-0 items-center justify-end border-b border-l border-border bg-surface px-3 py-1.5">
            <button
              ref={hideRef}
              type="button"
              aria-controls={panelId}
              aria-expanded={expanded}
              aria-label={`Hide ${label}`}
              onClick={() => onCollapsedChange(true)}
              className="btn pressable min-h-8 py-1 pr-2 text-xs"
            >
              <span>Hide panel</span>
              <svg className="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
            className="map-control-card map-button pressable"
          >
            <svg className="h-4 w-4 shrink-0" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span>{reopenLabel}</span>
          </button>
        </div>
      )}
    </>
  );
}
