"""Shared parity logic (003 plan §6.10, D4; FR-011): the 20-image rule and the API-vs-reference matcher.

Pure Python + NumPy + pycocotools, so it runs on the host (tests) and inside the API image (parity_check.py).
"""

from __future__ import annotations

import hashlib
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from pycocotools import mask as mask_utils

GT_FILE = "data/jodd/annotations/test_merged_2026-09-14.json"
TIERS = ("1", "2", "3-4", "5-8", "9+")
COMMON_SIZE = (480, 360)
PER_TIER = 4

SCORE_TOL = 1e-3
BOX_IOU_MIN = 0.99
MASK_IOU_MIN = 0.98

RULE = (
    "Annotated images of test_merged_2026-09-14.json (B0's recorded GT), grouped by instance count into the tiers "
    "1, 2, 3-4, 5-8, 9+. Within a tier, images are ordered by the SHA-256 of the file name; the tier's first image "
    "that isn't 480 x 360 is taken, then the first three that are. Frozen; never regenerated (003 plan D4)."
)


def tier_of(n: int) -> str:
    if n <= 1:
        return "1"
    if n == 2:
        return "2"
    if n <= 4:
        return "3-4"
    if n <= 8:
        return "5-8"
    return "9+"


def _sha(name: str) -> str:
    return hashlib.sha256(name.encode("utf-8")).hexdigest()


def select_images(gt: dict[str, Any]) -> list[dict[str, Any]]:
    counts: dict[int, int] = {}
    for a in gt["annotations"]:
        counts[a["image_id"]] = counts.get(a["image_id"], 0) + 1
    by_tier: dict[str, list[dict[str, Any]]] = {t: [] for t in TIERS}
    for im in gt["images"]:
        if im["id"] in counts:
            by_tier[tier_of(counts[im["id"]])].append(im)
    out: list[dict[str, Any]] = []
    for t in TIERS:
        ordered = sorted(by_tier[t], key=lambda im: _sha(im["file_name"]))
        odd = [im for im in ordered if (im["width"], im["height"]) != COMMON_SIZE][:1]
        common = [im for im in ordered if (im["width"], im["height"]) == COMMON_SIZE][: PER_TIER - len(odd)]
        if len(odd) + len(common) != PER_TIER:
            raise ValueError(f"tier {t} has fewer than {PER_TIER} usable images")
        for im in odd + common:
            out.append(
                {"id": im["id"], "file_name": im["file_name"], "width": im["width"], "height": im["height"], "tier": t}
            )
    return out


# ---- matching ---------------------------------------------------------------------------------------------------


def box_iou(a: list[float], b: list[float]) -> float:
    """IoU of two xyxy boxes."""
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else (1.0 if a == b else 0.0)


def mask_iou(a: np.ndarray, b: np.ndarray) -> float:
    union = np.logical_or(a, b).sum()
    if union == 0:
        return 1.0
    return float(np.logical_and(a, b).sum()) / float(union)


def decode_rle(rle: dict[str, Any]) -> np.ndarray:
    return mask_utils.decode({"size": list(rle["size"]), "counts": rle["counts"].encode("ascii")}).astype(bool)


@dataclass
class Match:
    """One image's comparison. `ok` is False when anything is off; `problems` says what."""

    n_boxes: tuple[int, int] = (0, 0)  # (reference, api)
    n_masks: tuple[int, int] = (0, 0)
    worst_score_delta: float = 0.0
    min_box_iou: float = 1.0
    min_mask_iou: float = 1.0
    problems: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.problems


