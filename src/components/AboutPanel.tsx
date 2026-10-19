"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const FURTHER_READING = [
  {
    href: "/methodology",
    label: "Methodology",
    description: "How every number on this site is worked out from BMC's data, and what it cannot tell you.",
  },
  {
    href: "/bmc-data-gaps",
    label: "Gaps in BMC's road data",
    description: "What BMC's dashboard does not publish: no definition of late, no completion dates, silent deletions.",
  },
  {
    href: "/deleted",
    label: "Roads BMC deleted",
    description: "Every road BMC has deleted since July 2026, as it stood before deletion.",
  },
];

const sources = [
  {
    label:
      "BMC public roads dashboard (the primary source for this data): https://roads.mcgm.gov.in/publicdashboard/",
    href: "https://roads.mcgm.gov.in/publicdashboard/",
  },
  {
    label:
      "\"3 years, ₹17,000 crore later, Mumbai's concrete roads project is 80% complete\" — ThePrint (Jun 2026): https://theprint.in/india/governance/3-years-rs-17000-crore-later-mumbais-ambitious-concrete-roads-project-is-80-complete/2950617/",
    href: "https://theprint.in/india/governance/3-years-rs-17000-crore-later-mumbais-ambitious-concrete-roads-project-is-80-complete/2950617/",
  },
  {
    label:
      "\"BMC's road concretisation project has turned Mumbai into a maze of rubble\" — ThePrint (Feb 2025): https://theprint.in/india/governance/bmcs-road-concretisation-project-has-turned-mumbai-into-a-maze-of-rubble-why-its-going-south/2495926/",
    href: "https://theprint.in/india/governance/bmcs-road-concretisation-project-has-turned-mumbai-into-a-maze-of-rubble-why-its-going-south/2495926/",
  },
  {
    label:
      "\"How BMC is planning to fix Mumbai roads\" — Swarajya (Jan 2023): https://swarajyamag.com/reports/explained-how-bmc-is-planning-to-fix-perennially-potholed-mumbai-roads-by-roping-in-national-highway-contractors-and-concretising-it",
    href: "https://swarajyamag.com/reports/explained-how-bmc-is-planning-to-fix-perennially-potholed-mumbai-roads-by-roping-in-national-highway-contractors-and-concretising-it",
  },
  {
    label:
      "\"BMC receives bids from same firms in all 7 zones\" — Free Press Journal (Apr 2024): https://www.freepressjournal.in/mumbai/mumbai-news-bmc-receives-bids-from-same-firms-in-all-7-zones-for-road-concretisation-works",
    href: "https://www.freepressjournal.in/mumbai/mumbai-news-bmc-receives-bids-from-same-firms-in-all-7-zones-for-road-concretisation-works",
  },
  {
    label:
      "\"BMC issues ₹1,362 crore tender for concretisation of Mumbai roads\" — Swarajya: https://swarajyamag.com/infrastructure/bmc-issues-rs-1362-crore-tender-for-concretisation-of-mumbai-roads",
    href: "https://swarajyamag.com/infrastructure/bmc-issues-rs-1362-crore-tender-for-concretisation-of-mumbai-roads",
  },
];

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusableElements(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) => !element.hasAttribute("disabled") && element.getAttribute("aria-hidden") !== "true",
  );
}

