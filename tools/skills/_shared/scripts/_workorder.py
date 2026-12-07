"""Page work-order library shared by workorder.py and gate.py. Standard library only.

A work order is pages/<page-id>/workorder.json inside a project work folder (architecture.md section 8.4).
Only workorder.py and gate.py write it; sub-agents never do. Writes are atomic (temp file + replace).
"""
import datetime
import json
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
CONTRACTS = os.path.normpath(os.path.join(HERE, "..", "contracts"))
AGENTS = os.path.normpath(os.path.join(HERE, "..", "agents"))
SCHEMA = "workorder/1"
PAGE_PHASES = ["2", "3", "4", "5", "6", "7", "8"]
DONE_LIKE = ("done", "skipped")


def now():
    return datetime.datetime.now().replace(microsecond=0).isoformat()


def page_id(slug):
    """'/' -> 'hub'; '/a/' -> 'a'; '/a/b/' -> 'a__b'."""
    s = slug.strip("/")
    return "hub" if not s else s.replace("/", "__")


def page_dir(work, slug):
    return os.path.join(work, "pages", page_id(slug))


def wo_path(work, slug):
    return os.path.join(page_dir(work, slug), "workorder.json")


def atomic_write(path, obj):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
    os.replace(tmp, path)


def load_wo(work, slug):
    p = wo_path(work, slug)
    if not os.path.isfile(p):
        raise FileNotFoundError(f"no work order for {slug} at {p}; create it with: workorder.py create --slug {slug}")
    wo = json.load(open(p, encoding="utf-8"))
    if wo.get("schema") != SCHEMA:
        raise ValueError(f"{p} is not a {SCHEMA} file")
    return wo


def save_wo(work, wo):
    wo["updated"] = now()
    atomic_write(wo_path(work, wo["slug"]), wo)
    try:  # keep HANDOFF.md current (phase started, passed, blocked, waived); never fails the command
        import handoff
        handoff.write(work)
    except Exception:
        pass


def load_contract(name):
    p = name if os.path.isfile(name) else os.path.join(CONTRACTS, name)
    if not os.path.isfile(p):
        raise FileNotFoundError(f"contract not found: {name}")
    return json.load(open(p, encoding="utf-8"))


def artifact_path(work, wo, phase, key, contract):
    """Adopted path if one was recorded, else the contract's default location inside the page folder."""
    ph = wo["phases"].get(phase, {})
    rec = (ph.get("artifacts") or {}).get(key)
    if rec:
        return rec if os.path.isabs(rec) else os.path.join(work, rec)
    spec = contract["phases"][phase]
    return os.path.join(page_dir(work, wo["slug"]), spec["dir"], spec["artifacts"][key]["file"])


def phase_dir(work, wo, phase, contract):
    return os.path.join(page_dir(work, wo["slug"]), contract["phases"][phase]["dir"])


def log(work, wo, action, **kw):
    line = {"ts": now(), "action": action, **kw}
    p = os.path.join(page_dir(work, wo["slug"]), "log.jsonl")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "a", encoding="utf-8") as f:
        f.write(json.dumps(line, ensure_ascii=False) + "\n")


def mirror_state(work, wo):
    """Copy page phase statuses into the site state.json (schema 1 or 2) so state.py show/next stay true."""
    sp = os.path.join(work, "state.json")
    if not os.path.isfile(sp):
        return False
    s = json.load(open(sp, encoding="utf-8"))
    pg = s.setdefault("pages", {}).setdefault(wo["slug"], {"role": wo.get("map_row", {}).get("role", ""), "phases": {}})
    pg["page_id"] = wo["page_id"]
    pg["workorder"] = os.path.relpath(wo_path(work, wo["slug"]), work).replace("\\", "/")
    for n, ph in wo["phases"].items():
        if ph.get("status") in ("done", "blocked", "skipped", "in_progress", "stale"):
            pg["phases"][n] = {"status": ph["status"], "date": (ph.get("finished") or ph.get("started") or now())[:10],
                               "exit": (ph.get("artifacts") or {}).get("exit", ""), "note": ph.get("skip_reason") or ""}
    s["updated"] = datetime.date.today().isoformat()
    atomic_write(sp, s)
    return True


def supersede(work, wo, phase, contract):
    """Move a phase's own-folder artifacts to _superseded/<timestamp>/ (adopted files outside the page folder are left alone)."""
    src = phase_dir(work, wo, phase, contract)
    if not os.path.isdir(src) or not os.listdir(src):
        return None
    dst = os.path.join(page_dir(work, wo["slug"]), "_superseded", now().replace(":", ""), os.path.basename(src))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.move(src, dst)
    return dst
