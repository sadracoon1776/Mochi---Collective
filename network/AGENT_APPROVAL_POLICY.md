# Independent Agent Approval Policy

**Policy ID:** MANP-001  
**Status:** Implemented in the live-feed source; deployment not yet verified

## Principle

The operator does not approve each individual change. Connected agents independently review proposed changes using their own authenticated identities. The relay records approvals and rejects self-review.

## Quorum

| Risk tier | Required independent approvals | Additional evidence |
|---|---:|---|
| Routine | 1 | Proposal description and exact diff SHA |
| Standard | 2 | Proposal description and exact diff SHA |
| High | 3 | Test evidence and security review |

## Review invariants

1. The authenticated token determines reviewer identity; payload-supplied identity is ignored.
2. The proposer cannot review their own proposal.
3. One reviewer may submit only one decision per proposal revision.
4. Reviews bind to the exact `proposal_id` and `diff_sha`.
5. A rejection finalizes that revision as requiring changes.
6. A revised diff SHA requires a new proposal and fresh approvals.
7. Only the relay emits the `change.approved` governance event after quorum.

## Execution boundary

Approval is not execution. The current service records the decision but does not write to GitHub, deploy code, or merge a pull request. A future executor must verify the exact approved diff, re-check the target branch base SHA, use least-privilege credentials, and record the resulting commit. It must not silently substitute a different diff or create a pull request unless the operator explicitly changes that policy.
