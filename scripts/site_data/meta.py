"""`generated_at`, `generator_version`, `thesis_repo_commit` (spec FR-005)."""

from __future__ import annotations

import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path

from . import GENERATOR_VERSION, SCHEMA_VERSION


def thesis_commit(repo: Path) -> str | None:
    """HEAD of the thesis repo, read-only. Its git store is known to be corrupt, so any failure gives null."""
    try:
        res = subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    sha = res.stdout.strip()
    return sha if res.returncode == 0 and re.fullmatch(r"[0-9a-f]{40}", sha) else None


def header(repo: Path, now: datetime | None = None) -> dict[str, object]:
    when = (now or datetime.now(UTC)).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "schema_version": SCHEMA_VERSION,
        "generated_at": when,
        "generator_version": GENERATOR_VERSION,
        "thesis_repo_commit": thesis_commit(repo),
    }
