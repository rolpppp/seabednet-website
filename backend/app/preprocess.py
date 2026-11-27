"""The evaluation's input transform, step for step (003 plan F1).

CocoDetSegDataset (seabednet_v5_run.ipynb) at test time: cv2.resize(img, (INPUT_W, INPUT_H), INTER_LINEAR), then
img.astype(np.float32).transpose(2, 0, 1) / 255.0. No crop, no flip, no jitter, no letterbox; the ImageNet mean and
std are applied inside the model. Same calls in the same order here.
"""

from __future__ import annotations

import cv2
import numpy as np

INPUT_W, INPUT_H = 640, 480


def to_input(rgb: np.ndarray) -> np.ndarray:
    """RGB uint8 (h, w, 3) → float32 (1, 3, 480, 640) in [0, 1]."""
    img = cv2.resize(rgb, (INPUT_W, INPUT_H), interpolation=cv2.INTER_LINEAR)
    chw = img.astype(np.float32).transpose(2, 0, 1) / 255.0
    return np.ascontiguousarray(chw)[None]
