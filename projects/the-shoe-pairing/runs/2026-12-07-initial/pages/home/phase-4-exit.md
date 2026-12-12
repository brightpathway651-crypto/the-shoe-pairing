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
518 body words after the Dec 12, 2026 overlap rewrite, counted by the E-852 method: whitespace-split tokens in the body after the YAML frontmatter [E-852]. The Phase 3 brief band is 500–600 words with 2 H2 sections [E-018]; 518 is inside the band (the Dec 9 band was 350–500 for a 7-guide index; the index has doubled to 14 guides). Section counts by the same whitespace method: intro 59, "Shoe guides" 330 (14 items), "How to pick the right shoes" 129 (4 rules plus the 19-word closing line); 59 + 330 + 129 = 518. Both brief H2s are present exactly as briefed: "Shoe guides" and "How to pick the right shoes". No placeholders, no TODO markers, no unfinished sentences were found.

## Handoff fidelity
Each "Shoe guides" item is a one-line summary of its article plus a link to that article — summary + handoff, not a restatement of the owner page [E-018]. After the Dec 12 rewrite the hub shares no six-word sequence with any guide: overlap shared six-word pairs are 0 and internally repeated runs are 0 site-wide [E-851]. The one-line summaries are now worded for the hub (for example "25 polished heels, loafers and flats" and "White trainers, ballet flats, loafers"), not quoted guide titles or descriptions, and the two former template phrases ("white sneakers ballet flats loafers and", "and long days on your feet") no longer appear on the page. No guide content is repeated on the hub beyond its one-line summary. The 4 picking rules plus closing line are page-owned content (129 of 518 body words), not handoffs [E-852].

## Similarity checks
Internal 6-word check after the Dec 12, 2026 operator-authorised overlap rewrite: shared six-word pairs 0 and internally repeated runs 0 across home + 14 guides, so the home page now shares no 6-gram with about, boots-outfit-ideas, elegant-heels, everyday-shoes, feather-heels, gorpcore-shoes, heels-for-every-occasion, hotel-style-slippers, kitten-heels-with-tights, minimalist-chic-shoes, plaid-tartan-shoes, street-style-shoes, zebra-print-flats, fall-outfits-and-shoe-trends or purple-red-shoes [E-851]. The one remaining structural-skeleton warning ("X to X in X") touches only purple-red-shoes and zebra-print-flats, whose preserved series H1 pattern was kept by design; it does not touch the hub [E-851]. The hero line "The right shoes for every outfit." remains in frontmatter, and the 4 picking rules share no 6-gram with any other page. External check: a web search for the page's most distinctive sentence ("Repeat one detail instead of matching exactly") returned 5 topically similar pages and no verbatim reproduction; the closest is the Kobex heading "Repeat Instead of Matching Exactly", already a known source the brief attributes Rule 3 to, and our sentence is a paraphrase of it, not a copy [E-019]. No structural skeleton or same-claim rewording from an external source was found.

## Claims register
- "25 outfits to copy" (boots guide) — 27 counted {{image:}} tokens in boots-outfit-ideas (25 item images + pin B + pin C) [E-016].
- "25 polished heels, loafers and flats sorted for office days, weddings, evenings out and parties" (elegant-heels guide) — 25 counted items [E-852].
- "White trainers, ballet flats, loafers and other comfortable casual pairs: 25 options" (everyday-shoes guide) — 25 counted items [E-852].
- "27 autumn outfits led by loafers, boots, ballet flats and sneakers" (fall guide) — 27 counted items [E-852].
- "25 looks built on pointed pumps, slim stilettos and steadier block heels" (heels-for-every-occasion guide) — 25 counted items [E-852].
- "A quiet palette of 25 pairs, from ballet flats and loafers to pointed heels, mules and slingbacks" (minimalist-chic guide) — 25 counted items [E-852].
- "Chunky trainers, ankle boots, platform soles and bold heels: 25 pairings" (street-style guide) — 25 counted items [E-852].
- "Violet heels, scarlet sneakers, plum boots and cherry flats make up 25 takes" (purple-red guide) — 25 counted items [E-852].
- "25 low-heeled looks for work, evenings out and women over 50, all built around hosiery" (kitten-heels guide) — 25 counted items [E-852].
- "Striped flats styled 25 ways with denim, black dresses and more" (zebra-print-flats guide) — 25 counted items [E-852].
- "Hiking styles with skirts, daily sneakers and alpine-inspired looks: 25 ways to wear the trend in town during 2027" (gorpcore guide) — 25 counted items [E-852].
- "Checked heels, flats and boots for classroom, office and cold days, in 25 outfits for 2027" (plaid-tartan guide) — 25 counted items [E-852].
- "Bridal white, black-tie black and options under $40 among 25 party looks planned for 2027" (feather-heels guide) — 25 counted items [E-852].
- "Monogrammed gift pairs, sleepover picks and loungewear companions: 25 cosy options for 2027" (hotel-style-slippers guide) — 25 counted items [E-852].
- 14 guide links in "Shoe guides" (the literal phrase "14 guides" does not appear in the body) — 14 landing guides, 14 outbound internal links, 2 H2s [E-852].
- "Every guide here starts with the outfit" — the guides' structure (each guide is organised by outfit/occasion); basis: the guides themselves [E-016].
- The 4 picking rules (match the mood; balance proportions; repeat one detail; occasion first) — style advice, not verifiable facts; basis: the Phase 3 brief, which traces them to the observed Kobex, Macy's and Arqs results [E-018].
- No other numbers, dates, thresholds, prices, products or closed-set claims appear on the page.

## Content lint
Dec 12, 2026 checks after the rewrite [E-851]: content lint 0 errors / 7 warnings site-wide (vague-quantifier / self-narration); linkgraph 0 errors / 0 warnings; meta_lint 0 errors / 20 warnings; voice_lint 0 errors / 16 warnings; volatile_facts 0 errors / 2 warnings. The 7 names_lint errors are the preserved "2027" Predicts titles and do not touch the hub. Draft build: 20 pages, exit 0; design check PASS on 19 pages [E-851]. The Dec 11 lint result (0/0) is superseded by these figures.

## Re-review (Dec 12, 2026)

Re-checked Dec 12, 2026 against the rewritten home.md and the Dec 12 evidence. Corrected: body words 539 to 518 by the E-852 whitespace method, still inside the 500-600 band with the same 2 H2s ("Shoe guides", "How to pick the right shoes") and 14 outbound guide links [E-852]; the similarity section now records 0 shared six-word pairs and 0 internally repeated runs instead of the Dec 11 per-page 6-gram counts, with the only skeleton warning confined to purple-red-shoes and zebra-print-flats [E-851]; thirteen claims-register quotes were replaced with the hub wording now on the page (the boots "25 outfits to copy" line and "Every guide here starts with the outfit" still appear verbatim, and Rule 3 "Repeat one detail instead of matching exactly" is unchanged, so the Dec 11 external-sentence search still refers to a sentence on the page); lint figures updated to the Dec 12 run [E-851] [E-852]. What still holds: editorial voice track, role hub / status draft frontmatter, 14 one-line summary-plus-link handoffs, and the 4 picking rules. The under-$40 feather-heels line remains a summary of that guide, not a price verified on the hub itself.

Re-review (Dec 12, 2026 seasonal batch): re-checked for home/4 after adding 3 seasonal articles (17 guides, nav 8 links); build, design-check and sk-check re-run — overlap pairs/repeats 0, linkgraph 0, meta_lint 0, with only the two disclosed site-wide findings (preserved H1 skeleton warning; names_lint 2027 on Predicts titles). Evidence re-recorded where artifacts changed.
