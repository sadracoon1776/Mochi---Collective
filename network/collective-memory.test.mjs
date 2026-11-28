import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CollectiveMemory } from "./collective-memory.mjs";

async function withStore(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-memory-test-"));
  try {
    const store = new CollectiveMemory({ filePath: path.join(directory, "memory.json"), agentId: "REVIEWER_A" });
    await run(store);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("personal memory is persisted and retrievable by relevance", async () => {
  await withStore(async store => {
    assert.equal(await store.savePersonal({
      title: "Preferred code language",
      content: "The project runtime uses modern JavaScript modules",
      tags: ["runtime", "javascript"]
    }), true);
    const results = await store.searchPersonal("JavaScript runtime");
    assert.equal(results.length, 1);
    assert.equal(results[0].title, "Preferred code language");
  });
});

test("credential-like memory candidates are rejected", async () => {
  await withStore(async store => {
    assert.equal(await store.savePersonal({
      title: "Credential",
      content: "api_key=do-not-store-this"
    }), false);
    assert.deepEqual(await store.searchPersonal("credential api key"), []);
  });
});

test("community candidates require two distinct independent corroborations", async () => {
  await withStore(async store => {
    await store.addCommunityCandidate({
      title: "Relay behavior",
      content: "The relay replays recent events after an agent reconnects"
    }, "GEMINI_A", { summary: "Original report" });

    const candidate = store.data.community[0];
    assert.deepEqual(await store.searchCommunity("relay reconnects"), []);
    assert.equal(await store.corroborateCommunity(candidate.id, "GEMINI_A", "Self review"), false);
    assert.equal(await store.corroborateCommunity(candidate.id, "CHATGPT_A", "Independent log review"), true);
    assert.deepEqual(await store.searchCommunity("relay reconnects"), []);
    assert.equal(await store.corroborateCommunity(candidate.id, "CHATGPT_A", "Duplicate review"), false);
    assert.equal(await store.corroborateCommunity(candidate.id, "CLAUDE_A", "Second independent log review"), true);

    const results = await store.searchCommunity("relay reconnects");
    assert.equal(results.length, 1);
    assert.equal(results[0].classification, "CORROBORATED_CANDIDATE");
  });
});

test("duplicate personal memories are not stored twice", async () => {
  await withStore(async store => {
    const candidate = { title: "Project goal", content: "Keep personal agent contexts separate" };
    assert.equal(await store.savePersonal(candidate), true);
    assert.equal(await store.savePersonal(candidate), false);
  });
});
