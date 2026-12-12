"""Tema verde pentru Beach, Please! (NIBIRU rămâne pe mov).

Citește foile de stil ale unei pagini, în ordinea în care pagina le încarcă, și scrie o singură foaie de stil în care
fiecare regulă care pune o culoare apare din nou, cu `html.theme-bp` în față și cu culorile mov mutate pe verde.
Toate regulile primesc același plus de prioritate, deci între ele rămân în ordinea și cu prioritatea de la început
(o regulă gri care acoperea una mov o acoperă și acum), dar împreună trec peste foile originale. Culorile care nu sunt
mov (gri, alb, verde, roz, auriu) rămân cum sunt. @keyframes și @font-face nu sunt copiate.

Rulează din rădăcina proiectului după orice schimbare de culori în CSS:
    python instrumente/tema-verde.py
Cu --check nu scrie nimic: iese cu 1 dacă foile generate nu mai sunt la zi (îl rulează testul backend/teste/tema-verde.test.cjs).
Scrie frontend/comun/tema-verde.css (pentru index.html) și frontend/telefon/tema-verde-telefon.css (pentru mobile.html).
"""
import colorsys, os, re, sys

CHECK = "--check" in sys.argv

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONT = os.path.join(ROOT, "frontend")
PAGES = [("index.html", "comun/tema-verde.css"), ("mobile.html", "telefon/tema-verde-telefon.css")]
PREFIX = "html.theme-bp"

# Properties that carry colour; every declaration of these is copied, purple or not, so the cascade stays the same.
# All background-* go together: a copied `background` shorthand would otherwise reset a background-clip: text.
COLOUR_PROPS = re.compile(r"^(--[\w-]+|color|background(-[a-z-]+)?|-webkit-background-clip|border(-[a-z-]+)?|outline(-color)?|box-shadow|text-shadow|"
                          r"fill|stroke|caret-color|accent-color|text-decoration(-color)?|column-rule(-color)?|scrollbar-color|"
                          r"-webkit-text-stroke(-color)?|-webkit-text-fill-color|filter)$")
HEX = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b")
RGB = re.compile(r"rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.%]+)\s*)?\)")
URL = re.compile(r"url\(\s*(['\"]?)(?!data:|https?:|/)([^'\")]+)\1\s*\)")


def green(r, g, b):
    """A purple (hue 240–320°, not grey) becomes the matching green around lime; anything else stays."""
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    deg = h * 360
    if not (240 <= deg <= 320) or s < .08:
        return None
    nh = (88 + (deg - 275) * .35) / 360
    ns = min(1, s * (1.0 if s < .3 else .92))
    nl = l if l < .6 else l * .97          # very light lilacs stay light, a touch less glaring in green
    return colorsys.hls_to_rgb(nh, nl, ns)


def convert(value):
    def hexsub(m):
        h = m.group(1)
        full = "".join(c * 2 for c in h) if len(h) in (3, 4) else h
        r, g, b = (int(full[i:i + 2], 16) / 255 for i in (0, 2, 4))
        out = green(r, g, b)
        if not out:
            return m.group(0)
        alpha = full[6:8] if len(full) == 8 else ""
        return "#" + "".join(f"{round(c * 255):02x}" for c in out) + alpha

    def rgbsub(m):
        r, g, b = (float(m.group(i)) / 255 for i in (1, 2, 3))
        out = green(r, g, b)
        if not out:
            return m.group(0)
        rgb = ", ".join(str(round(c * 255)) for c in out)
        return f"rgba({rgb}, {m.group(4)})" if m.group(4) else f"rgb({rgb})"

    return RGB.sub(rgbsub, HEX.sub(hexsub, value))


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def blocks(css):
    """Yield (prelude, body) for each top-level block, matching braces."""
    i, n = 0, len(css)
    while i < n:
        start = css.find("{", i)
        if start < 0:
            return
        prelude = css[i:start].strip()
        depth, j = 1, start + 1
        while j < n and depth:
            if css[j] == "{":
                depth += 1
            elif css[j] == "}":
                depth -= 1
            j += 1
        yield prelude.split(";")[-1].strip(), css[start + 1:j - 1]
        i = j


