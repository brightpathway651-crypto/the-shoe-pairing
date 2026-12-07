#!/usr/bin/env python3
"""Collect design and brand guidance and compact it into one file the engine can be checked against.

    python -I scripts/design_research.py            download (cached), extract, write docs/design-research/
    python -I scripts/design_research.py --verify   every rule in the compact file must exist in its source
    python -I scripts/design_research.py --offline  reuse the cache only

What it does NOT do: understand the text. It keeps instruction sentences (do / don't / must / use / avoid ...),
so a person or agent still reviews the compact file before anything is wired. Downloads are text only, stored in a
temp folder, never executed. Python standard library only.
"""
import hashlib, html, json, os, re, sys, tempfile, urllib.request
from html.parser import HTMLParser

REPO = 'GoogleChrome/modern-web-guidance'
OUT = 'docs/design-research'
CACHE = os.path.join(tempfile.gettempdir(), 'design-research-cache')
# Extra public design sources with open licences (name -> url). Add more here.
EXTRA = {
    'web.dev Learn Design: typography (CC BY 4.0)': 'https://web.dev/learn/design/typography',
    'web.dev Learn Design: macro layouts (CC BY 4.0)': 'https://web.dev/learn/design/macro-layouts',
    'web.dev Learn Design: theming (CC BY 4.0)': 'https://web.dev/learn/design/theming',
    'web.dev Learn Design: icons (CC BY 4.0)': 'https://web.dev/learn/design/icons',
    'web.dev Learn Design: accessibility (CC BY 4.0)': 'https://web.dev/learn/design/accessibility',
    'GOV.UK Design System: layout (OGL)': 'https://design-system.service.gov.uk/styles/layout/',
    'GOV.UK Design System: colour (OGL)': 'https://design-system.service.gov.uk/styles/colour/',
    'GOV.UK Design System: spacing (OGL)': 'https://design-system.service.gov.uk/styles/spacing/',
    'GOV.UK Design System: type scale (OGL)': 'https://design-system.service.gov.uk/styles/type-scale/',
}
# Folders that shape what a content or tool site looks like and how it is used. Everything else is processed and
# counted, but left out of the compact file.
DESIGN_DIRS = ('visual-design', 'ui-components', 'ui-atoms', 'ui-behaviors', 'css', 'user-experience',
               'accessibility', 'performance', 'html', 'forms')
# Topic -> words, matched against the file name. Only what this engine renders gets a topic.
TOPICS = {
    'Typography': ('typography', 'text-layout', 'font', 'text-lines', 'text-alignment', 'single-line', 'text-scale', 'text-decorations'),
    'Colour and theme': ('color', 'colour', 'contrast', 'dark', 'theming', 'theme', 'design-token'),
    'Layout, spacing, responsive': ('layout', 'responsive', 'size-aware', 'fluid', 'form-factor', 'content-based', 'overflow', 'macro', 'spacing', 'css'),
    'Header, navigation, breadcrumbs': ('navbar', 'breadcrumbs', 'sticky', 'header', 'navigation', 'scrollspy', 'menu'),
    'Cards, tables, accordions, tabs': ('card', 'table', 'accordion', 'tabs'),
    'Buttons, forms, tool controls': ('forms', 'button', 'copy', 'checkbox', 'switch', 'slider', 'progress', 'spinner', 'toast', 'validat', 'input', 'feedback'),
    'Icons, images, visual effects': ('icon', 'image', 'effects', 'texture', 'shape', 'cutouts'),
    'Motion and interaction': ('motion', 'transition', 'scroll', 'natural', 'animat', 'easing', 'content-first'),
    'Accessibility': ('accessib', 'forced', 'announce'),
    'Performance': ('performance', 'preload', 'priority', 'inp', 'lcp', 'defer', 'script'),
}
RULE_START = re.compile(r"^(?:\*\*)?(do not|don't|dont|do|mandatory|never|always|avoid|prefer|use|keep|make sure|ensure|provide|give|set|apply|choose|limit|place|add|label|reserve|pair|support|honor|respect|declare|include|cap)\b", re.I)
RULE_ANY = re.compile(r"\b(MUST|MANDATORY|DO NOT|DON'T|at least \d|no more than \d|minimum|maximum)\b")


