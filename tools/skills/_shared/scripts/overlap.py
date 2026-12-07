"""Internal duplication and competitor overlap by shared n-grams (default 6 consecutive words).

Usage:
  python overlap.py page1.md page2.md ... [--n 6] [--external comp1.txt --external comp2.txt ...] [--max 0] [--show 3] [--allow-phrase "Quoted Source Title"] [--json]

Pairwise: counts the n-grams two of YOUR pages share (the internal-duplication pass).
--external FILE: the same count against saved competitor text (one text file per competitor page); repeat the flag for more files.
Repeats: n-grams that occur more than once inside a single page.
N-grams never span a sentence, line or table-cell boundary, so a run cannot be created by two unrelated sentences meeting.
Comments, {{tokens}} and link URLs are ignored. Exit code 1 if any pair or repeat count is above --max.
"""
import argparse
import itertools
import json
import re
import os
import sys

sys.path.insert(0, __file__.rsplit("scripts", 1)[0] + "scripts")
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass
from _common import fail, guarded, labels, ngram_counts, ngram_set, read_text, segments  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pages", nargs="+")
    ap.add_argument("--n", type=int, default=6)
    ap.add_argument("--external", action="append", default=[], metavar="FILE", help="competitor text file; repeat the flag for more files")
    ap.add_argument("--max", type=int, default=0)
    ap.add_argument("--show", type=int, default=3)
    ap.add_argument("--allow-phrase", action="append", default=[], metavar="TEXT",
                    help="a quoted source title or brand phrase that may appear in several texts; runs inside it are not counted (repeatable)")
    ap.add_argument("--skeleton", action="store_true",
                    help="also compare sentence skeletons across pages: capitalized words and numbers are masked, so a template "
                         "sentence with only the proper noun swapped is caught (CONTENT-TEMPLATE-SENTENCE)")
    ap.add_argument("--skeleton-min", type=int, default=8, help="minimum words in a sentence for the skeleton check")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    real = [os.path.normcase(os.path.abspath(p)) for p in a.pages]
    if len(set(real)) != len(real):
        fail("the same page file was given twice")
    texts = {name: read_text(p) for name, p in zip(labels(a.pages), a.pages)}
    def drop(text):  # a quoted source title is cut out and replaced by a sentence break, so no run can include it
        for ph in a.allow_phrase:
            text = re.sub(re.escape(ph), " . ", text, flags=re.I)
        return text

    allowed = set()
    texts = {k: drop(v) for k, v in texts.items()}
    sets = {k: ngram_set(v, a.n) for k, v in texts.items()}
    out = {"n": a.n, "pairs": [], "external": [], "repeats": []}
    bad = 0
    for x, y in itertools.combinations(sets, 2):
        shared = sorted(sets[x] & sets[y])
        out["pairs"].append({"a": x, "b": y, "shared": len(shared), "examples": shared[:a.show]})
        bad += 1 if len(shared) > a.max else 0
    for ext in a.external:
        et = ngram_set(drop(read_text(ext)), a.n)
        for k, s in sets.items():
            shared = sorted(s & et)
            out["external"].append({"page": k, "against": os.path.basename(ext), "shared": len(shared), "examples": shared[:a.show]})
            bad += 1 if len(shared) > a.max else 0
    for k, v in texts.items():
        reps = sorted(g for g, c in ngram_counts(v, a.n).items() if c > 1 and g not in allowed)
        out["repeats"].append({"page": k, "repeated": len(reps), "examples": reps[:a.show]})
        bad += 1 if len(reps) > a.max else 0
    if a.skeleton:
        seen = {}
        for k, v in texts.items():
            for seg in segments(v):
                words = seg.split()
                if len(words) < a.skeleton_min:
                    continue
                masked = []
                for i, w in enumerate(words):
                    core = re.sub(r"[^\w']", "", w)
                    if not core:
                        continue
                    x = "X" if (re.search(r"\d", core) or (i > 0 and core[0].isupper())) else core.lower()
                    if not (x == "X" and masked and masked[-1] == "X"):
                        masked.append(x)
                key = " ".join(masked)
                if key.count("X") == 0:
                    continue  # identical sentences are already counted by the n-gram pass
                seen.setdefault(key, {}).setdefault(k, seg)
        out["skeletons"] = [{"skeleton": key, "pages": sorted(pg), "example": next(iter(pg.values()))[:160]}
                            for key, pg in sorted(seen.items()) if len(pg) > 1]
        bad += 1 if len(out["skeletons"]) > a.max else 0
    if a.json:
        print(json.dumps(out, indent=2))
    else:
        print(f"{a.n}-word runs shared between your pages (allowed: {a.max}):")
        for r in out["pairs"]:
            print(f"  {r['a']:26} | {r['b']:26} {r['shared']:3}" + (f"   e.g. {r['examples']}" if r["shared"] else ""))
        for r in out["external"]:
            print(f"  EXTERNAL {r['page']:22} vs {r['against']:22} {r['shared']:3}" + (f"   e.g. {r['examples']}" if r["shared"] else ""))
        for r in out["repeats"]:
            if r["repeated"]:
                print(f"  REPEATS inside {r['page']}: {r['repeated']}  e.g. {r['examples']}")
        for r in out.get("skeletons", []):
            print(f"  TEMPLATE SENTENCE in {len(r['pages'])} pages {r['pages']}: {r['example']}")
        print("pairs checked:", len(out["pairs"]), "| result:", "FAIL" if bad else "CLEAR")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(guarded(main))
