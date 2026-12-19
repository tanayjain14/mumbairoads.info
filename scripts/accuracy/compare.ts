import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compare, type Snapshot, type Street } from "./score";
import observations from "./observations.json";

const baseline = "786c36ceb91fa27b846a64bc6295b0740d0a536d";
function snapshot(directory?: string): Snapshot {
  const read = (file: string) => JSON.parse(directory
    ? readFileSync(join(directory, file), "utf8")
    : execFileSync("git", ["show", `${baseline}:public/data/${file}`], { encoding: "utf8", maxBuffer: 4_000_000 }));
  return { projects: read("projects.json"), roads: read("roads.geojson"), meta: read("meta.json") };
}

function frozen(file: string, digest: string) {
  const input = readFileSync(join(import.meta.dirname, file), "utf8");
  if (createHash("sha256").update(input).digest("hex") !== digest) throw new Error(`Changed reference: ${file}`);
  return input.trimEnd().split("\n");
}
const streets: Street[] = frozen("streets.ndjson", "b76d2927296eb59b15194f715ff684ed658f5133a9bc21156d4df8b94c27ca1b")
  .map(line => JSON.parse(line));
frozen("observations.json", "f47ba0d21ea51e978bd7d273f7509515a47ba0d9e0bd6828b40a0e3ca4a8e6c7");
const key = (name: string, ward: string | null) => `${ward}|${name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
const scopes = frozen("scopes.tsv", "b6c54ae854baf75df2e4250068080b1283e41378499f9f781eb35adadd4eb585")
  .map(line => {
    const [code, serial, ward, road] = line.split("\t");
    return { code, serial, name: key(road, ward) };
  });

function documents({ projects, meta }: Snapshot) {
  const listed = projects.filter(p => p.status !== "Deleted");
  const scopesByName = Object.groupBy(scopes, s => s.name);
  const roads = Object.groupBy(listed, p => key(p.roadName, p.ward));
  const conflicts = [];
  let agree = 0, unknownCode = 0, unpaired = 0;
  for (const { name, code, serial } of scopes) {
    const matches = roads[name];
    if (matches?.length !== 1 || scopesByName[name]?.length !== 1) unpaired++;
    else if (!matches[0].workCode) unknownCode++;
    else if (matches[0].workCode === code) agree++;
    else conflicts.push({ id: matches[0].id, code, serial, dashboard: matches[0].workCode });
  }
  const reports = observations.map(({ id, published, activity, order }) => {
    const p = listed.find(project => project.id === id);
    const recent = Date.parse(meta.scrapedAt) - Date.parse(published) <= 7 * 86_400_000;
    return {
      id, published, status: p?.status, schedule: [p?.startDate, p?.endDate], order,
      corridorActivityAgrees: activity && recent && p ? p.status === activity : null,
      orderOverlapsSchedule: order && p?.startDate && p.endDate ? p.startDate <= order[1] && p.endDate >= order[0] : null,
    };
  });
  return {
    scrapedAt: meta.scrapedAt, latestLayerEdit: meta.roadLayerLastEditedAt,
    coverage: {
      listed: listed.length, claimsMapped: listed.filter(p => p.hasGeometry).length,
      startDates: listed.filter(p => p.startDate).length, deadlines: listed.filter(p => p.endDate).length,
      inProgress: listed.filter(p => p.status === "In Progress").length,
      withPqcProgress: listed.filter(p => p.timeline?.pqcPercentProgress != null).length,
    },
    tenderScope: { rows: scopes.length, agree, unknownCode, unpaired, conflicts },
    reports,
  };
}

const before = snapshot();
const after = snapshot(process.argv[2] ?? "public/data");
const comparison = compare(before, after, streets, process.argv.includes("--development"));
console.log(JSON.stringify({ baseline, ...comparison, before: documents(before), after: documents(after) }, null, 2));
if (comparison.regressions.length) process.exitCode = 1;
