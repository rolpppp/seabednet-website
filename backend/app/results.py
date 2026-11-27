"""Engine output → contract v2 PredictionResult (003 plan §6.4; spec FR-007; C-Art. IV.5).

Detections and masks stay two independent lists; nothing links a box to a mask. Scores are the decoders' own (their
floor is the evaluation's cfg.score_thr, 0.05), so no threshold is applied here.
"""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np
from pycocotools import mask as mask_utils

from .engine.base import RawPrediction
from .preprocess import INPUT_H, INPUT_W
from .registry import ClassInfo, Variant

POLYGON_EPSILON_PX = 1.0


def rle(mask: np.ndarray) -> dict[str, Any]:
    enc = mask_utils.encode(np.asfortranarray(mask.astype(np.uint8)))
    return {
        "size": [int(enc["size"][0]), int(enc["size"][1])],
        "counts": enc["counts"].decode("ascii"),
    }


def polygon(mask: np.ndarray) -> list[list[float]]:
    """The outline of the mask's largest connected part (D9), simplified by 1 px, rounded to 0.1 px."""
    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return []
    largest = max(contours, key=cv2.contourArea)
    simple = cv2.approxPolyDP(largest, POLYGON_EPSILON_PX, True)
    pts = simple if len(simple) >= 3 else largest
    return [[round(float(x), 1), round(float(y), 1)] for x, y in pts.reshape(-1, 2)]


def _class(classes: dict[int, ClassInfo], label: int) -> ClassInfo:
    try:
        return classes[int(label)]
    except KeyError as e:
        raise ValueError(f"decoder label {label} isn't in the annotation categories") from e


def build_result(
    raw: RawPrediction,
    variant: Variant,
    classes: dict[int, ClassInfo],
    original_size: tuple[int, int],
    timing_ms: dict[str, int],
) -> dict[str, Any]:
    detections: list[dict[str, Any]] = []
    if variant.draws_boxes:
        for i, (box, score, label) in enumerate(zip(raw.boxes, raw.box_scores, raw.box_labels, strict=True)):
            c = _class(classes, label)
            x1, y1, x2, y2 = (float(v) for v in box)
            detections.append(
                {
                    "id": f"d{i + 1}",
                    "class_id": c.category_id,
                    "class_name": c.name,
                    "score": round(float(score), 4),
                    "box": [round(x1, 2), round(y1, 2), round(x2 - x1, 2), round(y2 - y1, 2)],
                }
            )
    masks: list[dict[str, Any]] = []
    if variant.draws_masks:
        for i, (m, score, label) in enumerate(zip(raw.masks, raw.mask_scores, raw.mask_labels, strict=True)):
            if m.shape != (INPUT_H, INPUT_W):
                raise ValueError(f"mask shape {m.shape}, expected {(INPUT_H, INPUT_W)}")
            c = _class(classes, label)
            masks.append(
                {
                    "id": f"m{i + 1}",
                    "class_id": c.category_id,
                    "class_name": c.name,
                    "score": round(float(score), 4),
                    "rle": rle(m),
                    "polygon": polygon(m),
                    "area": int(m.sum()),
                }
            )
    counts: dict[str, dict[str, int]] = {}
    for kind, items in (("boxes", detections), ("masks", masks)):
        for item in items:
            counts.setdefault(item["class_name"], {"boxes": 0, "masks": 0})[kind] += 1
    return {
        "variant": variant.id,
        "tta": False,
        "image": {
            "width": INPUT_W,
            "height": INPUT_H,
            "original_width": int(original_size[0]),
            "original_height": int(original_size[1]),
            "source": "upload",
        },
        "detections": detections,
        "masks": masks,
        "counts": dict(sorted(counts.items())),
        "timing_ms": timing_ms,
        "ground_truth": None,
    }
