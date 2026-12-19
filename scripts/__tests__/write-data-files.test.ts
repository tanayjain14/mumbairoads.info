// @vitest-environment node
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { writeDataFiles } from "../write-data-files";

it("rolls back a failed road snapshot and publishes all four files on retry", async () => {
  const root = await fs.mkdtemp(path.join(tmpdir(), "publication-"));
  const data = path.join(root, "public/data");
  const read = (name: string) => fs.readFile(path.join(data, name), "utf8");
  try {
    await fs.mkdir(path.join(data, "meta.json"), { recursive: true }); // last rename cannot replace a directory
    await fs.writeFile(path.join(data, "projects.json"), "previous");
    await fs.writeFile(path.join(data, "ledger.json"), "history");
    const files = { "ledger.json": "updated", "projects.json": "next", "roads.geojson": "map", "meta.json": "new time" };

    await expect(writeDataFiles(data, files)).rejects.toThrow();
    expect(await read("projects.json")).toBe("previous");
    expect(await read("ledger.json")).toBe("history");
    await expect(read("roads.geojson")).rejects.toMatchObject({ code: "ENOENT" });
    await fs.rmdir(path.join(data, "meta.json"));
    await writeDataFiles(data, files);
    for (const [name, contents] of Object.entries(files)) expect(await read(name)).toBe(contents);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
