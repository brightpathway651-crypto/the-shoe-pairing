"""Shared findings envelope and exit codes for every check script. Standard library only.

Schema "findings/1" (architecture.md section 2.1):
  {schema, tool, tool_version, ran_at, inputs, status, summary, findings[], detail}
Each finding: severity (error|warning|info), rule (AREA-NAME), file (absolute, forward slashes, or URL),
line (1-based or null), message; optional evidence (<=200 chars), page, fix_hint.

Exit codes (section 2.2):
  0 PASS     ran, no error-level findings (warnings allowed)
  1 FAIL     ran, at least one error-level finding
  2 BADINPUT bad input or usage (one 'error:' line on stderr, never a traceback)
  3 BLOCKED  could not check (network block, CAPTCHA, missing credentials, offline)

Rule: check scripts flag. They never rewrite content files and never make judgment calls.
"""
import datetime
import json
import os
import sys

SCHEMA = "findings/1"
PASS, FAIL, BADINPUT, BLOCKED = 0, 1, 2, 3
SEVERITIES = ("error", "warning", "info")
EVIDENCE_MAX = 200  # keeps findings files small enough for an orchestrator to read without loading pages


def norm_path(path):
    """Absolute forward-slash path; URLs pass through unchanged."""
    if not path or "://" in str(path):
        return path
    return os.path.abspath(str(path)).replace("\\", "/")


def finding(severity, rule, file, line, message, evidence=None, page=None, fix_hint=None):
    if severity not in SEVERITIES:
        raise ValueError(f"severity must be one of {SEVERITIES}, got {severity!r}")
    f = {"severity": severity, "rule": rule, "file": norm_path(file), "line": line, "message": message}
    if evidence is not None:
        f["evidence"] = str(evidence)[:EVIDENCE_MAX]
    if page is not None:
        f["page"] = page
    if fix_hint is not None:
        f["fix_hint"] = fix_hint
    return f


def envelope(tool, tool_version, findings, inputs=None, detail=None, blocked=False, bad_input=False):
    """Build the envelope; status is derived from the findings unless the check was blocked or the input bad."""
    errors = sum(1 for f in findings if f["severity"] == "error")
    warnings = sum(1 for f in findings if f["severity"] == "warning")
    infos = sum(1 for f in findings if f["severity"] == "info")
    if bad_input:
        status = "error"
    elif blocked:
        status = "blocked"
    else:
        status = "fail" if errors else "pass"
    return {
        "schema": SCHEMA,
        "tool": tool,
        "tool_version": tool_version,
        "ran_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "inputs": inputs or {},
        "status": status,
        "summary": {"errors": errors, "warnings": warnings, "info": infos,
                    "checked": (inputs or {}).get("checked")},
        "findings": findings,
        "detail": detail or {},
    }


def exit_code(env):
    return {"pass": PASS, "fail": FAIL, "error": BADINPUT, "blocked": BLOCKED}[env["status"]]


def print_text(env, out=sys.stdout):
    """Human-readable form: one line per finding, then a summary line."""
    for f in env["findings"]:
        loc = f["file"] + (f":{f['line']}" if f.get("line") else "")
        out.write(f"{f['severity'].upper():7} {f['rule']:28} {loc}  {f['message']}\n")
    s = env["summary"]
    out.write(f"{env['tool']}: {env['status']} ({s['errors']} error, {s['warnings']} warning, {s['info']} info)\n")


def report(env, as_json):
    """Print the envelope (JSON or text) and return the exit code."""
    try:  # Windows pipes/redirects default to cp1252: curly quotes in evidence came out unreadable (found 2026-11-11)
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass
    if as_json:
        print(json.dumps(env, indent=2, ensure_ascii=False))
    else:
        print_text(env)
    return exit_code(env)
