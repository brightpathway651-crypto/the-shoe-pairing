"""Check heading structure of a markdown draft or a rendered HTML page.

Usage:
  python heading_lint.py FILE [FILE ...] [--fragment] [--json]
  FILE        .md (markdown headings) or .html/.htm (h1-h6 tags)
  --fragment  the file is a section, not a page: no H1 rule

Rules:
  CONTENT-H1-COUNT          a page must have exactly one H1                                  (error)
  CONTENT-HEADING-SKIP      a heading jumps more than one level down (H2 -> H4)              (error)
  CONTENT-LEAD-PLACEHOLDER  the first sentence under an H2 is empty, a token, [TBD] or a question (R23) (error)
  CONTENT-HEADING-FORM      count of question-form vs statement-form H2/H3 headings (R22)    (info)
Exit codes: 0 pass, 1 findings at error level, 2 bad input.
"""
import argparse
import os
import re
import sys
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from _common import fail, guarded  # noqa: E402
from _findings import envelope, finding, report  # noqa: E402
from _text import prose_lines, read  # noqa: E402

VERSION = "1.0.0"
MD_HEAD = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
PLACEHOLDER = re.compile(r"^\s*(\{\{[^}]*\}\}|\[(?:tbd|todo|insert[^\]]*)\]|tbd|todo|\.\.\.|…)\s*[.:]?\s*$", re.I)


class Heads(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items, self.cur, self.after, self.buf = [], None, None, []

    def handle_starttag(self, tag, attrs):
        if re.fullmatch(r"h[1-6]", tag):
            self._close_after()
            self.cur = [int(tag[1]), "", self.getpos()[0]]
        elif tag in ("p", "li", "td") and self.after is not None and not self.buf:
            self.buf = [""]

    def handle_endtag(self, tag):
        if self.cur and tag == f"h{self.cur[0]}":
            self.items.append({"level": self.cur[0], "text": self.cur[1].strip(), "line": self.cur[2], "lead": None})
            self.after, self.cur, self.buf = len(self.items) - 1, None, []

    def handle_data(self, data):
        if self.cur:
            self.cur[1] += data
        elif self.after is not None and data.strip() and self.items[self.after]["lead"] is None:
            self.items[self.after]["lead"] = data.strip()

    def _close_after(self):
        self.after = None


def md_heads(text):
    items, cur = [], None
    for ln, line in prose_lines(text, keep_tokens=True):
        m = MD_HEAD.match(line)
        if m:
            cur = {"level": len(m.group(1)), "text": m.group(2), "line": ln, "lead": None}
            items.append(cur)
        elif cur is not None and cur["lead"] is None and line.strip():
            # a table under the heading is an answer in table form; keep a marker instead of its cells
            cur["lead"] = "[table]" if line.strip().startswith("|") else line.strip().lstrip("-*> ").strip()
    return items


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+")
    ap.add_argument("--fragment", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    out, detail = [], {}
    for f in a.files:
        if not os.path.isfile(f):
            fail(f"not found: {f}")
        text = read(f)
        if f.lower().endswith((".html", ".htm")):
            p = Heads()
            p.feed(text)
            heads = p.items
        else:
            heads = md_heads(text)
        h1 = [h for h in heads if h["level"] == 1]
        if not a.fragment and len(h1) != 1:
            out.append(finding("error", "CONTENT-H1-COUNT", f, h1[1]["line"] if len(h1) > 1 else None,
                               f"{len(h1)} H1 headings; a page needs exactly one"))
        prev = None
        for h in heads:
            if prev and h["level"] > prev + 1:
                out.append(finding("error", "CONTENT-HEADING-SKIP", f, h["line"],
                                   f"H{prev} -> H{h['level']} skips a level", evidence=h["text"]))
            prev = h["level"]
            if h["level"] == 2:
                lead = h["lead"] or ""
                nxt = heads.index(h) + 1
                # an H2 that opens straight into its H3 sub-sections is a container, not an empty lead
                container = not lead and nxt < len(heads) and heads[nxt]["level"] > 2
                if container:
                    continue
                if not lead or PLACEHOLDER.match(lead) or lead.endswith("?"):
                    out.append(finding("error", "CONTENT-LEAD-PLACEHOLDER", f, h["line"],
                                       "first sentence under this H2 must be a real answer (R23), not empty, a token or a question",
                                       evidence=f"{h['text']} | {lead[:120]}"))
        q = sum(1 for h in heads if h["level"] in (2, 3) and h["text"].rstrip().endswith("?"))
        s = sum(1 for h in heads if h["level"] in (2, 3)) - q
        detail[os.path.basename(f)] = {"headings": len(heads), "question_form": q, "statement_form": s}
        out.append(finding("info", "CONTENT-HEADING-FORM", f, None, f"H2/H3: {q} question-form, {s} statement-form (R22)"))
    env = envelope("heading_lint", VERSION, out, inputs={"checked": len(a.files)}, detail=detail)
    return report(env, a.json)


if __name__ == "__main__":
    sys.exit(guarded(main))
