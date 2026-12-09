# Native Designer Exit — Astro Adaptation

STATUS: complete

- Source content unchanged by design layer: confirmed — the design layer only adds the section plan (a separate file); privacy-policy.md wording is unchanged.
- Route matches site tree: confirmed — "/privacy-policy/" in site-tree.json.
- Exactly one H1 and valid hierarchy: confirmed — the built HTML has exactly 1 <h1> (the hero line "What this site collects, what its host processes, and what it does not do."); H2s are "What this site collects", "What the host processes", "Links to other sites", "Affiliate links" and "Changes", plus footer headings "Guides" and "Legal", no skipped levels. [E-604]
- Design Profile values used: confirmed — colors/font/scale from design-profile.json (accent #2457f5, surface #ffffff, system-ui font, maxWidth 72rem). [E-207]
- Desktop screenshot: not captured — framework capture is blocked on this VM (owner decision D-013, E-021); no screenshot exists.
- Mobile screenshot (390px or narrower): not captured — same reason (D-013, E-021); no mobile screenshot exists.
- Horizontal overflow: not measured — no browser render is available on this VM (D-013).
- Alt text and image sizing: confirmed — the page has no images (0 <img> in the built HTML); there is no hero image to give alt text, and no image was invented. [E-604]
- New font requests: none — system-ui font, loadedByFramework false (design profile). [E-207]
- Schema/SEO fields owned by SEO layer, not designer: confirmed
- Visual review verdict: not reviewed — framework screenshots are unavailable (D-013, E-021); visual review is deferred until real framework captures exist.
