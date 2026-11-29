import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CollectiveMemory } from "./collective-memory.mjs";

test("portable seed imports safe private memories and skips duplicates", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-seed-test-"));
  try {
    const memory = new CollectiveMemory({ filePath: path.join(directory, "private.json"), agentId: "MOCHI_LOCAL_AGENT" });
    const seed = {
      schema_version: 1,
      memories: [
        { title: "Collaboration preference", content: "Preserve uncertainty and provenance; be candid about what was actually verified." },
        { title: "Unsafe credential", content: "OPENAI_API_KEY=never-store" },
        { title: "Malformed entry" }
      ]
    };
    const first = await memory.importPersonalSeed(seed);
    assert.deepEqual(first, { imported: 1, duplicates: 0, rejected: 2 });
    const second = await memory.importPersonalSeed(seed);
    assert.deepEqual(second, { imported: 0, duplicates: 1, rejected: 2 });
    assert.equal((await memory.searchPersonal("provenance verified")).length, 1);
    const onDisk = JSON.parse(await fs.readFile(path.join(directory, "private.json"), "utf8"));
    assert.equal(onDisk.personal.length, 1);
    assert.equal(onDisk.community.length, 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("portable memory importer rejects unknown schema versions", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-seed-test-"));
  try {
    const memory = new CollectiveMemory({ filePath: path.join(directory, "private.json"), agentId: "MOCHI_LOCAL_AGENT" });
    await assert.rejects(() => memory.importPersonalSeed({ schema_version: 99, memories: [] }), /schema_version 1/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
