# Static deployment targets — packaging only

The output is plain static HTML in `dist/<site-key>/`. The shared engine does not depend on WordPress or a single host.

- Hostinger: strict build, then create a `hostinger` package. Use a staging/temporary domain first. Current managed deployments keep versioned builds; manual live-file edits are not the release workflow.
- Vercel: strict build, then create a `vercel` package. Keep the exact immutable deployment ID with the approval receipt for rollback.
- Cloudflare Pages: strict build, then create a `cloudflare-pages` package. The package includes `_headers` for static responses.
- Cloudflare R2/private storage: use `projects/<site>/assets/manifest.json` plus provider configuration. R2 production downloads should use a controlled custom domain; `r2.dev` is a development endpoint. Never put provider URLs directly into page copy/components.

```powershell
pnpm package:deploy example hostinger
pnpm package:deploy example vercel
pnpm package:deploy example cloudflare-pages
```

Each command creates a new directory and never overwrites a prior package. Packaging refuses a draft build or a `dist` whose recorded source digest no longer matches the sources. `deployment-manifest.json` records SHA-256 for every packaged file, the source commit and whether the tree was clean, the source digest, lockfile hash, Astro/Node versions, CI run identity when built in CI, headers and redirects. `ROLLBACK.md` states the manual recovery contract. `deploy/packages/` is git-ignored: keep the package you deploy in your release storage.

Redirects live in `projects/<site>/redirects.json` (`from`, `to`, `status`, `reason`). They are validated for loops, chains and shadowed routes, and compiled to `.htaccess` `RedirectMatch`, Vercel `redirects`, Cloudflare `_redirects`, or `hosting-intent.json` for the generic static target.

Staging packages send `X-Robots-Tag: noindex`; production packages send HSTS.

Production deployment is outside build scripts. Run `pnpm release:check <site-key>` (signed owner tag on the exact commit) before uploading. After any deployment, run the read-only smoke check against the public URL and the deployed package:

```powershell
node scripts/smoke-check.mjs example https://staging.example.com --package deploy/packages/example/<stamp>-cloudflare-pages
```

It verifies status, canonical, indexing state, security headers, robots, sitemap, 404 and one-hop redirects, and checks that the served bytes equal the package checksums. Its report is written to `projects/<site>/runs/<run>/smoke/`.
