import type { Metadata } from "next";
import MarkdownDoc from "@/components/report/MarkdownDoc";
import { SITE_PREVIEW_IMAGE, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const title = "Gaps in BMC's road data - Mumbai Roads Monitor";
const description =
  "What BMC's public roads dashboard does not tell the public: no definition of late, no completion dates, deletions without notice, and more.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/bmc-data-gaps` },
  openGraph: { title, description, type: "article", url: `${SITE_URL}/bmc-data-gaps`, images: [SITE_PREVIEW_IMAGE] },
  twitter: { card: "summary_large_image", title, description, images: [SITE_PREVIEW_IMAGE.url] },
};

export default function BmcDataGapsPage() {
  return <MarkdownDoc file="bmc-data-gaps.md" />;
}
