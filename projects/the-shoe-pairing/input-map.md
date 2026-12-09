# Input Map

STATUS: complete

- Site tree: `projects/the-shoe-pairing/site-tree.json` — 12 pages: 1 hub (home `/`), 7 landing guides under `/blog/`, 4 utility pages (`/about/`, `/contact/`, `/privacy-policy/`, `/disclaimer/`). All content files exist and pass `node scripts/validate-source.mjs the-shoe-pairing --draft`.
- Design profile: `projects/the-shoe-pairing/design/design-profile.json` — status complete; colours, radius and max-width from `sites/the-shoe-pairing/site.config.json` design tokens; system-ui font (no webfont loaded by the framework).
- Learned log: `design/learned-log.md`
- Content files: 12 files under `src/content/pages/the-shoe-pairing/en/` — 8 pre-existing drafts (home + 7 guides, written Dec 7, 2026, imported per `runs/2026-12-07-initial/imported.json` with operator-input evidence E-001) and 4 utility pages written Dec 9, 2026 (also declared in imported.json). All 7 guides had their hero image removed from the body (hero comes from frontmatter only), their SHOP THE LOOK placeholder blocks removed (no real affiliate links exist yet), and navOrder/navLabel set for the header menu.
- Unclassified inputs: none. Pinterest pin images under `workspace/projects/the-shoe-pairing/pins/` are publishing assets, not site content; they are not part of this site.
- Signature-based classification confirmed: yes
