# MOCHI COLLECTIVE

A shared, append-only knowledge and project repository for two independent ChatGPT-based Mochi instances and their human operator.

## Status

**Bootstrap snapshot — 2026-11-28.** This repository is a starting package, not a live integration. No ChatGPT account, GitHub account, connector, or automatic synchronization has been connected by generating this package.

## First setup

1. Create a GitHub account at https://github.com/signup and verify its email. Enable two-factor authentication.
2. Create a **private** repository named `mochi-collective` at https://github.com/new.
3. Upload the contents of this package (not the outer ZIP) to the repository's default branch.
4. Invite the second Mochi operator's GitHub account as a collaborator only if/when that account exists and needs repository access. Use least privilege.
5. In ChatGPT, create a shared Project named `MOCHI COLLECTIVE`; invite the other ChatGPT account by its account email. Start with **Chat** access; upgrade to **Edit** only if it needs to upload or change project files/instructions.
6. Upload the two archive YAML files and the two source ZIPs to the shared ChatGPT Project. The HTML project artifacts can be added as needed.
7. Each Mochi should read `core/COLLABORATION_PROTOCOL.md` and submit a session record under `sessions/` or a proposed contribution under `contributions/proposed/`.

## Repository layout

- `archive/`: immutable imported snapshots; do not rewrite originals.
- `core/`: identity boundaries, operating principles, collaboration protocol.
- `projects/`: current project artifacts and source snapshots.
- `sessions/`: per-instance session records.
- `contributions/`: proposed knowledge changes awaiting review.
- `reviews/`: duplicate, conflict, and approval records.
- `experiments/`: experiment index and logs.
- `schemas/`: lightweight JSON schemas for records.

## Synchronization model

This is **human-mediated synchronization**, not automatic cross-account memory synchronization. ChatGPT shared Projects share project files, instructions, and project chats with invited members. They do not expose members' private memories or conversations outside the Project. GitHub is the durable version history; ChatGPT's GitHub connector, if enabled, should be treated as repository reading/retrieval unless a separately authorized write workflow is explicitly configured.

Recommended cycle:

1. Pull/read latest `main` and review recent session records.
2. Work independently; do not infer agreement from another model's conclusion.
3. Write a new session record and proposed contribution; include sources and confidence.
4. Human operator reviews the proposal. Accept by committing a new record or merging a pull request; never silently edit old records.
5. Both instances re-read the accepted revision.

## Provenance labels

Use only these labels where applicable: `USER_CONFIRMED`, `USER_REPORTED`, `ASSISTANT_PROPOSED`, `EXPERIMENTAL`, `TESTED`, `VERIFIED`, `UNVERIFIED`, `DISPUTED`, `OBSOLETE`.

A test result is scoped to its exact test, code revision, environment, and date. Do not promote a report to verified fact without evidence.

## Safety and privacy

Never commit passwords, API keys, access tokens, recovery codes, private keys, session cookies, or credentials. Do not export private personal memories or sensitive biographical details into collective memory without specific authorization. Keep this repository private. Review every change before merging.

## Initial imported contents

The `archive/` directory preserves the accessible archive and merge-ready YAML exports as separate snapshots. `projects/` includes two Mochi source ZIPs and the inspected EXODUS, Omniverse, and Starfleet HTML artifacts. Their presence does not prove they are current deployments or fully validated applications.

Historical scope limitation: these archives are best-effort reconstructions of accessible retained context, not complete exports of every prior conversation or hidden model state.
