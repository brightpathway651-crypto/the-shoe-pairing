# Run State

STATUS: current

Self-contained recovery file for this run. Any agent (Claude, Codex or another) must be able to continue from this file, the Git log and the machine state alone — never from chat history.

## Goal

Bring The Shoe Pairing (https://the-shoe-pairing-site.pages.dev, Cloudflare Pages project the-shoe-pairing-site, Git-connected to brightpathway651-crypto/the-shoe-pairing) fully into framework compliance: 12 pages (1 hub, 7 landing guides, 4 utility pages) through the ordered pipeline (44 + 8 utility tasks = 52), strict build passing, test-all passing, and the site's config, menu, homepage, hero rendering and content matching the framework's rules. The site is already live on a draft build; this run makes the build strict and the content approved.

## Current milestone

Accepted 5/52 (site/0, site/1, home/2, home/3, home/4). Next task home/5 (Phase 5 design/screenshots) is BLOCKED on framework-captured screenshots: they cannot be produced on this VM (Chrome 158 LNA blocks localhost capture; the live-URL avenue failed because the browser binary will not start without a Hatch WebGL domain policy file+SHA that does not exist here; no alternate browser binary exists on the VM). Owner decision D-013 (Dec 9, 2026) skips the screenshot requirement rather than stalling — recorded in decisions.jsonl, evidence E-021, and transitions.jsonl (chronology "owner-waiver"). The framework gate still refuses home/5 acceptance until real framework captures exist, so no later task can be accepted; remaining work is completed as prep and committed so acceptance is mechanical once captures are possible. Prep merged Dec 9, 2026: articles Phase 2/3 (7dd2f5c), articles Phase 4 (fd50fc8), articles Phase 5 non-screenshot (8fc8389), utility Phase 4/5 + site/6 + site/7 + 8 watchlist rows (da8e945). Evidence registry: 102 records; the real loadEvidence loader reports 1 problem (E-310: Hero.astro sha256 stale since the a736e6f engine change — re-record pending a decision, see Known unknowns). Content fixes for the live site are done and pushed (commit da8e945, Pages deploy success, all 12 pages verified 200). Dec 9, 2026 framework content fix (commit d4ddaa1, uncommitted evidence/receipt updates in the working tree): internal Pinterest Pack / Publishing Notes sections removed from all 7 articles, H1s shortened, pin B/C images embedded and hero images linked to live Pin A pins; evidence (E-109..E-115, E-400..E-408, E-410..E-419, E-500..E-506) and Phase 2/3/4/5 receipts + anatomy.md updated in place with re-measured counts (decisions D-014..D-018).

## Decisions

Append one JSON object per decision to `decisions.jsonl` in this folder: `{"at":"ISO time","decision":"…","reason":"…","evidence":["E-001"],"supersedes":null}`. Never rewrite earlier lines.

## Known unknowns

- Pinterest account @theshoepairing is deactivated (appeal ref P91G0Y-4X3WN, decision expected by Dec 11, 2026). Pins are held; this does not block the site work.
- No real affiliate links exist (no Amazon Associates account set up); SHOP THE LOOK blocks were removed rather than invented. Re-adding them needs the owner's affiliate setup.
- No custom domain yet (theshoepairing.com verified available Dec 6, 2026, not purchased); the site origin is the pages.dev URL until the owner buys a domain.
- `production` stays false and pages stay `status: draft` until their Phase 8 acceptance; the owner-only signed approval tag is required for a full release pass.
- Framework-captured screenshots are skipped by owner decision D-013 (see E-021): no capture.json/PNGs exist for any page, and no design-exit.md may claim 'Visual review verdict: designed' until real framework captures are reviewed. Pipeline acceptance is stuck at 5/52 until captures are possible on some machine.
- All prep branches are merged into main (prep/articles, prep/articles-p4, prep/articles-p5, prep/utility-p45). Their worktrees (wt-articles, wt-articles-p4, wt-articles-p5, wt-utility-p45) remain on disk; removing them is optional cleanup.
- `node scripts/evidence.mjs validate` is a no-op (the script has no CLI main; it always exits 0). Use the real loader (`loadEvidence` via the pipeline) to check the registry.
- Phase 4 receipts flag owner decisions still open: "25+" wording is unsubstantiated for boots (exactly 25 items) and in minimalist's pin A; everyday ↔ minimalist share 267 six-word runs including two duplicated item passages (fixing needs a rewrite, which the owner forbade); fall's "75 degrees" has no unit. New Dec 9, 2026 (commit d4ddaa1): linkgraph boots-anchor 3x error and meta_lint title-equals-H1 warnings (7) + fall focus-word warning, all from the H1 shortening — recorded, not fixed. E-310 is stale: Hero.astro changed in the a736e6f engine change (manifest href → link wrap), so its recorded sha256 no longer matches; re-record pending a decision. Phase 7 recheck date 2027-02-01 is a proposal, not a commitment.
- Home page reuses the minimalist-chic hero image (no separate home hero exists); noted as a follow-up, not a blocker.

## Recovery

1. Read AGENTS.md completely.
2. `node scripts/pipeline.mjs SITE next` — the next task, its outputs, dependencies and blockers.
3. Read `transitions.jsonl`, `decisions.jsonl`, `tests.json` and `git log --oneline -20`.
4. Re-open the governing reference files for the current phase before acting.

## Last verified test run

See `tests.json` (written by `node scripts/test-all.mjs SITE`; every PASS points at its log in `test-logs/`).
