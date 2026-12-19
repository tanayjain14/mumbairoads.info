// Run from a full checkout after a counting rule changes. The daily refresh needs no Git history.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { recordSnapshot } from "../src/lib/data/trend";
import type { Meta } from "../src/lib/data/types";

const file = "public/data/meta.json";
const meta: Meta = JSON.parse(readFileSync(file, "utf8"));
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 8_000_000 }).trim();
// An unchanged project file can still be a new observation, including a crossed deadline.
const commits = git("log", "--first-parent", "--format=%H", "--", file).split("\n");
const samples = [];
for (const commit of commits) {
  const { scrapedAt, counts }: Meta = JSON.parse(git("show", `${commit}:${file}`));
  if (Date.parse(meta.scrapedAt) - Date.parse(scrapedAt) > 57 * 86_400_000) break;
  const projects = JSON.parse(git("show", `${commit}:public/data/projects.json`));
  if (projects.length !== counts.projects) throw Error(`Incomplete snapshot ${commit}`);
  samples.push(recordSnapshot([], projects, scrapedAt)[0]);
}
if (meta.scrapedAt !== JSON.parse(git("show", `HEAD:${file}`)).scrapedAt) throw Error("Uncommitted snapshot");
meta.trend = recordSnapshot(
  samples.reverse().filter((s, i, all) => s.date !== all[i + 1]?.date),
  JSON.parse(readFileSync("public/data/projects.json", "utf8")),
  meta.scrapedAt,
);
writeFileSync(file, `${JSON.stringify(meta, null, 2)}\n`);
