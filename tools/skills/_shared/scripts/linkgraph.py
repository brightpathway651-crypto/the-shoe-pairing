"""Internal link graph from markdown pages: inbound and outbound counts, orphans, anchor dominance, sibling-spoke links, broken targets.

Usage:
  python linkgraph.py --site-tree site-tree.md [--root <folder>] [--max-same-anchor 2] [--base https://site.com] [--json]
  python linkgraph.py --page "/=hub.md" --page "/safe/=safe.md" [--type "/=hub" --type "/safe/=pillar"] ...

--site-tree reads the markdown table in the site-tree file (columns "URL Slug", "Type", "Content File").
Checks: every internal link resolves to a known page; no page without an inbound link (orphan); no exact anchor string used more than
--max-same-anchor times to one target (R32); no spoke linking another spoke; empty or "#" hrefs; in-page #anchors match a heading slug.
Hub-ward anchor dominance (one string above 40% of 4+ inbound links) is reported as a warning. Exit code 1 if any error.

Map mode (v2): --map map.json (the Phase 1 map; rows with slug, role, parent, links.up/down/required, cta_target and
optionally file) adds the network rules: [LINK-MISSING-UP] a required up-link is absent; [LINK-MISSING-DOWN] a map-mandated
down/required link is absent; [LINK-CROSS-CLUSTER] warning when a page links into another parent's spoke; [LINK-CTA-TARGET]
the page has no link to its cta_target; [LINK-PROSE-NOTE] a "Links:" note line with no real link; [LINK-GENERIC-ANCHOR]
warning for "click here"-style anchors. --map-root is the folder the map's file paths are relative to.
--hub-brand "Name": every inbound link to the hub (/) must contain the brand in its anchor [LINK-HUB-UNBRANDED] (R30).
"""
import argparse
import json
import os
import re
import sys
from collections import Counter, defaultdict

sys.path.insert(0, __file__.rsplit("scripts", 1)[0] + "scripts")
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass
from _common import COMMENT, HEADING, LINK, fail, guarded, read_text, unmsys  # noqa: E402
from _workorder import page_id  # noqa: E402


def parse_site_tree(path):
    pages, types = {}, {}
    header = None
    for line in read_text(path).split("\n"):
        if not line.strip().startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        low = [c.lower() for c in cells]
        if "url slug" in low and "content file" in low:
            header = low
            continue
        if header is None or set("".join(cells)) <= set("-: "):
            continue
        row = dict(zip(header, cells))
        slug = row.get("url slug", "")
        if slug.startswith("/") and row.get("content file"):
            pages[slug] = row["content file"].replace("`", "")
            types[slug] = (row.get("type") or "").lower()
    return pages, types


def slugify(h):
    s = re.sub(r"[^a-z0-9 -]", "", h.lower())
    return re.sub(r"-+", "-", re.sub(r" +", "-", s)).strip("-")


FENCE = re.compile(r"^(```|~~~).*?^\1[ \t]*$", re.S | re.M)
INLINE_CODE = re.compile(r"`[^`\n]*`")
IMAGE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
ASSET_EXT = re.compile(r"\.(png|jpe?g|gif|webp|avif|svg|ico|pdf|zip|apk|exe|msi|dmg|css|js|xml|txt)$", re.I)  # niche-ok: generic downloadable-file extensions


def clean_for_links(text):
    """Links inside code, and images, are not page links."""
    text = COMMENT.sub("", text)
    text = FENCE.sub("", text)
    text = IMAGE.sub("", text)
    return INLINE_CODE.sub("", text)


