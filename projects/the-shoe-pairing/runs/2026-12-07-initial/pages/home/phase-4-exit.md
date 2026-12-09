---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-017]. The content file is src/content/pages/the-shoe-pairing/en/home.md (role: hub, status: draft), expanded to a proper hub in main cb89ae5 and read, not retyped, for this audit [E-018].

## Counted words vs brief band
395 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, markdown link URLs removed with link text kept, heading markers stripped, whitespace-split token count, H1 line included [E-015]. The Phase 3 brief band is 350–500 words with 2 H2 sections [E-018]; 395 is inside the band. Both brief H2s are present exactly as briefed: "Shoe guides" and "How to pick the right shoes". The prep agent's 410-word figure was not reproduced by the stated method (verified count is 395); the band verdict is the same either way. No placeholders, no TODO markers, no unfinished sentences were found.

## Handoff fidelity
Each "Shoe guides" item is a one-line summary of its article plus a link to that article — summary + handoff, not a restatement of the owner page [E-018]. The shared 6-word sequences between the hub and the guides are the guide titles and their one-line descriptions, which the hub quotes as the summary it hands off [E-015]. No guide content is repeated on the hub beyond its one-line summary. The 4 picking rules are page-owned content (about 75% of the page), not handoffs [E-018].

## Similarity checks
Internal 6-word check across all 12 English content files [E-015]: the home page shares 6-grams with about (11), boots-outfit-ideas (11), elegant-heels (8), everyday-shoes (12), heels-for-every-occasion (6), minimalist-chic-shoes (11) and street-style-shoes (10), and none with fall-outfits-and-shoe-trends, contact, disclaimer or privacy-policy. Every shared sequence is the site's own tagline ("the right shoes for every outfit — what shoes to wear with every dress, jeans and occasion") or a guide title/description the hub links to — not copied external text. The 4 picking rules share no 6-gram with any other page. External check: a web search for the page's most distinctive sentence ("Repeat one detail instead of matching exactly") returned 5 topically similar pages and no verbatim reproduction; the closest is the Kobex heading "Repeat Instead of Matching Exactly", already a known source the brief attributes Rule 3 to, and our sentence is a paraphrase of it, not a copy [E-019]. No structural skeleton or same-claim rewording from an external source was found.

## Claims register
- "25 outfits to copy" (boots guide) — 27 counted {{image:}} tokens in boots-outfit-ideas (25 item images + pin B + pin C) [E-016].
- "25 classy heels, loafers and flats" (elegant-heels guide) — 25 counted items [E-016].
- "25 white sneakers, ballet flats, loafers and comfy casual shoes" (everyday-shoes guide) — 25 counted items [E-016].
- "27 cute fall outfits" (fall guide) — 27 counted items [E-016].
- "25 looks" (heels-for-every-occasion guide) — 25 counted items [E-016].
- "25 ballet flats, loafers, pointed heels, mules and slingbacks" (minimalist-chic guide) — 25 counted items [E-016].
- "25 chunky sneakers, ankle boots, platforms and statement heels" (street-style guide) — 25 counted items [E-016].
- "7 guides" — 7 landing guides measured on the site [E-016].
- "Every guide here starts with the outfit" — the guides' structure (each guide is organised by outfit/occasion); basis: the guides themselves [E-016].
- The 4 picking rules (match the mood; balance proportions; repeat one detail; occasion first) — style advice, not verifiable facts; basis: the Phase 3 brief, which traces them to the observed Kobex, Macy's and Arqs results [E-018].
- No other numbers, dates, thresholds, prices, products or closed-set claims appear on the page.

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` run in the main checkout on Dec 9, 2026 (commit ee7add3, expanded home hub included) passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-014]. No lint findings for this page.
