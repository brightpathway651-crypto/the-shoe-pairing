# Architecture decisions

STATUS: current

## One engine, isolated sites

Site configuration is data, not conditionals scattered through components. Each build receives one `SITE_KEY`, loads one site config and filters one site's content collection. Build output is isolated at `dist/<site-key>/`.

## Evidence is outside content

Research files never become page copy automatically. Phase 2 research feeds a Phase 3 brief; Phase 4 content is a separately reviewed artifact. The design layer must preserve approved wording and records its own anatomy and visual-review evidence.

## Provider independence

Static web hosting and large-file delivery are separate concerns. Site configuration records both. A future APK or asset record belongs in site data and must remain disabled until provenance, immutable filename, checksum, scan, headers and rollback evidence pass. Switching Hostinger, private storage or R2 must not require rewriting page components.

## Dependency-aware page pipeline

Phase 8 is a final publishability audit, not a design checkpoint. Pages are built one by one through Phases 2–5, but a locale's Phase 8 gates run only after that locale's complete internal-link graph exists. This prevents a page from receiving a false link-graph PASS while its targets are still placeholders. Default-language pages and previews finish before translated locales begin.

## Draft versus strict validation

Draft validation is site-scoped and may acknowledge planned routes/translations that do not yet exist. Strict validation requires every site-tree route, translation, internal link and source hash. An unfinished site cannot block a different site's scoped build.

## Rollback

Every release approval is tied to an exact commit. Static output is immutable per build. Rollback means redeploying the prior approved output/commit; it does not mutate content during an incident.

`package:deploy` adds a per-file checksum manifest and provider configuration without deploying. Hostinger, Vercel and Cloudflare retain their own deployment history; the framework records the exact package/commit the owner approved.

## Provider-neutral downloads and large assets

Downloadable files are records in `projects/<site>/assets/manifest.json`, not hardcoded URLs. Every record carries a provider-relative immutable key, MIME type, byte size, SHA-256, status and public provenance URL. Provider base URLs live in site configuration, so Hostinger, private storage or Cloudflare R2 can change without rewriting page content.

## Protected boundaries

There is no WordPress dependency, no production deploy script and no automatic publication. Existing WordPress sites and other production domains remain outside this workspace.
