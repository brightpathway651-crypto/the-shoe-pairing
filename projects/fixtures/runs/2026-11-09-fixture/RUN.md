# Run State

STATUS: current

Self-contained recovery file for this run. Any agent (Claude, Codex or another) must be able to continue from this file, the Git log and the machine state alone — never from chat history.

## Goal
Keep the capability fixture site building and validating on every change; it exercises tool, listing, download, local-service, comparison and legal page types. Not a real site.

## Current milestone
Fixture maintenance only; the SEO pipeline is not run for fixtures.

## Decisions
Append one JSON object per decision to `decisions.jsonl` in this folder: `{"at":"ISO time","decision":"…","reason":"…","evidence":["E-001"],"supersedes":null}`. Never rewrite earlier lines.

## Known unknowns
None — all fixture values are fictional test data (projects/fixtures/fixture-source.md).

## Recovery
1. Read AGENTS.md completely.
2. `node scripts/pipeline.mjs SITE next` — the next task, its outputs, dependencies and blockers.
3. Read `transitions.jsonl`, `decisions.jsonl`, `tests.json` and `git log --oneline -20`.
4. Re-open the governing reference files for the current phase before acting.

## Last verified test run
See `tests.json` (written by `node scripts/test-all.mjs SITE`; every PASS points at its log in `test-logs/`).
