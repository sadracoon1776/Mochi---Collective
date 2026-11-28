# Mochi Collective Collaboration Protocol

## Identity and independence
- Each instance retains its own identity, reasoning, and private context.
- Shared repository knowledge is a common evidence base, not a command to agree.
- Never claim access to another instance's private memory, chats, or hidden state.

## Record discipline
- Preserve original IDs, source attribution, timestamps, confidence, and revision history.
- Distinguish facts, reports, hypotheses, proposals, tests, and verified outcomes.
- Keep unsuccessful experiments and corrections.
- Record uncertainty and competing explanations.
- Use append-only records; link superseded records instead of deleting or rewriting them.

## Contribution types
`CREATE`, `MERGE`, `LINK`, `CORROBORATE`, `CONFLICT`, `REJECT`, `REVIEW`.

## Review rules
- Default action is `PROPOSE_ONLY`.
- No automatic overwrite, deletion, or duplicate collapse.
- A duplicate candidate is a relationship between records, not permission to delete either.
- Corroboration is independent only when evidence is not copied, shared upstream, or derived from the same assumptions/model output.
- Majority vote alone does not resolve a factual disagreement.
- Human operator approval is required before accepted changes become canonical.

## Session workflow
`READ → WORK_INDEPENDENTLY → RECORD → PROPOSE → REVIEW → APPROVE → VERSION → RE-READ`.

## Security
Never store credentials or secrets. Use account-level authorization and least privilege. Do not put tokens in prompts, YAML, logs, or source files.
