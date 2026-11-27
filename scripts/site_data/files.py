"""Read-only access to the thesis repo (constitution Art. IV.1). Nothing in this module opens a file for writing."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


class ExportError(Exception):
    """A problem with one source file. The message always names the file (spec US1 AS2)."""

    def __init__(self, file: str | Path, why: str) -> None:
        self.file = str(file)
        self.why = why
        super().__init__(f"{self.file}: {why}")


def iso_utc(timestamp: float) -> str:
    return datetime.fromtimestamp(timestamp, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class Repo:
    """A directory read by relative paths. Used for the thesis repo and for this repo's own inputs."""

    def __init__(self, root: Path) -> None:
        self.root = root

    def path(self, rel: str) -> Path:
        return self.root / rel

    def exists(self, rel: str) -> bool:
        return self.path(rel).is_file()

    def _require(self, rel: str) -> Path:
        p = self.path(rel)
        if not p.is_file():
            raise ExportError(rel, "file not found")
        return p

    def read_text(self, rel: str) -> str:
        p = self._require(rel)
        try:
            return p.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as e:
            raise ExportError(rel, f"can't read: {e}") from e

    def read_json(self, rel: str) -> Any:
        text = self.read_text(rel)
        try:
            return json.loads(text)
        except json.JSONDecodeError as e:
            raise ExportError(rel, f"not valid JSON: {e}") from e

    def mtime(self, rel: str) -> str:
        return iso_utc(self._require(rel).stat().st_mtime)

    def source(self, rel: str, locator: str, ground_truth: str | None = None) -> dict[str, Any]:
        """A schema `Source` for a file in this repo."""
        return {
            "file": rel,
            "mtime": self.mtime(rel),
            "locator": locator,
            "ground_truth": ground_truth,
        }


def dig(data: Any, keys: list[str], file: str) -> Any:
    """data[k1][k2]…, failing with the file and the full key path when a key is missing."""
    cur = data
    for i, k in enumerate(keys):
        if not isinstance(cur, dict) or k not in cur:
            raise ExportError(file, f"missing key {'.'.join(keys[: i + 1])}")
        cur = cur[k]
    return cur


def number(value: Any, file: str, where: str) -> float:
    if isinstance(value, bool) or not isinstance(value, int | float):
        raise ExportError(file, f"{where} is not a number: {value!r}")
    return float(value)
