import { daysOverdue, deriveDisruption, istDateOfInstant } from "./derive";
import { normalizeNameForJoin } from "./normalization";
import type { BmcStatus, Project, RoadsGeoJson } from "./types";

/**
 * The project ledger is the site's memory of BMC's records (decisions.md D-20). BMC rewrites start
 * dates whenever a road changes status and can delete records outright, so each daily snapshot is
 * merged into this append-only history: every project keeps one permanent public id, and every
 * observed change to status, dates, contractor, name, or ward is logged with the IST date we first saw it. Deletions keep the record as it stood before BMC removed it.
 */
export interface LedgerState {
  roadName: string;
  ward: string | null;
  contractor: string;
  workCode: string | null;
  status: BmcStatus;
  startDate: string | null;
  endDate: string | null;
  lengthM: number | null;
  pqcPercentProgress: number | null;
  pqcCompletedOn: string | null;
}

/**
 * Fields whose changes are logged. Work code and length are left out: the pipeline can take them
 * from a joined road-layer record, so they shift when a join changes, not only when BMC edits them.
 */
export const LEDGER_TRACKED_FIELDS = [
  "status",
  "startDate",
  "endDate",
  "contractor",
  "roadName",
  "ward",
] as const satisfies readonly (keyof LedgerState)[];

export type LedgerField = (typeof LEDGER_TRACKED_FIELDS)[number];

export interface LedgerChange {
  on: string;
  field: LedgerField;
  from: string | number | null;
  to: string | number | null;
}

export interface LedgerDeletion {
  on: string;
  before: LedgerState;
}

export interface LedgerEntry {
  /** Permanent public id, used in ?road= links. Never reassigned. */
  id: string;
  /** Id the refresh pipeline derived from BMC's record at the latest sighting. */
  sourceKey: string;
  /** Earlier ids this project was published under; links using them resolve here. */
  aliases?: string[];
  firstSeen: string;
  /** Present when BMC's feed no longer contains the record at all. */
  missingSince?: string;
  state: LedgerState;
  deletions?: LedgerDeletion[];
  changes: LedgerChange[];
}

export interface ProjectLedger {
  version: 1;
  startedOn: string;
  updatedAt: string;
  entries: LedgerEntry[];
}

export interface LedgerMerge {
  ledger: ProjectLedger;
  /** Pipeline-derived project id -> permanent public id. */
  publicIds: Map<string, string>;
}

export function ledgerState(project: Project): LedgerState {
  return {
    roadName: project.roadName,
    ward: project.ward,
    contractor: project.contractor,
    workCode: project.workCode,
    status: project.status,
    startDate: project.startDate,
    endDate: project.endDate,
    lengthM: project.lengthM,
    pqcPercentProgress: project.timeline?.pqcPercentProgress ?? null,
    pqcCompletedOn: project.timeline?.pqcCompletedOn ?? null,
  };
}

/**
 * Matches a snapshot's projects to ledger entries, strongest evidence first. End dates are the
 * stable part of BMC's records (never revised across 23 snapshots, Jul-Oct 2026); start dates are
 * rewritten on every status change. A pass only pairs keys that are unique on both sides, so an
 * ambiguous pair becomes a new entry rather than a wrong merge.
 */
