---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/blog/fall-outfits-and-shoe-trends/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-017] [E-409]. The content file is src/content/pages/the-shoe-pairing/en/fall-outfits-and-shoe-trends.md (role: landing, status: draft), read, not retyped, for this audit [E-403]. No voice file from the download/tool/local-services set applies to this site; the editorial track is the applicable voice, as for the home page.

## Counted words vs brief band
3,600 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, whitespace-split token count — the same method Phase 3 used, so the count reproduces the Phase 3 figure exactly [E-403]. Cross-check with the "##" heading markers stripped (the home Phase 4 method): 3,559 words; the 41-word difference is the heading markers, not a content difference. The Phase 3 brief sets no word-count band — no competitor word count was measured in this run, so no word-count band is claimed rather than estimated [E-403]. The section-count band is 7–32 numbered ideas, and this guide has 27, inside the band. Reconciliation with the Phase 3 per-section figures: intro 121 + numbered items 1,809 + intro H2, capsule, FAQ, takeaway, Pinterest Pack and Publishing Notes 1,637 + 33 "##" marker tokens = 3,600. All 33 brief H2s are present exactly as briefed: "Why Shoes Decide Your Fall Outfits This Year", the 27 numbered fall-outfit items, "Build a 6-Pair Fall Shoe Capsule Instead of Buying All 27", "Frequently Asked Questions", "The Takeaway: One Good Pair, Worn Five Ways", "Pinterest Pack" and "Publishing Notes". The capsule also carries two H3 sub-sections ("Three color formulas that never miss", "Layering, in the right order") and the FAQ carries 6 question H3s. No placeholders, no TODO markers, no unfinished sentences were found in the visible copy.

## Handoff fidelity
No handoff-marked section to another site page is specified in the brief, and the article is self-contained [E-413]. This article has zero outbound links to other site pages — it is the most-linked-to guide on the site (7 inbound links) and links out to none, so there is no handoff to check for fidelity. The Pinterest Pack hands off to Pinterest (3 pins per article plus the 6-title table), not to a site page. No guide content is repeated here beyond the pin titles.

## Similarity checks
Internal 6-word check across all 12 English content files, from the Dec 9, 2026 sk-check run in this worktree [E-408]: this page shares 6-word runs with home (8), boots-outfit-ideas (6), elegant-heels (1), everyday-shoes (2), heels-for-every-occasion (3), minimalist-chic-shoes (4) and street-style-shoes (2) — the lowest overlap of any article — and repeats 25 six-word runs inside the page itself (mostly the title/description/hero wording, the repeated pin-table paths and the repeated outfit-formula phrasing). The longest shared block with any other article is under 8 words; the shared runs are guide titles and descriptions, Pinterest Pack labels ("Near the end of the article") and common styling phrases ("keep the rest of the outfit"). No skeleton warning touches this page. Site-wide, sk-check reports 36 error-level overlap findings in report mode (decision D-012): the hub must quote guide titles, articles share Pinterest Pack labels and template advice, and eliminating every shared 6-word run requires rewriting the articles, which the operator forbade — so the overlap is recorded here, not eliminated. External check: a web search for the page's most distinctive sentence ("The anchor of casual fall outfits this season", with "black chunky loafers") returned no verbatim reproduction; only topically similar chunky-loafer guides (for example voguefashionblog.com, "Chunky Loafer Outfits for Polished Autumn Style") [E-413]. No structural skeleton or same-claim rewording from an external source was found. This search covers one distinctive sentence only, not a full-web plagiarism check.

## Claims register
- "27 cute fall outfits" (description, hero) and title "25+ Women's Shoe Trends" — 27 numbered items, 27 counted {{image:}} items [E-403] [E-016]. The "+" in the title is substantiated here (27 is more than 25), unlike the boots title.
- Capsule "six" pairs — named in the capsule paragraph: black chunky loafers, tan knee-high boots, clean white sneakers, black ankle boots, one fun flat (red, leopard or metallic) and one weather pair matched to the reader's climate. "6 Shoes, 27 Fall Outfits" (pin title) matches [E-413].
- "Three color formulas that never miss" — 3 formulas listed, each mapped to outfit numbers that exist in the list (warm neutral: outfits 1, 8, 11, 27; rich jewel: 2, 15, 26; monochrome plus one pop: 3, 12, 17) [E-413].
- "Two or three" fall shoe trends to buy into (FAQ) — advice, not a measured claim [E-413].
- "75 degrees" (item 20, espadrille wedges for warm fall days) — Fahrenheit is assumed for the US audience, but no unit is stated. Flagged as an ambiguous unit [E-413].
- "Primary keyword 'fall outfits' appears in the title, first 100 words, one H2, and the conclusion" (Publishing Notes checklist) — verified: the title contains it; it occurs once in the first 100 body words; the H2 "Why Shoes Decide Your Fall Outfits This Year" contains it; the takeaway opens "The best fall outfits are not ..." [E-413].
- "2–3 weeks" posting schedule, "one pin per outfit" and "1000 x 1500 px" vertical image (Publishing Notes) — instructions for publishing, not claims about existing assets. The notes themselves distinguish the per-outfit pins from the 3-pin pack [E-413].
- "6-title table" (Publishing Notes) — 6 data rows counted in the Pinterest Pack table [E-413].
- Visible date "Dec 7, 2026" in the pin-pack line ("placement from competitor research Dec 7, 2026") — the stated research date; sk-check volatile_facts notes no owner page is declared for the date (informational only) [E-413] [E-418].
- Publishing Notes H2 ("From the PDF draft — not article body") is author-facing meta content — alt-text suggestions, a publish checklist and an illustration note — sitting in the article body file. It will render with the article unless excluded, so it needs an owner/design decision (keep, move or drop) before release [E-413].
- The source HTML comment at the end of the file claims the PDF draft body was "approximately 2,600 words"; the measured body is 3,600 words. The comment is stale — the Pinterest Pack tables, Publishing Notes and pin metadata were added after the PDF draft — and it is not visible copy [E-413].
- Takeaway "one well-chosen shoe makes five outfits you already own feel new" — rhetorical, not a count claim [E-413].
- 3-pin Pinterest Pack (A published pin reused, no live pin URL in the file; B many-pair flat-lay; C PinnerPic 8-photo collage) — 3 pins, as briefed [E-413].
- No SHOP THE LOOK section exists in this file; only the frontmatter flag affiliateDisclosure: true, with no shopping links in the body. Prices and links are pending because no affiliate programme has been joined — carried gap, not a rewrite trigger [E-413].
- pubDate 2026-12-05 in frontmatter — matches the Dec 5, 2026 writing date (this article predates the other six) [E-403].
- No {{fact:}} tokens are used (no volatile values in visible copy); no prices, product links or affiliate URLs appear on the page [E-403] [E-413].

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` run in this worktree on Dec 9, 2026 passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-407]. No lint findings for this page. One sk-check item touches this page, informational only: volatile_facts notes the date "Dec 7, 2026" in the pin-pack line with no owner page declared for the date — it is the stated research date, not a volatile product fact, so nothing is changed [E-418]. No voice_lint, linkgraph or meta_lint warning touches this page [E-417] [E-419].
