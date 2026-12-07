# Record schemas and migration policy

STATUS: current

`scripts/schemas.mjs` defines versioned schemas for the site config, site tree, Design Profile, section plans, facts, redirects and asset manifest. Content frontmatter is defined in `src/content.config.ts`, evidence records in `scripts/evidence.mjs`, screenshot captures in `scripts/screenshots.mjs`, and phase receipts in `scripts/receipts.mjs`. `validate-source` checks every record and reports errors as `file: field.path — message`. Unknown keys fail, so a misspelled field is reported instead of silently ignored.

## Versions

- Every record carries `schemaVersion` (required; the accepted-task journal `accepted.json` is a plain map and exempt). A missing value is an error: run `node scripts/migrate.mjs <site>` to stamp it.
- Kinds: site config, site tree, Design Profile, section plan, facts, redirects, assets, imported-artifact waivers (`runs/<run>/imported.json`) and the accepted journal.
- A version newer than the framework supports fails ("upgrade the framework").
- A version older than current fails ("run node scripts/migrate.mjs <site>").

## Changing a schema

- **Additive optional field:** keep the version and document the field.
- **Breaking change** (rename, removal, new required field, changed meaning):
  1. Bump `SCHEMA_VERSIONS[kind]`.
  2. Add an idempotent migration to `scripts/migrate.mjs` (`MIGRATIONS[kind][oldVersion]`).
  3. Add a regression test that an old record migrates and validates.
  4. Note the change in the run's decisions log.
- Never migrate accepted run artifacts in place. A migration that changes a fingerprinted input makes the affected pipeline tasks stale, and they must be re-accepted.