export function mergeSnapshotIntoLedger(
  previous: ProjectLedger | null,
  projects: readonly Project[],
  scrapedAt: string,
): LedgerMerge {
  const on = istDateOfInstant(scrapedAt);
  const entries: LedgerEntry[] = (previous?.entries ?? []).map((entry) => structuredClone(entry));
  const unmatchedEntries = new Set(entries);
  const unmatchedProjects = new Set(projects);
  const matches = new Map<Project, LedgerEntry>();

  const passes: [(entry: LedgerEntry) => string | null, (project: Project) => string | null][] = [
    [(entry) => `${entry.sourceKey}|${entry.state.endDate}`, (project) => `${project.id}|${project.endDate}`],
    [(entry) => nameWardEndKey(entry.state), (project) => nameWardEndKey(project)],
    [(entry) => entry.sourceKey, (project) => project.id],
    [(entry) => nameWardKey(entry.state), (project) => nameWardKey(project)],
    // BMC also renames roads and corrects wards; same contract, deadline, and length is the same road.
    [(entry) => renamedKey(entry.state, entry.state.ward), (project) => renamedKey(project, project.ward)],
    [
      (entry) => renamedKey(entry.state, normalizeNameForJoin(entry.state.roadName)),
      (project) => renamedKey(project, normalizeNameForJoin(project.roadName)),
    ],
  ];

  for (const [entryKey, projectKey] of passes) {
    const entriesByKey = uniqueBy(unmatchedEntries, entryKey);
    const projectsByKey = uniqueBy(unmatchedProjects, projectKey);
    for (const [key, project] of projectsByKey) {
      const entry = entriesByKey.get(key);
      if (!entry) continue;
      matches.set(project, entry);
      unmatchedEntries.delete(entry);
      unmatchedProjects.delete(project);
    }
  }

  const takenIds = new Set(entries.flatMap((entry) => [entry.id, ...(entry.aliases ?? [])]));
  const publicIds = new Map<string, string>();

  for (const project of projects) {
    const entry = matches.get(project);
    if (entry) {
      recordSighting(entry, project, on);
      publicIds.set(project.id, entry.id);
      continue;
    }

    const id = freeId(project.id, takenIds);
    takenIds.add(id);
    entries.push({ id, sourceKey: project.id, firstSeen: on, state: ledgerState(project), changes: [] });
    publicIds.set(project.id, id);
  }

  for (const entry of unmatchedEntries) {
    entry.missingSince ??= on;
  }

  return {
    ledger: {
      version: 1,
      startedOn: previous?.startedOn ?? on,
      updatedAt: scrapedAt,
      entries: entries.sort((a, b) => a.id.localeCompare(b.id)),
    },
    publicIds,
  };
}

function recordSighting(entry: LedgerEntry, project: Project, on: string): void {
  const next = ledgerState(project);
  const previous = entry.state;

  for (const field of LEDGER_TRACKED_FIELDS) {
    if (previous[field] !== next[field]) {
      entry.changes.push({ on, field, from: previous[field], to: next[field] });
    }
  }
  if (next.status === "Deleted" && previous.status !== "Deleted") {
    entry.deletions = [...(entry.deletions ?? []), { on, before: previous }];
  }

  if (project.id !== entry.sourceKey) {
    const aliases = new Set(entry.aliases ?? []);
    if (entry.sourceKey !== entry.id) aliases.add(entry.sourceKey);
    aliases.delete(entry.id);
    entry.aliases = Array.from(aliases).sort();
    if (entry.aliases.length === 0) delete entry.aliases;
    entry.sourceKey = project.id;
  }

  entry.state = next;
  delete entry.missingSince;
}

/** Rewrites a snapshot to permanent public ids, including each road feature's project reference. */
export function applyPublicIds(
  projects: Project[],
  roads: RoadsGeoJson,
  publicIds: ReadonlyMap<string, string>,
): void {
  const publicId = (id: string) => publicIds.get(id) ?? id;
  for (const project of projects) project.id = publicId(project.id);
  for (const feature of roads.features) {
    if (feature.properties.projectId) feature.properties.projectId = publicId(feature.properties.projectId);
  }
  projects.sort((a, b) => a.id.localeCompare(b.id));
}

/** Earlier published ids that now resolve to a live project's permanent id. */
export function ledgerAliases(ledger: ProjectLedger | null): Record<string, string> {
  if (!ledger) return {};

  const ids = new Set(ledger.entries.map((entry) => entry.id));
  const aliases: Record<string, string> = {};
  for (const entry of ledger.entries) {
    for (const alias of entry.aliases ?? []) {
      if (!ids.has(alias)) aliases[alias] = entry.id;
    }
    if (!ids.has(entry.sourceKey)) aliases[entry.sourceKey] = entry.id;
  }

  return aliases;
}

