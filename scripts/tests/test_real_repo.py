"""The export against the real thesis repo (002 T034; SC-002, SC-003). Skipped unless SEABEDNET_REPO is absolute.

Writes only to pytest's tmp_path. Expected values are read from the thesis's own WEBSITE_HANDOFF_SEABED_LENS.md,
never typed here (constitution Art. I.1). backend/variants.yaml's what_changed and component are still Rolf's to
write, so the test fills them with a marker in a temporary copy; that copy never leaves tmp_path.
"""

from __future__ import annotations

import os
import re
import time
from datetime import UTC, datetime
from pathlib import Path

import pytest
import yaml

from site_data.export import Paths, build
from sitedata_repo import WEBSITE

REPO = os.environ.get("SEABEDNET_REPO", "")
pytestmark = pytest.mark.skipif(
    not (REPO and Path(REPO).is_absolute() and (Path(REPO) / "eval_test_verified.py").is_file()),
    reason="SEABEDNET_REPO isn't an absolute path to the thesis repo",
)


@pytest.fixture
def paths(tmp_path: Path) -> Paths:
    variants = yaml.safe_load((WEBSITE / "backend/variants.yaml").read_text(encoding="utf-8"))
    for v in variants["variants"]:
        v.setdefault("what_changed", "TEST MARKER")
        v.setdefault("component", "TEST MARKER")
    copy = tmp_path / "variants.yaml"
    copy.write_text(yaml.safe_dump(variants, sort_keys=False), encoding="utf-8")
    return Paths(out=tmp_path / "site_data.json", variants=copy)


def handoff_table() -> dict[str, dict[str, str]]:
    """The "Headline numbers" table of the thesis handoff, as written there (strings, at their precision)."""
    text = (Path(REPO) / "WEBSITE_HANDOFF_SEABED_LENS.md").read_text(encoding="utf-8")
    block = text.split("**Headline numbers**", 1)[1]
    rows = [ln for ln in block.splitlines() if ln.startswith("|")][:4]
    header = [c.strip() for c in rows[0].strip("|").split("|")][1:]
    out = {}
    for ln in rows[2:]:
        cells = [c.strip() for c in ln.strip("|").split("|")]
        out[cells[0]] = dict(zip(header, cells[1:], strict=True))
    return out


def test_export_runs_under_10_s(paths: Paths) -> None:
    t0 = time.perf_counter()
    data = build(Path(REPO), paths, now=datetime(2026, 11, 27, tzinfo=UTC))
    assert time.perf_counter() - t0 < 10  # SC-002
    assert len(data["classes"]) == 20
    assert data["variants"][0]["id"] == "b0" and data["variants"][0]["status"] == "trained"


def test_headline_matches_handoff(paths: Paths) -> None:
    data = build(Path(REPO), paths, now=datetime(2026, 11, 27, tzinfo=UTC))
    table = handoff_table()
    for task, row in (("box", "bbox"), ("mask", "mask")):
        for key, written in table[row].items():
            dp = len(written.split(".")[1])
            got = data["headline"][task][key]["value"]
            assert f"{got:.{dp}f}" == written, f"{task} {key}: {got} vs Handoff {written}"  # SC-003
    assert re.fullmatch(r"[0-9a-f]{40}|None", str(data["thesis_repo_commit"]))
