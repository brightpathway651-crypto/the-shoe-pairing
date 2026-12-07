"""Lint SEO titles and meta descriptions in a CSV (columns found by name: slug, seo_title|title, meta_description|description, h1|h1_in_content, focus_keyword|keyword).

Usage:
  python meta_lint.py seo.csv [--max-title 60] [--min-desc 120] [--max-desc 160]
                              [--ban-preset claims|security|both] [--ban word ...] [--allow slug:word ...] [--json]

Checks per page: title length, description length, duplicate titles/descriptions, title equals H1,
first word of the focus keyword present in the title, banned claim words, a word repeated 3+ times in the title (error).
Warnings (exit 0): title identical to the H1, description shorter than --min-desc, focus word missing from the title.
--ban-preset (alias --preset) can be repeated to combine lists. A ;- or tab-delimited CSV is detected.
Google sets no fixed title length (it truncates to fit the device width), so --max-title is a practical guard, not a rule.
Exit code 1 if any page has an error.
"""
import argparse
import csv
import json
import re
import sys

sys.path.insert(0, __file__.rsplit("scripts", 1)[0] + "scripts")
from _common import fail, guarded  # noqa: E402

PRESETS = {
    "claims": ["official", "verified", "trusted", "100%", "unlocked", "premium", "guarantee", "guaranteed", "no ads", "safe & verified"],
    "security": ["hash", "sha-256", "sha256", "scan", "scanned", "virus", "malware", "certificate"],
}
STOP = set("a an the of for to in on and or is it with how what your you at by from as".split())


def col(row, *names):
    low = {k.lower().strip(): v for k, v in row.items() if k}
    for n in names:
        if n in low:
            return (low[n] or "").strip()
    return ""


def lint(rows, max_title, min_desc, max_desc, banned, allow):
    results = []
    titles, descs = {}, {}
    for r in rows:
        slug = col(r, "slug", "url")
        titles.setdefault(col(r, "seo_title", "title"), []).append(slug)
        descs.setdefault(col(r, "meta_description", "description"), []).append(slug)
    for r in rows:
        slug = col(r, "slug", "url")
        t = col(r, "seo_title", "title")
        d = col(r, "meta_description", "description")
        h1 = col(r, "h1", "h1_in_content")
        kw = col(r, "focus_keyword", "keyword")
        errs, warns = [], []
        if not t:
            errs.append("no title")
        if not d:
            errs.append("no description")
        if len(t) > max_title:
            errs.append(f"title {len(t)} > {max_title}")
        if d and len(d) < min_desc:
            warns.append(f"description {len(d)} < {min_desc}")
        if len(d) > max_desc:
            errs.append(f"description {len(d)} > {max_desc}")
        if t and len(titles[t]) > 1:
            errs.append("duplicate title")
        if d and len(descs[d]) > 1:
            errs.append("duplicate description")
        if t and h1 and t.lower() == h1.lower():
            warns.append("title equals H1 (use different wording)")
        if kw and kw.split()[0].lower() not in t.lower():
            warns.append(f"first focus word '{kw.split()[0]}' not in title")
        blob = (t + " " + d).lower()
        for w in banned:
            if re.search(r"(?<![a-z0-9])" + re.escape(w) + r"(?![a-z0-9])", blob) and f"{slug}:{w}" not in allow and f"*:{w}" not in allow:
                errs.append(f"banned word '{w}'")
        words = [w for w in re.findall(r"[a-z0-9']+", t.lower()) if w not in STOP and len(w) > 2]
        for w in sorted(set(words)):
            if words.count(w) >= 3:
                errs.append(f"'{w}' repeated {words.count(w)}x in title")
        results.append({"slug": slug, "title_chars": len(t), "desc_chars": len(d), "errors": errs, "warnings": warns})
    return results


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv")
    ap.add_argument("--max-title", type=int, default=60)
    ap.add_argument("--min-desc", type=int, default=120)
    ap.add_argument("--max-desc", type=int, default=160)
    ap.add_argument("--ban-preset", "--preset", dest="ban_preset", action="append", choices=["claims", "security", "both", "none"],
                    help="banned-word list; repeat to combine (default: claims)")
    ap.add_argument("--ban", action="append", default=[])
    ap.add_argument("--allow", action="append", default=[], help="slug:word or *:word")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    banned = list(a.ban)
    presets = set(a.ban_preset or ["claims"])
    if presets & {"claims", "both"}:
        banned += PRESETS["claims"]
    if presets & {"security", "both"}:
        banned += PRESETS["security"]
    with open(a.csv, encoding="utf-8-sig", newline="") as f:
        sample = f.read(4096)
        f.seek(0)
        try:
            delim = csv.Sniffer().sniff(sample.split("\n", 1)[0] or ",", delimiters=",;\t").delimiter
        except csv.Error:
            delim = ","
        reader = csv.DictReader(f, delimiter=delim)
        rows = list(reader)
        header = [h.lower().strip() for h in (reader.fieldnames or [])]
    if not rows:
        fail(f"{a.csv} has no data rows")
    if not ({"seo_title", "title"} & set(header)) or not ({"meta_description", "description"} & set(header)):
        fail(f"{a.csv} needs a title column (seo_title|title) and a description column (meta_description|description); found: {header}")
    res = lint(rows, a.max_title, a.min_desc, a.max_desc, banned, set(a.allow))
    if a.json:
        print(json.dumps(res, indent=2))
    else:
        for r in res:
            status = "ERROR" if r["errors"] else ("warn" if r["warnings"] else "ok")
            print(f"{r['slug']:28} title {r['title_chars']:3}  desc {r['desc_chars']:3}  {status}")
            for m in r["errors"]:
                print("    ERROR:", m)
            for m in r["warnings"]:
                print("    warn: ", m)
    return 1 if any(r["errors"] for r in res) else 0


if __name__ == "__main__":
    sys.exit(guarded(main))
