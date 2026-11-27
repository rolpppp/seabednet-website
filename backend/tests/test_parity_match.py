"""003 T052: the parity matcher on synthetic predictions (plan §6.10; FR-011)."""

from __future__ import annotations

import copy

import numpy as np
import parity_lib as P

from app.results import rle

H, W = 480, 640


def _mask(x0: int, y0: int, x1: int, y1: int) -> np.ndarray:
    m = np.zeros((H, W), bool)
    m[y0:y1, x0:x1] = True
    return m


def _pair() -> tuple[dict, dict]:
    masks = [_mask(10, 10, 110, 90), _mask(200, 200, 320, 300)]
    reference = {
        "label2cat": {"0": 1, "1": 5},
        "boxes": [[10.0, 10.0, 110.0, 90.0], [200.0, 200.0, 320.0, 300.0]],
        "box_scores": [0.91, 0.42],
        "box_labels": [0, 1],
        "masks": [rle(m) for m in masks],
        "mask_scores": [0.88, 0.37],
        "mask_labels": [0, 1],
    }
    api = {
        "detections": [
            {"class_id": 1, "score": 0.91, "box": [10.0, 10.0, 100.0, 80.0]},
            {"class_id": 5, "score": 0.42, "box": [200.0, 200.0, 120.0, 100.0]},
        ],
        "masks": [
            {"class_id": 1, "score": 0.88, "rle": rle(masks[0])},
            {"class_id": 5, "score": 0.37, "rle": rle(masks[1])},
        ],
    }
    return reference, api


def test_exact_match_passes() -> None:
    ref, api = _pair()
    m = P.match(ref, api)
    assert m.ok, m.problems
    assert m.n_boxes == (2, 2) and m.n_masks == (2, 2)
    assert m.min_box_iou == 1.0 and m.min_mask_iou == 1.0


def test_order_does_not_matter() -> None:
    ref, api = _pair()
    api["detections"].reverse()
    api["masks"].reverse()
    assert P.match(ref, api).ok


def test_score_off_by_2e3_fails() -> None:
    ref, api = _pair()
    api["detections"][1]["score"] += 2e-3
    m = P.match(ref, api)
    assert not m.ok and any("score" in p for p in m.problems)


def test_score_within_tolerance_passes() -> None:
    ref, api = _pair()
    api["detections"][0]["score"] -= 5e-4  # the API rounds to 4 decimals
    assert P.match(ref, api).ok


def test_swapped_label_fails() -> None:
    ref, api = _pair()
    api["masks"][0]["class_id"] = 5
    assert not P.match(ref, api).ok


def test_box_iou_098_fails() -> None:
    ref, api = _pair()
    bad = copy.deepcopy(api)
    bad["detections"][0]["box"] = [10.0, 10.0, 98.0, 80.0]  # IoU 0.98
    m = P.match(ref, bad)
    assert not m.ok and 0.97 < m.min_box_iou < 0.99


def test_missing_mask_fails() -> None:
    ref, api = _pair()
    api["masks"].pop()
    m = P.match(ref, api)
    assert not m.ok and m.n_masks == (2, 1)


def test_mask_iou_below_098_fails() -> None:
    ref, api = _pair()
    api["masks"][0]["rle"] = rle(_mask(10, 10, 105, 90))  # IoU 0.95
    assert not P.match(ref, api).ok


def test_near_tied_scores_pair_by_iou_not_score_order() -> None:
    """Two same-label boxes whose scores swap order by less than the tolerance still pair with the same objects."""
    ref, api = _pair()
    ref["box_labels"] = [0, 0]
    ref["box_scores"] = [0.5000, 0.5003]
    for d in api["detections"]:
        d["class_id"] = 1
    api["detections"][0]["score"] = 0.5004  # same object as reference box 0, now ranked first
    api["detections"][1]["score"] = 0.5002
    m = P.match(ref, api)
    assert m.min_box_iou == 1.0 and m.ok, m.problems


def test_percentile() -> None:
    assert P.percentile([1.0, 2.0, 3.0], 50) == 2.0
