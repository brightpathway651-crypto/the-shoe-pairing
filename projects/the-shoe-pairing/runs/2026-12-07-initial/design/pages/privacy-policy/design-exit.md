# Native Designer Exit — Astro Adaptation

STATUS: complete

- Source content unchanged by design layer: confirmed — the design layer only adds the section plan (a separate file); privacy-policy.md wording is unchanged.
- Route matches site tree: confirmed — "/privacy-policy/" in site-tree.json.
- Exactly one H1 and valid hierarchy: confirmed — the built HTML has exactly 1 <h1> (the hero line "What this site collects, what its host processes, and what it does not do."); H2s are "What this site collects", "What the host processes", "Links to other sites", "Affiliate links" and "Changes", plus footer headings "Guides" and "Legal", no skipped levels. [E-604]
- Design Profile values used: confirmed — colors/font/scale from design-profile.json (accent #2457f5, surface #ffffff, system-ui font, maxWidth 72rem). [E-207]
- Desktop screenshot: captured Dec 11, 2026 — framework capture (Chrome/158, file+intercept), desktop.png (204618 bytes), 1440px viewport, 1 H1, 0px overflow, 0 CLS.
- Mobile screenshot (390px): captured Dec 11, 2026 — framework capture (Chrome/158, file+intercept), mobile.png (116590 bytes), 390px viewport, 1 H1, 0px overflow, 0 CLS.
- Horizontal overflow: 0px on desktop and mobile (measured in capture.json, Dec 11, 2026).
- Alt text and image sizing: confirmed — the page has no images (0 <img> in the built HTML); there is no hero image to give alt text, and no image was invented. [E-604]
- New font requests: none — system-ui font, loadedByFramework false (design profile). [E-207]
- Schema/SEO fields owned by SEO layer, not designer: confirmed
- Known framework deviation: desktop header menu has 15 links (rule: keep 8 or fewer); the nav wraps to two rows and the brand wraps to two lines at 1440px. This is a header-menu decision pending on the operator (reduce nav to 8 or fewer, or record an explicit exception). It does not break the layout (no overflow, all links readable and functional).
- Below-fold scope: the screenshots are viewport-only (1440x900 / 390x844), so the lower sections (sections 3–5, including the second evidence callout "Affiliate links") and the footer were NOT visually verified — the verdict covers the above-fold render plus the anatomy/section-plan agreement, not a full-page visual review.
- Visual review verdict: designed — qualified: above-the-fold verified only; header-menu deviation disclosed above (pending operator decision); manual WCAG colour-contrast review still required (2 nodes incomplete). Desktop + mobile PNGs viewed Dec 11, 2026 (framework capture run): styled renders verified (header/nav, hero, H1); 1 H1, 0px overflow, 0 CLS per capture.json. Axe: 0 violations. The Dec 9 owner waiver D-013 (screenshots skipped) is superseded for this page by the real Dec 11 framework captures.
