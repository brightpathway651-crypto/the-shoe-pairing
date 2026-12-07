"""Hand a project over to another Claude account (same computer or another one): keep HANDOFF.md current in the
project folder, so a new session that cannot see the old chat continues from the same step.

HANDOFF.md holds: where the work stands (site phases, each page's last passed phase, the next step and its command),
HOLDs and open inputs, the last decisions and notes, the last exchange of the chat, recent script runs, the standing
rules from memory that apply to this project, a map of the project's files, what the other computer needs (key and
sign-in names only, never values) and the skills version. A short marked section in the project's CLAUDE.md tells
every new session to read it first. HANDOFF.md is rewritten, never appended: it is always the latest state.

Usage:
  python handoff.py [--work <folder>]                write HANDOFF.md now (default: the project around the current folder)
  python handoff.py --note "text" [--work <folder>]  record a fact the next session needs, then rewrite
  python handoff.py --check [--work <folder>]        on the new account: age, version, moved folder, missing keys, aged data
  python handoff.py --init [--work <folder>]         give a folder without state.json a minimal one, then write
  python handoff.py --hook                           Stop-hook mode: reads the hook JSON on stdin; never fails, never prints
Written automatically by state.py, workorder.py and gate.py after every change, and by the Stop hook after every reply.
Off when SKILLS_NO_HANDOFF is set (selftest).
Exit codes: 0 done, 2 bad input (not in hook mode).
"""
import argparse
import datetime
import glob
import json
import os
import re
import socket
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SHARED = os.path.normpath(os.path.join(HERE, ".."))
# SKILLS_DATA_DIR / SKILLS_MEMORY_GLOB: test overrides only (selftest never touches the real files)
DATA = os.environ.get("SKILLS_DATA_DIR") or os.path.join(os.path.expanduser("~"), ".claude", "skills-data")
MEMORY_GLOB = os.environ.get("SKILLS_MEMORY_GLOB") or os.path.join(os.path.expanduser("~"), ".claude", "projects", "*", "memory", "*.md")
SESSIONS = os.path.join(DATA, "handoff-sessions.json")
START, END = "<!-- handoff:start -->", "<!-- handoff:end -->"
PHASE_ORDER = ["2", "3", "4", "5", "6", "7", "8"]
SKIP_DIRS = {"pages", "serp", "serp-raw", "competitors", "cards", "inputs", "baselines", "__pycache__", ".git", "node_modules"}


def now():
    return datetime.datetime.now().replace(microsecond=0)


def version():
    try:
        return open(os.path.join(SHARED, "VERSION"), encoding="utf-8").read().strip()
    except OSError:
        return "unknown"


def find_project(start, levels=4):
    d = os.path.abspath(start)
    for _ in range(levels):
        if os.path.isfile(os.path.join(d, "state.json")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            break
        d = parent
    return None


def jload(path, default):
    try:
        return json.load(open(path, encoding="utf-8-sig"))
    except (OSError, ValueError):
        return default


def jsonl_tail(path, n):
    try:
        lines = open(path, encoding="utf-8").read().splitlines()[-n:]
    except OSError:
        return []
    out = []
    for ln in lines:
        try:
            out.append(json.loads(ln))
        except ValueError:
            pass
    return out


def append_jsonl(path, obj):
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(obj, ensure_ascii=False) + "\n")


# ---------------------------------------------------------------- content
def page_rows(work, state):
    rows = []
    slugs = list((state.get("pages") or {}).keys())
    for wo_path in glob.glob(os.path.join(work, "pages", "*", "workorder.json")):
        s = (jload(wo_path, {}) or {}).get("slug")
        if s and s not in slugs:
            slugs.append(s)
    for slug in slugs:
        sp = (state.get("pages") or {}).get(slug, {})
        pid = "hub" if slug.strip("/") == "" else slug.strip("/").replace("/", "__")
        wo = jload(os.path.join(work, "pages", pid, "workorder.json"), None)
        phases = (wo or {}).get("phases") or sp.get("phases") or {}
        done = [p for p in PHASE_ORDER if (phases.get(p) or {}).get("status") in ("done", "skipped")]
        nxt = next((p for p in PHASE_ORDER if (phases.get(p) or {}).get("status") not in ("done", "skipped")), None)
        status_n = (phases.get(nxt) or {}).get("status", "pending") if nxt else ""
        hold = sp.get("hold") or (wo or {}).get("hold")
        rows.append({"slug": slug, "role": sp.get("role") or ((wo or {}).get("map_row") or {}).get("role", ""),
                     "last": done[-1] if done else "-", "next": nxt, "next_status": status_n, "hold": hold,
                     "wo": bool(wo), "open": (wo or {}).get("open_inputs") or []})
    return rows


