"""Find open placeholders in drafts or built HTML: {{tokens}}, [TBD], TODO, {URL_..}, [Insert ...], VERIFY marks,
lorem ipsum, and empty links (href="#", ](#), href="").

Usage:
  python placeholders.py PATH [PATH ...] [--stage draft|publish] [--open-inputs DF-1,DF-12] [--json]
  --stage        draft (default): every hit is info, counted. publish: every hit is an error.
  --open-inputs  operator-data tokens listed in the work order; at draft stage they stay info, at publish they are errors
Exit codes: 0 pass, 1 findings at error level (publish stage), 2 bad input.
"""
import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from _common import fail, guarded  # noqa: E402
from _findings import envelope, finding, report  # noqa: E402
from _text import md_files, read  # noqa: E402

VERSION = "1.0.0"
PATTERNS = [
    ("token", re.compile(r"\{\{[^}]*\}\}")),
    ("url-token", re.compile(r"\{URL_[A-Z0-9_]*\}")),
    ("tbd", re.compile(r"\[(?:TBD|TODO|TK|XX+)\]|\bTBD\b|\bTODO\b|\bFIXME\b")),
    ("insert", re.compile(r"\[(?:Insert|Add|Your)\b[^\]]*\](?!\()", re.I)),  # a real link "[yoursite.com](url)" is not a slot
    ("verify-mark", re.compile(r"\bVERIFY\b|\[verify\]|\(verify\)")),
    ("lorem", re.compile(r"\blorem ipsum\b", re.I)),
    ("empty-link", re.compile(r"href=[\"'](?:#|)[\"']|\]\(\s*#?\s*\)")),
]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--stage", choices=["draft", "publish"], default="draft")
    ap.add_argument("--open-inputs", default="")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    try:
        files = md_files(a.paths, exts=(".md", ".markdown", ".txt", ".html", ".htm"))
    except FileNotFoundError as e:
        fail(f"not found: {e}")
    sev = "error" if a.stage == "publish" else "info"
    out, counts = [], {}
    for f in files:
        in_fence = False
        for i, line in enumerate(read(f).split("\n"), 1):
            if line.lstrip().startswith(("```", "~~~")):
                in_fence = not in_fence
                continue
            if in_fence:
                continue
            for kind, rx in PATTERNS:
                for m in rx.finditer(line):
                    counts[kind] = counts.get(kind, 0) + 1
                    out.append(finding(sev, "CONTENT-PLACEHOLDER", f, i, f"open {kind}: {m.group(0)}",
                                       evidence=line.strip()))
    env = envelope("placeholders", VERSION, out, inputs={"stage": a.stage, "checked": len(files)},
                   detail={"counts": counts, "total": sum(counts.values()), "open_inputs": a.open_inputs.split(",") if a.open_inputs else []})
    return report(env, a.json)


if __name__ == "__main__":
    sys.exit(guarded(main))
