"""`headline` (B0, mean over seeds) and `object_size`."""

from __future__ import annotations

from typing import Any

from ..files import ExportError, Repo
from ..metric import Context, from_sidecars
from ..sources import check_number_in_quote, quote_line

COCO_KEYS = ["AP", "AP50", "AP75", "AP_S", "AP_M", "AP_L"]
TASKS = {"box": "bbox", "mask": "segm"}
OBJECT_SIZE = {"bins": "COCO: S < 32^2, M < 96^2, L >= 96^2 px"}


def quoted_text(repo: Repo, spec: dict[str, Any]) -> str:
    """A text fact (the config name) that must appear verbatim in the quote, and the quote in its file."""
    value, file, quote = str(spec["value"]), spec["file"], spec["quote"]
    quote_line(repo.read_text(file), quote, file)
    if value not in quote:
        raise ExportError(file, f"quote {quote!r} doesn't contain {value!r}")
    return value


def quoted_number(repo: Repo, spec: dict[str, Any]) -> float:
    value, file, quote = float(spec["value"]), spec["file"], spec["quote"]
    quote_line(repo.read_text(file), quote, file)
    check_number_in_quote(value, quote, file)
    return value


def coco(ctx: Context, cars: list, task: str) -> dict[str, Any]:
    return {k: from_sidecars(ctx, cars, ["results", TASKS[task], k]) for k in COCO_KEYS}


def build(ctx: Context, sources: dict[str, Any], b0_name: str) -> tuple[dict[str, Any], float]:
    spec = sources["headline"]
    cars = ctx.sidecars(spec["runs"], dataset="jodd")
    gt = cars[0].ground_truth
    if gt != sources["ground_truth"]:
        raise ExportError(cars[0].file, f"scored on {gt!r}, but the site reports {sources['ground_truth']!r}")
    params = quoted_number(ctx.repo, spec["params"])
    headline = {
        "model": {
            "id": "b0",
            "name": b0_name,
            "config": quoted_text(ctx.repo, spec["config"]),
            "params_m": params,
        },
        "box": coco(ctx, cars, "box"),
        "mask": coco(ctx, cars, "mask"),
    }
    return headline, params
