/**
 * One-off: rebuilds public/data/ledger.json by replaying every committed projects.json snapshot in
 * git history (oldest first), then rewrites the current projects.json and roads.geojson to the
 * ledger's permanent ids. The daily refresh maintains the ledger after this; rerun only to rebuild
 * it from scratch. Requires full git history (git fetch --unshallow).
 */
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  applyPublicIds,
  mergeSnapshotIntoLedger,
  serializeLedger,
  type ProjectLedger,
} from "../src/lib/data/ledger";
import { toBmcDate } from "../src/lib/data/normalization";
import type { Meta, Project, RoadsGeoJson } from "../src/lib/data/types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

async function main(): Promise<void> {
  const commits = git("log", "--reverse", "--format=%H", "--", "public/data/projects.json").split("\n").filter(Boolean);
  let ledger: ProjectLedger | null = null;
  let publicIds = new Map<string, string>();

  for (const commit of commits) {
    const meta = JSON.parse(git("show", `${commit}:public/data/meta.json`)) as Meta;
    const projects = (JSON.parse(git("show", `${commit}:public/data/projects.json`)) as Project[]).map((project) =>
      withPlausibleDates(project, meta.scrapedAt),
    );
    ({ ledger, publicIds } = mergeSnapshotIntoLedger(ledger, projects, meta.scrapedAt));
    console.log(`${commit.slice(0, 7)} ${meta.scrapedAt}: ${projects.length} projects, ${ledger.entries.length} ledger entries`);
  }
  if (!ledger) throw new Error("No committed projects.json snapshots found");

  const meta = JSON.parse(await fs.readFile(path.join(DATA_DIR, "meta.json"), "utf8")) as Meta;
  if (meta.scrapedAt !== ledger.updatedAt) {
    throw new Error(`Working-tree snapshot ${meta.scrapedAt} is not the latest committed one (${ledger.updatedAt})`);
  }

  const projects = (JSON.parse(await fs.readFile(path.join(DATA_DIR, "projects.json"), "utf8")) as Project[]).map(
    (project) => withPlausibleDates(project, meta.scrapedAt),
  );
  const roads = JSON.parse(await fs.readFile(path.join(DATA_DIR, "roads.geojson"), "utf8")) as RoadsGeoJson;
  applyPublicIds(projects, roads, publicIds);

  await fs.writeFile(path.join(DATA_DIR, "projects.json"), `${JSON.stringify(projects, null, 2)}\n`);
  await fs.writeFile(path.join(DATA_DIR, "roads.geojson"), `${JSON.stringify(roads)}\n`);
  await fs.writeFile(path.join(DATA_DIR, "ledger.json"), serializeLedger(ledger));

  const renamed = [...publicIds].filter(([source, id]) => source !== id).length;
  console.log(`Ledger: ${ledger.entries.length} entries since ${ledger.startedOn}; ${renamed} current ids kept from earlier snapshots.`);
}

/** Applies the pipeline's malformed-date rule to snapshots written before it existed. */
function withPlausibleDates(project: Project, scrapedAt: string): Project {
  const referenceYear = new Date(scrapedAt).getUTCFullYear();
  const start = toBmcDate(project.startDate, referenceYear);
  const end = toBmcDate(project.endDate, referenceYear);
  const malformedDates = {
    ...project.malformedDates,
    ...(start.malformed ? { startDate: start.malformed } : {}),
    ...(end.malformed ? { endDate: end.malformed } : {}),
  };
  const timeline = project.timeline && {
    ...project.timeline,
    excavation: plausibleWindow(project.timeline.excavation, referenceYear),
    ducting: plausibleWindow(project.timeline.ducting, referenceYear),
    concreting: plausibleWindow(project.timeline.concreting, referenceYear),
    pqcCompletedOn: toBmcDate(project.timeline.pqcCompletedOn, referenceYear).date,
  };

  return {
    ...project,
    startDate: start.date,
    endDate: end.date,
    ...(Object.keys(malformedDates).length > 0 ? { malformedDates } : {}),
    ...(timeline ? { timeline } : {}),
  };
}

function plausibleWindow(window: { plannedStart: string | null; plannedEnd: string | null }, referenceYear: number) {
  return {
    plannedStart: toBmcDate(window.plannedStart, referenceYear).date,
    plannedEnd: toBmcDate(window.plannedEnd, referenceYear).date,
  };
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
