"""PDF text extraction via poppler's pdftotext -layout (no Python deps needed)."""

import re
import shutil
import subprocess


def has_pdftotext() -> bool:
    return shutil.which("pdftotext") is not None


def page_count(pdf_path: str) -> int:
    out = subprocess.run(["pdfinfo", pdf_path], capture_output=True, text=True, check=True).stdout
    for line in out.splitlines():
        if line.startswith("Pages:"):
            return int(line.split()[-1])
    return 1


def extract_pages(pdf_path: str) -> list[str]:
    """Return the text of each page, preserving layout (table columns)."""
    n = page_count(pdf_path)
    pages = []
    for i in range(1, n + 1):
        r = subprocess.run(
            ["pdftotext", "-layout", "-f", str(i), "-l", str(i), pdf_path, "-"],
            capture_output=True, text=True, check=True,
        )
        pages.append(r.stdout)
    return pages


def collapse(text: str) -> str:
    """Whitespace-collapsed text (line wraps become single spaces)."""
    return " ".join(text.split())


def split_row(line: str) -> list[str]:
    """Split a layout table row on 2+ spaces; drop empty cells."""
    cells = [c.strip() for c in re.split(r"\s{2,}", line.strip())]
    return [c for c in cells if c]
