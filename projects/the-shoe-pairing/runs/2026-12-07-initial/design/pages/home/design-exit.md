# Native Designer Exit — Astro Adaptation

STATUS: complete

- Source content unchanged by design layer: confirmed — the design layer only adds the section plan (a separate file); home.md wording is unchanged.
- Route matches site tree: confirmed — "/" in site-tree.json.
- Exactly one H1 and valid hierarchy: confirmed — the built HTML has exactly 1 <h1> (the hero line "The right shoes for every outfit."); H2s are "Shoe guides" and "How to pick the right shoes", no skipped levels. [E-022]
- Design Profile values used: confirmed — colors/font/scale from design-profile.json (accent #2457f5, surface #ffffff, system-ui font, maxWidth 72rem).
- Desktop screenshot: captured Dec 11, 2026 — framework capture, transport file+intercept (CDP Fetch interception serves root-relative assets from dist/ with correct MIME; page HTML not modified), build sha256 022c894e41f3648e96f8e0bd2d45d46507f2097d5fb670f4a40fe0aecddbdbf3 matches dist/the-shoe-pairing/index.html [E-831]; the live homepage still serves the pre-nav-fix build, so no live byte-for-byte match is claimed — live re-verification follows the next deploy. Desktop PNG viewed: styled header/brand/nav, lavender-gradient hero, H1 "The right shoes for every outfit.", hero image loads.
- Mobile screenshot (390px or narrower): captured Dec 11, 2026 — same capture, mobile PNG viewed: brand + Menu button, H1, intro, hero image loads, no overflow [E-831].
- Horizontal overflow: measured 0 px desktop (1440) and 0 px mobile (390) — scrollWidth equals clientWidth on both viewports [E-831].
- Alt text and image sizing: confirmed — hero image has alt "Beige minimalist chic shoes flat lay", 960x1707, fetchpriority high. [E-022]
- New font requests: none — system-ui font, loadedByFramework false (design profile).
- Schema/SEO fields owned by SEO layer, not designer: confirmed
- Visual review verdict: designed — both PNGs viewed Dec 11, 2026: the page renders as the engine designs it (sticky header with brand and nav, gradient hero band, large H1, intro promise, hero image loading, proper hierarchy, no overflow, no a11y/axe/keyboard violations). Known issue resolved: the desktop header now shows 8 nav links (Home + 7 original guides) on one row with no wrapping, verified in the Dec 11, 2026 re-capture [E-842]; the 15-link crowding recorded here was fixed by commit 601ab74, and the operator decision it awaited is closed. Axe color-contrast is incomplete on 3 nodes — manual WCAG review still required. The Dec 9 owner waiver D-013 (screenshots skipped) is superseded for this page by the real Dec 11 framework captures [E-021] [E-831].

Re-review (Dec 11, 2026): the header-menu crowding recorded above is resolved — the Dec 11 nav fix (commit 601ab74) cut the desktop header to 8 links (Home + 7 original guides), and the Dec 11 re-capture [E-842] shows the nav on one row with no wrapping and no overflow (0px, CLS 0). The desktop screenshot is the re-captured file (build sha256 022c894e41f3648e96f8e0bd2d45d46507f2097d5fb670f4a40fe0aecddbdbf3); LCP 816 ms desktop / 408 ms mobile [E-831]. The "Visual review verdict: designed" line above is unchanged; its reference to the header-menu crowding is superseded by this paragraph. Manual WCAG colour-contrast review is still outstanding (3 nodes incomplete). The Dec 9 owner waiver D-013 remains superseded by the real Dec 11 framework captures.
