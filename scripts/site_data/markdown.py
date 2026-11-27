"""Explicit Markdown table locators (spec FR-004). A changed heading, header row or row label fails loudly."""

from __future__ import annotations

import re

from .files import ExportError

Row = list[str]


def cells(line: str) -> Row:
    """Cells of one table line. Splits on " | " only, so a pipe inside a cell ("mean |γ| 0.02") stays in the cell."""
    body = line.strip()
    if not (body.startswith("|") and body.endswith("|")):
        raise ValueError(line)
    return [c.strip() for c in body[1:-1].strip().split(" | ")]


def plain(cell: str) -> str:
    """A cell without Markdown bold markers."""
    return cell.replace("**", "").strip()


def section(text: str, number: int, file: str) -> tuple[str, str]:
    """(heading, body) of the section whose heading starts "## <number> ·"."""
    lines = text.splitlines()
    starts = [i for i, ln in enumerate(lines) if re.match(rf"^## {number} · ", ln)]
    if len(starts) != 1:
        raise ExportError(file, f'expected one heading "## {number} · …", found {len(starts)}')
    start = starts[0]
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
    return lines[start][3:].strip(), "\n".join(lines[start + 1 : end])


def preamble(text: str) -> str:
    """Everything before the first "## " heading (the file's reference table lives there)."""
    out = []
    for ln in text.splitlines():
        if ln.startswith("## "):
            break
        out.append(ln)
    return "\n".join(out)


def table(block: str, header: Row, file: str, where: str) -> list[Row]:
    """The first table in `block`. Its header must equal `header` exactly; every row must have that many cells."""
    lines = block.splitlines()
    first = next((i for i, ln in enumerate(lines) if ln.lstrip().startswith("|")), None)
    if first is None:
        raise ExportError(file, f"{where}: no table found")
    got = cells(lines[first])
    if got != header:
        raise ExportError(file, f"{where}: table header changed; expected {header}, found {got}")
    rows: list[Row] = []
    for ln in lines[first + 2 :]:
        if not ln.lstrip().startswith("|"):
            break
        row = cells(ln)
        if len(row) != len(header):
            raise ExportError(file, f"{where}: row has {len(row)} cells, expected {len(header)}: {ln.strip()}")
        rows.append(row)
    return rows


def find_row(rows: list[Row], label: str, file: str, where: str) -> Row:
    hits = [r for r in rows if plain(r[0]) == label]
    if len(hits) != 1:
        raise ExportError(file, f"{where}: expected one row labelled {label!r}, found {len(hits)}")
    return hits[0]


def pair(cell: str, file: str, where: str) -> tuple[float, float]:
    """ "+0.0091 / **+0.0401**" → (0.0091, 0.0401). "-0.0000" becomes 0.0."""
    parts = [plain(p) for p in cell.split("/")]
    try:
        a, b = (float(p) + 0.0 for p in parts)
    except ValueError as e:
        raise ExportError(file, f"{where}: can't read {cell!r} as 'box / mask'") from e
    return a, b
