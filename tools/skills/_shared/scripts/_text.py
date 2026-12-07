"""Line-preserving text helpers for check scripts. Standard library only.

prose_lines(text) yields (line_number, cleaned_line) for reader-visible prose in markdown:
YAML frontmatter, fenced code, HTML comments and inline code are blanked; link and image
URLs are removed (anchor/alt text kept); HTML tags are stripped. Line numbers stay true to the file.
"""
import glob
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
PACKS_DIR = os.path.normpath(os.path.join(HERE, "..", "niche-packs"))

INLINE_CODE = re.compile(r"`[^`\n]*`")
IMAGE = re.compile(r"!\[([^\]]*)\]\([^)]*\)")
LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
TAG = re.compile(r"<[^>\n]+>")
TOKEN = re.compile(r"\{\{[^}]*\}\}")


def read(path):
    with open(path, encoding="utf-8-sig", errors="replace") as f:
        return f.read().replace("\r\n", "\n")


def prose_lines(text, keep_tokens=False):
    lines = text.split("\n")
    out = []
    in_fence = False
    in_comment = False
    start = 0
    if lines and lines[0].strip() == "---":
        for j in range(1, min(len(lines), 200)):
            if lines[j].strip() == "---":
                start = j + 1
                break
    for i, raw in enumerate(lines, 1):
        if i <= start:
            continue
        s = raw
        if s.lstrip().startswith(("```", "~~~")):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        if in_comment:
            if "-->" in s:
                s = s.split("-->", 1)[1]
                in_comment = False
            else:
                continue
        s = re.sub(r"<!--.*?-->", "", s)
        if "<!--" in s:
            s = s.split("<!--", 1)[0]
            in_comment = True
        s = INLINE_CODE.sub(" ", s)
        s = IMAGE.sub(r"\1", s)
        s = LINK.sub(r"\1", s)
        s = TAG.sub(" ", s)
        if not keep_tokens:
            s = TOKEN.sub(" ", s)
        out.append((i, s))
    return out


def md_files(paths, exts=(".md", ".markdown", ".txt")):
    """Expand files and folders (recursive) into a sorted list of text files."""
    files = []
    for p in paths:
        if os.path.isdir(p):
            for e in exts:
                files += glob.glob(os.path.join(p, "**", "*" + e), recursive=True)
        elif os.path.isfile(p):
            files.append(p)
        else:
            raise FileNotFoundError(p)
    return sorted(set(os.path.abspath(f) for f in files))


def load_packs(names):
    """Load niche packs; 'generic' is always first. Unknown names raise ValueError."""
    order = ["generic"] + [n for n in names if n and n != "generic"]
    packs = []
    for n in order:
        f = os.path.join(PACKS_DIR, n, "pack.json")
        if not os.path.isfile(f):
            known = sorted(os.listdir(PACKS_DIR)) if os.path.isdir(PACKS_DIR) else []
            raise ValueError(f"unknown niche pack '{n}' (known: {', '.join(k for k in known if not k.endswith('.md'))})")
        packs.append(json.load(open(f, encoding="utf-8")))
    return packs


def load_allow(path):
    """Allow file: one entry per line 'RULE<TAB or 2+ spaces>text-or-regex  # reason'. A reason is required."""
    allow = []
    if not path:
        return allow
    for n, line in enumerate(open(path, encoding="utf-8-sig"), 1):
        line = line.rstrip("\n")
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if "#" not in line:
            raise ValueError(f"{path}:{n}: allow entry needs a '# reason'")
        body = line.split("#", 1)[0].rstrip()
        parts = re.split(r"\t+| {2,}", body, maxsplit=1)
        if len(parts) != 2:
            raise ValueError(f"{path}:{n}: expected 'RULE  text'")
        allow.append((parts[0].strip(), re.compile(parts[1].strip(), re.I)))
    return allow


def allowed(allow, rule, text):
    return any((r == rule or r == "*") and rx.search(text) for r, rx in allow)
