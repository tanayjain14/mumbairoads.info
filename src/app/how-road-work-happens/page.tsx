import type { Metadata } from "next";
import { ReportFooter, ReportPage } from "@/components/report/ReportPrimitives";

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
    <ReportPage article path="/how-road-work-happens">
      <article className="prose">
        <h1>How road work happens in Mumbai</h1>
        <p>
          This page explains how the Brihanmumbai Municipal Corporation (BMC) plans, tenders, builds, and guarantees
          the city&apos;s roads — the machinery behind the numbers on this dashboard. It is written to inform, not to
          accuse: most of what follows comes from BMC&apos;s own processes and public reporting, with sources at the end.
        </p>

        <section aria-labelledby="two-systems-not-one">
          <h2 id="two-systems-not-one">Two systems, not one</h2>
          <p>
            <strong>The concretisation programme.</strong> Most of the
            roads on this dashboard belong to BMC&apos;s citywide push to replace asphalt roads with cement-concrete
            ones. It is run centrally, not by ward offices. The chain, simplified: an Executive Engineer prepares the
            estimate → the tender is floated on the state e-procurement portal (a three-packet system covering
            eligibility, technical, and financial bids) → technical scrutiny by the zone&apos;s Deputy Chief Engineer
            (Roads) → Chief Engineer (Roads &amp; Traffic) → Additional Municipal Commissioner (Projects) → final
            approval. The work was bundled into a few very large zone-wise packages and awarded to large
            infrastructure firms with highway-grade experience.
          </p>
          <p>
            <strong>Ward-level maintenance.</strong> The lettered ward
            offices (A, K/W, M/E…) arrange pothole repairs on roads that have yet to be concretised. They use
            smaller recurring contracts for patching with mastic asphalt and cold-mix.
          </p>
        </section>

        <section aria-labelledby="why-concrete">
          <h2 id="why-concrete">Why concrete, and why it takes so long</h2>
          <p>
            BMC uses cement concrete to reduce potholes. Concrete takes longer to lay and cure than asphalt.
          </p>
          <p>
            Everything runs on the <strong>monsoon rhythm</strong>:
            roads are dug from roughly October to May, and every year BMC directs that ongoing works be brought to a
            safe or completed state before the rains (by 31 May). A road that misses that window generally waits out
            the monsoon.
          </p>
          <p>
            The chronic delay driver, per BMC&apos;s own officials, is what sits{" "}
            <strong>under</strong> the roads: decades of water, sewage,
            power, gas, and telecom lines, many of them unmapped. Contractors discover them only when they dig, and
            each discovery means redesign, utility-shifting, and lost weeks. It is one reason a &quot;simple&quot; road
            can spend years under barricades.
          </p>
        </section>

        <section aria-labelledby="pothole-free-measured">
          <h2 id="pothole-free-measured">Is &quot;pothole-free&quot; actually measured?</h2>
          <p>
            BMC&apos;s road project records show status, dates and sometimes a progress photo. They don&apos;t say
            whether a completed road has potholes or whether traffic can use it today.
          </p>
        </section>

        <section aria-labelledby="contractor-guarantee">
          <h2 id="contractor-guarantee">Who pays to repair defects?</h2>
          <p>
            During the <strong>defect-liability period</strong>,
            the contractor must fix covered defects at its own cost. The period depends on the work. Two BMC
            bids from 2024 show why:
          </p>
          <ul>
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
        </section>

        <section aria-labelledby="sources">
          <h2 id="sources">Sources</h2>
          <ul>
            {sources.map((source) => (
              <li key={source.href}>
                <span>{source.label}</span>{" "}
                <a href={source.href} target="_blank" rel="noopener noreferrer">
                  {source.href}
                </a>
              </li>
            ))}
          </ul>
          <p className="text-xs text-text-muted">
            (External links open in new tabs with rel=&quot;noopener noreferrer&quot;.)
          </p>
        </section>
      </article>
      <ReportFooter />
    </ReportPage>
  );
}
