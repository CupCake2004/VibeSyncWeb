"""Textura cardurilor: grăunțe fine și un luciu ușor, ca niciun card să nu mai fie plat și mat.

Citește foile de stil ale unei pagini, în ordinea în care pagina le încarcă, și găsește cardurile: clasele care au
colțuri rotunjite de card (12–36px; nu pastile sau cercuri) și un fundal plin. Fiecare regulă care dă fundal unui card
(`background: …`) apare din nou, cu aceleași selectoare, cu două straturi puse deasupra fundalului ei:
  - frontend/assets/textura.png: puncte albe și negre, mici și transparente, repetate (grăunțele);
  - un gradient alb foarte slab din colțul de sus (luciul).
Regulile copiate rămân în aceeași ordine și cu aceeași prioritate, deci stările (hover, ales, live) se păstrează.
Tema verde (instrumente/tema-verde.py) citește și foaia asta, deci la Beach, Please! cardurile verzi au aceeași textură.

Rulează din rădăcina proiectului după o schimbare de fundaluri în CSS, înaintea temei verzi:
    python instrumente/textura.py && python instrumente/tema-verde.py
Cu --check nu scrie nimic și iese cu 1 dacă foile generate nu mai sunt la zi.
Scrie frontend/comun/textura.css (pentru index.html) și frontend/telefon/textura-telefon.css (pentru mobile.html).
"""
import os, re, sys

CHECK = "--check" in sys.argv
LIST = "--list" in sys.argv

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONT = os.path.join(ROOT, "frontend")
PAGES = [("index.html", "comun/textura.css"), ("mobile.html", "telefon/textura-telefon.css")]
SKIP_SHEETS = ("tema-verde.css", "tema-verde-telefon.css", "textura.css", "textura-telefon.css")

GRAIN = 'url("../assets/textura.png") 0 0 / 160px 160px repeat'
SHEEN = "linear-gradient(150deg, rgba(255, 255, 255, .035), rgba(255, 255, 255, 0) 45%)"

# Not cards even when rounded and filled: controls, labels, maps, photos, the QR code (grains would hurt scanning), state
# classes (is-…, has-…), Modul 3% (k-dark: ecran negru, fără grăunțe) and the elements whose photo the code sets inline (a longer layer list would tile that photo).
NOT_CARDS = re.compile(r"(btn|button|chip|pill|tag|badge|input|select|toggle|switch|dot|avatar|icon|thumb|mark|"
                       r"progress|meter|track|bar-fill|slider|range|tooltip|toast|skeleton|photo|img|image|video|map|zoom|"
                       r"qr|close|heart|pause|112|sos-big|backdrop|overlay|glow|eq|spark|status|^is-|^has-|^page$|^intro$|"
                       r"^dp|^inf-act$|^inf-drawer-hero$|^k-dark$)", re.I)


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def blocks(css):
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


def declarations(body):
    out = []
    for decl in split_top(body, ";"):
        if ":" in decl:
            prop, value = decl.split(":", 1)
            out.append((prop.strip().lower(), value.strip()))
    return out


def subject(selector):
    """The classes of the element the selector styles (its last compound), or None for pseudo-elements."""
    if "::" in selector or re.search(r":(before|after|placeholder|selection|backdrop|-webkit-[\w-]+)\b", selector):
        return None
    last = re.split(r"\s*[>+~]\s*|\s+", selector.strip())[-1]
    last = re.sub(r":(not|is|where|has)\([^)]*\)", "", last)
    return set(re.findall(r"\.([\w-]+)", last))


def radius_px(value):
    first = value.split()[0] if value.split() else ""
    if first.endswith("%"):
        return 999
    m = re.match(r"([\d.]+)px$", first)
    return float(m.group(1)) if m else None


def filled(value):
    v = value.lower().replace("!important", "").strip()
    return v not in ("none", "transparent", "inherit", "initial", "unset", "0", "") and not v.startswith("none")


def rules(css):
    """Every plain rule, also the ones inside @media/@supports, in order: (wrappers, prelude, body)."""
    for prelude, body in blocks(css):
        if prelude.startswith("@media") or prelude.startswith("@supports"):
            for wrappers, inner_prelude, inner_body in rules(body):
                yield [prelude] + wrappers, inner_prelude, inner_body
        elif not prelude.startswith("@"):
            yield [], prelude, body


