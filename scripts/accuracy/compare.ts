import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { computeStats } from "../../src/lib/data/aggregate";
import { applyFilters } from "../../src/lib/data/filter";
import { reconcileGeometry } from "../../src/lib/data/road-geometry";
import type { DisruptionStatus, Project } from "../../src/lib/data/types";
import { compare, type Snapshot, type Street } from "./score";
import observations from "./observations.json";

const baseline = "36b6714a1d4efd6753cd8c418d64983ed1e1818f";
const today = "2026-12-19";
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

function dashboard(projects: Project[]) {
  const categories: DisruptionStatus[] = ["active", "overdue", "awaiting_closeout", "completed", "neglected", "on_hold"];
  const scopes = [null, ...new Set(projects.map(p => p.ward).filter(Boolean))];
  const city = [];
  for (const ward of scopes) {
    const area = projects.filter(p => p.status !== "Deleted" && (!ward || p.ward === ward));
    const eligible = area.filter(p => !(p.status === "Completed" && p.startDate &&
      (p.startDate > today || (p.endDate && p.startDate > p.endDate))));
    const partition = [];
    for (const status of categories) {
      const matches = applyFilters(projects, { ward, disruptions: [status], contractor: null, monsoonMissed: false }, today);
      partition.push(...matches.map(p => p.id));
      const stats = computeStats(matches, today);
      if (stats.total_projects !== matches.length - (status === "completed" ? area.length - eligible.length : 0)) {
        throw new Error(`Unexplained exclusion: ${ward} ${status}`);
      }
      if (!ward) city.push([status, {
        listed: matches.length, counted: stats.total_projects, withoutMap: matches.filter(p => !p.hasGeometry).length,
        noUsableDeadline: matches.filter(p => !p.endDate).length,
        pastDeadline: matches.filter(p => p.endDate && p.endDate < today).length,
        missingPqc: matches.filter(p => p.status === "In Progress" && p.timeline?.pqcPercentProgress == null).length,
      }]);
    }
    if (partition.sort().join("|") !== area.map(p => p.id).sort().join("|") ||
        computeStats(area, today).total_projects !== eligible.length) throw new Error(`Filter mismatch: ${ward}`);
  }
  return Object.fromEntries(city);
}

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
  const reports = observations.map(({ id, published, activity, order, source }) => {
    const p = listed.find(project => project.id === id);
    const age = Date.parse(meta.scrapedAt) - Date.parse(published);
    const recent = age >= 0 && age <= 7 * 86_400_000;
    return {
      id, published, source, status: p?.status, schedule: [p?.startDate, p?.endDate], order,
      corridorActivityAgrees: activity && recent && p ? p.status === activity : null,
      orderOverlapsSchedule: order && p?.startDate && p.endDate ? p.startDate <= order[1] && p.endDate >= order[0] : null,
    };
  });
  const timelines = listed.flatMap(p => p.timeline ? [p.timeline] : []);
  const phases = timelines.flatMap(t => [t.excavation, t.ducting, t.concreting]);
  const windows = phases.filter(p => p.plannedStart && p.plannedEnd);
  const concreteDates = timelines.filter(t => t.pqcCompletedOn);
  return {
    scrapedAt: meta.scrapedAt, latestLayerEdit: meta.roadLayerLastEditedAt,
    dashboard: dashboard(projects),
    coverage: {
      listed: listed.length, claimsMapped: listed.filter(p => p.hasGeometry).length,
      startDates: listed.filter(p => p.startDate).length, deadlines: listed.filter(p => p.endDate).length,
      invalidStart: listed.filter(p => p.malformedDates?.startDate).length,
      invalidDeadline: listed.filter(p => p.malformedDates?.endDate).length,
      missingWorkCode: listed.filter(p => !p.workCode).length,
      inProgress: listed.filter(p => p.status === "In Progress").length,
      withTimeline: timelines.length, withPqcProgress: timelines.filter(t => t.pqcPercentProgress != null).length,
    },
    internalChecks: {
      lengthWarnings: listed.filter(p => p.geometryWarning === "length").length,
      separationWarnings: listed.filter(p => p.geometryWarning === "separated").length,
      pairedPhaseDates: windows.length,
      invertedPhases: windows.filter(p => p.plannedStart! > p.plannedEnd!).length,
      concreteDates: concreteDates.length,
      future: concreteDates.filter(t => t.pqcCompletedOn! > today).length,
      pastOrTodayBelow95: concreteDates.filter(t => t.pqcCompletedOn! <= today &&
        t.pqcPercentProgress != null && t.pqcPercentProgress < 95).length,
    },
    tenderScope: { rows: scopes.length, agree, unknownCode, unpaired, conflicts },
    reports,
  };
}

const { values, positionals } = parseArgs({ options: { development: { type: "boolean" } }, allowPositionals: true });
if (positionals.length > 1) throw new Error("Expected one candidate data directory");
const [directory] = positionals;
const before = snapshot();
const after = directory ? snapshot(directory) : structuredClone(before);
if (!directory) reconcileGeometry(after.projects, after.roads);
const comparison = compare(before, after, streets, values.development);
console.log(JSON.stringify({ baseline, ...comparison, before: documents(before), after: documents(after) }, null, 2));
if (comparison.regressions.length) process.exitCode = 1;
