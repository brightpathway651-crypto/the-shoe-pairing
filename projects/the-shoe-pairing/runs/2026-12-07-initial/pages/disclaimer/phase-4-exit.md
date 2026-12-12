---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/disclaimer/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-201]. The content file is src/content/pages/the-shoe-pairing/en/disclaimer.md (role: utility, status: draft, pubDate 2026-12-09), committed in main e7f8c49 as imported work and read, not retyped, for this audit, H1-fixed in 28d34b9 (body H1 line removed; the hero renders the single H1) [E-205].

## Counted words vs brief band
170 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, markdown link URLs removed with link text kept, heading markers stripped, whitespace-split token count; the body H1 line was removed in main 28d34b9 (the frontmatter hero renders the page's single H1), so no H1 line is counted [E-020]. The count was re-verified in this worktree on Dec 9, 2026 (170 words; file sha256 matches E-205) [E-601]. Utility pages have no Phase 2/3 brief band; the page's own brief is: complete, accurate, no placeholders. The page meets it: it disclaims professional advice, states the no-sales and no-affiliate-links position, describes the pictures accurately, and limits responsibility for the Pinterest link. No placeholders, no TODO markers, no unfinished sentences were found. All four H2 headings present in the file are covered by the section plan.

## Handoff fidelity
N/A — utility pages have no Phase 3 handoffs: the disclaimer is a standalone page with no owner page and no handoff-marked sections, so there is nothing to summarise and link.

## Similarity checks
Internal 6-word check across all 11 English content files [E-206]: the disclaimer shares 6 six-word sequences with about (the "pictures on this site are original illustrations" sentence and the "affiliate links are added later, they will be clearly" sentence) and 1 with privacy-policy ("if affiliate links are added later,"). All are the site's own repeated disclosure wording, kept identical across the utility pages by design so the disclosure stays consistent; none is copied external text. External check: a web search for the site's most distinctive sentences returned only topically similar pages and no verbatim reproduction [E-206]. No structural skeleton or same-claim rewording from an external source was found.

## Claims register
- "not professional fashion, medical or financial advice" — closed set of three advice types disclaimed; stated basis: editorial statement in the content file, no external authority is cited or needed [E-205].
- "The Shoe Pairing does not sell shoes and currently has no affiliate links" — confirmed by the operator record and the repo checks (no monetization.json, no affiliate domains in any content file) [E-200].
- "No product, brand or price on this site is a recommendation to buy" — stated basis: the site sells nothing and links to no shops, so nothing on it is a purchase recommendation [E-200].
- "If affiliate links are added later, they will be clearly disclosed next to the links, and the site will earn a commission if you buy through them — at no extra cost to you" — conditional future commitment; nothing is currently earned because no affiliate links exist [E-200].
- "The pictures on this site are original illustrations created for The Shoe Pairing. They show outfit ideas, not exact products for sale." — stated basis: the site's images are generated for the site (operator direction, Dec 7, 2026: all article/pin images made by Muse, no stock photos); no exact product is pictured [E-205].
- "This site links to Pinterest. The Shoe Pairing does not control Pinterest's content, availability or policies." — stated basis: the site's only outbound destination is the Pinterest profile; Pinterest is a third party outside the site's control [E-205].
- pubDate 2026-12-09 in frontmatter — matches the Dec 9, 2026 writing date [E-205].
- No other numbers, dates, thresholds or closed-set claims appear on the page.

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` re-run in the main checkout on Dec 9, 2026 (commit 28d34b9, after the H1 fix) passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-020]; the earlier run at ac09f46 [E-012] had the same result before the fix. The lint was re-run in this worktree on Dec 9, 2026 with the same result: 0 error(s), 0 warning(s) [E-600]. No lint findings for this page. The earlier prep-worktree attempt failed before any content check (missing node_modules in the worktree) and contains no content finding [E-208]; that attempt is superseded by the main run.

## Re-review (Dec 11, 2026)

Re-checked Dec 11, 2026 against the current content file: 170 body words re-measured by the receipt's method (markdown link URLs removed, heading markers stripped) — identical to the Dec 9 figure, so no count changed. Similarity checks were NOT refreshed: the fresh Dec 11 sk-check run reports overlap for the 14 guides and the home page only and has no utility-page rows, so the Dec 9 figures quoted here (11-file set [E-206]) stand as Dec 9 observations, not Dec 11 findings. Content lint: the whole-site lint was re-run Dec 11, 2026 with 0 errors, 0 warnings; no lint finding touches this page in either run. No other correction was needed.

## Re-review (Dec 12, 2026)

Re-checked the current disclaimer.md after the Dec 12 overlap rewrite, which did not rewrite this utility page: the body still measures 170 words by this receipt's method, while [E-852] records bodyWords 174 by raw whitespace split after frontmatter — the difference is exactly the four "##" heading markers [E-852]. The four H2s ("General guidance, not professional advice", "No products sold, no affiliate links yet", "Pictures", "External links") match the section plan and the h2 count of 4 in [E-852], and the hero line recorded there ("General style guidance, no products sold, and no affiliate links yet.") is unchanged [E-852]. The only correction is the Dec 11 note's "15 articles", corrected to the 14 guides plus home. Claims re-verified against the current content set: the only external URL anywhere in the 19 content files is the Pinterest profile, so "This site links to Pinterest" and the no-control sentence still hold; no affiliate or shop link exists, so the conditional commission sentence remains a future commitment, not a current claim; the pictures sentence still matches the operator direction that images are made for the site. The 6 shared sequences with about and 1 with privacy-policy are unchanged because the utility pages were not rewritten. Whole-site content lint on Dec 12 is 0 errors with 7 warnings; no error touches this page.

Re-review (Dec 12, 2026 seasonal batch): re-checked for disclaimer/4 after adding 3 seasonal articles (17 guides, nav 8 links); build, design-check and sk-check re-run — overlap pairs/repeats 0, linkgraph 0, meta_lint 0, with only the two disclosed site-wide findings (preserved H1 skeleton warning; names_lint 2027 on Predicts titles). Evidence re-recorded where artifacts changed.
