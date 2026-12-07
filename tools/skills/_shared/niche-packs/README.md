# Niche packs

Niche specifics live here, never in core scripts, contracts or SKILL.md bodies (architecture.md section 17).
The intake brief selects packs with `niche_pack: software-download` (one or more, comma-separated). `generic` is always loaded first.

A pack (`<name>/pack.json`, schema `niche-pack/1`) holds:
- `page_types`: the attribute checklist per page type (feeds the research matrix and the contracts)
- `volatile_shapes`: regexes for facts that change (version, price, phone...). These are read by `volatile_facts.py`. A shape with `"vague": true` flags vaguer restatements.
- `voice_file`: the seo-aeo voice reference for this track, if one exists
- `trust_evidence`: the evidence types that build trust in this niche (copied into every phase packet)
- `collectors`: optional data scripts (e.g. `apk_facts`), listed in the Phase 2 packet

To add a niche, create a new folder with `pack.json`. No code changes are needed. Check it with `SK niche_pack check <name>`.