def build_order(work):
    """Slugs in the order of the Phase 1 exit's build-order section (the plan's ROI order), if it exists."""
    try:
        txt = open(os.path.join(work, "phase-1-exit.md"), encoding="utf-8").read()
    except OSError:
        return []
    m = re.search(r"^#+ *Build-order[^\n]*\n(.*?)(?=^#+ |\Z)", txt, re.M | re.S)
    if not m:
        return []
    out = []
    for item in re.findall(r"^\s*\d+\.\s+(.*)$", m.group(1), re.M):  # numbered build-order lines only
        found = re.findall(r"(?<![\w/])(/(?:[a-z0-9-]+/)+)", item)
        if re.match(r"/\s", item):  # the hub written as a bare "/" at the start of the item
            found.insert(0, "/")
        for s in found:
            if s not in out:
                out.append(s)
    return out


def next_step(state, rows):
    sp = state.get("site_phases") or {}
    for p in ("0", "1"):
        if (sp.get(p) or {}).get("status") != "done":
            return f"Site Phase {p} ({'diagnose and validate' if p == '0' else 'site plan and map.json'})", None
    for r in rows:
        if r["hold"] or r["role"] == "footer":
            continue
        if r["next"]:
            cmd = f"resume page {r['slug']}" if r["wo"] else f"run page {r['slug']} phases {r['next']}-8"
            blocked = " (blocked: read its gate.json first)" if r["next_status"] == "blocked" else ""
            return f"{r['slug']}: Phase {r['next']}{blocked}", cmd
    held = [r["slug"] for r in rows if r["hold"]]
    if held:
        return "Every page not on HOLD is done; waiting on the operator for: " + ", ".join(held), None
    foot = [r["slug"] for r in rows if r["role"] == "footer" and r["next"]]
    if foot:
        return "Content pages are done or on HOLD; footer pages still to build: " + ", ".join(foot), None
    return "All recorded pages are done (Phase 8). Next: publish steps, Phase 8b baseline, or Phase 9 monitoring.", None


def memory_rules(work, state):
    names = {os.path.basename(work).lower()}
    dom = str((state.get("intake") or {}).get("domain", "")).lower().strip()
    site = str((state.get("intake") or {}).get("site_name", "")).lower()
    if dom and not dom.startswith(("not bought", "none")):
        d = dom.split()[0]
        names.update({d, d.split(".")[0]})
    site = site.split("(")[0].strip()
    if site:
        names.add(site)  # the whole name ("fire number calc"), never its first word alone
    names.update({n.split(".")[0] for n in list(names) if "." in n})
    names = {n for n in names if len(n) >= 5}
    general, project = [], []
    # project names known from memory file names (project_samplecalc.md -> "samplecalc"); long ones only,
    # so generic words ("local", "skills") never hide a rule
    markers = {os.path.basename(f)[8:-3].split("-")[0].lower() for f in glob.glob(MEMORY_GLOB)
               if os.path.basename(f).startswith("project_")}
    markers = {m for m in markers if len(m) >= 8}
    for f in sorted(glob.glob(MEMORY_GLOB)):
        base = os.path.basename(f)
        if base.upper() == "MEMORY.MD":
            continue
        try:
            txt = open(f, encoding="utf-8").read()
        except OSError:
            continue
        body = re.sub(r"^---.*?---\s*", "", txt, flags=re.S).strip()
        if base.startswith(("feedback_", "user_")):
            # scope comes from the note's one-line description: a rule is project-specific only when the description
            # names a site or project (bodies often use a site as an example)
            dm = re.search(r"^description:\s*(.*)$", txt, re.M)
            low = (dm.group(1) if dm else txt.split(chr(10), 1)[0]).lower()
            doms = set(re.findall(r"[a-z0-9-]{3,}\.(?:com|net|org|pro|games|io|app|co|tube)", low))
            others = {m for m in markers if m in low and not any(n and (m in n or n in m) for n in names)}
            mine = any(n in low for n in names)
            if (doms or others) and not mine:
                continue  # a rule written for another named site or project
            general.append((base, body))
        else:
            # a project note belongs here when its file name or description names this project as a whole word
            dm = re.search(r"^description:\s*(.*)$", txt, re.M)
            head = (base[8:-3].replace("-", " ") + " " + base[8:-3] + " " + (dm.group(1) if dm else "")).lower()
            if any(re.search(r"(?<![a-z0-9])" + re.escape(n) + r"(?![a-z0-9])", head) for n in names):
                project.append((base, body))
    return project, general


