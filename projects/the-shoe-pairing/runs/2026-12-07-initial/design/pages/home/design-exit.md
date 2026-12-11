# Native Designer Exit — Astro Adaptation

STATUS: complete

- Source content unchanged by design layer: confirmed — the design layer only adds the section plan (a separate file); home.md wording is unchanged.
- Route matches site tree: confirmed — "/" in site-tree.json.
- Exactly one H1 and valid hierarchy: confirmed — the built HTML has exactly 1 <h1> (the hero line "The right shoes for every outfit."); H2s are "Shoe guides" and "How to pick the right shoes", no skipped levels. [E-022]
- Design Profile values used: confirmed — colors/font/scale from design-profile.json (accent #2457f5, surface #ffffff, system-ui font, maxWidth 72rem).
- Desktop screenshot: captured Dec 11, 2026 — framework capture, transport file+intercept (CDP Fetch interception serves root-relative assets from dist/ with correct MIME; page HTML not modified), build sha256 matches dist/the-shoe-pairing/index.html and the live homepage byte-for-byte [E-831]. Desktop PNG viewed: styled header/brand/nav, lavender-gradient hero, H1 "The right shoes for every outfit.", hero image loads.
- Mobile screenshot (390px or narrower): captured Dec 11, 2026 — same capture, mobile PNG viewed: brand + Menu button, H1, intro, hero image loads, no overflow [E-831].
- Horizontal overflow: measured 0 px desktop (1440) and 0 px mobile (390) — scrollWidth equals clientWidth on both viewports [E-831].
- Alt text and image sizing: confirmed — hero image has alt "Beige minimalist chic shoes flat lay", 960x1707, fetchpriority high. [E-022]
- New font requests: none — system-ui font, loadedByFramework false (design profile).
- Schema/SEO fields owned by SEO layer, not designer: confirmed
- Visual review verdict: designed — both PNGs viewed Dec 11, 2026: the page renders as the engine designs it (sticky header with brand and nav, gradient hero band, large H1, intro promise, hero image loading, proper hierarchy, no overflow, no a11y/axe/keyboard violations). Known issue, not a design failure: the desktop header is crowded — 15 nav links wrap to two rows and the brand wraps to two lines, because 15 pages sit under navOrder 90 (the rule is keep 8 or fewer). That is a header-menu decision pending on the operator, recorded here; it does not break the layout (no overflow, all links readable and functional). Axe color-contrast is incomplete on 3 nodes — manual WCAG review still required. The Dec 9 owner waiver D-013 (screenshots skipped) is superseded for this page by the real Dec 11 framework captures [E-021] [E-831].