def get(url, offline):
    path = os.path.join(CACHE, hashlib.sha256(url.encode()).hexdigest()[:24])
    if os.path.exists(path):
        return open(path, encoding='utf-8').read()
    if offline:
        raise OSError('not cached')
    req = urllib.request.Request(url, headers={'user-agent': 'design-research'})
    with urllib.request.urlopen(req, timeout=40) as res:
        text = res.read().decode('utf-8', 'replace')
    os.makedirs(CACHE, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)
    return text


class Text(HTMLParser):
    """Visible text of the main article of an HTML page, one block per line."""
    def __init__(self):
        super().__init__()
        self.lines, self.buf, self.skip, self.main = [], [], 0, 0
    def handle_starttag(self, tag, attrs):
        if tag in ('main', 'article'):
            self.main += 1
        if tag in ('script', 'style', 'pre', 'code', 'nav', 'aside', 'footer', 'header') and tag != 'code':
            self.skip += 1
    def handle_endtag(self, tag):
        if tag in ('p', 'li', 'h1', 'h2', 'h3', 'td'):
            line = ' '.join(''.join(self.buf).split())
            if line and self.main and not self.skip:
                self.lines.append(line)
            self.buf = []
        if tag in ('main', 'article'):
            self.main -= 1
        if tag in ('script', 'style', 'pre', 'nav', 'aside', 'footer', 'header'):
            self.skip = max(0, self.skip - 1)
    def handle_data(self, data):
        if self.main and not self.skip:
            self.buf.append(data)


def clean(s):
    s = re.sub(r'\(via `npx[^`]*`\)', '', s)
    s = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', s)
    return ' '.join(s.replace('**', '').split()).strip(' -*')


def rules_of(text, markdown):
    out = []
    if markdown:
        text = re.sub(r'^---.*?\n---', '', text, flags=re.S)
        text = re.sub(r'```.*?```', '', text, flags=re.S)
        text = re.split(r'\n#+ .{0,20}(?:Fallback|Browser support)', text)[0]
        lines = [m for m in text.split('\n')]
    else:
        p = Text()
        p.feed(text)
        lines = p.lines
    for raw in lines:
        s = clean(re.sub(r'^\s*(?:[-*]|\d+\.)\s+', '', raw))
        if s.startswith(('#', '|', '>', '<')) or not 25 <= len(s) <= 320:
            continue
        if RULE_START.match(s) or RULE_ANY.search(s):
            out.append(s)
    return list(dict.fromkeys(out))


def weight(rule):
    w = 0
    if re.search(r'mandatory|\bmust\b|do not|don\'t|never', rule, re.I): w += 3
    if re.search(r'\d', rule): w += 2
    if re.search(r'contrast|focus|touch|heading|font|colou?r|spacing|width|image|layout|button|card|link|nav', rule, re.I): w += 2
    if len(rule) < 180: w += 1
    return w


def topic_of(name):
    for topic, words in TOPICS.items():
        if any(w in name for w in words):
            return topic
    return None


def collect(offline):
    tree = json.loads(get(f'https://api.github.com/repos/{REPO}/git/trees/main?recursive=1', offline))
    sources, failed = [], []
    for f in tree['tree']:
        p = f['path']
        if f['type'] != 'blob' or not p.startswith('skills/') or not p.endswith('.md'):
            continue
        try:
            body = get(f'https://raw.githubusercontent.com/{REPO}/main/{p}', offline)
        except OSError as e:
            failed.append(f'{p}: {e}')
            continue
        parts = p.split('/')
        folder = parts[3] if len(parts) > 4 else ''
        sources.append({'id': p.replace('skills/modern-web-guidance/guides/', ''), 'url': p, 'folder': folder,
                        'name': parts[-1][:-3], 'bytes': len(body), 'rules': rules_of(body, True), 'markdown': True})
    for name, url in EXTRA.items():
        try:
            body = get(url, offline)
        except OSError as e:
            failed.append(f'{url}: {e}')
            continue
        sources.append({'id': name, 'url': url, 'folder': 'external', 'name': url.rstrip('/').split('/')[-1],
                        'bytes': len(body), 'rules': rules_of(body, False), 'markdown': False})
    return sources, failed