def rule_line(body):
    """First meaningful line of a memory note, for the one-line index in HANDOFF.md."""
    for ln in body.splitlines():
        ln = ln.strip().lstrip("#-* ").strip()
        if ln:
            return ln[:180]
    return ""


def render_rules(work, state):
    project, general = memory_rules(work, state)
    L = ["# Rules for this project", "",
         "Copied automatically from the memory notes of the account that wrote `HANDOFF.md`; rewritten with it. "
         "They apply on any account and computer.", ""]
    for title, items in (("## Project notes", project), ("## General rules", general)):
        L += [title]
        for name, body in items:
            L += ["", f"### {name[:-3]}", "", body]
        L.append("")
    return chr(10).join(L)


def file_map(work):
    out = []
    known = {"intake-brief.md": "site decisions made once (brand, market, schema, niche pack)",
             "state.json": "site phases, pages and their phases, HOLDs, open inputs, decisions",
             "map.json": "every planned page: role, parent, canonical query, links",
             "phase-0-exit.md": "Phase 0 result (niche, competitors, path to #1)",
             "phase-1-exit.md": "Phase 1 result (page table, templates, build order)",
             "handoff-log.jsonl": "one line per script run", "HANDOFF-rules.md": "full text of the memory rules HANDOFF.md lists", "handoff-notes.jsonl": "notes recorded with --note"}
    for name in sorted(os.listdir(work)):
        p = os.path.join(work, name)
        if name in ("HANDOFF.md", "CLAUDE.md") or name.startswith("."):
            continue
        if os.path.isdir(p):
            if name == "pages":
                ids = sorted(d for d in os.listdir(p) if os.path.isdir(os.path.join(p, d)))
                out.append(f"- `pages/` ({len(ids)} page folders): each `pages/<id>/` holds `workorder.json` and one folder per phase "
                           "(`p2-research/` research + snapshots, `p3-brief/`, `p4-draft/draft.md`, `p5-schema/` ... `p8-audit/`, each with `gate.json`).")
            elif name not in SKIP_DIRS or name in ("serp", "competitors", "baselines"):
                n = sum(len(fs) for _, _, fs in os.walk(p))
                out.append(f"- `{name}/` ({n} files)")
            continue
        out.append(f"- `{name}`" + (f": {known[name]}" if name in known else ""))
    return out


def needs(work):
    env_keys = []
    try:
        env_keys = [ln.split("=", 1)[0].strip() for ln in open(os.path.join(DATA, ".env"), encoding="utf-8")
                    if "=" in ln and not ln.lstrip().startswith("#")]
    except OSError:
        pass
    sites = list((jload(os.path.join(DATA, "sites.json"), {}) or {}).keys())
    text = ""
    for f in glob.glob(os.path.join(work, "*.md"))[:40]:
        try:
            text += open(f, encoding="utf-8", errors="replace").read(20000).lower()
        except OSError:
            pass
    signins = [n for k, n in (("search console", "Google Search Console"), ("gsc", "Google Search Console"),
                              ("wp-admin", "WordPress admin of the site"), ("wordpress", "WordPress admin of the site"),
                              ("rankytools", "RankyTools"), ("semrush", "RankyTools / Semrush"), ("clarity", "Microsoft Clarity"))
               if k in text]
    return sorted(set(env_keys)), sites, sorted(set(signins))


