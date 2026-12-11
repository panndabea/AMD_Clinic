"""Minimal dependency-free PDF writer for the one-page brief export."""

# characters we keep as latin-1; everything else is transliterated
_REPL = {"→": "->", "—": "-", "–": "-", "“": '"', "”": '"', "‘": "'", "’": "'"}


def _escape(s: str) -> str:
    out = []
    for ch in s:
        ch = _REPL.get(ch, ch)
        try:
            ch.encode("latin-1")
        except UnicodeEncodeError:
            ch = "?"
        if ch in "()\\":
            ch = "\\" + ch
        out.append(ch)
    return "".join(out)


def _wrap(text: str, width: int = 95) -> list[str]:
    lines = []
    for para in text.splitlines():
        if not para.strip():
            lines.append("")
            continue
        cur = ""
        for word in para.split():
            if len(cur) + len(word) + 1 > width and cur:
                lines.append(cur)
                cur = word
            else:
                cur = f"{cur} {word}".strip()
        lines.append(cur)
    return lines


def write_pdf(path: str, text: str, title: str = "AMD_Clinic Brief"):
    """Write text (markdown-ish) as a simple multi-page PDF, Helvetica 10pt.

    Object layout (no gaps): 1 catalog, 2 pages tree, 3 font F1, 4 font F2,
    then per page i (0-based): page object 5+2i, content stream 6+2i.
    """
    lines = _wrap(text)
    margin, font_size, leading = 54, 10, 13
    per_page = (792 - 2 * margin) // leading
    chunks = [lines[i:i + per_page] for i in range(0, len(lines), per_page)] or [[]]

    n_pages = len(chunks)
    page_ids = [5 + 2 * i for i in range(n_pages)]
    max_obj = 4 + 2 * n_pages

    objects = []

    def add(obj_id: int, body: bytes):
        objects.append((obj_id, b"%d 0 obj\n" % obj_id + body + b"\nendobj"))

    kids = b" ".join(b"%d 0 R" % pid for pid in page_ids)
    add(1, b"<< /Type /Catalog /Pages 2 0 R >>")
    add(2, b"<< /Type /Pages /Kids [" + kids + b"] /Count %d >>" % n_pages)
    add(3, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    add(4, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

    for i, chunk in enumerate(chunks):
        content = [b"BT /F1 10 Tf 13 TL 54 738 Td"]
        for line in chunk:
            bold = line.startswith("#") or line.startswith("**")
            font = b"/F2" if bold else b"/F1"
            text_line = line.lstrip("#*").rstrip("*") if bold else line
            content.append(font + b" 10 Tf (" + _escape(text_line).encode("latin-1")
                           + b") Tj /F1 10 Tf T*")
        content.append(b"ET")
        stream = b"\n".join(content)
        add(5 + 2 * i, b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
                       b"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
                       b"/Contents %d 0 R >>" % (6 + 2 * i))
        add(6 + 2 * i, b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")

    out = bytearray(b"%PDF-1.4\n")
    offsets = {}
    for obj_id, body in objects:
        offsets[obj_id] = len(out)
        out += body
    xref_pos = len(out)
    out += b"xref\n0 %d\n" % (max_obj + 1)
    out += b"0000000000 65535 f \n"
    for i in range(1, max_obj + 1):
        out += b"%010d 00000 n \n" % offsets[i]
    out += (b"trailer\n<< /Size %d /Root 1 0 R /Title (%s) >>\nstartxref\n%d\n%%%%EOF\n"
            % (max_obj + 1, _escape(title).encode("latin-1"), xref_pos))
    with open(path, "wb") as fh:
        fh.write(bytes(out))
    return path
