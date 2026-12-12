---
phase: 4
scope: page
status: complete
date: 2026-12-09
page: "/privacy-policy/"
---
# Phase 4 Exit — Writing

## Voice and source file
Voice track is editorial, from sites/the-shoe-pairing/site.config.json (voice.track "editorial", thirdPartyBrand false) [E-201]. The content file is src/content/pages/the-shoe-pairing/en/privacy-policy.md (role: utility, status: draft, pubDate 2026-12-09), committed in main e7f8c49 as imported work and read, not retyped, for this audit, H1-fixed in 28d34b9 (body H1 line removed; the hero renders the single H1) [E-204].

## Counted words vs brief band
160 body words, counted directly on the file (not estimated): body is everything after the YAML frontmatter, markdown link URLs removed with link text kept, heading markers stripped, whitespace-split token count; the body H1 line was removed in main 28d34b9 (the frontmatter hero renders the page's single H1), so no H1 line is counted [E-020]. The count was re-verified in this worktree on Dec 9, 2026 (160 words; file sha256 matches E-204) [E-601]. Utility pages have no Phase 2/3 brief band; the page's own brief is: complete, accurate, no placeholders. The page meets it: every negative claim it makes was checked against the operator record and the repo (see claims register), and it names only what the site actually loads (nothing) and its host. No placeholders, no TODO markers, no unfinished sentences were found. All five H2 headings present in the file are covered by the section plan.

## Handoff fidelity
N/A — utility pages have no Phase 3 handoffs: the privacy policy is a standalone page with no owner page and no handoff-marked sections, so there is nothing to summarise and link.

## Similarity checks
Internal 6-word check across all 11 English content files [E-206]: the privacy policy shares 1 six-word sequence with about ("there are no affiliate links on") and 1 with disclaimer ("if affiliate links are added later,"). Both are the site's own repeated disclosure wording, kept identical across the utility pages by design so the disclosure stays consistent; neither is copied external text. External check: a web search for the site's most distinctive sentences returned only topically similar pages and no verbatim reproduction [E-206]. No structural skeleton or same-claim rewording from an external source was found. Note: the policy names no analytics, ad or consent provider, which matches the configured state — no provider is loaded, so none is named.

## Claims register
- "does not run analytics" — confirmed: site.config.json has no analytics keys and no monetization.json exists [E-200] [E-201].
- "does not show ads" — confirmed: no monetization.json exists, so no ad network is configured [E-200] [E-201].
- "does not set cookies" — confirmed by the operator record; no consent or cookie configuration exists in the repo [E-200].
- "does not have a contact form" — confirmed: grep over the utility pages found no form markup; the only "contact form" mention is this sentence itself [E-200].
- "does not collect names, email addresses or any other personal information from visitors" — confirmed by the operator record [E-200].
- "This site is hosted on Cloudflare Pages" — confirmed by the live check: the site answers from the-shoe-pairing-site.pages.dev (200 on /) [E-209].
- "Cloudflare processes your request to serve the page" and "The Shoe Pairing does not receive, store or use any visitor data from that process" — stated basis: the host serves the static pages; the site has no analytics or server-side collection configured, so it receives no visitor data from that process [E-200] [E-209].
- "Pages on this site link to Pinterest. Pinterest has its own privacy policy" — the site's outbound links go to the Pinterest profile (contact page); Pinterest's own policy is outside this site's control [E-204].
- "There are no affiliate links on this site at the moment" — confirmed: grep found no affiliate domains or shop links in any content file [E-200].
- "If affiliate links are added later, this policy will be updated to say so before they go live" — conditional future commitment, no current claim [E-200].
- "If this policy changes, the updated policy will replace this one on this page" — process statement, no number, date or threshold claim [E-204].
- pubDate 2026-12-09 in frontmatter — matches the Dec 9, 2026 writing date [E-204].
- No other numbers, dates, thresholds or closed-set claims appear on the page.

## Content lint
`node scripts/lint-content.mjs the-shoe-pairing` re-run in the main checkout on Dec 9, 2026 (commit 28d34b9, after the H1 fix) passes: "LINT DONE: the-shoe-pairing — 0 error(s), 0 warning(s). English pages only" [E-020]; the earlier run at ac09f46 [E-012] had the same result before the fix. The lint was re-run in this worktree on Dec 9, 2026 with the same result: 0 error(s), 0 warning(s) [E-600]. No lint findings for this page. The earlier prep-worktree attempt failed before any content check (missing node_modules in the worktree) and contains no content finding [E-208]; that attempt is superseded by the main run.

## Re-review (Dec 11, 2026)

Re-checked Dec 11, 2026 against the current content file: 160 body words re-measured by the receipt's method (markdown link URLs removed, heading markers stripped) — identical to the Dec 9 figure, so no count changed. Similarity checks were NOT refreshed: the fresh Dec 11 sk-check run reports overlap for the 14 guides and the home page only and has no utility-page rows, so the Dec 9 figures quoted here (11-file set [E-206]) stand as Dec 9 observations, not Dec 11 findings. Content lint: the whole-site lint was re-run Dec 11, 2026 with 0 errors, 0 warnings; no lint finding touches this page in either run. No other correction was needed.

## Re-review (Dec 12, 2026)

Re-checked the current privacy-policy.md after the Dec 12 overlap rewrite, which did not rewrite this utility page: the body still measures 160 words by this receipt's method, while [E-852] records bodyWords 165 by raw whitespace split after frontmatter — the difference is exactly the five "##" heading markers [E-852]. The five H2s ("What this site collects", "What the host processes", "Links to other sites", "Affiliate links", "Changes") match the section plan and the h2 count of 5 in [E-852]. The only correction is the Dec 11 note's "15 articles", corrected to the 14 guides plus home. Every negative claim was re-checked against the current repo state and still holds: site.config.json carries no analytics keys, no monetization.json exists (so no ads are configured), no form markup exists in any content file, and the only external URL in the whole content set is the Pinterest profile linked from the contact page — consistent with "Pages on this site link to Pinterest" and with there being no affiliate links. The Cloudflare Pages hosting claim matches the site configuration (origin the-shoe-pairing-site.pages.dev, production false). The shared disclosure sequences with about (1) and disclaimer (1) are unchanged because none of the utility pages was rewritten. Whole-site content lint on Dec 12 is 0 errors with 7 warnings; no error touches this page.

Re-review (Dec 12, 2026 seasonal batch): re-checked for privacy-policy/4 after adding 3 seasonal articles (17 guides, nav 8 links); build, design-check and sk-check re-run — overlap pairs/repeats 0, linkgraph 0, meta_lint 0, with only the two disclosed site-wide findings (preserved H1 skeleton warning; names_lint 2027 on Predicts titles). Evidence re-recorded where artifacts changed.