def find_cards(sheets):
    rounded, pill, surface = set(), set(), set()
    for css in sheets:
        for _, prelude, body in rules(css):
            decls = dict(declarations(body))
            for selector in split_top(prelude, ","):
                classes = subject(selector)
                if not classes:
                    continue
                r = radius_px(decls.get("border-radius", ""))
                if r is not None and 12 <= r <= 36:
                    rounded |= classes
                elif r is not None and r > 36:
                    pill |= classes
                bg = decls.get("background", decls.get("background-color", ""))
                if bg and filled(bg) and "text" not in decls.get("background-clip", "") + decls.get("-webkit-background-clip", ""):
                    surface |= classes
    return {name for name in (rounded & surface) - pill if not NOT_CARDS.search(name)}


# The other background-* in a card rule get the two new layers in front too, so every layer keeps its own value
# (a single `background-size: cover` would otherwise stretch the grains as well).
LAYERED = {
    "background-image": f'url("../assets/textura.png"), {SHEEN}',
    "background-size": "160px 160px, auto",
    "background-position": "0 0, 0 0",
    "background-repeat": "repeat, no-repeat",
    "background-attachment": "scroll, scroll",
    "background-origin": "padding-box, padding-box",
    "background-clip": "border-box, border-box",
    "background-blend-mode": "normal, normal",
}


def textured(value):
    important = "!important" in value
    value = value.replace("!important", "").strip()
    if "textura.png" in value:
        return None
    return f"{GRAIN}, {SHEEN}, {value}" + (" !important" if important else "")


def generate(sheets, cards):
    out = []
    for css in sheets:
        for wrappers, prelude, body in rules(css):
            selectors = [s for s in split_top(prelude, ",") if (subject(s) or set()) & cards]
            if not selectors:
                continue
            decls = declarations(body)
            clip = " ".join(v for p, v in decls if p.endswith("background-clip"))
            if "text" in clip:
                continue
            new = []
            for p, v in decls:
                if p == "background" and filled(v) and textured(v):
                    new.append(f"background: {textured(v)}")
                elif p in LAYERED and "textura.png" not in v:
                    new.append(f"{p}: {LAYERED[p]}, {v}")
            if not any(d.startswith("background:") or d.startswith("background-image:") for d in new) and not any(p == "background" for p, _ in decls):
                # only longhands (size, position…) in a rule with no fundal of its own: still prefixed, so the lists line up
                if not new:
                    continue
            if not new:
                continue
            text = ", ".join(selectors) + " { " + "; ".join(new) + "; }"
            for wrapper in reversed(wrappers):
                text = wrapper + " { " + text + " }"
            out.append(text)
    return "\n".join(out) + "\n"


stale = []
for page, target in PAGES:
    html = open(os.path.join(FRONT, page), encoding="utf-8").read()
    names = [h.split("?")[0] for h in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css[^"]*)"', html)]
    names = [n for n in names if not n.startswith("http") and os.path.basename(n) not in SKIP_SHEETS]
    sheets = []
    for name in names:
        path = os.path.normpath(os.path.join(FRONT, name))
        if os.path.exists(path):
            sheets.append(strip_comments(open(path, encoding="utf-8").read()))
    cards = find_cards(sheets)
    if LIST:
        print(page, len(cards), "carduri:", " ".join(sorted(cards)))
    content = (f"/* Generat de instrumente/textura.py din foile lui {page}: nu edita de mână, rulează din nou scriptul.\n"
               f"   Grăunțe (assets/textura.png) și un luciu ușor peste fundalul a {len(cards)} feluri de carduri. */\n"
               + generate(sheets, cards))
    out_path = os.path.join(FRONT, target)
    if CHECK:
        current = open(out_path, encoding="utf-8").read() if os.path.exists(out_path) else ""
        if current != content:
            stale.append(target)
        continue
    open(out_path, "w", encoding="utf-8").write(content)
    print(target, round(os.path.getsize(out_path) / 1024), "KB,", len(cards), "feluri de carduri")

if CHECK:
    if stale:
        print("Nu sunt la zi:", ", ".join(stale), "- ruleaza: python instrumente/textura.py && python instrumente/tema-verde.py")
        sys.exit(1)
    print("Textura e la zi.")
