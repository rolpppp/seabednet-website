"""A deterministic engine with no torch, for tests and frontend smoke runs (ENGINE=fake; 003 T021).

The predictions are canned shapes, not model output, and never reach a page as results (constitution Art. I.1):
the fake engine is never used with the real site data.
"""

from __future__ import annotations

import threading
from collections.abc import Callable

import numpy as np

from ..preprocess import INPUT_H, INPUT_W
from ..registry import Variant
from .base import RawPrediction


class FakeEngine:
    def __init__(self, device: str = "cpu", *, model_ms: float = 40.0, start_error: Exception | None = None) -> None:
        self.device = device
        self.model_ms = model_ms
        self.start_error = start_error
        self.fail_next: Exception | None = None  # tests: the next infer raises this
        self.gate: threading.Event | None = None  # tests: infer waits here, so a job stays "running"
        self.started = threading.Event()  # set when infer begins
        self._loaded: list[str] = []
        self.calls: list[str] = []
        self.dropped: list[str] = []

    def start(self) -> float:
        if self.start_error is not None:
            raise self.start_error
        self._loaded = ["b0"]
        return self.model_ms

    def loaded(self) -> list[str]:
        return list(self._loaded)

    def drop(self, variant_id: str) -> None:
        self.dropped.append(variant_id)
        if variant_id in self._loaded:
            self._loaded.remove(variant_id)

    def infer(self, variant: Variant, x: np.ndarray, on_step: Callable[[str], None]) -> RawPrediction:
        assert x.shape == (1, 3, INPUT_H, INPUT_W) and x.dtype == np.float32
        if variant.id not in self._loaded:
            on_step("Loading model")
            self._loaded.append(variant.id)
        on_step("Running detection and segmentation")
        self.calls.append(variant.id)
        self.started.set()
        if self.gate is not None:
            self.gate.wait(timeout=10)
        if self.fail_next is not None:
            err, self.fail_next = self.fail_next, None
            raise err
        return self.canned(variant)

    def canned(self, variant: Variant) -> RawPrediction:
        raw = RawPrediction.empty(self.model_ms)
        if variant.draws_boxes:
            raw.boxes = np.array([[100.0, 120.0, 220.0, 200.0], [300.0, 50.0, 340.0, 90.0]], np.float32)
            raw.box_scores = np.array([0.9, 0.4], np.float32)
            raw.box_labels = np.array([0, 1], np.int64)
        if variant.draws_masks:
            m = np.zeros((1, INPUT_H, INPUT_W), bool)
            m[0, 130:190, 110:210] = True
            raw.masks = m
            raw.mask_scores = np.array([0.85], np.float32)
            raw.mask_labels = np.array([0], np.int64)
        return raw
