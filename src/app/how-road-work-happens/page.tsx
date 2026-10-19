import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

export const dynamic = "force-static";

const sources = [
  {
    label: "ThePrint — \"BMC's road concretisation project has turned Mumbai into a maze of rubble\" (Feb 2025; procurement chain, utilities delays):",
    href: "https://theprint.in/india/governance/bmcs-road-concretisation-project-has-turned-mumbai-into-a-maze-of-rubble-why-its-going-south/2495926/",
  },
  {
    label: "Swarajya — fresh ₹6,079 cr concretisation tenders; 20% bank guarantee released over 10 years:",
    href: "https://swarajyamag.com/news-brief/mumbai-bmc-invites-fresh-tenders-worth-rs-6079-cr-to-concretise-400-km-of-city-roads",
  },
  {
    label: "Mumbai Live — contractor responsibility for potholes within guarantee periods:",
    href: "https://www.mumbailive.com/en/civic/contractor-responsible-for-road-pit-44791",
  },
  {
    label: "Free Press Journal — Sajag Nagrik Manch on defect-liability norms vs the 2017 PWD resolution:",
    href: "https://www.freepressjournal.in/mumbai/maharashtra-roads-sajag-nagrik-manch-alleges-civic-bodies-ignoring-defect-liability-norms-for-infrastructure-projects",
  },
  {
    label: "Bombay High Court pothole-death compensation reporting:",
    href: "https://news.courtpractice.com/2025/10/bombay-high-court-fixes-6-lakh.html",
  },
  {
    label: "BMC public roads dashboard (this site's data source):",
    href: "https://roads.mcgm.gov.in/publicdashboard/",
  },
];

export function generateMetadata(): Metadata {
  return {
    title: "How road work happens in Mumbai — Mumbai Roads Monitor",
    description:
      "An educational guide to how BMC plans, tenders, builds, and guarantees Mumbai's roads — and what is and isn't publicly tracked.",
  };
}

