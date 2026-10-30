import { readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { Marked } from "marked";
import ThemeToggle from "@/components/ThemeToggle";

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
    <main className="min-h-dvh bg-background text-text-primary">
      <header className="border-b-2 border-border bg-surface px-5 py-4 md:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <Link
            href="/"
            className="text-xs font-semibold uppercase tracking-[0.16em] text-civic underline underline-offset-4 transition-colors hover:text-text-primary"
          >
            Mumbai Roads Monitor
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <article className="markdown-doc mx-auto max-w-3xl px-5 py-8 md:px-8" dangerouslySetInnerHTML={{ __html: html }} />
    </main>
  );
}
