import { readFileSync } from "node:fs";
import path from "node:path";
import type { Meta, Project } from "./types";

export interface StaticRoadData {
  projects: Project[];
  meta: Meta;
}

let cachedData: StaticRoadData | null = null;

export function loadStaticRoadData(): StaticRoadData {
  cachedData ??= {
    projects: readDataFile<Project[]>("projects.json"),
    meta: readDataFile<Meta>("meta.json"),
  };

  return cachedData;
}

function readDataFile<T>(fileName: string): T {
  const filePath = path.join(process.cwd(), "public", "data", fileName);
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}
