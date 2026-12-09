# Hero + Menu Diagnosis — The Shoe Pairing (home)

Date: 2026-12-09. Verified by reading code and content in worktree `prep/home-design` (base main `e7f8c49`). No build was run — builds are serialised through the coordinator — so this diagnosis covers the code path and the content state, not a rendered page; Phase 5 framework screenshots will confirm the render.

## (a) Hero duplication — root cause and fix verification

**Root cause.** Each of the 7 article files carried the hero image twice:
1. Frontmatter `heroImage: <slug>-hero`, which the engine renders as the page hero.
2. A `{{image:<slug>-hero}}` line as the first body line, which `applyImages` (`src/lib/images.mjs`, `imageTokens`) renders as a second figure in the body.

**How the engine renders the hero (read, not built).** The site's Design Profile (`projects/the-shoe-pairing/design/design-profile.json`, status complete) sets no `layout.page`, so `resolveDesign` (`src/lib/design.mjs`) falls back to the default `pageLayout: 'article'`; `pageLayoutFor` therefore returns `'article'` for the hub too, and `Sections.astro` runs with `bandsMode = false`. In that path the hero is rendered by `Hero.astro` alone: `if (page.heroImage && !Astro.props.picture)` it loads the registered image from the images manifest and renders one `<figure class="media">`. (The bands path in `Sections.astro` — `heroPictureId(page, design)` in `src/lib/bands.mjs`, "its own heroImage wins, then the profile's per-role or default pick" — is inactive for this site, and `Hero.astro` itself guards "a band-layout hero picture (picture prop) replaces the older media figure, never both".) So the hero comes from frontmatter `heroImage` exactly once — the duplicate came from the body token, not from the component.

**Fix verification (grep, Dec 9, 2026).** `{{image:` counts per article file, with hero-line counts:

| Article file | `{{image:` lines | `{{image:…-hero}}` lines |
|---|---|---|
| boots-outfit-ideas.md | 25 | 0 |
| elegant-heels.md | 25 | 0 |
| everyday-shoes.md | 25 | 0 |
| fall-outfits-and-shoe-trends.md | 27 | 0 |
| heels-for-every-occasion.md | 25 | 0 |
| minimalist-chic-shoes.md | 25 | 0 |
| street-style-shoes.md | 25 | 0 |

Expected after the fix: 25/25/25/27/25/25/25 with NO hero line — confirmed. The home page carries 0 `{{image:` lines and no H1 in the body, so it cannot duplicate its hero either. **Verdict: fixed in content; engine path renders the hero once from frontmatter.**

## (b) Header menu audit

**Rule (read in `src/lib/nav.mjs`).** `siteTree` builds pillars from pages with `role: 'pillar'`; this site has none, so `mapped` is false and `menuItems` takes the flat path: `pages.filter(p => p.data.navOrder < 90).sort(order)` — every page with `navOrder` under 90, sorted by `navOrder` then path. Utility pages (`role: 'utility'`) are filtered out of the live list before that. With 8 items, `needsMenu` (≥4 links) means the mobile Menu button is shown.

**Hub + 7 articles (frontmatter, Dec 9, 2026) — all 8 under 90, all with short labels:**

| Page | path | navOrder | navLabel |
|---|---|---|---|
| Home (hub) | / | 0 | Home |
| Boots | /blog/boots-outfit-ideas/ | 10 | Boots |
| Elegant Heels | /blog/elegant-heels/ | 20 | Elegant Heels |
| Everyday Shoes | /blog/everyday-shoes/ | 30 | Everyday Shoes |
| Fall Trends | /blog/fall-outfits-and-shoe-trends/ | 40 | Fall Trends |
| Heels for Every Occasion | /blog/heels-for-every-occasion/ | 50 | Heels for Every Occasion |
| Minimalist Chic | /blog/minimalist-chic-shoes/ | 60 | Minimalist Chic |
| Street Style | /blog/street-style-shoes/ | 70 | Street Style |

**Utility pages (footer-only by design):** About 91, Contact 92, Privacy Policy 93, Disclaimer 94 — all `role: utility`, all above 90, so the flat-menu rule excludes them from the header. **Verdict: menu correct — all 8 header links present under the rule, utilities excluded as designed.** Minor observation, not a blocker: "Heels for Every Occasion" (25 characters) is the longest header label; the other seven are 4–16 characters.

## (c) Remaining issues (follow-ups, not blockers)

1. **Home reuses the minimalist article's hero image.** `home.md` frontmatter sets `heroImage: minimalist-chic-shoes-hero` — the same registered image id the Minimalist Chic article uses as its hero. The render is correct (one hero per page), but the home page has no hero image of its own, so the same picture leads both the hub and one article. Follow-up: commission a dedicated home hero image and register it before release.
2. **All 7 hero images are status `draft` in `projects/the-shoe-pairing/images/manifest.json`.** They render — `Hero.astro` only rejects `retired` images — but draft images still need approval before release.
3. **Render not yet visually confirmed.** This diagnosis is code + content reading only; the header and hero still need the Phase 5 framework-captured screenshots (desktop + mobile) to confirm the render matches the code path.