def _pair(
    ref: list[dict[str, Any]], api: list[dict[str, Any]], iou: Callable[[int, int], float]
) -> tuple[list[tuple[int, int]], list[str]]:
    """Pairs each reference item with an API item of the same label, greedily by highest IoU (plan §6.10, amended
    2026-11-27). Score order isn't used: two same-label items whose scores are within the tolerance can swap order
    between the two runs, and pairing by score then compares different objects. Returns index pairs and problems.
    """
    problems: list[str] = []
    pairs: list[tuple[int, int]] = []
    labels = sorted({r["label"] for r in ref} | {a["label"] for a in api})
    for lab in labels:
        r_idx = [i for i, r in enumerate(ref) if r["label"] == lab]
        a_idx = [j for j, a in enumerate(api) if a["label"] == lab]
        if len(r_idx) != len(a_idx):
            problems.append(f"label {lab}: reference has {len(r_idx)}, API has {len(a_idx)}")
        cand = sorted(((iou(i, j), i, j) for i in r_idx for j in a_idx), key=lambda c: (-c[0], c[1], c[2]))
        used_r: set[int] = set()
        used_a: set[int] = set()
        for _, i, j in cand:
            if i not in used_r and j not in used_a:
                used_r.add(i)
                used_a.add(j)
                pairs.append((i, j))
    return pairs, problems


def match(reference: dict[str, Any], api_result: dict[str, Any]) -> Match:
    """Compare one image. `reference` is a parity_reference.py record; `api_result` the API's PredictionResult.

    Reference boxes are xyxy in the 640 x 480 frame with 0-based decoder labels; API boxes are xywh with the
    annotation category ids, which the reference record maps through its `label2cat`.
    """
    m = Match()
    label2cat = {int(k): v for k, v in reference["label2cat"].items()}

    ref_b = [
        {"label": label2cat[int(lab)], "score": float(s), "box": [float(v) for v in b]}
        for b, s, lab in zip(reference["boxes"], reference["box_scores"], reference["box_labels"], strict=True)
    ]
    api_b = [
        {
            "label": d["class_id"],
            "score": float(d["score"]),
            "box": [d["box"][0], d["box"][1], d["box"][0] + d["box"][2], d["box"][1] + d["box"][3]],
        }
        for d in api_result["detections"]
    ]
    m.n_boxes = (len(ref_b), len(api_b))
    if len(ref_b) != len(api_b):
        m.problems.append(f"boxes: reference {len(ref_b)}, API {len(api_b)}")
    pairs, probs = _pair(ref_b, api_b, lambda i, j: box_iou(ref_b[i]["box"], api_b[j]["box"]))
    m.problems += [f"boxes: {p}" for p in probs]
    for i, j in pairs:
        ds = abs(ref_b[i]["score"] - api_b[j]["score"])
        iou = box_iou(ref_b[i]["box"], api_b[j]["box"])
        m.worst_score_delta = max(m.worst_score_delta, ds)
        m.min_box_iou = min(m.min_box_iou, iou)
        if ds > SCORE_TOL:
            m.problems.append(f"box score off by {ds:.2e}")
        if iou < BOX_IOU_MIN:
            m.problems.append(f"box IoU {iou:.4f}")

    ref_m = [
        {"label": label2cat[int(lab)], "score": float(s), "mask": decode_rle(r)}
        for r, s, lab in zip(reference["masks"], reference["mask_scores"], reference["mask_labels"], strict=True)
    ]
    api_m = [
        {"label": x["class_id"], "score": float(x["score"]), "mask": decode_rle(x["rle"])} for x in api_result["masks"]
    ]
    m.n_masks = (len(ref_m), len(api_m))
    if len(ref_m) != len(api_m):
        m.problems.append(f"masks: reference {len(ref_m)}, API {len(api_m)}")
    pairs, probs = _pair(ref_m, api_m, lambda i, j: mask_iou(ref_m[i]["mask"], api_m[j]["mask"]))
    m.problems += [f"masks: {p}" for p in probs]
    for i, j in pairs:
        ds = abs(ref_m[i]["score"] - api_m[j]["score"])
        iou = mask_iou(ref_m[i]["mask"], api_m[j]["mask"])
        m.worst_score_delta = max(m.worst_score_delta, ds)
        m.min_mask_iou = min(m.min_mask_iou, iou)
        if ds > SCORE_TOL:
            m.problems.append(f"mask score off by {ds:.2e}")
        if iou < MASK_IOU_MIN:
            m.problems.append(f"mask IoU {iou:.4f}")
    return m


def percentile(values: list[float], q: float) -> float:
    return float(np.percentile(np.asarray(values, dtype=float), q)) if values else float("nan")