export interface DeletedRoad {
  id: string;
  /** "deleted": BMC marked it Deleted. "removed": it vanished from BMC's list altogether. */
  kind: "deleted" | "removed";
  deletedOn: string;
  before: LedgerState;
  /** Status the site would have shown on the day BMC deleted it. */
  disruptionBefore: ReturnType<typeof deriveDisruption>;
  daysOverdueAtDeletion: number;
}

/**
 * Roads BMC currently lists as Deleted, or has dropped from its feed, after the ledger began, with
 * the record as it stood the day before removal. Records already Deleted when tracking began have
 * no prior state and are not listed.
 */
export function deletedRoads(ledger: ProjectLedger | null): DeletedRoad[] {
  if (!ledger) return [];

  const removed: DeletedRoad[] = [];
  for (const entry of ledger.entries) {
    const lastDeletion = entry.deletions?.at(-1);
    const removal =
      entry.state.status === "Deleted" && lastDeletion
        ? { ...lastDeletion, kind: "deleted" as const }
        : entry.missingSince && entry.state.status !== "Deleted"
          ? { on: entry.missingSince, before: entry.state, kind: "removed" as const }
          : null;
    if (!removal) continue;

    const evaluated = { ...removal.before, imagePath: null, timeline: ledgerTimeline(removal.before) };
    removed.push({
      id: entry.id,
      kind: removal.kind,
      deletedOn: removal.on,
      before: removal.before,
      disruptionBefore: deriveDisruption(evaluated, removal.on),
      daysOverdueAtDeletion: daysOverdue(evaluated, removal.on),
    });
  }

  return removed.sort((a, b) => b.deletedOn.localeCompare(a.deletedOn) || a.id.localeCompare(b.id));
}

function ledgerTimeline(state: LedgerState): Project["timeline"] {
  if (state.pqcPercentProgress === null && state.pqcCompletedOn === null) return undefined;

  const empty = { plannedStart: null, plannedEnd: null };
  return {
    excavation: empty,
    ducting: empty,
    concreting: empty,
    pqcPercentProgress: state.pqcPercentProgress,
    pqcCompletedOn: state.pqcCompletedOn,
  };
}

/** One entry per line, so daily git diffs show exactly which records changed. */
export function serializeLedger(ledger: ProjectLedger): string {
  const header = JSON.stringify({ version: ledger.version, startedOn: ledger.startedOn, updatedAt: ledger.updatedAt });
  const lines = ledger.entries.map((entry) => JSON.stringify(entry));
  return `${header.slice(0, -1)},"entries":[\n${lines.join(",\n")}\n]}\n`;
}

function nameWardEndKey(record: Pick<LedgerState, "roadName" | "ward" | "endDate">): string | null {
  const nameWard = nameWardKey(record);
  return nameWard && record.endDate ? `${nameWard}|${record.endDate}` : null;
}

function renamedKey(
  record: Pick<LedgerState, "contractor" | "endDate" | "lengthM">,
  anchor: string | null
): string | null {
  return anchor && record.endDate && record.lengthM !== null
    ? `${anchor}|${record.contractor}|${record.endDate}|${record.lengthM}`
    : null;
}

function nameWardKey(record: Pick<LedgerState, "roadName" | "ward">): string | null {
  const name = normalizeNameForJoin(record.roadName);
  return name && record.ward ? `${name}|${record.ward}` : null;
}

function uniqueBy<T>(items: Iterable<T>, keyOf: (item: T) => string | null): Map<string, T> {
  const unique = new Map<string, T>();
  const duplicated = new Set<string>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === null || duplicated.has(key)) continue;
    if (unique.has(key)) {
      unique.delete(key);
      duplicated.add(key);
      continue;
    }
    unique.set(key, item);
  }

  return unique;
}

function freeId(candidate: string, taken: ReadonlySet<string>): string {
  if (!taken.has(candidate)) return candidate;
  let suffix = 2;
  while (taken.has(`${candidate}-${suffix}`)) suffix += 1;
  return `${candidate}-${suffix}`;
}
