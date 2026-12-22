import { readFileSync } from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { ReportFooter, ReportPage } from "@/components/report/ReportPrimitives";

/** Repo documents that are also served as site pages; other repo-relative links are rendered as plain text. */
const DOC_ROUTES: Record<string, string> = {
  "methodology.md": "/methodology",
  "bmc-data-gaps.md": "/bmc-data-gaps",
  "../public/data/ledger.json": "/data/ledger.json",
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const markdown = new Marked({
  renderer: {
    // Docs are contributor-editable and the page is injected as HTML, so raw HTML is shown as text.
    html({ text }) {
      return escapeHtml(text);
    },
    image({ href, text }) {
      return /^(https:|\/)/.test(href) ? `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}">` : escapeHtml(text);
    },
    heading({ tokens, depth, text }) {
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>`;
    },
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      const [file, hash] = href.split("#");
      const target = /^https?:/.test(href) ? href : href.startsWith("#") ? href : DOC_ROUTES[file ?? ""];
      if (!target) return text;
      return `<a href="${escapeHtml(target)}${target === href || !hash ? "" : `#${escapeHtml(hash)}`}">${text}</a>`;
    },
  },
});

/**
 * Renders a document from docs/ at build time, with raw HTML escaped, so the published methodology is the same
 * text as the repository copy. The page ships no client JavaScript for the document itself.
 */
export default function MarkdownDoc({ file }: { file: string }) {
  const source = readFileSync(path.join(process.cwd(), "docs", file), "utf8");
  const html = markdown.parse(source, { async: false });

  return (
    <ReportPage article path={DOC_ROUTES[file]}>
      <article className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      <ReportFooter />
    </ReportPage>
  );
}
