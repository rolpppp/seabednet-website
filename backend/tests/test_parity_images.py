"""003 T050: the frozen 20 parity images (plan §6.10, D4)."""

from __future__ import annotations

import json
import os
from pathlib import Path

import parity_lib as P
import pytest

FROZEN = Path(__file__).resolve().parents[2] / "scripts" / "parity_images.json"


def test_frozen_file_is_well_formed() -> None:
    data = json.loads(FROZEN.read_text())
    assert data["gt_file"] == P.GT_FILE
    assert data["rule"] == P.RULE
    imgs = data["images"]
    assert len(imgs) == 20
    assert len({i["id"] for i in imgs}) == 20
    for t in P.TIERS:
        tier = [i for i in imgs if i["tier"] == t]
        assert len(tier) == 4
        assert sum((i["width"], i["height"]) != P.COMMON_SIZE for i in tier) == 1  # the stretch is exercised


def test_rule_on_a_synthetic_gt() -> None:
    images, anns = [], []
    aid = 0
    for img_id in range(1, 61):
        n = (img_id % 12) + 1
        w, h = (480, 270) if img_id % 7 == 0 else (480, 360)
        images.append({"id": img_id, "file_name": f"f{img_id}.jpg", "width": w, "height": h})
        for _ in range(n):
            aid += 1
            anns.append({"id": aid, "image_id": img_id})
    images.append({"id": 999, "file_name": "unannotated.jpg", "width": 480, "height": 360})
    got = P.select_images({"images": images, "annotations": anns})
    assert len(got) == 20
    assert 999 not in {g["id"] for g in got}
    assert [g["tier"] for g in got] == [t for t in P.TIERS for _ in range(4)]


@pytest.mark.skipif(not os.path.isabs(os.environ.get("SEABEDNET_REPO", "")), reason="needs an absolute SEABEDNET_REPO")
def test_frozen_file_equals_the_rule_on_the_real_gt() -> None:
    gt = json.loads((Path(os.environ["SEABEDNET_REPO"]) / P.GT_FILE).read_text())
    assert P.select_images(gt) == json.loads(FROZEN.read_text())["images"]