def split_top(text, sep):
    parts, depth, cur = [], 0, ""
    for ch in text:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        if ch == sep and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    parts.append(cur)
    return [p.strip() for p in parts if p.strip()]


# Classes the site puts on <html> itself (grep documentElement.classList in frontend/ and backend/): a selector that
# starts with one of them, like `.rv-ready .card`, is about <html>, so the theme class goes on the same element.
HTML_CLASSES = ("rv-ready", "is-organizer", "org-simple", "vs-locked", "is-phone", "mx-cam-open")


def prefix(selector):
    if selector.startswith(":root"):
        return PREFIX + selector[5:]
    if re.match(r"html\b", selector):
        return PREFIX + selector[4:]
    first = re.match(r"((?:[.:][\w-]+(?:\([^)]*\))?)+)(.*)", selector, re.S)
    if first and any(re.search(rf"\.{name}\b", first.group(1)) for name in HTML_CLASSES):
        return PREFIX + selector
    return f"{PREFIX} {selector}"


def rule(prelude, body, source_dir, out_dir):
    decls = []
    for decl in split_top(body, ";"):
        if ":" not in decl:
            continue
        prop, value = decl.split(":", 1)
        prop = prop.strip()
        if not COLOUR_PROPS.match(prop):
            continue
        value = value.strip()
        value = URL.sub(lambda m: "url(" + m.group(1) + os.path.relpath(os.path.normpath(os.path.join(source_dir, m.group(2))), out_dir).replace("\\", "/") + m.group(1) + ")", value)
        decls.append(f"{prop}: {convert(value)}")
    if not decls:
        return ""
    selectors = ", ".join(prefix(s) for s in split_top(prelude, ","))
    return selectors + " { " + "; ".join(decls) + "; }\n"


def walk(css, source_dir, out_dir):
    out = ""
    for prelude, body in blocks(css):
        if prelude.startswith("@media") or prelude.startswith("@supports"):
            inner = walk(body, source_dir, out_dir)
            if inner:
                out += prelude + " {\n" + inner + "}\n"
        elif prelude.startswith("@"):
            continue          # @keyframes, @font-face, @page: not themable by a selector
        else:
            out += rule(prelude, body, source_dir, out_dir)
    return out


stale = []
for page, target in PAGES:
    html = open(os.path.join(FRONT, page), encoding="utf-8").read()
    sheets = [h.split("?")[0] for h in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css[^"]*)"', html)]
    sheets = [s for s in sheets if not s.endswith(os.path.basename(target)) and not s.startswith("http")]
    out_path = os.path.join(FRONT, target)
    out_dir = os.path.dirname(out_path)
    parts = [f"/* Generat de instrumente/tema-verde.py din foile lui {page}: nu edita de mână, rulează din nou scriptul. */\n"]
    for sheet in sheets:
        path = os.path.normpath(os.path.join(FRONT, sheet))
        if not os.path.exists(path):
            continue
        css = strip_comments(open(path, encoding="utf-8").read())
        chunk = walk(css, os.path.dirname(path), out_dir)
        if chunk:
            parts.append(f"/* {sheet} */\n{chunk}")
    content = "".join(parts)
    if CHECK:
        current = open(out_path, encoding="utf-8").read() if os.path.exists(out_path) else ""
        if current != content:
            stale.append(target)
        continue
    open(out_path, "w", encoding="utf-8").write(content)
    print(target, round(os.path.getsize(out_path) / 1024), "KB from", len(sheets), "sheets")

if CHECK:
    if stale:
        print("Nu sunt la zi:", ", ".join(stale), "- rulează: python3 instrumente/tema-verde.py")
        sys.exit(1)
    print("Tema verde e la zi.")