def models():
    c = jload(os.path.join(SHARED, "contracts", "seo-aeo.json"), {})
    m = {p: v.get("model") for p, v in (c.get("phases") or {}).items() if v.get("model")}
    if not m:
        return ""
    groups = {}
    for p, mod in m.items():
        groups.setdefault(mod, []).append(p)
    return "; ".join(f"phases {','.join(sorted(ps))} on {mod}" for mod, ps in groups.items())


def render(work, exchange=None):
    state = jload(os.path.join(work, "state.json"), {}) or {}
    intake = state.get("intake") or {}
    rows = page_rows(work, state)
    order = build_order(work)
    if order:
        rank = {sl: i for i, sl in enumerate(order)}
        rows.sort(key=lambda r: (r["role"] == "footer", rank.get(r["slug"], len(rank))))
    step, cmd = next_step(state, rows)
    t = now()
    L = [f"# HANDOFF: {intake.get('site_name') or os.path.basename(work)}", "",
         f"Written {t:%Y-%m-%d %H:%M} on {socket.gethostname()} | skills version {version()} | folder `{work}`", "",
         "A new session cannot see the old chat. Read this file, run `SK handoff --check`, then continue from **Next step**.",
         "Never re-decide what is under Decisions; ask the operator only for what is under Waiting on the operator.", "",
         "## Next step", f"- {step}"]
    if cmd:
        L.append(f"- Command: `{cmd}`")
    sp = state.get("site_phases") or {}
    L += ["", "## Where the work stands",
          "- Site phases: " + (", ".join(f"{p} {v.get('status')}" for p, v in sorted(sp.items())) or "none recorded")]
    if rows:
        L += ["", "| Page | Role | Last passed | Next | HOLD |", "|---|---|---|---|---|"]
        for r in rows:
            nx = "footer page" if r["role"] == "footer" and r["next"] else (r["next"] or "done")
            L.append(f"| {r['slug']} | {r['role']} | {r['last']} | {nx}{' (' + r['next_status'] + ')' if r['next_status'] not in ('', 'pending') else ''} | {r['hold'] or ''} |")
    waits = list(dict.fromkeys((state.get("inputs_open") or []) + [x for r in rows for x in r["open"] if x and x != "..."]))
    L += ["", "## Waiting on the operator"] + ([f"- {w}" for w in waits[:25]] or ["- nothing recorded"])
    decs = state.get("decisions") or []
    L += ["", "## Decisions (latest 10)"] + ([f"- {d.get('date', '')}: {d.get('text', d)}" if isinstance(d, dict) else f"- {d}" for d in decs[-10:]] or ["- none recorded"])
    notes = jsonl_tail(os.path.join(work, "handoff-notes.jsonl"), 10)
    L += ["", "## Notes for the next session (latest 10)"] + ([f"- {n.get('at', '')}: {n.get('text', '')}" for n in notes] or ["- none"])
    ex = exchange or jload(os.path.join(work, "handoff-exchange.json"), None)
    if ex:
        L += ["", f"## Last exchange ({ex.get('at', '')})", "", "**Operator:**", "", "> " + ex.get("user", "").replace("\n", "\n> "),
              "", "**Claude:**", "", "> " + ex.get("assistant", "").replace("\n", "\n> ")]
    runs = jsonl_tail(os.path.join(work, "handoff-log.jsonl"), 15)
    if runs:
        L += ["", "## Recent script runs (latest 15)"] + [f"- {r.get('at', '')} `{r.get('script', '')}` exit {r.get('exit', '')} {r.get('args', '')}" for r in runs]
    mm = models()
    if mm:
        L += ["", "## Models", f"- The page runner uses: {mm}. On an account without Opus, heavy phases (research, writing, audit) lose quality: switch before running them."]
    project, general = memory_rules(work, state)
    L += ["", "## Rules for this project",
          "Copied from memory (memory does not travel to another account or computer). Full text: `HANDOFF-rules.md`; "
          "read it before writing, designing or publishing anything."]
    for name, body in project + general:
        L.append(f"- {'project' if (name, body) in project else 'rule'}: {name[:-3]} — {rule_line(body)}")
    if not project and not general:
        L.append("- no memory notes found")
    env_keys, sites, signins = needs(work)
    L += ["", "## What the next computer needs (names only)",
          f"- Python 3.12+ and the skills (personal `~/.claude/skills` or the seo-site-suite plugin) at version {version()} or newer.",
          f"- `~/.claude/skills-data/.env` keys: {', '.join(env_keys) or 'none on this computer'} (values typed by the operator).",
          f"- `~/.claude/skills-data/sites.json` site keys: {', '.join(sites) or 'none on this computer'}.",
          f"- Browser sign-ins this project mentions: {', '.join(signins) or 'none found'}."]
    L += ["", "## Where things are"] + file_map(work) + [
          "- Skills: `~/.claude/skills/<skill>/SKILL.md` (personal) or the seo-site-suite plugin. `SK <script>` = `python <skills>/_shared/scripts/<script>.py`; every script has `-h`.",
          "", f"_Rewritten automatically after every recorded change and every reply. Last: {t:%Y-%m-%d %H:%M}._", ""]
    return "\n".join(L)


