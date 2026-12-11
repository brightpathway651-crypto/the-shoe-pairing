# Native Designer Exit — Astro Adaptation

STATUS: complete

- Source content unchanged by design layer: confirmed — the design layer only adds the section plan (a separate file); contact.md wording is unchanged.
- Route matches site tree: confirmed — "/contact/" in site-tree.json.
- Exactly one H1 and valid hierarchy: confirmed — the built HTML has exactly 1 <h1> (the hero line "Questions, shoe dilemmas and guide ideas — here is how to reach The Shoe Pairing."); H2s are "Pinterest", "Email" and "What to send", plus footer headings "Guides" and "Legal", no skipped levels. [E-603]
- Design Profile values used: confirmed — colors/font/scale from design-profile.json (accent #2457f5, surface #ffffff, system-ui font, maxWidth 72rem). [E-207]
- Desktop screenshot: captured Dec 11, 2026 — framework capture (Chrome/158, file+intercept), desktop.png (177132 bytes), 1440px viewport, 1 H1, 0px overflow, 0 CLS.
- Mobile screenshot (390px): captured Dec 11, 2026 — framework capture (Chrome/158, file+intercept), mobile.png (116345 bytes), 390px viewport, 1 H1, 0px overflow, 0 CLS.
- Horizontal overflow: 0px on desktop and mobile (measured in capture.json, Dec 11, 2026).
- Alt text and image sizing: confirmed — the page has no images (0 <img> in the built HTML); there is no hero image to give alt text, and no image was invented. [E-603]
- New font requests: none — system-ui font, loadedByFramework false (design profile). [E-207]
- Schema/SEO fields owned by SEO layer, not designer: confirmed
- Known framework deviation: none outstanding — the desktop header menu now has 8 links (Home + 7 original guides; rule: keep 8 or fewer), on one row with no wrapping, verified in the Dec 11, 2026 re-capture [E-842]. The 15-link menu recorded here was fixed by commit 601ab74; the operator decision it awaited is closed.
- Below-fold scope: the screenshots are viewport-only (1440x900 / 390x844), so the lower section ("What to send") and the footer were NOT visually verified — the verdict covers the above-fold render plus the anatomy/section-plan agreement, not a full-page visual review.
- Visual review verdict: designed — qualified: above-the-fold verified only; header-menu deviation disclosed above (pending operator decision); manual WCAG colour-contrast review still required (2 nodes incomplete). Desktop + mobile PNGs viewed Dec 11, 2026 (framework capture run): styled renders verified (header/nav, hero, H1); 1 H1, 0px overflow, 0 CLS per capture.json. Axe: 0 violations. The Dec 9 owner waiver D-013 (screenshots skipped) is superseded for this page by the real Dec 11 framework captures.

Re-review (Dec 11, 2026): the header-menu deviation recorded above is resolved — the Dec 11 nav fix (commit 601ab74) cut the desktop header to 8 links (Home + 7 original guides), and the Dec 11 re-capture [E-842] shows the nav on one row with no wrapping and no overflow (0px, CLS 0). Screenshots re-captured Dec 11, 2026 2026-12-11T17:35:52Z after the nav fix, transport file+intercept, Chrome 158.0.8127.123, build sha256 9c397c60a82c: desktop.png 1440x900, 177132 bytes, sha256 66556e85efa6 (the 183783 bytes stated above was the pre-fix capture), 0 px overflow, CLS 0, LCP 1020 ms (h1); mobile.png 390x844, 116345 bytes, sha256 e31a75262e82, 0 px overflow, CLS 0, LCP 288 ms (h1); 1 H1 on both viewports; axe 4.14.0, 0 violations, 2 incomplete color-contrast nodes (manual WCAG review still required); keyboard 31 stops, 0 violations. The "Visual review verdict: designed" line above is unchanged, including its above-the-fold-only qualification; its reference to the header-menu deviation is superseded by this paragraph. Manual WCAG colour-contrast review is still outstanding (2 nodes incomplete). The Dec 9 owner waiver D-013 remains superseded by the real Dec 11 framework captures.
