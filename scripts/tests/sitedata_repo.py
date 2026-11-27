"""A small synthetic thesis repo and this repo's three inputs, shaped like the real files (002 plan §2).

The numbers are invented for the tests and never ship (constitution Art. I.1).
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import pytest
import yaml

from site_data.export import Paths

WEBSITE = Path(__file__).resolve().parents[2]
GT = "data/jodd/annotations/test_gt.json"
NOTEBOOK = "nb_v5.ipynb"
COCO = ["AP", "AP50", "AP75", "AP_S", "AP_M", "AP_L"]

B0_BOX = [0.60, 0.62, 0.64]  # mean 0.62, sd 0.02
B0_MASK = [0.50, 0.53, 0.53]  # mean 0.52, sd 0.017321

RUNS_MD = """# Runs, synthetic

| reference | val bbox / segm | test bbox / segm (bbox AP50) |
|---|---|---|
| Semi-final BASE (n=1, 50 ep) | 0.5000 / 0.4000 | 0.5500 / 0.5400 (0.7500) |

## 1 · Colour

Intro text. Below the 0.03 MDE, single runs read as no detectable effect.

| run | started | what changed | control | val bbox / segm | Δ vs control | test bbox / segm (AP50) | verdict | finding |
|---|---|---|---|---|---|---|---|---|
| **SAME** | 10-01 | stems changed | BASE | 0.5010 / 0.4000 | +0.0010 / -0.0000 | – | no detectable difference (mean |γ| 0.02) | F95 |
| **UP** | 10-02 | bigger ViT | BASE | 0.5600 / 0.4400 | **+0.0600** / **+0.0400** | – | FAVOURED on both (n=1) | F108 |

## 2 · Other

