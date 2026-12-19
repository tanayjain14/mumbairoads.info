import { promises as fs } from "node:fs";
import path from "node:path";

/** Stage one source at a time. A failed install must leave no changes for the other job to pick up. */
export async function writeDataFiles(data: string, files: Record<string, string>): Promise<void> {
  await fs.mkdir(data, { recursive: true });
  const stage = await fs.mkdtemp(path.join(path.dirname(data), ".refresh-"));
  const undo: (() => Promise<void>)[] = [];
  try {
    for (const [name, text] of Object.entries(files)) {
      await fs.writeFile(path.join(stage, name), text);
    }
    for (const name of Object.keys(files)) {
      const target = path.join(data, name);
      const backup = path.join(stage, `${name}.previous`);
      let restore: () => Promise<void>;
      try {
        await fs.link(target, backup);
        restore = () => fs.rename(backup, target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        restore = () => fs.rm(target, { force: true });
      }
      await fs.rename(path.join(stage, name), target);
      undo.push(restore);
    }
  } catch (error) {
    for (const restore of undo.reverse()) await restore();
    throw error;
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}
