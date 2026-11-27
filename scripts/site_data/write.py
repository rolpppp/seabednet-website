"""Schema validation, deterministic output and an atomic write (spec US1 AS2, AS3; FR-007).

The only module that writes a file, and only to the --out path, never into the thesis repo (Art. IV.1).
"""

from __future__ import annotations

import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

from .files import ExportError

DATE_TIME = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$")


def _date_times(node: Any, path: str = "") -> list[str]:
    """jsonschema checks `format: date-time` only with an extra package, so the two date fields are checked here."""
    bad: list[str] = []
    if isinstance(node, dict):
        for k, v in node.items():
            here = f"{path}.{k}" if path else k
            if k in ("generated_at", "mtime") and not (isinstance(v, str) and DATE_TIME.match(v)):
                bad.append(here)
            bad.extend(_date_times(v, here))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            bad.extend(_date_times(v, f"{path}[{i}]"))
    return bad


def validate(data: Any, schema_path: Path, label: str) -> None:
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    errors = sorted(Draft202012Validator(schema).iter_errors(data), key=lambda e: list(map(str, e.path)))
    problems = [f"{'.'.join(map(str, e.path)) or '(top)'}: {e.message}" for e in errors[:20]]
    problems += [f"{p}: not an ISO date-time" for p in _date_times(data)]
    if problems:
        raise ExportError(label, "doesn't validate against the schema: " + "; ".join(problems))


def dumps(data: dict[str, Any]) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def write_atomic(data: dict[str, Any], out: Path) -> None:
    """Writes next to `out`, then renames over it, so a failure never leaves a partial file."""
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=f".{out.name}.", dir=out.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(dumps(data))
        os.replace(tmp, out)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
