---
phase: 4
scope: page
status: complete
date: 2026-12-11
page: "/"
---
# Phase 4 Exit — Writing

Revised Dec 11, 2026: the hub grew from 7 guides to 14 with the Dec 10–11 additions; word count, claims register, similarity check and lint are re-measured for the 19-page site. [E-015] [E-016] [E-014]

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-017]. The content file is src/content/pages/the-shoe-pairing/en/home.md (role: hub, status: draft), expanded to a proper hub in main cb89ae5 and rewritten to 14 guides in ab15516, and read, not retyped, for this audit [E-018].

## Counted words vs brief band
539 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, markdown link URLs removed with link text kept, heading markers stripped, whitespace-split token count, H1 line included [E-015]. The Phase 3 brief band is 500–600 words with 2 H2 sections [E-018]; 539 is inside the band (the Dec 9 band was 350–500 for a 7-guide index; the index has doubled to 14 guides). Section counts: intro 59, "Shoe guides" 351 (14 items), "How to pick the right shoes" 110 (4 rules), closing line 19. Both brief H2s are present exactly as briefed: "Shoe guides" and "How to pick the right shoes". No placeholders, no TODO markers, no unfinished sentences were found.

## Handoff fidelity
Each "Shoe guides" item is a one-line summary of its article plus a link to that article — summary + handoff, not a restatement of the owner page [E-018]. The shared 6-word sequences between the hub and the guides are the guide titles and their one-line descriptions, which the hub quotes as the summary it hands off, plus two shared template phrases ("white sneakers ballet flats loafers and", "and long days on your feet") [E-015]. No guide content is repeated on the hub beyond its one-line summary. The 4 picking rules are page-owned content (about 75% of the page), not handoffs [E-018].

## Similarity checks
Internal 6-word check across all 19 English content files [E-015]: the home page shares 6-grams with about (11), boots-outfit-ideas (1), elegant-heels (5), everyday-shoes (3), feather-heels (4), gorpcore-shoes (1), heels-for-every-occasion (2), hotel-style-slippers (6), kitten-heels-with-tights (6), minimalist-chic-shoes (7), plaid-tartan-shoes (1), street-style-shoes (4) and zebra-print-flats (1), and none with fall-outfits-and-shoe-trends, purple-red-shoes, contact, disclaimer or privacy-policy. Method (stated in E-015): body after frontmatter, link URLs removed, link text kept, heading markers stripped, lowercased, punctuation removed, whitespace-split; shared 6-grams counted as unique 6-word sequences present in both files. The Dec 9 method was undocumented, so these counts are not directly comparable to the Dec 9 figures — the characterization is the same: every shared sequence is the site's own tagline ("the right shoes for every outfit — what shoes to wear with every dress, jeans and occasion") or a guide title/description the hub links to, plus the two template phrases above — not copied external text. The 4 picking rules share no 6-gram with any other page except the template phrase "and long days on your feet" (kitten-heels-with-tights). External check: a web search for the page's most distinctive sentence ("Repeat one detail instead of matching exactly") returned 5 topically similar pages and no verbatim reproduction; the closest is the Kobex heading "Repeat Instead of Matching Exactly", already a known source the brief attributes Rule 3 to, and our sentence is a paraphrase of it, not a copy [E-019]. No structural skeleton or same-claim rewording from an external source was found.

## Claims register
- "25 outfits to copy" (boots guide) — 27 counted {{image:}} tokens in boots-outfit-ideas (25 item images + pin B + pin C) [E-016].
- "25 classy heels, loafers and flats" (elegant-heels guide) — 25 counted items [E-016].
- "25 white sneakers, ballet flats, loafers and comfy casual shoes" (everyday-shoes guide) — 25 counted items [E-016].
- "27 cute fall outfits" (fall guide) — 27 counted items [E-016].
- "25 looks" (heels-for-every-occasion guide) — 25 counted items [E-016].
- "25 ballet flats, loafers, pointed heels, mules and slingbacks" (minimalist-chic guide) — 25 counted items [E-016].
- "25 chunky sneakers, ankle boots, platforms and statement heels" (street-style guide) — 25 counted items [E-016].
- "25 purple heels, red sneakers, plum boots and cherry flats" (purple-red guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "25 kitten heels with tights for the office, date night and women over 50" (kitten-heels guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "25 zebra print flats with jeans, black dresses and more" (zebra-print-flats guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "25 gorpcore shoes beyond the trail — hiking shoes with skirts, everyday sneakers and alpine looks" (gorpcore guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "25 plaid and tartan shoes — heels, flats and boots for school, work and winter" (plaid-tartan guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "25 feather heel outfits for parties — bridal whites, black-tie blacks and looks under $40" (feather-heels guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "25 hotel-style slippers for home — monogrammed gifts, sleepover nights and loungewear pairs" (hotel-style-slippers guide) — 25 counted items (numbered item H2s 1–25) [E-016].
- "14 guides" — 14 landing guides measured on the site [E-016].
- "Every guide here starts with the outfit" — the guides' structure (each guide is organised by outfit/occasion); basis: the guides themselves [E-016].
- The 4 picking rules (match the mood; balance proportions; repeat one detail; occasion first) — style advice, not verifiable facts; basis: the Phase 3 brief, which traces them to the observed Kobex, Macy's and Arqs results [E-018].
- No other numbers, dates, thresholds, prices, products or closed-set claims appear on the page.

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` run in the main checkout on Dec 11, 2026 passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-014]. Run on the 19-page site (14 articles + home + 4 utilities). No lint findings for this page.
