"""Flag voice defects in drafts: hype words, filler, recap transitions, hedges, self-narration,
verification exposure, observer voice, third-party subjects, jargon, and (by track) "unofficial" and first person.

Usage:
  python voice_lint.py PATH [PATH ...] [--pack banned,filler,...] [--track third-party-brand|own-brand|tool|local-service]
                       [--allow allow.txt] [--exclude GLOB] [--warnings-as-errors] [--json]
  PATH      markdown files or folders (recursive)
  --pack    comma list of pattern packs from rules/voice-patterns.json (default: the file's default_packs)
  --track   adds the track's packs (third-party-brand adds "unofficial" and "first-person")
  --allow   kept instances, one per line: RULE  regex  # reason   (reason required)
  --exclude glob of files to skip (e.g. *disclaimer* for the legal-page carve-out); repeatable

Every hit is a flag for the AI to judge in context. The script never edits a file.
Exit codes: 0 no error-level hits, 1 error-level hits, 2 bad input.
"""
import argparse
import fnmatch
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from _common import fail, guarded  # noqa: E402
from _findings import envelope, finding, report  # noqa: E402
from _text import allowed, load_allow, md_files, prose_lines, read  # noqa: E402

VERSION = "1.0.0"
RULES = os.path.join(HERE, "rules", "voice-patterns.json")
# Quoted spans (a README line, a UI label) are someone else's words; patterns with skip_quoted ignore them.
QUOTED = re.compile(r"\"[^\"\n]{1,200}\"|“[^”\n]{1,200}”")


def compile_packs(names):
    data = json.load(open(RULES, encoding="utf-8"))
    out = []
    for n in names:
        if n not in data["packs"]:
            fail(f"unknown pack '{n}' (known: {', '.join(sorted(data['packs']))})")
        for p in data["packs"][n]:
            flags = 0 if p.get("case_sensitive") else re.I
            out.append((n, p, re.compile(p["regex"], flags)))
    return out, data


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--pack")
    ap.add_argument("--track")
    ap.add_argument("--allow")
    ap.add_argument("--exclude", action="append", default=[])
    ap.add_argument("--warnings-as-errors", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    data = json.load(open(RULES, encoding="utf-8"))
    names = a.pack.split(",") if a.pack else list(data["default_packs"])
    if a.track:
        if a.track not in data["track_packs"]:
            fail(f"unknown track '{a.track}' (known: {', '.join(data['track_packs'])})")
        names += [n for n in data["track_packs"][a.track] if n not in names]
    pats, _ = compile_packs(names)
    try:
        allow = load_allow(a.allow)
        files = md_files(a.paths)
    except (ValueError, FileNotFoundError) as e:
        fail(str(e))
    files = [f for f in files if not any(fnmatch.fnmatch(os.path.basename(f), g) for g in a.exclude)]
    findings = []
    for f in files:
        for ln, line in prose_lines(read(f)):
            if not line.strip():
                continue
            is_question = line.strip().strip("*_#> ").rstrip("*_ ").endswith("?")
            unquoted = QUOTED.sub(" ", line)
            seen_spans = []
            for pack, p, rx in pats:
                if p.get("skip_questions") and is_question:
                    continue  # an FAQ question is the reader speaking, not the site
                for m in rx.finditer(unquoted if p.get("skip_quoted") else line):
                    if any(s <= m.start() < e for s, e, r in seen_spans if r == p["rule"]):
                        continue  # one finding per text span per rule (error pattern wins over its warning twin)
                    seen_spans.append((m.start(), m.end(), p["rule"]))
                    hit = m.group(0)
                    if allowed(allow, p["rule"], line):
                        continue
                    sev = "error" if (a.warnings_as_errors and p["severity"] == "warning") else p["severity"]
                    findings.append(finding(sev, p["rule"], f, ln, f"'{hit.strip()}' ({pack}): {p['why']}",
                                            evidence=line.strip()))
                    if p.get("line_start"):
                        break
    env = envelope("voice_lint", VERSION, findings, inputs={"packs": names, "track": a.track, "checked": len(files)})
    return report(env, a.json)


if __name__ == "__main__":
    sys.exit(guarded(main))
