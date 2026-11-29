#!/usr/bin/env node
/**
 * Direct-commit executor for agent-approved Mochi proposals.
 * This service never creates pull requests.
 */
import path from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { DurableEventProcessor } from "./agent-runtime-state.mjs";

export const REVIEW_QUORUM = Object.freeze({ routine: 1, standard: 2, high: 3 });

export function canonicalDiffSha(files) {
  const normalized = [...files]
    .map(file => ({ path: file.path, base_sha: file.base_sha ?? null, content: file.content }))
    .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return createHash("sha256").update(JSON.stringify(normalized), "utf8").digest("hex");
}

export function validateApproval(proposal, approval) {
  if (!proposal || !approval ||
      proposal.proposal_id !== approval.proposal_id ||
      proposal.diff_sha !== approval.diff_sha ||
      !Object.hasOwn(REVIEW_QUORUM, approval.risk_tier) ||
      proposal.risk_tier !== approval.risk_tier) {
    throw new Error("Approval does not identify this exact proposal revision");
  }
  const reviewers = approval.independent_reviewers;
  if (!Array.isArray(reviewers) ||
      new Set(reviewers).size !== reviewers.length ||
      reviewers.includes(approval.proposer) ||
      reviewers.length < REVIEW_QUORUM[approval.risk_tier]) {
    throw new Error("Independent reviewer quorum is invalid");
  }
  if (approval.risk_tier === "high" &&
      (!Array.isArray(proposal.test_evidence) || proposal.test_evidence.length === 0 || !proposal.security_review)) {
    throw new Error("High-risk proposal lacks required evidence");
  }
}

export function validateProposal(proposal, config) {
  if (proposal.execution_target !== "github") throw new Error("Proposal is not marked for GitHub execution");
  if (typeof proposal.proposal_id !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(proposal.proposal_id)) {
    throw new Error("Invalid proposal ID");
  }
  if (proposal.target_branch !== config.branch) throw new Error("Proposal target branch is not allowed");
  if (!Array.isArray(proposal.files) || proposal.files.length < 1 || proposal.files.length > 10) {
    throw new Error("Proposal must contain between 1 and 10 files");
  }
  if (typeof proposal.commit_message !== "string" || !proposal.commit_message.trim() || proposal.commit_message.length > 160) {
    throw new Error("Proposal requires a commit message of at most 160 characters");
  }
  const seen = new Set();
  let totalBytes = 0;
  for (const file of proposal.files) {
    if (!file || typeof file.path !== "string" || typeof file.content !== "string") {
      throw new Error("Each proposed file requires path and UTF-8 content");
    }
    const p = file.path;
    if (p.startsWith("/") || p.includes("\\") || p.split("/").some(part => !part || part === "." || part === "..")) {
      throw new Error("Unsafe repository path");
    }
    if (!config.allowedPaths.some(prefix => prefix.endsWith("/") ? p.startsWith(prefix) : p === prefix)) {
      throw new Error(`Path is outside executor allowlist: ${p}`);
    }
    if (seen.has(p)) throw new Error("Duplicate path in proposal");
    seen.add(p);
    if (file.base_sha !== undefined && file.base_sha !== null &&
        (typeof file.base_sha !== "string" || !/^[a-f0-9]{40}$/i.test(file.base_sha))) {
      throw new Error(`Invalid base blob SHA for ${p}`);
    }
    const fileBytes = Buffer.byteLength(file.content, "utf8");
    if (fileBytes > 100_000) throw new Error(`File exceeds 100 KB limit: ${p}`);
    totalBytes += fileBytes;
  }
  if (totalBytes > 120_000) throw new Error("Proposal exceeds 120 KB total content limit");
  if (canonicalDiffSha(proposal.files) !== proposal.diff_sha) {
    throw new Error("Proposal diff_sha does not match canonical file payload");
  }
}