export default function AboutPanel() {
  const titleId = useId();
  const dialogId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const close = useCallback(() => {
    setIsOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "Tab") return;

      const panel = panelRef.current;
      if (!panel) return;

      const focusableElements = getFocusableElements(panel);
      if (focusableElements.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && (document.activeElement === firstElement || document.activeElement === panel)) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [close, isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? dialogId : undefined}
        onClick={() => setIsOpen(true)}
        className="pressable inline-flex min-h-11 shrink-0 items-center border border-border bg-surface px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-text-secondary transition-colors hover:border-civic hover:text-civic"
      >
        About
      </button>

      {isOpen && typeof document !== "undefined" && document.body
        ? createPortal(
            <>
              <button
                type="button"
                aria-label="Dismiss About panel"
                tabIndex={-1}
                onClick={close}
                className="fixed inset-0 z-backdrop bg-background/80 backdrop-blur-[1px]"
              />
              <div className="fixed inset-x-0 bottom-0 z-sheet flex max-h-[92dvh] items-end md:inset-0 md:items-center md:justify-center md:p-4">
                <div
                  id={dialogId}
                  ref={panelRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  tabIndex={-1}
                  className="flex max-h-[92dvh] w-full flex-col border-t-2 border-border bg-surface shadow-ledger md:max-h-[88dvh] md:w-[min(44rem,calc(100vw-2rem))] md:border-2"
                >
                  <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-4 py-3 md:px-5">
                    <h2 id={titleId} className="text-lg font-extrabold leading-tight text-text-primary md:text-xl md:leading-7">
                      About this dashboard
                    </h2>
                    <button
                      type="button"
                      aria-label="Close About panel"
                      onClick={close}
                      className="pressable inline-flex min-h-11 shrink-0 items-center border border-border bg-surface-elevated px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] text-text-secondary shadow-ledger transition-colors hover:border-civic hover:text-civic"
                    >
                      Close
                    </button>
                  </div>

                  <div className="min-h-0 overflow-y-auto px-4 py-4 text-sm leading-6 text-text-secondary md:px-5">
                    <p>
                      Mumbai Roads Monitor is a citizen-accountability view of the Brihanmumbai Municipal
                      Corporation&apos;s (BMC) road data. It shows which BMC road projects exist, which contractor is
                      responsible, whether active work is running late, and where the work sits on the map. The data is
                      BMC&apos;s own public road dashboard, refreshed daily.
                    </p>

                    <section className="mt-5" aria-labelledby="about-road-concretisation-programme">
                      <h3
                        id="about-road-concretisation-programme"
                        className="text-base font-extrabold leading-tight text-text-primary"
                      >
                        The road-concretisation programme
                      </h3>
                      <p className="mt-2">
                        Most of this data comes from BMC&apos;s road-concretisation programme — a citywide effort to
                        replace Mumbai&apos;s asphalt roads with M40 cement-concrete roads to make the city
                        &quot;pothole-free.&quot; It covers roughly <strong>700 km</strong> of roads. The cost was
                        initially budgeted at around <strong>₹12,000 crore</strong> and has since crossed{" "}
                        <strong>₹17,000 crore</strong>.
                      </p>
                      <p className="mt-3">
                        The work is split into two phases. <strong>Phase I</strong> (work order February 2023, ground
                        work from October 2023) covers the larger share of the island city and suburbs;{" "}
                        <strong>Phase II</strong> (work order August 2024, ground work from October 2024) covers the
                        rest. The first tenders were floated in August 2022. The work is carried out by around{" "}
                        <strong>7–9 large contractors</strong>.
                      </p>
                    </section>

                    <section className="mt-5" aria-labelledby="about-progress-and-deadlines">
                      <h3 id="about-progress-and-deadlines" className="text-base font-extrabold leading-tight text-text-primary">
                        Progress and deadlines
                      </h3>
                      <p className="mt-2">
                        As of mid-2026, BMC reported the programme roughly <strong>80% complete</strong>. After repeated
                        delays, BMC revised its targets to finish{" "}
                        <strong>Phase I by December 2026 and Phase II by May 2027</strong>. Each year BMC also directs
                        that ongoing works be brought to a safe or completed state before the monsoon (by May). The
                        programme has faced significant delays, and, per news reports, BMC has terminated and penalised
                        one contractor for slow progress.
                      </p>
                    </section>

                    <section className="mt-5" aria-labelledby="about-further-reading">
                      <h3 id="about-further-reading" className="text-base font-extrabold leading-tight text-text-primary">
                        Further reading
                      </h3>
                      <ul className="mt-2 space-y-2">
                        <li>
                          <Link
                            href="/how-road-work-happens"
                            onClick={close}
                            className="wrap-break-word font-medium text-civic underline-offset-2 transition-colors hover:text-text-primary hover:underline"
                          >
                            How road work happens in Mumbai
                          </Link>
                          <p className="mt-1 text-sm leading-6 text-text-secondary">
                            An educational guide to how BMC plans, tenders, builds, and guarantees the city&apos;s roads
                            — the tendering chain, the monsoon rhythm, the unmapped-utilities problem, and the
                            contractor guarantee.
                          </p>
                        </li>
                        {FURTHER_READING.map((item) => (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              onClick={close}
                              className="wrap-break-word font-medium text-civic underline-offset-2 transition-colors hover:text-text-primary hover:underline"
                            >
                              {item.label}
                            </Link>
                            <p className="mt-1 text-sm leading-6 text-text-secondary">{item.description}</p>
                          </li>
                        ))}
                      </ul>
                    </section>

                    <section className="mt-5" aria-labelledby="about-sources-documents">
                      <h3 id="about-sources-documents" className="text-base font-extrabold leading-tight text-text-primary">
                        Sources &amp; documents
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {sources.map((source) => (
                          <li key={source.href}>
                            <a
                              href={source.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wrap-break-word font-medium text-civic underline-offset-2 transition-colors hover:text-text-primary hover:underline"
                            >
                              {source.label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </section>

                    <p className="mt-5 border-t border-border-muted pt-3 text-xs leading-5 text-text-muted">
                      Figures are drawn from BMC&apos;s public dashboard and reputable news reporting; exact tender dates
                      and award amounts are not published by BMC.
                    </p>
                  </div>
                </div>
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
