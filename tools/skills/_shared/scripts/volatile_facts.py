"""Find changeable facts (version, size, hash, price, date, phone ... by shape, from the niche packs) and check the
single-source rule: a volatile fact is stated on its owner page only; other pages link to the owner.

Usage:
  python volatile_facts.py PATH [PATH ...] [--pack software-download,...] [--owner SHAPE=FILE ...] [--owner-all FILE]
                           [--allow allow.txt] [--json]
  PATH         markdown files or folders
  --pack       niche packs whose shapes apply ('generic' is always loaded)
  --owner      the page that owns a shape, e.g. --owner version=hub.md --owner file-size=hub.md (repeatable)
  --owner-all  this file owns every shape
  --allow      kept instances: RULE  regex  # reason

Rules:
  FACT-VOLATILE-NONOWNER  a non-owner page restates the owner's exact value (error), or states a volatile value
                          while no owner is declared for that shape (info)
  FACT-MISMATCH           a non-owner page states a different value of an owned shape (warning: the AI decides whether
                          it is the same fact, e.g. a product version, or a different one, e.g. an OS version)
  FACT-OWNER-CONFLICT     the owner page itself states two different values of one shape (warning)
  FACT-VAGUE-QUANTIFIER   a vaguer restatement such as "70+ engines" (warning)
Exit codes: 0 pass, 1 findings at error level, 2 bad input.
"""
import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from _common import fail, guarded  # noqa: E402
from _findings import envelope, finding, report  # noqa: E402
from _text import allowed, load_allow, load_packs, md_files, prose_lines, read  # noqa: E402

VERSION = "1.0.0"


def norm(v):
    return re.sub(r"\s+", "", v.lower())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--pack", default="")
    ap.add_argument("--owner", action="append", default=[])
    ap.add_argument("--owner-all")
    ap.add_argument("--allow")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    try:
        packs = load_packs([p.strip() for p in a.pack.split(",") if p.strip()])
        files = md_files(a.paths)
        allow = load_allow(a.allow)
    except (ValueError, FileNotFoundError) as e:
        fail(str(e))
    shapes = []
    for p in packs:
        for s in p["volatile_shapes"]:
            shapes.append((p["name"], s, re.compile(s["regex"], re.I)))
    names = {s["name"] for _, s, _ in shapes}
    owners = {}
    for o in a.owner:
        if "=" not in o:
            fail(f"--owner must be SHAPE=FILE, got '{o}'")
        k, v = o.split("=", 1)
        if k not in names:
            fail(f"--owner: unknown shape '{k}' (loaded: {', '.join(sorted(names))})")
        owners[k] = os.path.abspath(v)
    if a.owner_all:
        for n in names:
            owners.setdefault(n, os.path.abspath(a.owner_all))
    for v in set(owners.values()):
        if not os.path.isfile(v):
            fail(f"owner file not found: {v}")
        if v not in files:
            files.append(v)
    hits = {}  # (file, shape) -> [(line, value, text)]
    for f in files:
        for ln, line in prose_lines(read(f)):
            for pack, s, rx in shapes:
                for m in rx.finditer(line):
                    hits.setdefault((f, s["name"]), []).append((ln, m.group(0), line.strip(), s))
    out = []
    owner_vals = {}
    for shape, of in owners.items():
        vals = {norm(v) for _, v, _, _ in hits.get((of, shape), [])}
        owner_vals[shape] = vals
        if len(vals) > 1:
            out.append(finding("warning", "FACT-OWNER-CONFLICT", of, None,
                               f"owner page states {len(vals)} different {shape} values: {', '.join(sorted(vals))[:150]}"))
    for (f, shape), items in sorted(hits.items()):
        for ln, val, text, s in items:
            if s.get("vague"):
                rule, sev, msg = "FACT-VAGUE-QUANTIFIER", "warning", f"'{val}' is vaguer than an exact figure; state the owner's value or link to it"
            elif shape in owners:
                if f == owners[shape]:
                    continue
                if norm(val) in owner_vals.get(shape, set()):
                    rule, sev, msg = "FACT-VOLATILE-NONOWNER", "error", f"{shape} '{val}' restates the owner page's value; link to {os.path.basename(owners[shape])} instead"
                else:
                    rule, sev, msg = "FACT-MISMATCH", "warning", f"{shape} '{val}' differs from the owner's value(s) {', '.join(sorted(owner_vals.get(shape, []))) or '(none stated)'}"
            else:
                rule, sev, msg = "FACT-VOLATILE-NONOWNER", "info", f"{shape} '{val}' found; no owner page declared for {shape}"
            if allowed(allow, rule, text):
                continue
            out.append(finding(sev, rule, f, ln, msg, evidence=text))
    env = envelope("volatile_facts", VERSION, out,
                   inputs={"packs": [p["name"] for p in packs], "owners": owners, "checked": len(files)},
                   detail={"owner_values": {k: sorted(v) for k, v in owner_vals.items()}})
    return report(env, a.json)


if __name__ == "__main__":
    sys.exit(guarded(main))
