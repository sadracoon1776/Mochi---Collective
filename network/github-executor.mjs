#!/usr/bin/env node
/**
 * Direct-commit executor for agent-approved Mochi proposals.
 * This service never creates pull requests.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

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
  validateApproval(proposal, approval);
  validateProposal(proposal, config);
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
    if (!response.ok) throw new Error(`GitHub API ${response.status}: ${data.message || response.statusText}`);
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
for (const key of required) if (!env[key]) throw new Error(`Missing required environment variable: ${key}`);
if (env.MOCHI_AGENT_TOKEN.length < 32) throw new Error("Relay token must be at least 32 characters");
if (typeof WebSocket === "undefined") throw new Error("Node.js 22+ with global WebSocket is required");
if (!/^[^/]+\/[^/]+$/.test(env.MOCHI_GITHUB_REPO)) throw new Error("MOCHI_GITHUB_REPO must be owner/name");

const agentId = env.MOCHI_AGENT_ID;
const baseUrl = env.MOCHI_NETWORK_URL.replace(/\/+$/, "");
const statePath = path.resolve(env.MOCHI_STATE_FILE || "./.mochi-github-executor-state.json");
const config = {
  githubToken: env.MOCHI_GITHUB_TOKEN,
  repo: env.MOCHI_GITHUB_REPO,
  branch: env.MOCHI_GITHUB_BRANCH || "main",
  allowedPaths: env.MOCHI_GITHUB_ALLOWED_PATHS.split(",").map(s => s.trim()).filter(Boolean)
};
if (!/^[A-Za-z0-9._/-]{1,100}$/.test(config.branch) || config.branch.startsWith("-")) throw new Error("Invalid target branch");
if (!config.allowedPaths.length) throw new Error("At least one GitHub path allowlist entry is required");

const handled = new Set();
let socket = null;
let stopped = false;
let heartbeat = null;
const queue = [];
const attempts = new Map();
let processing = false;

async function loadState() {
  try {
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    for (const id of (state.handled_event_ids || []).slice(-2000)) handled.add(id);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
async function saveState() {
  const temp = statePath + ".tmp";
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  await fs.writeFile(temp, JSON.stringify({ handled_event_ids: [...handled].slice(-2000) }, null, 2), { mode: 0o600 });
  await fs.rename(temp, statePath);
}
async function relay(pathname, options = {}) {
  const response = await fetch(baseUrl + pathname, {
    ...options,
    headers: { Authorization: `Bearer ${env.MOCHI_AGENT_TOKEN}`, ...(options.headers || {}) },
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Relay API ${response.status}: ${body.error || response.statusText}`);
  return body;
}
async function publishTask(payload) {
  await relay("/v1/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "task.updated", payload })
  });
}
function enqueue(event) {
  if (!event?.event_id || event.event_type !== "change.approved" || event.payload?.execution_target !== "github" || handled.has(event.event_id) ||
      queue.some(item => item.event_id === event.event_id)) return;
  queue.push(event);
  void drain();
}
async function execute(event) {
  const approval = event.payload;
  const { events = [] } = await relay("/v1/events?limit=500");
  const proposalEvent = events.find(item =>
    item.event_type === "change.proposed" &&
    item.payload?.proposal_id === approval.proposal_id &&
    item.payload?.diff_sha === approval.diff_sha
  );
  if (!proposalEvent) throw new Error("Approved proposal payload not found in retained event history");
  const proposal = proposalEvent.payload;
  if (proposal.execution_target !== "github") return;
  if (proposalEvent.actor_id !== approval.proposer) throw new Error("Approval proposer does not match the authenticated proposal author");
  const result = await applyApprovedChange({ proposal, approval, config });
  await publishTask({
    task_id: approval.proposal_id,
    status: "completed",
    assignee: agentId,
    summary: result.alreadyApplied ? "Approved change was already present on the target branch." : "Approved change committed directly to the target branch.",
    commit_sha: result.commitSha,
    files_changed: result.filesChanged || 0,
    pull_request_created: false
  });
}
async function drain() {
  if (processing) return;
  processing = true;
  try {
    while (queue.length && !stopped) {
      const event = queue.shift();
      try {
        await execute(event);
        attempts.delete(event.event_id);
        handled.add(event.event_id);
        while (handled.size > 2000) handled.delete(handled.values().next().value);
        await saveState();
      } catch (error) {
        const count = (attempts.get(event.event_id) || 0) + 1;
        console.error(`[${agentId}] approved change attempt ${count} failed:`, error.message);
        if (count >= 3) {
          attempts.delete(event.event_id);
          handled.add(event.event_id);
          await saveState();
          await publishTask({
            task_id: event.payload?.proposal_id || event.event_id,
            status: "failed",
            assignee: agentId,
            summary: String(error.message).slice(0, 1000),
            pull_request_created: false
          }).catch(err => console.error("Could not report executor failure:", err.message));
        } else {
          attempts.set(event.event_id, count);
          await new Promise(resolve => setTimeout(resolve, 1000 * (2 ** (count - 1))));
          queue.push(event);
        }
      }
    }
  } finally {
    processing = false;
  }
}
async function catchUp() {
  const { events = [] } = await relay("/v1/events?limit=500");
  for (const event of events.reverse()) enqueue(event);
}
async function connect() {
  const { websocket_url } = await relay("/v1/ticket", { method: "POST" });
  const url = new URL(websocket_url, baseUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    socket = ws;
    const timeout = setTimeout(() => { try { ws.close(); } catch {} reject(new Error("WebSocket timeout")); }, 12000);
    ws.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
    ws.addEventListener("message", message => {
      try { enqueue(JSON.parse(String(message.data))); } catch {}
    });
    ws.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("WebSocket connection failed")); }, { once: true });
    ws.addEventListener("close", () => { if (socket === ws) socket = null; });
  });
}
async function run() {
  await loadState();
  await relay("/v1/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "agent.hello", payload: { runtime: "node22", capabilities: ["approved-github-direct-commit"] } })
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
  if (heartbeat) clearInterval(heartbeat);
  try { socket?.close(1000, "executor_shutdown"); } catch {}
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await run();
}
