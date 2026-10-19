import type { Metadata } from "next";
import MarkdownDoc from "@/components/report/MarkdownDoc";
import { SITE_PREVIEW_IMAGE, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const title = "Methodology - Mumbai Roads Monitor";
const description =
  "How Mumbai Roads Monitor turns BMC's public road data into its numbers: what counts as overdue, awaiting closeout, not started, and deleted.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/methodology` },
  openGraph: { title, description, type: "article", url: `${SITE_URL}/methodology`, images: [SITE_PREVIEW_IMAGE] },
  twitter: { card: "summary_large_image", title, description, images: [SITE_PREVIEW_IMAGE.url] },
};

export default function MethodologyPage() {
  return <MarkdownDoc file="methodology.md" />;
}
