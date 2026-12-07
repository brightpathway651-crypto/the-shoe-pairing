# Web practices the engine follows

Source: [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance) (Apache-2.0), read on 2026-12-02: the SKILL file and the design guides in full (typography, color, visual-effects, CSS, responsive, content-first, form-factor, natural interactions, card, icons, shapes, browser UI theming, accessibility, CSS layout, navbar, accordion, breadcrumbs, dark mode, performance, image and preload priority, text wrapping, font fallbacks, page transitions). Long code examples and some fallback sections were skipped. The other tracked guides are watched for changes but were not read in full. The rules below are written in our own words. These guides cover how to build web UI well; they are not a brand design system.

**Keeping current:** `node scripts/web-guidance.mjs` lists tracked guides that changed upstream. Review them, update this file and the engine, then run it with `--accept`. It only reads the public file list. The upstream `npx` installer is not used (it downloads and runs a package and sends usage data); that needs the operator's yes first.

| Practice | In the engine | Guide |
|---|---|---|
| Headings wrap evenly; body text avoids one-word last lines | `text-wrap: balance` on headings, `pretty` on text | improve-text-layout-and-legibility |
| Fallback font keeps the same visual size while the web font loads | `font-size-adjust: from-font` | visually-stable-font-fallbacks |
| Page-to-page navigation fades, only without reduced-motion | `@view-transition` | cross-document-transitions |
| Content first: no load-time popups, compact sticky bar, reserved space for ads and media | header height token, ad slots, image sizes | content-first-noise-reduction |
| Text 4.5:1, controls 3:1, never colour alone | capture-screenshots axe and contrast gates | color |
| Long words and links never widen the page | `overflow-wrap: break-word` | typography |
| Browser-drawn UI carries the brand | `accent-color`, `::selection` | browser-ui-theming, brand-consistent-forms |
| Windows high contrast keeps borders | `forced-colors` outlines | color |
| Swipe rows snap; scrollbars are not thinned; 44px on touch | contents row | natural-interactions, form-factor-adaptation |

Open findings from the reading (not fixed yet):
- FAQ questions are headings inside `summary` in the accordion form; the accessibility and accordion guides say screen readers can lose the heading. The band layout's default questions grid (real H3s, answers visible) avoids it; the accordion still needs a button-in-heading fix.
- Lists styled without bullets need `role="list"` for Safari (done in the band layout and checked by design-check; the older layouts still lack it).
- The breadcrumb current page is plain text; the guide keeps it a link.
- The accordion chevron sits far from its label.

Known gaps: no dark theme; tints use `color-mix(in srgb)` because the contrast gate reads sRGB (the guide prefers oklab); no container queries or subgrid on cards.

Not yet adopted (review before use): scroll entry effects (can hide content from screenshot checks), container queries for cards, `contrast-color()`.