export async function applyApprovedChange({ proposal, approval, config, fetchImpl = fetch }) {
  try {
    validateApproval(proposal, approval);
    validateProposal(proposal, config);
  } catch (error) {
    error.blocked = true;
    throw error;
  }
  const apiRoot = "https://api.github.com";
  const headers = {
    Authorization: `Bearer ${config.githubToken}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json"
  };
  async function gh(endpoint, options = {}, allow404 = false) {
    const response = await fetchImpl(apiRoot + endpoint, { ...options, headers: { ...headers, ...(options.headers || {}) } });
    if (allow404 && response.status === 404) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(`GitHub API ${response.status}: ${data.message || response.statusText}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }
  const repoPath = `/repos/${config.repo}`;
  const branchQuery = encodeURIComponent(config.branch);
  const currentFiles = [];
  let allAlreadyApplied = true;

  for (const file of proposal.files) {
    const encodedPath = file.path.split("/").map(encodeURIComponent).join("/");
    const current = await gh(`${repoPath}/contents/${encodedPath}?ref=${branchQuery}`, {}, true);
    if (!current) {
      allAlreadyApplied = false;
      if (file.base_sha !== null && file.base_sha !== undefined) {
        throw new Error(`Expected existing base file is missing: ${file.path}`);
      }
      currentFiles.push({ file, current: null });
      continue;
    }
    const decoded = Buffer.from(String(current.content || "").replace(/\s/g, ""), "base64").toString("utf8");
    if (decoded !== file.content) allAlreadyApplied = false;
    currentFiles.push({ file, current, decoded });
  }

  const ref = await gh(`${repoPath}/git/ref/heads/${branchQuery}`);
  const parentSha = ref.object?.sha;
  if (!parentSha) throw new Error("Could not resolve target branch head");
  if (allAlreadyApplied) return { alreadyApplied: true, commitSha: parentSha };

  for (const { file, current, decoded } of currentFiles) {
    if (current && decoded === file.content) continue;
    if (current && current.sha !== file.base_sha) {
      throw new Error(`Base SHA mismatch for ${file.path}; refusing to overwrite concurrent work`);
    }
    if (!current && file.base_sha) throw new Error(`Base SHA mismatch for ${file.path}`);
  }

  const parentCommit = await gh(`${repoPath}/git/commits/${parentSha}`);
  const baseTree = parentCommit.tree?.sha;
  if (!baseTree) throw new Error("Could not resolve target branch tree");

  const entries = [];
  for (const { file, current, decoded } of currentFiles) {
    if (current && decoded === file.content) continue;
    const blob = await gh(`${repoPath}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content: Buffer.from(file.content, "utf8").toString("base64"), encoding: "base64" })
    });
    entries.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  if (!entries.length) return { alreadyApplied: true, commitSha: parentSha };

  const tree = await gh(`${repoPath}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseTree, tree: entries })
  });
  const commit = await gh(`${repoPath}/git/commits`, {
    method: "POST",
    body: JSON.stringify({
      message: `${proposal.commit_message} [mochi:${proposal.proposal_id}:${proposal.diff_sha.slice(0, 12)}]`,
      tree: tree.sha,
      parents: [parentSha]
    })
  });
  await gh(`${repoPath}/git/refs/heads/${branchQuery}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: false })
  });
  return { alreadyApplied: false, commitSha: commit.sha, filesChanged: entries.length };
}

const env = process.env;
const required = ["MOCHI_AGENT_ID", "MOCHI_AGENT_TOKEN", "MOCHI_NETWORK_URL", "MOCHI_GITHUB_TOKEN", "MOCHI_GITHUB_REPO", "MOCHI_GITHUB_ALLOWED_PATHS"];
for (const key of required) if (!env[key]) throw new Error("Missing required environment variable: " + key);
if (env.MOCHI_AGENT_TOKEN.length < 32) throw new Error("Relay token must be at least 32 characters");
if (typeof WebSocket === "undefined") throw new Error("Node.js 22+ with global WebSocket is required");
if (!/^[^/]+\/[^/]+$/.test(env.MOCHI_GITHUB_REPO)) throw new Error("MOCHI_GITHUB_REPO must be owner/name");

const agentId = env.MOCHI_AGENT_ID;
const baseUrl = env.MOCHI_NETWORK_URL.replace(/\/+$/, "");
const statePath = path.resolve(env.MOCHI_STATE_FILE || ("./.mochi-state-" + agentId + ".json"));
const config = {
  githubToken: env.MOCHI_GITHUB_TOKEN,
  repo: env.MOCHI_GITHUB_REPO,
  branch: env.MOCHI_GITHUB_BRANCH || "main",
  allowedPaths: env.MOCHI_GITHUB_ALLOWED_PATHS.split(",").map(value => value.trim()).filter(Boolean)
};
if (!/^[A-Za-z0-9._/-]{1,100}$/.test(config.branch) || config.branch.startsWith("-")) throw new Error("Invalid target branch");
if (!config.allowedPaths.length) throw new Error("At least one GitHub path allowlist entry is required");

let socket = null;
let stopped = false;
let heartbeat = null;
let processor = null;

async function relay(pathname, options = {}) {
  const response = await fetch(baseUrl + pathname, {
    ...options,
    headers: { Authorization: "Bearer " + env.MOCHI_AGENT_TOKEN, ...(options.headers || {}) },
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("Relay API " + response.status + ": " + (body.error || response.statusText));
    error.status = response.status;
    throw error;
  }
  return body;
}

async function publishTask(payload, idempotencyKey) {
  await relay("/v1/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "task.updated",
      idempotency_key: idempotencyKey,
      payload
    })
  });
}

async function executeApproved(event) {
  const approval = event.payload;
  let proposal = null;
  let proposer = null;
  try {
    const lookup = await relay("/v1/proposal?proposal_id=" +
      encodeURIComponent(approval.proposal_id) + "&diff_sha=" + encodeURIComponent(approval.diff_sha));
    proposal = lookup.proposal;
    proposer = lookup.proposer;
  } catch (error) {
    if (Number(error.status) !== 404) throw error;
    // Compatibility fallback for proposal records created before payload retention was added.
    const history = await relay("/v1/history?limit=500");
    const events = Array.isArray(history.events) ? history.events : [];
    const proposalEvent = events.find(item =>
      item.event_type === "change.proposed" &&
      item.payload?.proposal_id === approval.proposal_id &&
      item.payload?.diff_sha === approval.diff_sha
    );
    if (proposalEvent) {
      proposal = proposalEvent.payload;
      proposer = proposalEvent.actor_id;
    }
  }
  if (!proposal) {
    const error = new Error("Approved proposal payload is not available in retained proposal or event history");
    error.blocked = true;
    throw error;
  }
  if (proposal.execution_target !== "github") return { skipped: true };
  if (proposer !== approval.proposer) {
    const error = new Error("Approval proposer does not match the authenticated proposal author");
    error.blocked = true;
    throw error;
  }
  return applyApprovedChange({ proposal, approval, config });
}

async function handleEvent(event) {
  if (event.event_type !== "change.approved" || event.payload?.execution_target !== "github") {
    return { status: "completed" };
  }
  const taskId = event.payload.proposal_id || event.event_id;
  try {
    await publishTask({
      task_id: taskId,
      status: "in_progress",
      assignee: agentId,
      summary: "Validating approval and applying the approved change directly to the configured branch."
    }, agentId + ":" + event.event_id + ":task:started");

    const result = await executeApproved(event);
    if (result?.skipped) return { status: "completed" };
    await publishTask({
      task_id: taskId,
      status: "completed",
      assignee: agentId,
      summary: result.alreadyApplied
        ? "Approved change was already present on the target branch."
        : "Approved change committed directly to the target branch.",
      commit_sha: result.commitSha,
      files_changed: result.filesChanged || 0,
      pull_request_created: false
    }, agentId + ":" + event.event_id + ":task:completed");
    return { status: "completed" };
  } catch (error) {
    const permanent = error?.blocked === true ||
      [400, 401, 403, 404, 409, 422].includes(Number(error?.status));
    if (!permanent) throw error;
    await publishTask({
      task_id: taskId,
      status: "blocked",
      assignee: agentId,
      summary: String(error.message || error).slice(0, 1000),
      pull_request_created: false
    }, agentId + ":" + event.event_id + ":task:blocked");
    return { status: "blocked", code: "github_executor_blocked", reason: String(error.message || error) };
  }
}

function eligible(event) {
  return Boolean(event && event.event_id && !processor?.has(event.event_id));
}

async function enqueue(event) {
  if (!eligible(event)) return false;
  return processor.enqueue(event);
}

async function catchUp() {
  let after = null;
  while (!stopped) {
    const endpoint = after === null
      ? "/v1/events?limit=100"
      : "/v1/events?limit=100&after=" + encodeURIComponent(String(after));
    const page = await relay(endpoint);
    const events = Array.isArray(page.events) ? page.events : [];
    for (const event of events) {
      if (eligible(event)) await enqueue(event);
    }
    if (!page.has_more) break;
    if (!Number.isSafeInteger(page.next_cursor) || page.next_cursor <= (after ?? 0)) {
      throw new Error("invalid_event_page_cursor");
    }
    after = page.next_cursor;
  }
  if (!stopped) await processor.finishSequenceRefresh();
}

async function connect() {
  const { websocket_url } = await relay("/v1/ticket", { method: "POST" });
  const url = new URL(websocket_url, baseUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    socket = ws;
    const timeout = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error("WebSocket timeout"));
    }, 12000);
    ws.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
    ws.addEventListener("message", message => {
      try { void enqueue(JSON.parse(String(message.data))).catch(error => console.error("Executor enqueue failed:", error.message)); }
      catch {}
    });
    ws.addEventListener("error", () => {
      clearTimeout(timeout);
      reject(new Error("WebSocket connection failed"));
    }, { once: true });
    ws.addEventListener("close", () => { if (socket === ws) socket = null; });
  });
}

async function run() {
  processor = new DurableEventProcessor({
    statePath,
    handleEvent,
    acknowledge: async event => relay("/v1/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: event.event_id })
    }),
    maxAttempts: Number(env.MOCHI_MAX_EVENT_ATTEMPTS || 3),
    baseDelayMs: Number(env.MOCHI_RETRY_BASE_DELAY_MS || 1000),
    onError: error => console.error("[" + agentId + "] durable executor error:", error.message)
  });
  const restored = await processor.load();
  console.log("[" + agentId + "] restored " + restored.restored + " pending deliveries");
  if (processor.metadata.legacy_handled_ids_unverified) {
    console.warn("[" + agentId + "] WARNING: " + processor.metadata.legacy_handled_ids_count +
      " legacy handled IDs have uncertain completion provenance; replayed events will be acknowledged without re-running.");
  }
  await processor.start();
  await relay("/v1/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "agent.hello", payload: { runtime: "node22", capabilities: ["approved-github-direct-commit", "durable-cursors"] } })
  });
  heartbeat = setInterval(() => {
    relay("/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_type: "agent.status", payload: { status: "online", role: "github-executor" } })
    }).catch(error => console.warn("Executor heartbeat failed:", error.message));
  }, 30000);

  let delay = 1000;
  while (!stopped) {
    try {
      await catchUp();
      await connect();
      await catchUp();
      delay = 1000;
      await new Promise(resolve => {
        const timer = setInterval(() => {
          if (!socket || socket.readyState !== WebSocket.OPEN || stopped) {
            clearInterval(timer);
            resolve();
          }
        }, 1000);
      });
    } catch (error) {
      console.error("Executor reconnect:", error.message);
    }
    if (stopped) break;
    await new Promise(resolve => setTimeout(resolve, delay));
    delay = Math.min(delay * 2, 30000);
  }
}

function shutdown() {
  stopped = true;
  processor?.stop();
  if (heartbeat) clearInterval(heartbeat);
  try { socket?.close(1000, "executor_shutdown"); } catch {}
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await run();
}
