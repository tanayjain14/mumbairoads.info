// @vitest-environment node
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { writeDataFiles } from "../write-data-files";

it("rolls back a failed multi-file install and publishes the next good one without disturbing tenders", async () => {
  const root = await fs.mkdtemp(path.join(tmpdir(), "publication-"));
  const data = path.join(root, "public/data");
  const read = (name: string) => fs.readFile(path.join(data, name), "utf8");
  try {
    await fs.mkdir(path.join(data, "meta.json"), { recursive: true }); // last rename cannot replace a directory
    await fs.writeFile(path.join(data, "projects.json"), "previous");
    await fs.writeFile(path.join(data, "tenders-active.json"), "independent");
    const files = { "projects.json": "next", "roads.geojson": "map", "meta.json": "new time" };

    await expect(writeDataFiles(data, files)).rejects.toThrow();
    expect(await read("projects.json")).toBe("previous");
    await expect(read("roads.geojson")).rejects.toMatchObject({ code: "ENOENT" });
    await fs.rmdir(path.join(data, "meta.json"));
    await writeDataFiles(data, files);
    for (const [name, contents] of Object.entries(files)) expect(await read(name)).toBe(contents);
    expect(await read("tenders-active.json")).toBe("independent");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
