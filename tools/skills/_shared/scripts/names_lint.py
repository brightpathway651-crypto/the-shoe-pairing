"""Flag pipeline jargon and changeable values in file names, image names/titles/alt text and SEO titles.

Usage:
  python names_lint.py [PATH ...] [--list names.txt] [--csv seo.csv --column seo_title] [--allow-volatile version,year]
                       [--json]
  PATH             files or folders: every file NAME under them is checked (contents are not read)
  --list           text file, one name/title/alt text per line
  --csv/--column   a CSV column to check (repeat --column for several)
  --allow-volatile shapes allowed by this project's title policy (intake `title_volatile_policy`),
                   e.g. a market where version-in-title is the norm: --allow-volatile version

Rules: NAME-JARGON (hub, pillar, spoke, cluster, silo, gate, money page as a name part) and
NAME-VOLATILE (size, version, price, year or date baked into a name).
Exit codes: 0 pass, 1 findings at error level, 2 bad input.
"""
import argparse
import csv
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from _common import fail, guarded  # noqa: E402
from _findings import envelope, finding, report  # noqa: E402

VERSION = "1.0.0"
JARGON = re.compile(r"(?:^|[^a-z])(hub|pillar|spoke|cluster|silo|gate|money[-_ ]?page)(?:[^a-z]|$)", re.I)
VOLATILE = {
    "size": re.compile(r"\d+(?:[.,]\d+)?[-_ ]?(?:mb|gb|kb)\b", re.I),
    "version": re.compile(r"(?:^|[^a-z0-9])v?\d+[._]\d+(?:[._]\d+)*(?:[^a-z0-9]|$)", re.I),
    "price": re.compile(r"[$€£₹]\s?\d|\d+\s?(?:usd|eur|gbp|pkr|inr)\b", re.I),
    "year": re.compile(r"(?:^|[^0-9])20[2-3]\d(?:[^0-9]|$)"),
    "date": re.compile(r"\b20\d\d[-_]\d\d[-_]\d\d\b"),
}


def check(name, source, line, allow, out):
    stem = os.path.splitext(name)[0] if source == "file" else name
    m = JARGON.search(stem)
    if m:
        out.append(finding("error", "NAME-JARGON", line[0], line[1],
                           f"'{m.group(1)}' is pipeline vocabulary in a {source} name; describe the content instead",
                           evidence=name))
    for shape, rx in VOLATILE.items():
        if shape in allow:
            continue
        m = rx.search(stem)
        if m:
            out.append(finding("error", "NAME-VOLATILE", line[0], line[1],
                               f"{shape} value '{m.group(0).strip('-_ ')}' baked into a {source} name; it goes stale",
                               evidence=name))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="*")
    ap.add_argument("--list")
    ap.add_argument("--csv")
    ap.add_argument("--column", action="append", default=[])
    ap.add_argument("--allow-volatile", default="")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    allow = {x.strip() for x in a.allow_volatile.split(",") if x.strip()}
    unknown = allow - set(VOLATILE)
    if unknown:
        fail(f"--allow-volatile: unknown shape(s) {', '.join(sorted(unknown))} (known: {', '.join(VOLATILE)})")
    if not (a.paths or a.list or a.csv):
        fail("give PATH, --list or --csv")
    out, n = [], 0
    for p in a.paths:
        if not os.path.exists(p):
            fail(f"not found: {p}")
        walk = [(os.path.dirname(p), [], [os.path.basename(p)])] if os.path.isfile(p) else os.walk(p)
        for root, _, files in walk:
            for fn in files:
                n += 1
                check(fn, "file", (os.path.join(root, fn), None), allow, out)
    if a.list:
        for i, line in enumerate(open(a.list, encoding="utf-8-sig"), 1):
            if line.strip():
                n += 1
                check(line.strip(), "title", (a.list, i), allow, out)
    if a.csv:
        if not a.column:
            fail("--csv needs --column")
        rows = list(csv.DictReader(open(a.csv, encoding="utf-8-sig")))
        for c in a.column:
            if rows and c not in rows[0]:
                fail(f"column '{c}' not in {a.csv}")
        for i, r in enumerate(rows, 2):
            for c in a.column:
                if (r.get(c) or "").strip():
                    n += 1
                    check(r[c].strip(), "title", (a.csv, i), allow, out)
    env = envelope("names_lint", VERSION, out, inputs={"allow_volatile": sorted(allow), "checked": n})
    return report(env, a.json)


if __name__ == "__main__":
    sys.exit(guarded(main))
