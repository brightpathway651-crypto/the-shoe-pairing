"""Shared helpers for the skills script library. Standard library only."""
import json
import os
import re
import sys

COMMENT = re.compile(r"<!--.*?-->", re.S)
TOKEN = re.compile(r"\{\{[^}]*\}\}")
LINK = re.compile(r"\[([^\]]*)\]\(([^)]*)\)")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*$")


def read_text(path):
    with open(path, encoding="utf-8-sig", errors="replace") as f:
        return f.read().replace("\r\n", "\n")


def strip_markup(text, keep_link_syntax=True):
    """Remove HTML comments and {{tokens}}. Link syntax stays by default (word-count parity with `wc -w`)."""
    text = COMMENT.sub("", text)
    text = TOKEN.sub("", text)
    if not keep_link_syntax:
        text = LINK.sub(r"\1", text)
    return text


def wc_words(text):
    """Whitespace-separated word count after comments and tokens are removed (same as `wc -w`)."""
    return len(strip_markup(text).split())


def sections(text):
    """Split markdown into [(level, heading, body_text)]; text before the first heading has level 0."""
    out = [[0, "", []]]
    for line in strip_markup(text, keep_link_syntax=False).split("\n"):
        m = HEADING.match(line)
        if m:
            out.append([len(m.group(1)), m.group(2), []])
        else:
            out[-1][2].append(line)
    return [(lv, h, "\n".join(b)) for lv, h, b in out]


def segments(text):
    """Sentence-like segments: split on sentence ends, newlines and table pipes, so no n-gram spans a boundary."""
    text = strip_markup(text, keep_link_syntax=False)
    text = re.sub(r"[`*_>#|]+", "\n", text)
    parts = re.split(r"(?<=[.!?:;])\s+|\n+", text)
    return [p for p in (x.strip() for x in parts) if p]


def tokens(segment):
    return re.findall(r"[a-z0-9]+", segment.lower())


def ngram_set(text, n=6):
    grams = set()
    for seg in segments(text):
        t = tokens(seg)
        for i in range(len(t) - n + 1):
            grams.add(" ".join(t[i:i + n]))
    return grams


def ngram_counts(text, n=6):
    counts = {}
    for seg in segments(text):
        t = tokens(seg)
        for i in range(len(t) - n + 1):
            g = " ".join(t[i:i + n])
            counts[g] = counts.get(g, 0) + 1
    return counts


def emit(obj, as_json):
    if as_json:
        print(json.dumps(obj, indent=2, ensure_ascii=False))


def fail(msg, code=2):
    print("error: " + msg, file=sys.stderr)
    sys.exit(code)


def exists(path):
    return os.path.exists(path)


def unmsys(arg):
    """Git Bash rewrites a slug argument ("/" -> "C:/Program Files/Git/", "/p/" -> "P:/", "/x/" -> "X://"). Undo that so slugs survive any shell.
    Use it only on arguments that must be URL slugs (never on file paths)."""
    if arg is None:
        return arg
    m = re.match(r"^[A-Za-z]:[\\/]+Program Files[\\/]+Git(.*)$", arg)
    if m:
        rest = m.group(1).replace("\\", "/")
        return rest if rest.startswith("/") else "/" + rest
    m = re.match(r"^([A-Za-z]):[\\/]+([^:.]*)$", arg)
    if m:  # one-letter first segment turned into a drive
        rest = m.group(2).replace("\\", "/").strip("/")
        return "/" + m.group(1).lower() + ("/" + rest if rest else "") + "/"
    return arg


def labels(paths):
    """Unique display names for files: the shortest trailing path that tells them apart (a/index.md vs b/index.md)."""
    parts = [os.path.normpath(os.path.abspath(p)).replace("\\", "/").split("/") for p in paths]
    out = []
    for i, pp in enumerate(parts):
        depth = 1
        while depth < len(pp):
            name = "/".join(pp[-depth:])
            if sum(1 for q in parts if "/".join(q[-depth:]) == name) == 1:
                break
            depth += 1
        out.append("/".join(pp[-depth:]))
    return out


def _log_run(code):
    """One line per script run inside a project folder, for HANDOFF.md (handoff.py). Never raises."""
    try:
        import handoff
        handoff.log_run(os.path.splitext(os.path.basename(sys.argv[0]))[0], sys.argv[1:], code)
    except Exception:
        pass


def guarded(main):
    """Run main(); turn the usual input problems into one clear line and exit code 2 instead of a traceback."""
    try:
        rc = main()
        _log_run(rc or 0)
        return rc
    except SystemExit as e:
        _log_run(e.code if isinstance(e.code, int) else (0 if e.code is None else 2))
        raise
    except FileNotFoundError as e:
        fail(f"file not found: {e.filename or e}")
    except IsADirectoryError as e:
        fail(f"expected a file, got a folder: {e.filename}")
    except PermissionError as e:
        fail(f"cannot open: {e.filename or e}")
    except json.JSONDecodeError as e:
        fail(f"not valid JSON: {e}")
    except UnicodeError as e:
        fail(f"cannot read the file as text: {e}")
    except (ValueError, KeyError, IndexError, TypeError, OSError) as e:
        fail(f"bad input ({type(e).__name__}: {e})")