def write(sources, failed):
    design = [s for s in sources if s['folder'] in DESIGN_DIRS + ('external',) and topic_of(s['name'])]
    by_topic = {}
    for s in design:
        by_topic.setdefault(topic_of(s['name']), []).append(s)
    os.makedirs(OUT, exist_ok=True)
    md = ['# Design rules (compact)', '',
          'Generated by `python -I scripts/design_research.py`; do not edit by hand. Instruction sentences taken from',
          f'[{REPO}](https://github.com/{REPO}) (Apache-2.0) and the open-licence pages named below.',
          'The script selects sentences; it does not judge them. At most 5 per source, strongest first.', '']
    seen, kept = set(), []
    for topic in TOPICS:
        if topic not in by_topic:
            continue
        md += [f'## {topic}', '']
        for s in sorted(by_topic[topic], key=lambda x: x['id']):
            pick = []
            for r in sorted(s['rules'], key=weight, reverse=True):
                key = re.sub(r'\W+', '', r.lower())[:90]
                if key in seen or len(r) > 230 or r.endswith(':'):
                    continue
                seen.add(key)
                pick.append(r)
                if len(pick) == 5:
                    break
            if pick:
                md.append(f'**{s["id"]}**')
                md += [f'- {r}' for r in pick]
                md.append('')
                kept += [{'source': s['url'], 'rule': r} for r in pick]
    left = [s for s in sources if s not in design]
    md += ['## Left out of this file', '',
           f'{len(left)} source(s) outside what the engine renders (extensions, security, built-in AI, JavaScript topics and similar): '
           + ', '.join(sorted({s["folder"] or "root" for s in left})) + '.', '']
    open(f'{OUT}/design-rules.md', 'w', encoding='utf-8', newline='\n').write('\n'.join(md))
    manifest = {'sources': [{'id': s['id'], 'url': s['url'], 'bytes': s['bytes'], 'rules': len(s['rules']),
                             'inCompactFile': s in design} for s in sources], 'failed': failed, 'kept': kept}
    json.dump(manifest, open(f'{OUT}/manifest.json', 'w', encoding='utf-8'), indent=1)
    size = os.path.getsize(f'{OUT}/design-rules.md')
    print(f'sources {len(sources)} ({sum(s["bytes"] for s in sources) // 1000} KB read by the script), failed {len(failed)}')
    print(f'rules found {sum(len(s["rules"]) for s in sources)}; in compact file {len(kept)} from {len(design)} design sources; {size // 1000} KB')
    for f in failed[:8]:
        print('  FAILED', f)


def verify():
    manifest = json.load(open(f'{OUT}/manifest.json', encoding='utf-8'))
    cache, bad = {}, []
    for k in manifest['kept']:
        src = k['source']
        if src not in cache:
            external = src.startswith('https://')
            body = get(src if external else f'https://raw.githubusercontent.com/{REPO}/main/{src}', True)
            cache[src] = set(rules_of(body, not external))
        if k['rule'] not in cache[src]:
            bad.append(k)
    print(f'VERIFY: {len(manifest["kept"]) - len(bad)}/{len(manifest["kept"])} rules found in their sources.')
    return 1 if bad or manifest['failed'] else 0


if __name__ == '__main__':
    if '--verify' in sys.argv:
        sys.exit(verify())
    write(*collect('--offline' in sys.argv))
