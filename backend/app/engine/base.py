"""The interface between the API layer and a model engine. The API layer never imports torch (003 plan §1)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol

import numpy as np

from ..registry import Variant


@dataclass
class RawPrediction:
    """Decoder output in the 640 × 480 input frame, in decoder order (score descending)."""

    boxes: np.ndarray  # (N, 4) float, x1 y1 x2 y2
    box_scores: np.ndarray  # (N,)
    box_labels: np.ndarray  # (N,) int, decoder labels
    masks: np.ndarray  # (M, 480, 640) bool
    mask_scores: np.ndarray  # (M,)
    mask_labels: np.ndarray  # (M,) int
    model_ms: float

    @classmethod
    def empty(cls, model_ms: float = 0.0) -> RawPrediction:
        return cls(
            boxes=np.zeros((0, 4), np.float32),
            box_scores=np.zeros(0, np.float32),
            box_labels=np.zeros(0, np.int64),
            masks=np.zeros((0, 480, 640), bool),
            mask_scores=np.zeros(0, np.float32),
            mask_labels=np.zeros(0, np.int64),
            model_ms=model_ms,
        )


class Engine(Protocol):
    device: str

    def start(self) -> float:
        """Load the final model and warm it on a zero image. Runs on the worker thread; raises if it can't.
        Returns the warm-up's model time in ms, which seeds B0's estimate."""

    def loaded(self) -> list[str]:
        """Variant ids now in memory."""

    def infer(self, variant: Variant, x: np.ndarray, on_step: Callable[[str], None]) -> RawPrediction:
        """x is float32 (1, 3, 480, 640). Calls on_step("Loading model") before loading a variant."""

    def drop(self, variant_id: str) -> None:
        """Forget a variant (after a failure), so the next job reloads it."""
