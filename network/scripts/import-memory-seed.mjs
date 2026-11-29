#!/usr/bin/env node
/**
 * One-time importer for a user-supplied private memory seed.
 * The seed and resulting memory file must remain outside the repository.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { CollectiveMemory } from "../collective-memory.mjs";

const agentId = process.env.MOCHI_AGENT_ID;
const memoryPath = process.env.MOCHI_MEMORY_FILE;
const seedPath = process.env.MOCHI_MEMORY_SEED_FILE;
if (!agentId || !/^[A-Z0-9_-]{2,48}$/.test(agentId)) {
  throw new Error("Set MOCHI_AGENT_ID to the configured local principal ID.");
}
if (!memoryPath || !path.isAbsolute(memoryPath)) {
  throw new Error("Set MOCHI_MEMORY_FILE to an absolute path outside the repository.");
}
if (!seedPath || !path.isAbsolute(seedPath)) {
  throw new Error("Set MOCHI_MEMORY_SEED_FILE to the absolute path of the private seed JSON.");
}
const resolvedMemory = path.resolve(memoryPath);
const resolvedSeed = path.resolve(seedPath);
if (resolvedMemory === resolvedSeed) throw new Error("Seed and memory paths must be different.");
const seed = JSON.parse(await fs.readFile(resolvedSeed, "utf8"));
const memory = new CollectiveMemory({ filePath: resolvedMemory, agentId });
const result = await memory.importPersonalSeed(seed, { source: "ChatGPT-curated portable context; user-authorized import" });
console.log(JSON.stringify({ agentId, memoryPath: resolvedMemory, ...result }, null, 2));
