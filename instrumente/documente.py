"""Documentele pentru juriu, din text simplu: documente/sursa/*.md → documente/*.docx și documente/*.pdf.

Textul se schimbă doar în documente/sursa/. Word-ul păstrează stilurile documentului vechi (le ia din fișierul .docx care
există deja), iar PDF-ul îl face Google Chrome, fără altă bibliotecă. Rulează din rădăcina proiectului:
    python3 instrumente/documente.py
Ce știe să citească: # ## ### titluri, „- ” liste, **bold**, [text](adresă), tabele „| a | b |” cu primul rând ca antet și,
înaintea lor, „[latimi] 720,1719,…” (lățimile coloanelor, în a douăzecea parte dintr-un punct).
"""
import html, os, re, subprocess, sys, tempfile, zipfile
from xml.sax.saxutils import escape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "documente")
CHROME = next((p for p in ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                           r"C:\Program Files\Google\Chrome\Application\chrome.exe", "/usr/bin/google-chrome") if os.path.exists(p)), None)
BULLETS = "2"   # lista cu buline din numbering.xml
INLINE = re.compile(r"\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)")


def inline(text):
    """[(fel, text, adresă)] cu fel = "", "b" sau "a"."""
    out, at = [], 0
    for m in INLINE.finditer(text):
        if m.start() > at: out.append(("", text[at:m.start()], ""))
        out.append(("b", m.group(1), "") if m.group(1) else ("a", m.group(2), m.group(3)))
        at = m.end()
    if at < len(text): out.append(("", text[at:], ""))
    return out


def blocks(source):
    rows, widths = [], []
    for line in source.splitlines() + [""]:
        if line.startswith("|"):
            rows.append([cell.strip() for cell in line.strip().strip("|").split("|")]); continue
        if rows: yield ("table", rows, widths); rows, widths = [], []
        if line.startswith("[latimi]"): widths = [int(n) for n in line.split("]")[1].split(",")]
        elif (m := re.match(r"(#{1,3}) (.+)", line)): yield ("h" + str(len(m.group(1))), m.group(2), None)
        elif line.startswith("- "): yield ("li", line[2:], None)
        elif line.strip(): yield ("p", line, None)


def word(parts, template, target, title):
    links = {}
    def runs(text):
        out = ""
        for kind, value, url in inline(text):
            body = f'<w:t xml:space="preserve">{escape(value)}</w:t>'
            if kind == "b": out += f"<w:r><w:rPr><w:b/><w:bCs/></w:rPr>{body}</w:r>"
            elif kind == "a":
                ref = links.setdefault(url, "rId" + str(100 + len(links)))
                out += f'<w:hyperlink r:id="{ref}" w:history="1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>{body}</w:r></w:hyperlink>'
            else: out += f"<w:r>{body}</w:r>"
        return out
    def paragraph(text, props=""): return f"<w:p>{'<w:pPr>' + props + '</w:pPr>' if props else ''}{runs(text)}</w:p>"
    body = ""
    for kind, value, widths in parts:
        if kind[0] == "h": body += paragraph(value, f'<w:pStyle w:val="Heading{kind[1]}"/>')
        elif kind == "li": body += paragraph(value, f'<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="{BULLETS}"/></w:numPr>')
        elif kind == "p": body += paragraph(value)
        else:
            body += (f'<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="{sum(widths)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>'
                     "<w:tblGrid>" + "".join(f'<w:gridCol w:w="{w}"/>' for w in widths) + "</w:tblGrid>")
            for index, row in enumerate(value):
                body += "<w:tr><w:trPr><w:cantSplit/>" + ("<w:tblHeader/>" if index == 0 else "") + "</w:trPr>"
                for w, cell in zip(widths, row):
                    shade = '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' if index == 0 else ""
                    body += f'<w:tc><w:tcPr><w:tcW w:w="{w}" w:type="dxa"/>{shade}</w:tcPr>{paragraph(cell, "<w:spacing w:before=" + chr(34) + "40" + chr(34) + " w:after=" + chr(34) + "40" + chr(34) + "/>")}</w:tc>'
                body += "</w:tr>"
            body += '</w:tbl><w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>'
    with zipfile.ZipFile(template) as old: files = {n: old.read(n) for n in old.namelist() if not n.endswith("/")}
    doc = files["word/document.xml"].decode()
    start, end = doc.index("<w:body>") + 8, doc.rindex("<w:sectPr")
    files["word/document.xml"] = (doc[:start] + body + doc[end:]).encode()
    rels = re.sub(r'<Relationship [^>]*relationships/hyperlink"[^>]*/>', "", files["word/_rels/document.xml.rels"].decode())
    extra = "".join(f'<Relationship Id="{ref}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="{escape(url)}" TargetMode="External"/>' for url, ref in links.items())
    files["word/_rels/document.xml.rels"] = rels.replace("</Relationships>", extra + "</Relationships>").encode()
    files["docProps/core.xml"] = re.sub(r"<dc:title>.*?</dc:title>", f"<dc:title>{escape(title)}</dc:title>", files["docProps/core.xml"].decode()).encode()
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as new:
        for name, data in files.items(): new.writestr(name, data)


