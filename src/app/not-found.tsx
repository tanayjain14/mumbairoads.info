import type { Metadata } from "next";
import { ReportFooter, ReportPage } from "@/components/report/ReportPrimitives";

export const metadata: Metadata = { title: "Page not found - Mumbai Roads Monitor" };

export default function NotFound() {
  return (
    <ReportPage article>
      <article className="prose">
        <h1>Page not found</h1>
        <p>There is no page at this address.</p>
      </article>
      <ReportFooter />
    </ReportPage>
  );
}
