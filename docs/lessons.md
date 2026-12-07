# Lessons from real builds

Read this before building a new site. Each row is a problem that happened, what the engine now does about it, and what is still the builder's job. Add a row when a new problem is found; fix it in the engine when it can be fixed there, with a test.

## Fixed in the engine

| Problem seen | What the engine does now |
|---|---|
| Pages outside the header menu could not be found | The footer lists every page (guides capped at 40, all utility pages) |
| Breadcrumb and menu showed long titles with the site suffix | Every imported page gets a short `navLabel`; labels fall back to the title without the suffix |
| Header menu broke into two lines on tablets and small laptops | Menu button below 64rem; tighter links on narrow desktops |
| A long site name pushed the phone Menu button to a second line | The name and mark shrink on small phones |
| A site imported before short labels showed full titles in the footer and breadcrumb | Re-import it, or add `navLabel` to each page; check the footer after any redesign |
| A one-page site showed a lone "Home" link on a second line on phones | No menu is drawn when it would hold only the home link |
| A tool hero without a picture left half the screen empty and put the trust chips above the tool | One centred column; chips follow the tool |
| A tool with its own card was framed again by the hero | `tool.json` `"surface":"own"` (set by `import-tool.mjs`) removes the second frame |
| An imported tool failed the design gate on px font sizes | `import-tool.mjs` converts them to rem |
| Long formulas were cut off on phones | Code lines wrap on small screens |
| A wide logo mark was squeezed into a square | The header keeps the mark's shape |
| A tool's "result" bar no longer stuck to the bottom of the phone screen | The hero clips instead of hiding overflow (hidden overflow breaks `position:sticky`) |
| The back-to-top button covered the tool's result bar | It stays away while the tool is on screen |
| One brand colour did everything | `color.secondary` in the Design Profile marks progress and results |
| A site with many tools needed each one imported and fitted by hand | `import-content.mjs --tools auto` imports each draft's own tool; `scripts/tool-kit.mjs` gives kit tools the site colours and two desktop cards |
| Tool claims in the trust chips appeared on pages without a tool | Chips show only where there is a tool |
| Menus were picked by order, not by the topical map | Header and footer follow each page's role and parent from `map.json`: pillars on top, spokes under them, long lists grouped (`src/lib/nav.mjs`; labels `toolsLabel`, `moreLabel`) |
| Schema kept inside a phase note (`exit.md`) never reached the site | `page-schema.mjs` reads the block there when there is no `.jsonld` file |
| Pages without a picture had no sharing image | `organization.shareImage` in site.config is the default `og:image` |
| A map menu with many pages was hard to read on phones | Phone menu is one column: each pillar a row with an open button; its pages show on tap |
| Footer columns by cluster wrapped unevenly | The brand takes its own row; columns align below |
| Menu names made from addresses read badly | `map.json` `menu_label` names a page; the importer uses it |
| Footer links to unwritten legal pages broke | `import-content.mjs --stubs` makes marked placeholders |
| Brand colours, favicon and sharing picture were made by hand | `import-brand.mjs` suggests colours from the logo and makes the missing files |
| Tool screenshots and picture placement needed one-off scripts | `make-pictures.mjs` captures tool results; `pictures.json` `"page"` places them (`import-pictures.mjs`) |
| The tool's title (h3) came straight after the h1 | `import-tool.mjs` makes the tool's first heading an h2; content headings and wording stay where the draft puts them, so the tool sits high on the page |
| Two or three pictures were rotated onto every page (a `pictures.sections` pool) | Give each page and section its own picture: `illustrate.mjs` with `design/illustrations.json`; the output check warns when one picture is on more than 3 pages. Do not use a pool for content pictures |
| Drawings stood where a real screen could be shown | `make-shots.mjs` follows `design/shots.json` on the running site (type, press, wait, capture in a phone frame; other people's pictures masked). Use real shots wherever the thing can be done; drawings only elsewhere |
| The card after the hero was a plain two-column block with a stray empty rule | Text, one tinted box per list, short facts as pills; stray rules are dropped |
| Pages scrolled very far on phones | Tighter bands, cards and pictures on phones; FAQ as accordion (`sections.faq`, now the template default; the answers stay in the page) |
| Swapping a drawing for a real screenshot needed a script | Placing a real picture removes the drawing in that section |
| PNG/JPG content images passed | Content images must be WebP (`import-pictures.mjs`) |
| The skills project's schema never reached the site | `import-content.mjs` brings each page's own `p5-schema` (`scripts/page-schema.mjs`); open values and FAQ/HowTo text not on the page are left out |
| Pages went over the CSS budget | The build keeps only the composition CSS each page uses and minifies site CSS (`scripts/prune-css.mjs`) |
| A fact whose value is a sentence (license, scan result, date) stayed English on translated pages | `values: {es: "…"}` on the fact in facts.json |
| The share image alt was one language | `organization.shareImage.alt` may be a map per language |
| A partly translated language had to lose its links or link to English | With `i18n.scope` `priority` or `single-hub`, write the real target (`/es/install/`); it shows as text until that page exists. A mistyped route still fails |
| A translated homepage had no way to the legal pages | The footer links the default-language legal pages, marked with `lang`; name the column in `footerLegalLabel` |
| Phone header of a one-page language was four rows tall (no Menu button) | Each language counts as a header link |
| A section plan heading with typed quotes did not match the curly quotes on the page | Quote style is ignored when matching |
| "#..." links to the tool broke when the tool markup changed | `anchor` in `tool.json`; the importer records it from the drafts |

## Adding a language

Per locale: labels in `site.i18n.locales` (`home`, `skip`, `navLabel`, `languageLabel`, `menuLabel`, `tocLabel`, `topLabel`, footer labels), `scope`, a content file with `sourceHashVersion: 2`, a site-tree row, `runs/RUN/design/pages/<code>--<key>/section-plan.json` with the translated headings, fact `label`/`values`, image `alt`, share-image `alt`, protected names in `projects/<site>/i18n/glossary.md`. A hero button must point at a page that exists in that language (or `#anchor`). Keep `{#id}` anchors unchanged.

Still open: automatic icons are picked from English words, so translated headings get neutral icons (set `icons` in the section plan if it matters); a source page with passages in a third language (here Tagalog) needs an owner decision.

## Built into every site

Back-to-top button (`topLabel` per non-English locale), `ads.txt` (seller lines from `sites/<site>/monetization.json` → `ads.adsTxt`; a comment-only file without ads), `sitemap.xml` and `robots.txt`. The sitemap stays empty and pages stay noindex until the site is `production: true` and pages are approved.

## Check on every project

Run `node scripts/perf-check.mjs <site>` for speed and weight on a slowed phone (LCP, CLS, blocking, bytes, scroll length). Run `node scripts/site-check.mjs <site> --draft`: one command for build, built-output rules, design gate and every page in a browser, with contact sheets in `dist/.check/<site>/`. Do not write a one-off audit script; add a missing rule to these checks.

1. A successful build is not a pass. After building run `validate-dist.mjs <site>` and `design-check.mjs <site>` (or `check-all`). Run them again after wiring a real tool.
2. Click through the footer and the header at phone, tablet and desktop widths.
3. Read the importer's `SCHEMA` and `TOOL ANCHOR` lines; supply open values (logo address, publish and modified dates).
4. Utility pages (about, contact, privacy, terms and so on) need real content before release.

## Colour roles

Take the colours from the logo and give each one a job, so a visitor can learn them:

- primary (`color.accent`): actions, links, accent words;
- secondary (`color.secondary`): progress, results, step numbers, section icons;
- ink (`color.heading`, `bands.ink`): headings, table headers, formula blocks, the footer (`footer.style: "ink"`);
- body text, page background, card surface, hairlines and soft tints of the two brand colours.

## Two-card tools on desktop

Mark the tool root `data-split`, wrap the inputs in `<div data-pane="in">` and the outputs in `<div data-pane="out">`. Phones and tablets are unchanged; from 64rem the two panes become two cards. A sticky result bar stays a direct child of the root, outside both panes.

## Translated pages: icons

Icons are picked from words in the default language. A translated page therefore uses its source page's headings and item titles (same `translationKey`, same section count). Keep a translation's sections and lists in the source order; keep quotes from a third language as they are unless the owner says otherwise.

## Pictures: the order of choice

1. A real screenshot of what the page describes (`make-shots.mjs`, recipe in `design/shots.json`).
2. A drawing of the idea, one per place (`illustrate.mjs`, `design/illustrations.json`).
3. Nothing. Never the same picture on many pages, never a rotating pool.

On phones, a tool-page screenshot should fit one screen: end the capture after the first row of a long list.

## Embedding a real app tool

The engine renders a module tool's markup; a multi-file app (its own scripts, styles and server) needs this care:

- Put its files under `public/<site>/`; the tool module only mounts it.
- Scope its design tokens to its own root element. Its page-wide `body`, heading and dark-theme rules must not reach the site.
- Inside the hero card, remove the tool's own outer frame and any text that repeats the page (empty-state and trust lines).
- Show the recommended result first; put other choices behind a disclosure whose label names them (never a vague "files").
- If it calls an API, the server must answer on the same origin. A static preview does not prove the tool works: test with a real input.
- Check its offline/service-worker files and favicon are served, or accept and record the 404s.
- Add a stylesheet only when needed; it counts toward the page's CSS budget.

## Working notes

- The regression suite takes about 10 minutes. Run it in the background.
- On Windows, write edit scripts to a file; shell heredocs have damaged backslashes.
