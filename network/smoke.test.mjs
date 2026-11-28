import test from "node:test";
import assert from "node:assert/strict";
import worker, { MochiHub } from "./worker.js";

function makeState() {
  const values = new Map();
  return {
    storage: {
      async get(key) { return values.get(key); },
      async put(key, value) { values.set(key, structuredClone(value)); },
      async delete(key) { values.delete(key); }
    },
    getWebSockets() { return []; },
    acceptWebSocket() {}
  };
}

test("health endpoint responds without agent credentials", async () => {
  const response = await worker.fetch(new Request("https://mochi.test/health"), {});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
});

test("event API rejects missing credentials", async () => {
  const response = await worker.fetch(new Request("https://mochi.test/v1/events"), {
    MOCHI_AGENT_TOKENS_JSON: JSON.stringify({ AGENT_A: "a".repeat(40) }),
    MOCHI_HUB: { idFromName() { return "global"; }, get() { throw new Error("must not reach hub"); } }
  });
  assert.equal(response.status, 401);
});

test("duplicate agent tokens fail closed", async () => {
  const token = "a".repeat(40);
  const response = await worker.fetch(new Request("https://mochi.test/v1/events", {
    headers: { Authorization: `Bearer ${token}` }
  }), {
    MOCHI_AGENT_TOKENS_JSON: JSON.stringify({ AGENT_A: token, AGENT_B: token }),
    MOCHI_HUB: { idFromName() { return "global"; }, get() { throw new Error("must not reach hub"); } }
  });
  assert.equal(response.status, 401);
});

test("routine change is approved only after an independent reviewer votes", async () => {
  const hub = new MochiHub(makeState(), {});
  const propose = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_A", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "P-1", diff_sha: "abcdef123456", risk_tier: "routine", execution_target: "github", summary: "small change" }
    })
  }));
  assert.equal(propose.status, 201);

  const selfReview = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_A", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: { proposal_id: "P-1", diff_sha: "abcdef123456", decision: "approve", rationale: "looks fine" }
    })
  }));
  assert.equal(selfReview.status, 403);

  const independentReview = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_B", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: { proposal_id: "P-1", diff_sha: "abcdef123456", decision: "approve", rationale: "reviewed independently" }
    })
  }));
  assert.equal(independentReview.status, 201);
  const approvalResult = await independentReview.json();
  assert.ok(approvalResult.approved);
  assert.equal(approvalResult.approved.payload.execution_target, "github");
});

test("high-risk proposal requires evidence and a security review", async () => {
  const hub = new MochiHub(makeState(), {});
  const response = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_A", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "P-HIGH", diff_sha: "1234567890", risk_tier: "high" }
    })
  }));
  assert.equal(response.status, 400);
});


process.env.MOCHI_AGENT_ID = "GITHUB_EXECUTOR_TEST";
process.env.MOCHI_AGENT_TOKEN = "r".repeat(40);
process.env.MOCHI_NETWORK_URL = "https://mochi.invalid";
process.env.MOCHI_GITHUB_TOKEN = "test-token";
process.env.MOCHI_GITHUB_REPO = "owner/repository";
process.env.MOCHI_GITHUB_ALLOWED_PATHS = "network/";
const { canonicalDiffSha, validateApproval, validateProposal } = await import("./github-executor.mjs");

test("executor diff digest is stable regardless of file input order", () => {
  const a = [
    { path: "network/b.txt", base_sha: null, content: "B" },
    { path: "network/a.txt", base_sha: null, content: "A" }
  ];
  const b = [...a].reverse();
  assert.equal(canonicalDiffSha(a), canonicalDiffSha(b));
});

test("executor validates exact independent reviewer quorum", () => {
  const proposal = { proposal_id: "P-2", diff_sha: "digest", risk_tier: "standard" };
  const approval = {
    proposal_id: "P-2", diff_sha: "digest", risk_tier: "standard",
    proposer: "AGENT_A", independent_reviewers: ["AGENT_B", "AGENT_C"]
  };
  assert.doesNotThrow(() => validateApproval(proposal, approval));
  assert.throws(() => validateApproval(proposal, { ...approval, independent_reviewers: ["AGENT_A", "AGENT_B"] }));
  assert.throws(() => validateApproval(proposal, { ...approval, independent_reviewers: ["AGENT_B"] }));
});

test("executor enforces target branch, path allowlist, and canonical diff", () => {
  const config = { branch: "main", allowedPaths: ["network/"] };
  const files = [{ path: "network/example.txt", base_sha: null, content: "safe" }];
  const proposal = {
    proposal_id: "P-3", execution_target: "github", target_branch: "main", commit_message: "Add example",
    files, diff_sha: canonicalDiffSha(files)
  };
  assert.doesNotThrow(() => validateProposal(proposal, config));
  assert.throws(() => validateProposal({ ...proposal, target_branch: "other" }, config));
  const unsafe = [{ path: "../README.md", base_sha: null, content: "bad" }];
  assert.throws(() => validateProposal({ ...proposal, files: unsafe, diff_sha: canonicalDiffSha(unsafe) }, config));
});