def upsert_claude_md(work):
    p = os.path.join(work, "CLAUDE.md")
    block = (f"{START}\n## Continue this project\nBefore anything else: read `HANDOFF.md` in this folder and run "
             "`SK handoff --check` (`SK` = `python <skills>/_shared/scripts/<script>.py`). Then continue from its **Next step**. "
             "Record every decision with `SK state decision --text \"...\"` and any other fact the next session needs with "
             f"`SK handoff --note \"...\"` when it happens.\n{END}")
    old = open(p, encoding="utf-8").read() if os.path.isfile(p) else ""
    if START in old and END in old:
        new = old[:old.index(START)] + block + old[old.index(END) + len(END):]
    else:
        new = (old.rstrip("\n") + "\n\n" if old.strip() else "") + block + "\n"
    if new != old:
        open(p, "w", encoding="utf-8").write(new)


def write(work, exchange=None):
    """Rewrite HANDOFF.md and the CLAUDE.md section. Never raises (callers must not fail because of it)."""
    if os.environ.get("SKILLS_NO_HANDOFF"):
        return None
    try:
        work = os.path.abspath(work)
        if exchange:
            json.dump(exchange, open(os.path.join(work, "handoff-exchange.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        txt = render(work, exchange)
        tmp = os.path.join(work, "HANDOFF.md.tmp")
        open(tmp, "w", encoding="utf-8").write(txt)
        os.replace(tmp, os.path.join(work, "HANDOFF.md"))
        state = jload(os.path.join(work, "state.json"), {}) or {}
        rtmp = os.path.join(work, "HANDOFF-rules.md.tmp")
        open(rtmp, "w", encoding="utf-8").write(render_rules(work, state))
        os.replace(rtmp, os.path.join(work, "HANDOFF-rules.md"))
        upsert_claude_md(work)
        return os.path.join(work, "HANDOFF.md")
    except Exception:
        return None


def log_run(script, argv, code):
    """One line per script run inside a project (called from _common.guarded). Never raises."""
    if os.environ.get("SKILLS_NO_HANDOFF") or os.environ.get("SKILLS_HANDOFF_CHILD") or script in ("handoff", "selftest"):
        return
    try:
        w = None
        if "--work" in argv:
            i = argv.index("--work")
            w = argv[i + 1] if i + 1 < len(argv) else None
        work = find_project(w or os.getcwd())
        if not work:
            return
        args = " ".join(a for a in argv if not re.search(r"(?i)pass|token|secret|key=", a))[:160]
        append_jsonl(os.path.join(work, "handoff-log.jsonl"), {"at": f"{now():%Y-%m-%d %H:%M}", "script": script, "exit": code, "args": args})
    except Exception:
        pass


# ---------------------------------------------------------------- check
def check(work):
    hp = os.path.join(work, "HANDOFF.md")
    lines = []
    if not os.path.isfile(hp):
        print("No HANDOFF.md in this folder yet: run `SK handoff` (or `--init` for a folder without state.json).")
        return 0
    txt = open(hp, encoding="utf-8").read()
    m = re.search(r"Written (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) on (\S+) \| skills version (\S+)", txt)
    if m:
        when = datetime.datetime.strptime(m.group(1), "%Y-%m-%d %H:%M")
        age = now() - when
        lines.append(f"Hand-off written {m.group(1)} on {m.group(2)} ({age.days} day(s) ago).")
        mine, theirs = version(), m.group(3)
        def vt(v):
            return tuple(int(x) for x in re.findall(r"\d+", v)[:3]) or (0,)
        if vt(mine) < vt(theirs):
            lines.append(f"WARNING: skills here are version {mine}, the hand-off was written with {theirs}. Update the plugin before continuing.")
        else:
            lines.append(f"Skills version here {mine} (hand-off {theirs}): ok.")
    st_path = os.path.join(work, "state.json")
    st = jload(st_path, None)
    if isinstance(st, dict):
        wf = (st.get("intake") or {}).get("work_folder")
        if wf and os.path.normcase(os.path.abspath(wf)) != os.path.normcase(work):
            st["intake"]["work_folder"] = work
            json.dump(st, open(st_path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
            lines.append(f"Folder moved: work_folder updated from {wf} to {work}.")
    want = re.search(r"\.env` keys: ([^\n(]+)", txt)
    have, sites_here, _ = needs(work)
    if want:
        need = [k.strip() for k in want.group(1).split(",") if k.strip() and "none" not in k]
        miss = [k for k in need if k not in have]
        lines.append("Missing .env keys here: " + ", ".join(miss) if miss else "All .env key names present.")
    want_s = re.search(r"sites\.json` site keys: ([^\n]+)", txt)
    if want_s:
        need_s = [k.strip().rstrip(".") for k in want_s.group(1).split(",") if k.strip() and "none" not in k]
        miss_s = [k for k in need_s if k not in sites_here]
        if miss_s:
            lines.append("Missing sites.json entries here: " + ", ".join(miss_s))
    th = jload(os.path.join(HERE, "rules", "thresholds.json"), {})
    ttl_serp = ((th.get("cache_ttl_s") or {}).get("serp") or {}).get("value", 604800) / 86400
    aged = []
    for f in glob.glob(os.path.join(work, "**", "serp", "*.json"), recursive=True):
        mm = re.match(r"(\d{4}-\d{2}-\d{2})_", os.path.basename(f))
        if mm and (now().date() - datetime.date.fromisoformat(mm.group(1))).days > ttl_serp:
            aged.append(os.path.relpath(f, work))
    if aged:
        lines.append(f"{len(aged)} SERP capture(s) older than {ttl_serp:g} days (refresh before relying on them), e.g. {aged[0]}")
    base = sorted(glob.glob(os.path.join(work, "baselines", "*", "index.json")))
    if base:
        lines.append(f"Latest drift baseline: {os.path.basename(os.path.dirname(base[-1]))}; run `SK baseline compare ... --live` before live work.")
    gsc = sorted(glob.glob(os.path.join(work, "**", "*Performance*.zip"), recursive=True) + glob.glob(os.path.join(work, "**", "gsc*", "*"), recursive=True))
    if gsc:
        lines.append(f"Search Console exports found ({len(gsc)}): data ends at the export date; export again for current numbers.")
    print("\n".join(lines) or "Hand-off checked: nothing to report.")
    return 0


# ---------------------------------------------------------------- hook
def last_exchange(transcript):
    user, assistant = "", ""
    try:
        lines = open(transcript, encoding="utf-8", errors="replace").read().splitlines()[-400:]
    except OSError:
        return None
    for ln in lines:
        try:
            e = json.loads(ln)
        except ValueError:
            continue
        msg = e.get("message") or {}
        role = msg.get("role") or e.get("type")
        content = msg.get("content")
        if isinstance(content, list):
            text = " ".join(c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") == "text")
        else:
            text = content if isinstance(content, str) else ""
        text = text.strip()
        if not text or text.startswith("<"):
            continue
        if role == "user":
            user = text
        elif role == "assistant":
            assistant = text
    if not (user or assistant):
        return None
    cut = lambda s, n: s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + " [...]"
    return {"at": f"{now():%Y-%m-%d %H:%M}", "user": cut(user, 1200), "assistant": cut(assistant, 2000)}


def changed_projects(root, depth=3):
    out = []
    root = os.path.abspath(root)
    base_depth = root.rstrip(os.sep).count(os.sep)
    for d, dirs, files in os.walk(root):
        if d.count(os.sep) - base_depth >= depth:
            dirs[:] = []
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".")]
        if "state.json" in files:
            hp = os.path.join(d, "HANDOFF.md")
            ht = os.path.getmtime(hp) if os.path.isfile(hp) else 0
            stamps = [os.path.getmtime(os.path.join(d, "state.json"))]
            stamps += [os.path.getmtime(f) for f in glob.glob(os.path.join(d, "pages", "*", "workorder.json"))]
            stamps += [os.path.getmtime(f) for f in glob.glob(os.path.join(d, "pages", "*", "*", "gate.json"))]
            if max(stamps) > ht:
                out.append(d)
            dirs[:] = []  # a project's own subfolders are not separate projects
    return out


def hook():
    if os.environ.get("SKILLS_NO_HANDOFF"):
        return 0
    try:
        data = json.loads(sys.stdin.read() or "{}")
    except ValueError:
        data = {}
    try:
        cwd = data.get("cwd") or os.getcwd()
        sid = data.get("session_id", "")
        ex = last_exchange(data["transcript_path"]) if data.get("transcript_path") else None
        targets = changed_projects(cwd)
        own = find_project(cwd)
        if own and own not in targets:
            targets.append(own)
        sess = jload(SESSIONS, {}) or {}
        if not targets and sid and sess.get(sid) and os.path.isfile(os.path.join(sess[sid], "state.json")):
            targets = [sess[sid]]  # a talk-only reply: keep it with the project this session last worked on
        for w in targets:
            write(w, ex)
        if targets and sid:
            sess[sid] = targets[-1]
            os.makedirs(DATA, exist_ok=True)
            json.dump(dict(list(sess.items())[-200:]), open(SESSIONS, "w", encoding="utf-8"))
    except Exception:
        pass
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--work")
    ap.add_argument("--note")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--init", action="store_true")
    ap.add_argument("--hook", action="store_true")
    a = ap.parse_args()
    if a.hook:
        return hook()
    start = a.work or os.getcwd()
    work = os.path.abspath(start) if a.init else find_project(start)
    if a.init:
        sp = os.path.join(work, "state.json")
        if not os.path.isfile(sp):
            os.makedirs(work, exist_ok=True)
            json.dump({"schema": 1, "created": f"{now():%Y-%m-%d}", "updated": f"{now():%Y-%m-%d}",
                       "intake": {"site_name": os.path.basename(work), "work_folder": work},
                       "site_phases": {}, "pages": {}, "inputs_open": [], "decisions": []},
                      open(sp, "w", encoding="utf-8"), indent=2)
            print(f"created minimal state.json in {work}")
    if not work:
        print(f"no project here: no state.json in {start} or the folders above it (use --init to start one)")
        return 2
    if a.check:
        return check(work)
    if a.note:
        append_jsonl(os.path.join(work, "handoff-notes.jsonl"), {"at": f"{now():%Y-%m-%d %H:%M}", "text": a.note})
    p = write(work)
    print(f"HANDOFF.md written: {p}" if p else "HANDOFF.md not written (SKILLS_NO_HANDOFF is set or the folder is read-only)")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:  # the hook must never break a session
        if "--hook" in sys.argv:
            sys.exit(0)
        print(f"error: {e}")
        sys.exit(2)