CSS = """@page { size: A4; margin: 22mm 20mm; } body { font: 11pt/1.4 Calibri, Carlito, "Helvetica Neue", Arial, sans-serif; color: #111; margin: 0; }
h1 { font-size: 18pt; margin: 0 0 4pt; } h2 { font-size: 14pt; margin: 16pt 0 5pt; } h3 { font-size: 12pt; margin: 11pt 0 3pt; } h1, h2, h3 { break-after: avoid; line-height: 1.2; }
p { margin: 0 0 7pt; orphans: 3; widows: 3; } ul { margin: 0 0 8pt; padding-left: 18pt; } li { margin: 0 0 2pt; } a { color: #0563c1; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 2pt 0 10pt; font-size: 10.5pt; } th, td { border: .75pt solid #444; padding: 3pt 5pt; text-align: left; vertical-align: top; overflow-wrap: break-word; }
th { background: #f2f2f2; font-weight: 400; } tr { break-inside: avoid; } thead { display: table-header-group; }"""


def pdf(parts, target, title):
    if not CHROME: sys.exit("PDF-ul se face cu Google Chrome, care nu e instalat aici.")
    def text(value):
        return "".join(f"<b>{html.escape(v)}</b>" if k == "b" else f'<a href="{html.escape(u)}">{html.escape(v)}</a>' if k == "a" else html.escape(v) for k, v, u in inline(value))
    page, listing = "", False
    for kind, value, widths in parts:
        if listing and kind != "li": page += "</ul>"; listing = False
        if kind == "li":
            if not listing: page += "<ul>"; listing = True
            page += f"<li>{text(value)}</li>"
        elif kind == "table":
            cols = "".join(f'<col style="width:{w * 100 / sum(widths):.2f}%">' for w in widths)
            head, *rest = value
            page += f"<table><colgroup>{cols}</colgroup><thead><tr>" + "".join(f"<th>{text(c)}</th>" for c in head) + "</tr></thead><tbody>"
            page += "".join("<tr>" + "".join(f"<td>{text(c)}</td>" for c in row) + "</tr>" for row in rest) + "</tbody></table>"
        else: page += f"<{kind}>{text(value)}</{kind}>"
    if listing: page += "</ul>"
    with tempfile.TemporaryDirectory() as folder:
        source = os.path.join(folder, "pagina.html")
        with open(source, "w", encoding="utf-8") as f: f.write(f'<!doctype html><html lang="ro"><meta charset="utf-8"><title>{html.escape(title)}</title><style>{CSS}</style><body>{page}</body></html>')
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-first-run", "--user-data-dir=" + os.path.join(folder, "profil"),
                        "--no-pdf-header-footer", "--print-to-pdf=" + target, "file://" + source], check=True, capture_output=True, timeout=120)


for name in sorted(os.listdir(os.path.join(DOCS, "sursa"))):
    if not name.endswith(".md"): continue
    with open(os.path.join(DOCS, "sursa", name), encoding="utf-8") as f: parts = list(blocks(f.read()))
    base, title = os.path.join(DOCS, name[:-3]), parts[0][1]
    for kind, value, widths in parts:
        if kind == "table" and any(len(row) != len(widths) for row in value): sys.exit(f"{name}: un rând din tabel nu are {len(widths)} coloane")
    word(parts, base + ".docx", base + ".docx", title)
    pdf(parts, base + ".pdf", title)
    print(name[:-3], "· docx și pdf gata")