export default function HowRoadWorkHappensPage() {
  return (
    <main className="min-h-dvh bg-background text-text-primary">
      <header className="border-b-2 border-border bg-surface px-5 py-5 md:px-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <Link
              href="/"
              className="text-xs font-semibold uppercase tracking-[0.16em] text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              Mumbai Roads Monitor
            </Link>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl md:leading-none">
              How road work happens in Mumbai
            </h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <article className="mx-auto max-w-4xl px-5 py-6 md:px-8 md:py-8">
        <p className="max-w-3xl text-base leading-7 text-text-secondary">
          This page explains how the Brihanmumbai Municipal Corporation (BMC) plans, tenders, builds, and guarantees
          the city&apos;s roads — the machinery behind the numbers on this dashboard. It is written to inform, not to
          accuse: most of what follows comes from BMC&apos;s own processes and public reporting, with sources at the end.
        </p>

        <section className="mt-8 border-t-2 border-border pt-6" aria-labelledby="two-systems-not-one">
          <h2 id="two-systems-not-one" className="text-2xl font-extrabold tracking-tight text-text-primary">
            Two systems, not one
          </h2>
          <div className="mt-4 space-y-4 text-sm leading-6 text-text-secondary md:text-base md:leading-7">
            <p>
              <strong className="font-extrabold text-text-primary">The concretisation programme.</strong> Most of the
              roads on this dashboard belong to BMC&apos;s citywide push to replace asphalt roads with cement-concrete
              ones. It is run centrally, not by ward offices. The chain, simplified: an Executive Engineer prepares the
              estimate → the tender is floated on the state e-procurement portal (a three-packet system covering
              eligibility, technical, and financial bids) → technical scrutiny by the zone&apos;s Deputy Chief Engineer
              (Roads) → Chief Engineer (Roads &amp; Traffic) → Additional Municipal Commissioner (Projects) → final
              approval. The work was bundled into a few very large zone-wise packages and awarded to large
              infrastructure firms with highway-grade experience.
            </p>
            <p>
              <strong className="font-extrabold text-text-primary">Ward-level maintenance.</strong> The lettered ward
              offices (A, K/W, M/E…) handle the roads not yet concretised — pothole patching with mastic asphalt and
              cold-mix, tendered as smaller recurring contracts. This is reactive repair, not construction. The
              dashboard&apos;s &quot;Open tenders&quot; panel lists only central Roads &amp; Traffic Department tenders
              (concretisation packages, zone-wide pothole and trench-reinstatement contracts), not these ward-office
              works.
            </p>
          </div>
        </section>

        <section className="mt-8 border-t border-border pt-6" aria-labelledby="why-concrete">
          <h2 id="why-concrete" className="text-2xl font-extrabold tracking-tight text-text-primary">
            Why concrete, and why it takes so long
          </h2>
          <div className="mt-4 space-y-4 text-sm leading-6 text-text-secondary md:text-base md:leading-7">
            <p>
              The concretisation programme uses{" "}
              <strong className="font-extrabold text-text-primary">M40-grade cement concrete</strong> — a deliberately
              heavy specification chosen because concrete rarely develops potholes, unlike asphalt which fails every
              monsoon. Concrete, however, takes longer to lay and cure.
            </p>
            <p>
              Everything runs on the <strong className="font-extrabold text-text-primary">monsoon rhythm</strong>:
              roads are dug from roughly October to May, and every year BMC directs that ongoing works be brought to a
              safe or completed state before the rains (by 31 May). A road that misses that window generally waits out
              the monsoon.
            </p>
            <p>
              The chronic delay driver, per BMC&apos;s own officials, is what sits{" "}
              <strong className="font-extrabold text-text-primary">under</strong> the roads: decades of water, sewage,
              power, gas, and telecom lines, many of them unmapped. Contractors discover them only when they dig, and
              each discovery means redesign, utility-shifting, and lost weeks. It is one reason a &quot;simple&quot; road
              can spend years under barricades.
            </p>
          </div>
        </section>

        <section className="mt-8 border-t border-border pt-6" aria-labelledby="pothole-free-measured">
          <h2 id="pothole-free-measured" className="text-2xl font-extrabold tracking-tight text-text-primary">
            Is &quot;pothole-free&quot; actually measured?
          </h2>
          <p className="mt-4 text-sm leading-6 text-text-secondary md:text-base md:leading-7">
            Publicly, no. BMC&apos;s public dashboard (this site&apos;s data source) tracks{" "}
            <strong className="font-extrabold text-text-primary">delivery</strong> — each project&apos;s status, dates,
            and a progress photo — and stops there. Whether a completed road <em>stays</em> pothole-free is not
            publicly tracked: pothole complaints live inside BMC&apos;s mobile app with no public feed, and the
            promised public pothole dashboard has been marked &quot;under maintenance.&quot; The programme&apos;s core
            promise — the outcome, not just the output — currently has no public measurement.
          </p>
        </section>

        <section className="mt-8 border-t border-border pt-6" aria-labelledby="contractor-guarantee">
          <h2 id="contractor-guarantee" className="text-2xl font-extrabold tracking-tight text-text-primary">
            The contractor guarantee most people don&apos;t know about
          </h2>
          <div className="mt-4 space-y-4 text-sm leading-6 text-text-secondary md:text-base md:leading-7">
            <p>
              Road contracts in Mumbai carry a{" "}
              <strong className="font-extrabold text-text-primary">defect-liability period</strong>: a window after
              completion during which road failures are the contractor&apos;s problem, not the taxpayer&apos;s.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                For the concretisation programme, BMC withholds a{" "}
                <strong className="font-extrabold text-text-primary">20% bank guarantee for 10 years</strong>, released
                at 2% per year. Potholes appearing in that window are the contractor&apos;s to repair at their own cost.
              </li>
              <li>
                More generally, concrete roads in the city carry roughly 5–10-year guarantee periods and asphalt roads
                about 3 years; a contractor whose road fails in-period faces withheld deposits and frozen work.
              </li>
              <li>
                Critics argue these windows are too short: a 2017 Maharashtra PWD resolution envisages concrete roads
                built to a 30-year standard, and citizen groups have demanded matching defect-liability periods.
              </li>
              <li>
                The courts add pressure of their own: the Bombay High Court has fixed compensation of ₹6 lakh for
                pothole deaths and held both civic bodies and contractors liable.
              </li>
            </ul>
            <p>
              The honest caveat: the guarantee exists on paper, but whether it is invoked is itself not publicly
              tracked — there is no public register of roads under guarantee or of enforcement actions. That is why this
              dashboard marks completed roads with their estimated guarantee window: the entitlement is real, and
              knowing about it is the first step to using it.
            </p>
          </div>
        </section>

        <section className="mt-8 border-t-2 border-border pt-6" aria-labelledby="sources">
          <h2 id="sources" className="text-2xl font-extrabold tracking-tight text-text-primary">
            Sources
          </h2>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-text-secondary">
            {sources.map((source) => (
              <li key={source.href}>
                <span>{source.label}</span>{" "}
                <a
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wrap-break-word font-semibold text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
                >
                  {source.href}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs italic leading-5 text-text-muted">
            (External links open in new tabs with rel=&quot;noopener noreferrer&quot;.)
          </p>
        </section>
      </article>
    </main>
  );
}
