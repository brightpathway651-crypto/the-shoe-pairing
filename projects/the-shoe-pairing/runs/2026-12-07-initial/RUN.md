# Run State

STATUS: current

Self-contained recovery file for this run. Any agent (Claude, Codex or another) must be able to continue from this file, the Git log and the machine state alone — never from chat history.

## Goal

Bring The Shoe Pairing (https://the-shoe-pairing-site.pages.dev, Cloudflare Pages project the-shoe-pairing-site, Git-connected to brightpathway651-crypto/the-shoe-pairing) fully into framework compliance: 12 pages (1 hub, 7 landing guides, 4 utility pages) through the ordered pipeline (44 + 8 utility tasks = 52), strict build passing, test-all passing, and the site's config, menu, homepage, hero rendering and content matching the framework's rules. The site is already live on a draft build; this run makes the build strict and the content approved.

## Current milestone

Accepted 5/52 (site/0, site/1, home/2, home/3, home/4). Next task home/5 (Phase 5 design/screenshots) is BLOCKED on framework-captured screenshots: they cannot be produced on this VM (Chrome 158 LNA blocks localhost capture; the live-URL avenue failed because the browser binary will not start without a Hatch WebGL domain policy file+SHA that does not exist here). Owner decision D-013 (Dec 9, 2026) skips the screenshot requirement rather than stalling — recorded in decisions.jsonl, evidence E-021, and transitions.jsonl (chronology "owner-waiver"). The framework gate still refuses home/5 acceptance until real framework captures exist, so no later task can be accepted; remaining work is completed as prep and committed so acceptance is mechanical once captures are possible. Content fixes for the live site are done and pushed (commit 6821639, Pages deploy success, live site verified).

## Decisions

Append one JSON object per decision to `decisions.jsonl` in this folder: `{"at":"ISO time","decision":"…","reason":"…","evidence":["E-001"],"supersedes":null}`. Never rewrite earlier lines.

## Known unknowns

- Pinterest account @theshoepairing is deactivated (appeal ref P91G0Y-4X3WN, decision expected by Dec 11, 2026). Pins are held; this does not block the site work.
- No real affiliate links exist (no Amazon Associates account set up); SHOP THE LOOK blocks were removed rather than invented. Re-adding them needs the owner's affiliate setup.
- No custom domain yet (theshoepairing.com verified available Dec 6, 2026, not purchased); the site origin is the pages.dev URL until the owner buys a domain.
- `production` stays false and pages stay `status: draft` until their Phase 8 acceptance; the owner-only signed approval tag is required for a full release pass.
- Framework-captured screenshots are skipped by owner decision D-013 (see E-021): no capture.json/PNGs exist for any page, and no design-exit.md may claim 'Visual review verdict: designed' until real framework captures are reviewed. Pipeline acceptance is stuck at 5/52 until captures are possible on some machine.
- Prep/articles worktree (~/workspace/framework/wt-articles, branch prep/articles) is unmerged pending evidence fixes (E-107/E-108 type, E-109–E-115 sources). wt-home-design and wt-utility are already merged into main.
- Home page reuses the minimalist-chic hero image (no separate home hero exists); noted as a follow-up, not a blocker.

## Recovery

1. Read AGENTS.md completely.
2. `node scripts/pipeline.mjs SITE next` — the next task, its outputs, dependencies and blockers.
3. Read `transitions.jsonl`, `decisions.jsonl`, `tests.json` and `git log --oneline -20`.
4. Re-open the governing reference files for the current phase before acting.

## Last verified test run

See `tests.json` (written by `node scripts/test-all.mjs SITE`; every PASS points at its log in `test-logs/`).
