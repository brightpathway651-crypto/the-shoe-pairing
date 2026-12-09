---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/blog/street-style-shoes/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-017] [E-409]. The content file is src/content/pages/the-shoe-pairing/en/street-style-shoes.md (role: landing, status: draft), read, not retyped, for this audit [E-406]. No voice file from the download/tool/local-services set applies to this site; the editorial track is the applicable voice, as for the home page.

## Counted words vs brief band
2,576 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, whitespace-split token count — the same method Phase 3 used, so the count reproduces the Phase 3 figure exactly [E-406]. Cross-check with the "##" heading markers stripped (the home Phase 4 method): 2,543 words; the 33-word difference is the heading markers, not a content difference. The Phase 3 brief sets no word-count band — no competitor word count was measured in this run, so no word-count band is claimed rather than estimated [E-406]. The section-count band is 7–32 numbered ideas, and this guide has 25, inside the band. Reconciliation with the Phase 3 per-section figures: intro 65 + numbered items 1,909 + FAQ, takeaway and Pinterest Pack 574 + 28 "##" marker tokens = 2,576. All 28 brief H2s are present exactly as briefed: the 25 numbered street-style items, "Frequently Asked Questions", "The Takeaway" and "Pinterest Pack". No placeholders, no TODO markers, no unfinished sentences were found. No capsule H2 exists in this file; no capsule gap was briefed for this page beyond the shared known gap.

## Handoff fidelity
No handoff-marked section to another site page is specified in the brief, and the article is self-contained [E-416]. The closing paragraph after item 25 is one short clause plus a link to each of three guides — the boots guide, the elegant-heels guide and the fall guide — summary + link, not a restatement of any owner page. Note: the closing sentence "For seasonal pairings, see Fall Outfits & Shoe Trends." is identical to the one in elegant-heels (see Similarity checks); the link itself is summary + link as briefed. The Pinterest Pack hands off to Pinterest (3 pins per article), not to a site page. No guide content is repeated here beyond the linked titles.

## Similarity checks
Internal 6-word check across all 12 English content files, from the Dec 9, 2026 sk-check run in this worktree [E-408]: this page shares 6-word runs with home (13), boots-outfit-ideas (9), elegant-heels (26), everyday-shoes (28), fall-outfits-and-shoe-trends (2), heels-for-every-occasion (16) and minimalist-chic-shoes (17), and repeats 18 six-word runs inside the page itself (mostly the title/description/hero wording and repeated item phrasing). The longest shared blocks are 8–10 words of common styling advice ("a cushioned insole and a sole", "the mistake to avoid is a sneaker that is too"); the rest are guide titles and descriptions, Pinterest Pack labels ("Mid-article, after ~item 8 of 25", "Near the end of the article") and the shared closing cross-link sentences. One skeleton warning touches this page: the "X to X" pin-title template shared with everyday-shoes and minimalist-chic-shoes, plus the "for seasonal pairings, see Fall Outfits & Shoe Trends" closing sentence shared word-for-word with elegant-heels [E-408]. Site-wide, sk-check reports 36 error-level overlap findings in report mode (decision D-012): the hub must quote guide titles, articles share Pinterest Pack labels and template advice, and eliminating every shared 6-word run requires rewriting the articles, which the operator forbade — so the overlap is recorded here, not eliminated. External check: a web search for the page's most distinctive sentence ("White chunky sneakers are the easiest entry point into street style") returned no verbatim reproduction; the closest same-claim pattern is stepwithshoes.com ("White chunky sneakers are one of the easiest shoes to style for modern everyday outfits") — the same claim, different wording [E-416]. No structural skeleton or same-claim rewording from an external source was found. This search covers one distinctive sentence only, not a full-web plagiarism check.

## Claims register
- "25 street style shoes" / "25 chunky sneakers, ankle boots, platforms and statement heels" (intro, title, description, hero) — 25 numbered items, 25 counted {{image:}} items [E-406] [E-016]. The title states exactly 25, with no "+" issue on this page.
- Takeaway "Start with white chunky sneakers and black ankle boots, add one platform and one statement pair" — four starter pairs named; advice, not a count claim [E-416].
- FAQ "Start with one of those three" (chunky sneakers, ankle boots, platform shoes) — the three are named in the same answer [E-416].
- "Walk around the shop for a few minutes" and "a heel height you have already walked in for an hour" (FAQ) — advice durations, not claims [E-416].
- 3-pin Pinterest Pack (A published pin reused, no live pin URL in the file; B Merrick's Art big-line; C PinnerPic Side-by-Side) — 3 pins, as briefed [E-416].
- No SHOP THE LOOK section exists in this file; only the frontmatter flag affiliateDisclosure: true, with no shopping links in the body. Prices and links are pending because no affiliate programme has been joined — carried gap, not a rewrite trigger [E-416].
- pubDate 2026-12-07 in frontmatter — matches the Dec 7, 2026 writing date [E-406].
- No {{fact:}} tokens are used (no volatile values in visible copy); no prices, product links, affiliate URLs, dates or other numbers, thresholds or closed-set claims appear on the page [E-406] [E-416].

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` run in this worktree on Dec 9, 2026 passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-407]. No lint findings for this page. One sk-check warning touches this page, warning only: voice_lint flags "streamlined" ("Keep the rest of the outfit streamlined: straight-leg jeans, a midi skirt or a long coat in one clean line") — literal styling language for one clean line, kept as written [E-417]. No volatile_facts, linkgraph or meta_lint warning touches this page [E-418] [E-419].
