# Design system: band layout and section library (2026-12-02)

> **Chips under the tool:** `hero.chips` in the Design Profile (up to 4, or a page's `heroBadges`) show with icons below the tool. Each chip must be a claim the page content supports.

The engine designs every page from the site's normal inputs: imported Markdown (no section plan needed), the site's
Design Profile, its picture manifest and its brand files. Nothing is styled per page and nothing site-specific lives in
the engine (`src/lib/compose.mjs`, `src/lib/bands.mjs`, `src/components/*`). A site opts in with
`layout.page: "bands"` in `projects/<site>/design/design-profile.json`; sites without it keep the article/landing
layouts unchanged.

## Process for a new site's design (in this order)

1. **Brand story** and **audience** (who, on which device, what they came to do).
2. **Constraints**: brand rules (colours not allowed, logo rules), content rules (word for word, no invented copy),
   performance (static, no third-party fonts), accessibility (4.5:1, 44 px targets, one H1).
3. **Reference study**: `node scripts/design-study.mjs <list.json> <out>` on the operator's reference sites and on our
   own attempts; look at every sheet. Inspiration only, no values copied.
4. **Three concepts**, then the operator picks one.
5. **Brand kit** with a website section (type, shape, bands, pictures, section set).
6. **Mockup approval** of one page (usually the home page) by the operator.
7. **Build**: write the Design Profile from the brand kit, import brand files and pictures, import content, build,
   then review the framework screenshots of every page (desktop and 390 px) against the mockup.

## Commands (new site from a skills project folder)

```
node scripts/new-site.mjs <site> "<Name>" --profile <design-profile.json>
node scripts/import-brand.mjs <site> --from <brand folder> [--theme #hex]
node scripts/import-pictures.mjs <site> --from <picture folder with pictures.json>
node scripts/import-content.mjs <site> --from <skills project folder> [--tool <name>] [--allow-open-inputs]
node scripts/run-astro.mjs build <site> --draft
node scripts/design-check.mjs <site>
node scripts/capture-screenshots.mjs <site>
```
A worked example of every input is `workflow/fixtures/design-site/` (fictional site; the regression suite builds it).
Start a profile from `workflow/templates/design-profile-bands.json`.

## Section library (`src/lib/compose.mjs`)

| Composition | Chosen automatically when the section has | Look |
|---|---|---|
| `steps` | one ordered list of 3 to 6 items | step row with large numbers and a line (`sections.steps: row`) or numbered cards (`cards`) |
| `figures` | one table whose last column is mostly numbers | raised table, figures set large |
| `cases` | one table of words (problem / what happens) | raised table; on phones each row is a card labelled by the header cells |
| `cards` | one list of 3 to 9 short or bold-led items | feature cards with icon tiles (`sections.cards: top` or `side`) |
| `groups` | 2 to 6 short H3 groups | one card per H3 with an icon from its words (device shapes for iPhone/Android/computer) |
| `split` | standard prose | brand (or ink, `sections.split`) side panel with the heading, text on white |
| `media` | a figure in the section, or prose when the site has section pictures | picture and text, sides alternating |
| `reading` | long prose (over 260 words, or 4+ paragraphs over 180) | heading beside a narrow column |
| `statement` | up to 80 words of paragraphs | centred on the ink band (one per page) |
| `faq` | question H3s or an FAQ heading | visible questions grid with real H3s (`sections.faq: grid`), or accordions |

Page frame: the hero (`hero.variant: split`: headline, lead and tool beside the product picture; `hero.lead: intro`
moves the draft's first paragraph into it), the intro panel (the rest of the intro: paragraphs one side, "Label:" + list
the other), the closing block (the page's own last line when it is short and links to an anchor or the home page),
the header (wide logo, `header.style`, a Menu button for four or more links that works without JavaScript) and the
footer (`footer.style: ink | brand`, light logo).

Rules the engine keeps: a section plan wins (except plain `prose`, which lets the content decide, and a repeat of the
neighbour); never two neighbouring sections with the same composition or band; at most one ink band; a picture at least
every `pictures.every` sections when the site has section pictures; accent words only from words already in the heading
(`sections.accent: auto` or the plan's `accent`); icons are decorative and chosen from the heading or item words;
sections are named by their own H2 (`aria-labelledby`); restyled lists keep `role="list"`; tables keep header cells;
internal notes (`[VERIFY …]`, open `{{INPUT}}`, a label left empty) are never shown. `node scripts/design-check.mjs`
fails a build that breaks any of these.

## Design Profile keys (all per site; see `src/lib/bands.mjs`)

`bands` (white, tint, page, ink, brand, onBrand, onInk, brandSoft), `shape` (card, panel, input px; button pill,
rounded or square), `shadow` (rest, raised), `scale.h3` / `scale.lead` (besides h1/h2/p), `type` (tracking,
strongWeight, h3Weight), `font.headingWeight` (700 when the font has it: `node scripts/brand-font.mjs`), `spacing.section`
([mobile, desktop] px), `header` (style, logoHeight), `footer.style`, `sections` (variants above, plus mediaStart,
marks, closing, align), `pictures` (slots, hero, sections, every), `hero` (variant, lead).

## Pictures

`import-pictures.mjs` converts each listed picture to WebP at the listed widths, registers it with width, height, bytes,
SHA-256, alt text (from `pictures.json`, never invented), its slot and its width variants, and names the hero picture and
the section pool in the profile. Pages render pictures at the slot's fixed display size with `srcset`/`sizes`, real
width/height, `fetchpriority="high"` for the hero only and `loading="lazy"` for every other picture. Product pictures
live in `public/<site>/images/`, never in the engine.

## Known limits

- The visible questions grid shows every answer; sites that prefer accordions set `sections.faq: accordion` (headings
  inside `summary` stay a known accessibility gap there).
- `media` sections draw on the site's picture pool (no picture twice on one page, the hero picture excluded); with a
  small pool, neighbouring pages show the same pictures in a different order. Pictures placed in the content itself
  (`{{image:id}}`) always stay in their own section.
- Tap targets are measured at the 24 px WCAG floor by `capture-screenshots`; 44 px comes from the component CSS
  (menu, buttons, navigation and footer links), not from a measurement.
- No dark theme yet.
