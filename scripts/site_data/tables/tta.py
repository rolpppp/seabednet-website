"""`tta`: flip test-time augmentation, kept apart from model numbers (constitution Art. I.4)."""

from __future__ import annotations

from typing import Any

from ..files import ExportError, dig, number
from ..metric import Context, from_values

TIE_TOLERANCE = 1e-9


def build(ctx: Context, sources: dict[str, Any]) -> dict[str, Any]:
    spec = sources["tta"]
    rel = spec["file"]
    data = ctx.repo.read_json(rel)
    if data.get("split") != "test":
        raise ExportError(rel, f"split is {data.get('split')!r}, expected 'test'")
    ckpts = spec["checkpoints"]
    runs = [c.removesuffix(".pth") for c in ckpts]
    # The TTA file records no GT file. Its "plain" scores must equal each run's own sidecar, which ties both
    # (and therefore the GT) together; otherwise the two files are about different evaluations.
    cars = ctx.sidecars(runs, dataset="jodd")
    if len(cars) != len(ckpts):
        raise ExportError(rel, "a TTA checkpoint has no evaluation sidecar")
    for ckpt, car in zip(ckpts, cars, strict=True):
        for task in ("bbox", "segm"):
            plain = number(dig(data, ["checkpoints", ckpt, "plain", task, "AP"], rel), rel, "plain AP")
            stored = number(dig(car.data, ["results", task, "AP"], car.file), car.file, "AP")
            if abs(plain - stored) > TIE_TOLERANCE:
                raise ExportError(rel, f"{ckpt} plain {task} AP {plain} differs from {car.file} ({stored})")
    out: dict[str, Any] = {}
    for name, task in (("box", "bbox"), ("mask", "segm")):
        out[name] = {}
        for key in ("AP", "AP50"):
            keys = ["checkpoints", "<checkpoint>", "tta", task, key]
            values = [number(dig(data, ["checkpoints", c, "tta", task, key], rel), rel, key) for c in ckpts]
            source = ctx.repo.source(rel, ".".join(keys), cars[0].ground_truth)
            out[name][key] = from_values(values, runs, source, split="test", tta=True)
    return out
