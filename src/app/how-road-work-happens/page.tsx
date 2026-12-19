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
    label: "Mumbai Live — contractor responsibility for potholes within guarantee periods:",
    href: "https://www.mumbailive.com/en/civic/contractor-responsible-for-road-pit-44791",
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
              BMC uses cement concrete to reduce potholes. Concrete takes longer to lay and cure than asphalt.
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
            BMC&apos;s road project records show status, dates and sometimes a progress photo. They don&apos;t say
            whether a completed road has potholes or whether traffic can use it today.
          </p>
        </section>

        <section className="mt-8 border-t border-border pt-6" aria-labelledby="contractor-guarantee">
          <h2 id="contractor-guarantee" className="text-2xl font-extrabold tracking-tight text-text-primary">
            Who pays to repair defects?
          </h2>
          <div className="mt-4 space-y-4 text-sm leading-6 text-text-secondary md:text-base md:leading-7">
            <p>
              During the <strong className="font-extrabold text-text-primary">defect-liability period</strong>,
              the contractor must fix covered defects at its own cost. The period depends on the work. Two BMC
              bids from 2024 show why:
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                C-320 specified 10 years for concrete thicker than 200 mm and 5 years for thinner concrete,
                including 200 mm (ETH_8000061508_200224.pdf, p. 173).
              </li>
              <li>
                E-322 specified 10 years for concrete at least 280 mm thick, 5 years for footpaths and drains,
                and 2 years for bituminous concrete or mastic asphalt resurfacing (ETH_8000061452_200224.pdf, p. 175).
              </li>
            </ul>
            <p>
              To check a specific road, ask BMC for the signed contract and completion record using the road name,
              ward and work code. A bid and an expected end date cannot tell you whether coverage is still in force.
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