def norm_target(href, base):
    h = href.strip()
    m = re.match(r"^<([^>]*)>", h)  # [a](</p/> "title")
    h = m.group(1) if m else h.split(None, 1)[0] if h else h  # drop a link title
    if base and h.startswith(base):
        h = h[len(base):] or "/"
    h = h.split("?")[0]
    return h


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--site-tree")
    ap.add_argument("--root", default=None, help="folder the content-file paths are relative to (default: the folder of the site-tree file)")
    ap.add_argument("--page", action="append", default=[])
    ap.add_argument("--type", action="append", default=[])
    ap.add_argument("--base", default="", help="absolute site address; links starting with it count as internal")
    ap.add_argument("--max-same-anchor", type=int, default=2)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--pending-ok", action="store_true",
                    help="a page whose content file does not exist yet is 'pending': links TO it are checked against the map, its own links are not read, and it is not an error")
    ap.add_argument("--map", help="Phase 1 map.json; adds the network link rules")
    ap.add_argument("--map-root", help="folder the map's 'file' paths are relative to (default: the map's folder)")
    ap.add_argument("--hub-brand", help="brand that every inbound hub anchor must contain (R30)")
    a = ap.parse_args()
    pages, types = {}, {}
    if a.site_tree:
        pages, types = parse_site_tree(a.site_tree)
        root = a.root or os.path.dirname(os.path.abspath(a.site_tree))
        pages = {k: os.path.join(root, v) for k, v in pages.items()}
    rows = {}
    if a.map:
        if not os.path.isfile(a.map):
            fail(f"map not found: {a.map}")
        try:
            data = json.load(open(a.map, encoding="utf-8-sig"))
        except ValueError as e:
            fail(f"{a.map} is not valid JSON: {e}")
        mroot = a.map_root or os.path.dirname(os.path.abspath(a.map))
        for r in (data.get("pages", []) if isinstance(data, dict) else data):
            s = r.get("slug")
            if not s:
                fail(f"{a.map}: a row has no slug")
            rows[s] = r
            if r.get("role"):
                types.setdefault(s, r["role"].lower())
            # the per-page runner's draft (pages/<id>/p4-draft/draft.md) counts as the row's file when the row names none
            run_draft = os.path.join(mroot, "pages", page_id(s), "p4-draft", "draft.md")
            if r.get("file") and s not in pages:
                pages[s] = os.path.join(mroot, r["file"])
            elif s not in pages and os.path.isfile(run_draft):
                pages[s] = run_draft
            elif a.pending_ok and s not in pages:
                pages[s] = os.path.join(mroot, "__pending__", s.strip("/") or "hub")  # in the map, not written yet: pending
    for p in a.page:
        k, sep, v = p.partition("=")
        if not sep or not k or not v:
            fail(f"--page must look like /slug/=file.md, got '{p}'")
        pages[unmsys(k)] = v
    for t in a.type:
        k, sep, v = t.partition("=")
        if not sep or not k or not v:
            fail(f"--type must look like /slug/=hub|pillar|spoke, got '{t}'")
        types[unmsys(k)] = v
    pending = []
    for slug, path in list(pages.items()):
        if not os.path.isfile(path):
            if not a.pending_ok:
                fail(f"content file for {slug} not found: {path} (use --pending-ok if the page is not written yet)")
            pending.append(slug)
    if not pages:
        print(__doc__)
        return 2
    out, outs, ins = {}, defaultdict(list), defaultdict(list)
    errors, warns = [], []
    headings = {}
    for slug, path in pages.items():
        if slug in pending:
            headings[slug] = set()
            continue
        raw = COMMENT.sub("", read_text(path))
        text = clean_for_links(raw)
        headings[slug] = {slugify(m.group(2)) for ln in raw.split("\n") for m in [HEADING.match(ln)] if m}
        for anchor, href in LINK.findall(text):
            href = norm_target(href, a.base)
            if href == "" or href == "#":
                errors.append(f"{slug}: empty or '#' href on '{anchor}'")
            elif href.startswith("#"):
                if href[1:] not in headings[slug]:
                    errors.append(f"{slug}: in-page anchor {href} matches no heading")
            elif href.startswith("/") and not ASSET_EXT.search(href.split("#")[0]):
                outs[slug].append((href, anchor.strip()))
            # external links ignored
    for slug, links in outs.items():
        for href, anchor in links:
            target = href.split("#")[0] or "/"
            if target not in pages and not target.endswith("/") and target + "/" in pages:
                target += "/"  # /p and /p/ are the same WordPress page
            if target not in pages:
                errors.append(f"{slug}: link to unknown page {href} ('{anchor}')")
                continue
            if target != slug:
                ins[target].append((slug, anchor))
            if types.get(slug) == "spoke" and types.get(target) == "spoke":
                errors.append(f"{slug}: spoke links sibling spoke {target}")
    for slug in pages:
        if not ins[slug] and types.get(slug) != "hub" and slug != "/":
            # a written page whose expected linker is still pending (its map parent, or a pending row that lists it) is not an
            # orphan yet: warn, and the check runs again when that page is written
            expected = [s for s in pending if s == (rows.get(slug) or {}).get("parent") or
                        slug in ((rows.get(s) or {}).get("links") or {}).get("down", []) + ((rows.get(s) or {}).get("links") or {}).get("required", [])]
            if slug in pending or expected:
                warns.append(f"{slug}: no inbound link yet" + (" [pending page]" if slug in pending else f" [expected from pending {', '.join(expected)}]"))
            else:
                errors.append(f"{slug}: orphan (no inbound link)")
        c = Counter(a_.lower() for _, a_ in ins[slug])
        for anchor, n in c.items():
            if n > a.max_same_anchor:
                errors.append(f"{slug}: anchor '{anchor}' used {n}x (max {a.max_same_anchor})")
        if len(ins[slug]) >= 4 and c:
            top, n = c.most_common(1)[0]
            if n / len(ins[slug]) > 0.4:
                warns.append(f"{slug}: anchor '{top}' is {100*n//len(ins[slug])}% of {len(ins[slug])} inbound links")
        out[slug] = {"pending": slug in pending, "outbound": len(outs[slug]), "inbound": len(ins[slug]), "inbound_from": dict(Counter(s for s, _ in ins[slug])),
                     "anchors": dict(c)}
    if a.hub_brand and "/" in pages:
        for src, anchor in ins["/"]:
            if a.hub_brand.lower() not in anchor.lower():
                errors.append(f"[LINK-HUB-UNBRANDED] {src}: hub link anchor '{anchor}' lacks the brand '{a.hub_brand}' (R30)")
    if rows:
        generic = re.compile(r"^(click here|here|read more|learn more|this page|this guide|this article|more|link|see more)$", re.I)
        note = re.compile(r"^\s*[*_]*links?[*_]*\s*:", re.I)

        def linked(slug, target):
            if "#" in target:  # a CTA such as /#download must match with its fragment
                return any(h.rstrip("/") == target.rstrip("/") or h.replace("/#", "#") == target.replace("/#", "#")
                           for h, _ in outs[slug])
            return any((h.split("#")[0] or "/").rstrip("/") == target.rstrip("/") for h, _ in outs[slug])

        for slug, r in rows.items():
            if slug in pending or slug not in pages:
                continue
            lk = r.get("links") or {}
            for t in lk.get("up", []):
                if not linked(slug, t):
                    errors.append(f"[LINK-MISSING-UP] {slug}: no link up to {t}")
            for t in list(lk.get("down", [])) + list(lk.get("required", [])):
                if not linked(slug, t):
                    errors.append(f"[LINK-MISSING-DOWN] {slug}: map requires a link to {t}")
            if r.get("cta_target") and not linked(slug, r["cta_target"]):
                errors.append(f"[LINK-CTA-TARGET] {slug}: no link to the map's cta_target {r['cta_target']}")
            for h, anchor in outs[slug]:
                t = h.split("#")[0] or "/"
                tr = rows.get(t) or rows.get(t + "/") or {}
                if tr.get("role") == "spoke" and tr.get("parent") and tr["parent"] not in (slug, r.get("parent")) \
                        and t not in lk.get("down", []) + lk.get("required", []):
                    warns.append(f"[LINK-CROSS-CLUSTER] {slug}: links into another cluster's spoke {t}")
                if generic.match(anchor):
                    warns.append(f"[LINK-GENERIC-ANCHOR] {slug}: anchor '{anchor}' to {t} says nothing about the target")
            for ln in COMMENT.sub("", read_text(pages[slug])).split("\n"):
                if note.match(ln) and "](" not in ln:
                    errors.append(f"[LINK-PROSE-NOTE] {slug}: '{ln.strip()[:60]}' is a note, not a link")
    if a.json:
        print(json.dumps({"pages": out, "errors": errors, "warnings": warns}, indent=2))
    else:
        print(f"{'page':28}{'out':>5}{'in':>5}   inbound from")
        for slug, d in out.items():
            print(f"{slug:28}{d['outbound']:5}{d['inbound']:5}   " + ", ".join(f"{s}x{n}" for s, n in d["inbound_from"].items()))
        if pending:
            print("pending (not written yet, links from them were not read):", ", ".join(pending))
        for w in warns:
            print("warn:", w)
        for e in errors:
            print("ERROR:", e)
        print("result:", "FAIL" if errors else "CLEAR")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(guarded(main))
