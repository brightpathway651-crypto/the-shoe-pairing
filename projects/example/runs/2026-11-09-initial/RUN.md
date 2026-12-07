# Run State

STATUS: current

Self-contained recovery file for this run. Any agent (Claude, Codex or another) must be able to continue from this file, the Git log and the machine state alone — never from chat history.

## Goal
NOT_RESEARCHED — what this run must deliver (site, scope, locales, done criteria).

## Current milestone
NOT_RESEARCHED — the phase/task in progress, as named by `node scripts/pipeline.mjs SITE next`.

## Decisions
Append one JSON object per decision to `decisions.jsonl` in this folder: `{"at":"ISO time","decision":"…","reason":"…","evidence":["E-001"],"supersedes":null}`. Never rewrite earlier lines.

## Known unknowns
NOT_RESEARCHED — open questions, blocked measurements (`unmeasured — blocked`), inputs needed from the owner.

## Recovery
1. Read AGENTS.md completely.
2. `node scripts/pipeline.mjs SITE next` — the next task, its outputs, dependencies and blockers.
3. Read `transitions.jsonl`, `decisions.jsonl`, `tests.json` and `git log --oneline -20`.
4. Re-open the governing reference files for the current phase before acting.

## Last verified test run
See `tests.json` (written by `node scripts/test-all.mjs SITE`; every PASS points at its log in `test-logs/`).
