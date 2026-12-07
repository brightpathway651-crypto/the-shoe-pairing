---
site: example
locale: en
path: /about/
translationKey: about
title: Framework Architecture
description: How site configuration, content routes, evidence runs, and release gates remain separate.
hero: Architecture without hidden publishing shortcuts
role: utility
parent: null
canonicalQuery: framework architecture
status: draft
navOrder: 90
designVariant: reference
---
The framework has four independent layers: the Astro engine, per-site configuration, page content, and phase evidence. A change in one site does not change another site's content or design profile.

## Routing layer

Every URL comes from content frontmatter and the site locale policy. Duplicate routes fail validation.

## Evidence layer

Phase files begin as incomplete receipts. A phase passes only after its file contains real evidence and the gate validator accepts it.

Return to the [framework test route](/).