| run | started | what changed | control | val bbox / segm | Δ vs control | test bbox / segm (AP50) | verdict | finding |
|---|---|---|---|---|---|---|---|---|
| **DOWN** | 10-03 | worse thing | BASE | 0.4600 / 0.3600 | -0.0400 / -0.0400 | – | worse on both | F90 |
| **DAPFT_ROW** | 10-04 | pretraining stage | BASE | 0.5100 / 0.4000 | +0.0100 / +0.0000 | – | no detectable effect at n=1 | F99/F100 |
| **OTHER_CONTROL** | 10-05 | something | NOT_BASE | 0.5 / 0.4 | +0.0 / +0.0 | – | no detectable difference | F1 |
"""

PUB_MD = """# SOTA, synthetic
| method | AP |
|---|---|
| **UDINO-X** | **62.0** |
UWSAM-Y box mAP 45.8 against ours; UDINO-X's 69.5 M parameters; UWSAM-Y has 632.30 M.
"""


def coco(ap: float) -> dict[str, float]:
    return {k: round(ap + i * 0.001, 6) for i, k in enumerate(COCO)}


def sidecar(dataset: str, ann: str, box: float | None, mask: float | None) -> dict:
    results = {}
    if box is not None:
        results["bbox"] = coco(box)
    if mask is not None:
        results["segm"] = coco(mask)
    return {
        "run": "x",
        "notebook": NOTEBOOK,
        "dataset": dataset,
        "split": "test",
        "ann": ann,
        "loaded": 10,
        "skipped": 0,
        "results": results,
    }


@dataclass
class Fixture:
    repo: Path
    site: Path
    paths: Paths
    sources: dict = field(default_factory=dict)

    def write(self, rel: str, data: object) -> None:
        p = self.repo / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")

    def json(self, rel: str) -> dict:
        return json.loads((self.repo / rel).read_text(encoding="utf-8"))

    def save_sources(self) -> None:
        self.paths.sources.write_text(yaml.safe_dump(self.sources, sort_keys=False), encoding="utf-8")

    def variants(self) -> dict:
        return yaml.safe_load(self.paths.variants.read_text(encoding="utf-8"))

    def save_variants(self, data: dict) -> None:
        self.paths.variants.write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")


@pytest.fixture
def fx(tmp_path: Path) -> Fixture:
    repo, site = tmp_path / "thesis", tmp_path / "site"
    site.mkdir()
    f = Fixture(
        repo,
        site,
        Paths(
            out=site / "data/site_data.json",
            sources=site / "sources.yaml",
            published=site / "published.yaml",
            variants=site / "variants.yaml",
            schema=WEBSITE / "specs/002-site-data/contracts/site-data.schema.json",
        ),
    )
    f.write("eval_test_verified.py", "# marker\n")
    for i, run in enumerate(["b0_s0", "b0_s1", "b0_s2"]):
        f.write(f"{run}.pth.eval.json", sidecar("jodd", GT, B0_BOX[i], B0_MASK[i]))
    f.write(
        "tta.json",
        {
            "split": "test",
            "checkpoints": {
                f"{run}.pth": {
                    "plain": {
                        "bbox": {"AP": coco(B0_BOX[i])["AP"]},
                        "segm": {"AP": coco(B0_MASK[i])["AP"]},
                    },
                    "tta": {
                        "bbox": {"AP": B0_BOX[i] + 0.01, "AP50": 0.80},
                        "segm": {"AP": B0_MASK[i] + 0.01, "AP50": 0.79},
                    },
                }
                for i, run in enumerate(["b0_s0", "b0_s1", "b0_s2"])
            },
        },
    )
    f.write("sota_ruod_s0.pth.eval.json", sidecar("ruod", "data/ruod/test.json", 0.65, None))
    f.write("sota_uiis_s0.pth.eval.json", sidecar("uiis10k", "data/uiis/test.json", 0.49, 0.47))
    f.write("sota_uiis_s1.pth.eval.json", sidecar("uiis10k", "data/uiis/test.json", 0.51, 0.48))
    f.write("PUB.md", PUB_MD)
    f.write("HANDOFF.md", 'Deployed model = B0, "CONF_X" (chosen).\n')
    f.write("PREREG.md", "Ours: 352.3 M parameters (304.4 M of them the ViT-L).\n")
    f.write("RUNS.md", RUNS_MD)
    cats = [{"id": 1, "name": "fish"}, {"id": 2, "name": "crab"}, {"id": 3, "name": "shrimp"}]
    f.write(GT, {"categories": cats, "images": [], "annotations": []})
    f.write(
        "data/jodd/annotations/train_gt.json",
        {"categories": cats, "annotations": [{"category_id": c} for c in (2, 2, 2, 1, 3, 1)]},
    )

    f.sources = {
        "ground_truth": GT,
        "sidecar": "{run}.pth.eval.json",
        "headline": {
            "config": {
                "value": "CONF_X",
                "file": "HANDOFF.md",
                "quote": 'Deployed model = B0, "CONF_X"',
            },
            "params": {"value": 352.3, "file": "PREREG.md", "quote": "352.3 M parameters"},
            "runs": ["b0_s0", "b0_s1", "b0_s2"],
        },
        "tta": {"file": "tta.json", "checkpoints": ["b0_s0.pth", "b0_s1.pth", "b0_s2.pth"]},
        "benchmarks": [
            {
                "benchmark": "RUOD",
                "task": "box",
                "protocol": "UDINO",
                "dataset": "ruod",
                "runs": ["sota_ruod_s0"],
                "published": "udino",
                "note": "n = 1.",
            },
            {
                "benchmark": "UIIS10K",
                "task": "mask",
                "protocol": "official",
                "dataset": "uiis10k",
                "runs": ["sota_uiis_s0", "sota_uiis_s1"],
                "published": "uwsam_box",
                "note": "n = 2.",
            },
        ],
        "config_changes": {
            "file": "RUNS.md",
            "rule": {"mde": 0.03, "applies_when_n": 1, "quote": "Below the 0.03 MDE"},
            "baseline": {
                "id": "base",
                "label": "Semi-final BASE (n=1, 50 ep)",
                "run": "BASE",
                "n": 1,
            },
            "rows": [
                {"section": 1, "label": "SAME", "n": 1},
                {"section": 1, "label": "UP", "n": 1},
                {"section": 2, "label": "DOWN", "n": 1},
                {
                    "section": 2,
                    "label": "DAPFT_ROW",
                    "n": 1,
                    "reading": "dropped",
                    "evidence": ["F29", "F33"],
                },
            ],
        },
        "variants": {"metric_runs": {"b0": ["b0_s0", "b0_s1", "b0_s2"]}, "miou": {}},
        "classes": {"names_from": GT, "rank_from": "data/jodd/annotations/train_gt.json"},
    }
    f.save_sources()
    f.paths.published.write_text(
        yaml.safe_dump(
            {
                "udino": {
                    "model": "UDINO-X",
                    "value": 62.0,
                    "unit": "percent",
                    "params_m": 69.5,
                    "citation": "Synthetic citation.",
                    "file": "PUB.md",
                    "value_quote": "| **UDINO-X** | **62.0** |",
                    "params_quote": "UDINO-X's 69.5 M parameters",
                },
                "uwsam_box": {
                    "model": "UWSAM-Y",
                    "value": 45.8,
                    "unit": "percent",
                    "params_m": 632.3,
                    "citation": "Synthetic citation.",
                    "file": "PUB.md",
                    "value_quote": "UWSAM-Y box mAP 45.8",
                    "params_quote": "UWSAM-Y has 632.30 M",
                },
            }
        ),
        encoding="utf-8",
    )
    variant = {
        "what_changed": "Synthetic.",
        "component": "synthetic",
        "group": None,
        "description": "Synthetic.",
        "draws_boxes": True,
        "draws_masks": True,
    }
    f.save_variants(
        {
            "notebook": NOTEBOOK,
            "annotations": GT,
            "variants": [
                {
                    "id": "b0",
                    "name": "Final model",
                    **variant,
                    "menu_order": 1,
                    "checkpoint_id": "b0_s0",
                },
                {
                    "id": "seg_only",
                    "name": "Seg",
                    **variant,
                    "draws_boxes": False,
                    "menu_order": 2,
                    "checkpoint_id": None,
                },
            ],
        }
    )
    return f
