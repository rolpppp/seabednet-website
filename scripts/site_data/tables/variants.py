"""`variants` from backend/variants.yaml, with test scores for trained ones (spec FR-002; 002 plan E5, E6)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

from ..files import ExportError
from ..metric import Context, from_sidecars

REQUIRED = [
    "id",
    "name",
    "what_changed",
    "component",
    "group",
    "description",
    "draws_boxes",
    "draws_masks",
]


def load(path: Path) -> dict[str, Any]:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except FileNotFoundError as e:
        raise ExportError(path, "file not found") from e
    if not isinstance(data, dict) or not isinstance(data.get("variants"), list) or not data["variants"]:
        raise ExportError(path, "expected a top-level 'variants' list")
    missing = [
        f"{v.get('id', f'entry {i + 1}')}: {key}"
        for i, v in enumerate(data["variants"])
        for key in REQUIRED
        if key not in v
    ]
    if missing:
        raise ExportError(path, "missing fields (never filled in by the exporter): " + ", ".join(missing))
    for key in ("annotations", "notebook"):
        if not isinstance(data.get(key), str):
            raise ExportError(path, f"missing top-level {key!r}")
    return data


def build(ctx: Context, sources: dict[str, Any], registry: dict[str, Any]) -> list[dict[str, Any]]:
    metric_runs = sources["variants"]["metric_runs"]
    unknown = sorted(set(metric_runs) - {v["id"] for v in registry["variants"]})
    if unknown:
        raise ExportError("site_data_sources.yaml", f"variants.metric_runs names unknown variants: {unknown}")
    out = []
    for v in registry["variants"]:
        ckpt = v.get("checkpoint_id")
        trained = bool(ckpt)
        box = mask = None
        if trained:
            cars = ctx.sidecars(metric_runs.get(v["id"], [ckpt]), dataset="jodd")
            if cars[0].ground_truth != sources["ground_truth"]:
                raise ExportError(
                    cars[0].file,
                    f"scored on {cars[0].ground_truth!r}, the site reports {sources['ground_truth']!r}",
                )
            box = from_sidecars(ctx, cars, ["results", "bbox", "AP"]) if v["draws_boxes"] else None
            mask = from_sidecars(ctx, cars, ["results", "segm", "AP"]) if v["draws_masks"] else None
        out.append(
            {
                "id": v["id"],
                "name": v["name"],
                "what_changed": v["what_changed"],
                "component": v["component"],
                "status": "trained" if trained else "pending",
                "checkpoint_id": ckpt or None,
                "test_box_ap": box,
                "test_mask_ap": mask,
                "test_miou": None,  # 002 plan E5
                "group": v["group"],
                "description": v["description"],
                "draws_boxes": v["draws_boxes"],
                "draws_masks": v["draws_masks"],
                "menu_order": v.get("menu_order"),
            }
        )
    return out
