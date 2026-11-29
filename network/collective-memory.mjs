import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const SECRET = /(api[_-]?key|access[_-]?token|password|secret|private[_-]?key)\s*[:=]\s*\S+/i;
const SENSITIVE = /\b(?:medical diagnosis|social security number|credit card number|bank account number)\b/i;
const MAX_ITEMS = 2000;

function normalizeText(value) {
  return String(value ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function tokens(value) {
  return new Set(normalizeText(value).split(/\s+/).filter(token => token.length > 2));
}
function fingerprint(value) {
  return createHash("sha256").update(normalizeText(value)).digest("hex");
}
function safeText(value, max = 2000) {
  if (typeof value !== "string") return null;
  const text = value.trim().slice(0, max);
  if (!text || SECRET.test(text) || SENSITIVE.test(text)) return null;
  return text;
}
function rank(items, query, limit = 8) {
  const queryTokens = tokens(query);
  if (!queryTokens.size) return [];
  return items.map(item => {
    const haystack = tokens([item.title, item.content, ...(item.tags || [])].join(" "));
    let overlap = 0;
    for (const token of queryTokens) if (haystack.has(token)) overlap++;
    return { item, score: overlap / Math.max(1, queryTokens.size) };
  }).filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || String(b.item.updated_at).localeCompare(String(a.item.updated_at)))
    .slice(0, limit).map(result => ({ ...result.item, relevance: Number(result.score.toFixed(3)) }));
}

/**
 * Local-first memory for one independently authenticated Mochi agent.
 * Personal memories never leave this process. Community records remain candidates
 * until two distinct authenticated agents corroborate the same normalized claim.
 */
export class CollectiveMemory {
  constructor({ filePath, agentId }) {
    if (!filePath || !agentId) throw new Error("CollectiveMemory requires filePath and agentId");
    this.filePath = path.resolve(filePath);
    this.agentId = agentId;
    this.data = { version: 1, personal: [], community: [], relationships: [] };
    this.ready = false;
  }

  async load() {
    if (this.ready) return;
    try {
      const parsed = JSON.parse(await fs.readFile(this.filePath, "utf8"));
      if (parsed?.version === 1) {
        this.data = {
          version: 1,
          personal: Array.isArray(parsed.personal) ? parsed.personal.slice(-MAX_ITEMS) : [],
          community: Array.isArray(parsed.community) ? parsed.community.slice(-MAX_ITEMS) : [],
          relationships: Array.isArray(parsed.relationships) ? parsed.relationships.slice(-MAX_ITEMS) : []
        };
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    this.ready = true;
  }

  async persist() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temporary = this.filePath + ".tmp";
    await fs.writeFile(temporary, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    await fs.rename(temporary, this.filePath);
  }

  async savePersonal(candidate, provenance = {}) {
    await this.load();
    const title = safeText(candidate?.title, 160);
    const content = safeText(candidate?.content, 1200);
    if (!title || !content) return false;
    const id = fingerprint(title + " " + content);
    if (this.data.personal.some(item => item.id === id)) return false;
    this.data.personal.push({
      id, title, content,
      tags: Array.isArray(candidate.tags) ? candidate.tags.filter(x => typeof x === "string").slice(0, 12) : [],
      classification: "PERSONAL_CANDIDATE",
      source_agent: this.agentId,
      provenance: safeText(provenance.source || "agent memory extraction", 240),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });
    this.data.personal = this.data.personal.slice(-MAX_ITEMS);
    await this.persist();
    return true;
  }

  /** Import a portable, explicitly supplied private memory seed. Existing entries are never overwritten. */
  async importPersonalSeed(seed, { source = "portable assistant memory seed" } = {}) {
    await this.load();
    if (!seed || seed.schema_version !== 1 || !Array.isArray(seed.memories)) {
      throw new TypeError("memory seed must use schema_version 1 and contain a memories array");
    }
    const results = { imported: 0, duplicates: 0, rejected: 0 };
    for (const candidate of seed.memories) {
      if (!candidate || typeof candidate.title !== "string" || typeof candidate.content !== "string") {
        results.rejected++;
        continue;
      }
      const saved = await this.savePersonal(candidate, {
        source: candidate.provenance || source
      });
      if (saved) results.imported++;
      else {
        const title = safeText(candidate.title, 160);
        const content = safeText(candidate.content, 1200);
        if (title && content && this.data.personal.some(item => item.id === fingerprint(title + " " + content))) {
          results.duplicates++;
        } else {
          results.rejected++;
        }
      }
    }
    return results;
  }

  async addCommunityCandidate(candidate, sourceAgent, evidence = {}) {
    await this.load();
    const title = safeText(candidate?.title, 160);
    const content = safeText(candidate?.content, 1200);
    if (!title || !content || typeof sourceAgent !== "string" || !sourceAgent) return false;
    const id = fingerprint(title + " " + content);
    let item = this.data.community.find(entry => entry.id === id);
    if (!item) {
      item = {
        id, title, content,
        tags: Array.isArray(candidate.tags) ? candidate.tags.filter(x => typeof x === "string").slice(0, 12) : [],
        classification: "UNVERIFIED_CANDIDATE",
        source_agents: [], corroborations: [],
        evidence: [], created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      this.data.community.push(item);
    }
    if (!item.source_agents.includes(sourceAgent)) item.source_agents.push(sourceAgent);
    const evidenceNote = safeText(evidence.summary || "", 500);
    if (evidenceNote && !item.evidence.some(entry => entry.agent_id === sourceAgent && entry.summary === evidenceNote)) {
      item.evidence.push({ agent_id: sourceAgent, summary: evidenceNote, recorded_at: new Date().toISOString() });
    }
    item.updated_at = new Date().toISOString();
    await this.persist();
    return true;
  }

  async corroborateCommunity(candidateId, reviewerAgent, evidence) {
    await this.load();
    if (!candidateId || !reviewerAgent) return false;
    const item = this.data.community.find(entry => entry.id === candidateId);
    const summary = safeText(evidence, 500);
    if (!item || !summary || item.source_agents.includes(reviewerAgent) ||
        item.corroborations.some(entry => entry.agent_id === reviewerAgent)) return false;
    item.corroborations.push({ agent_id: reviewerAgent, summary, recorded_at: new Date().toISOString() });
    if (item.corroborations.length >= 2) item.classification = "CORROBORATED_CANDIDATE";
    item.updated_at = new Date().toISOString();
    await this.persist();
    return true;
  }

  async recall(query, limit = 8) {
    await this.load();
    return {
      personal: rank(this.data.personal, query, limit),
      community: rank(this.data.community.filter(item => item.classification === "CORROBORATED_CANDIDATE"), query, limit)
    };
  }

  async searchPersonal(query, limit = 8) {
    await this.load();
    return rank(this.data.personal, query, limit);
  }

  async searchCommunity(query, limit = 8) {
    await this.load();
    return rank(this.data.community.filter(item => item.classification === "CORROBORATED_CANDIDATE"), query, limit);
  }

  async addRelationship(from, to, relation, provenance = "") {
    await this.load();
    const a = safeText(from, 120), b = safeText(to, 120), r = safeText(relation, 160);
    if (!a || !b || !r) return false;
    const key = fingerprint(a + "|" + b + "|" + r);
    if (this.data.relationships.some(item => item.id === key)) return false;
    this.data.relationships.push({
      id: key, from: a, to: b, relation: r,
      provenance: safeText(provenance, 240) || "unspecified",
      created_at: new Date().toISOString()
    });
    this.data.relationships = this.data.relationships.slice(-MAX_ITEMS);
    await this.persist();
    return true;
  }
}
