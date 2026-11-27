"""The torch engine: rebuilds checkpoints exactly as the thesis evaluation does and runs them (003 T034).

Used only with ENGINE=seabednet, inside the API container (FROM seabednet:v2). Constitution Art. IV:
- IV.1 the thesis repo is read-only: this module only reads from it, and the container mounts it read-only.
- IV.2 the rebuild is eval_test_verified.evaluate_checkpoint's, line for line: load_ns(notebook), torch.load on the CPU,
  setdefault("fusion_mode", "fcu_residual"), Config(**saved_cfg), build_branches(pretrained=False, ...), SeaBedNetV2,
  transfer_weights, and a refusal unless no tensor was skipped. It also refuses when a model tensor is missing from the
  checkpoint, which transfer_weights doesn't count (found by T036).
- IV.3 the libraries are the training image's own; IV.4 fp32 under no_grad, no autocast (003 plan D1).
"""

from __future__ import annotations

import os
import sys
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import torch

from ..config import Settings
from ..logging import EventLog
from ..preprocess import INPUT_H, INPUT_W
from ..registry import Registry, Variant
from .base import RawPrediction

PINNED = "b0"


@dataclass
class Loaded:
    model: Any
    cfg: Any
    det_on: bool
    seg_on: bool


class SeabednetEngine:
    def __init__(self, settings: Settings, registry: Registry, log: EventLog | None = None) -> None:
        # FR-010: refuse at once, so the process exits non-zero instead of silently running on the CPU.
        if settings.device == "cuda" and not torch.cuda.is_available():
            raise RuntimeError("CUDA isn't available; set DEVICE=cpu for development.")
        if settings.seabednet_repo is None:
            raise RuntimeError("SEABEDNET_REPO must be set for ENGINE=seabednet")
        self.device = settings.device
        self.repo = Path(settings.seabednet_repo).resolve()
        self.registry = registry
        self.cache_size = settings.model_cache_size
        self.log = log or EventLog()
        self.ns: dict[str, Any] | None = None
        self._models: OrderedDict[str, Loaded] = OrderedDict()
        self._lock = threading.Lock()

    # ---- start-up ----------------------------------------------------------------------------------------------

    def start(self) -> float:
        # The thesis code resolves its own files relative to the repo (eval_test_verified.main chdirs there too).
        # The API itself uses absolute paths only, so the chdir doesn't affect it.
        os.chdir(self.repo)
        if str(self.repo) not in sys.path:
            sys.path.insert(0, str(self.repo))
        from eval_test_verified import _hub_offline_fallback  # noqa: PLC0415 (thesis repo, container only)
        from qa_full_smoke import load_ns  # noqa: PLC0415

        _hub_offline_fallback()
        self.ns = load_ns(self.registry.notebook)
        b0 = self.registry.variants[PINNED]
        self._ensure(b0)
        zero = np.zeros((1, 3, INPUT_H, INPUT_W), np.float32)
        return self.infer(b0, zero, lambda _: None).model_ms

    # ---- loading (C-Art. IV.2) -----------------------------------------------------------------------------

    def read_checkpoint(self, path: Path) -> dict[str, Any]:
        return torch.load(path, map_location="cpu", weights_only=False)

    def build(self, variant: Variant) -> Loaded:
        ns = self.ns
        assert ns is not None, "start() first"
        path = self.registry.checkpoint_path(self.repo, variant)
        saved = self.read_checkpoint(path)
        saved_cfg = dict(saved["cfg"])
        saved_cfg.setdefault("fusion_mode", "fcu_residual")  # F19/F21 guard, as in the evaluation
        cfg = ns["Config"](**saved_cfg)
        stage = saved_cfg.get("stage", "jodd")
        if stage != "jodd":
            raise RuntimeError(f"{path.name}: stage {stage!r}; the service serves JODD models only")
        seg_on = cfg.head_mode in ("dual", "solov2_only")
        det_on = bool(cfg.det_enabled)
        if (det_on, seg_on) != (variant.draws_boxes, variant.draws_masks):
            raise RuntimeError(
                f"{path.name}: checkpoint draws boxes={det_on} masks={seg_on}, but variants.yaml says "
                f"{variant.id} draws boxes={variant.draws_boxes} masks={variant.draws_masks}"
            )
        cnn_feat, vit = ns["build_branches"](
            pretrained=False, cnn_arch=cfg.cnn_arch, vit_arch=getattr(cfg, "vit_arch", "vits14")
        )
        model = ns["SeaBedNetV2"](cfg, cnn_feat, vit)
        state = saved["model"] if "model" in saved else saved
        loaded, skipped = ns["transfer_weights"](model, state, verbose=False)
        if skipped != 0:
            raise RuntimeError(f"strict load failed for {path.name}: {skipped} tensors skipped (architecture mismatch)")
        # transfer_weights counts only checkpoint tensors it can't place; a model tensor the checkpoint lacks would
        # keep its random init unnoticed. Stricter than the evaluation, and it can only refuse, never change a number.
        missing = len(model.state_dict()) - loaded
        if missing != 0:
            raise RuntimeError(f"strict load failed for {path.name}: {missing} model tensors missing")
        del saved, state
        model.to(torch.device(self.device)).eval()
        return Loaded(model, cfg, det_on, seg_on)

    def _ensure(self, variant: Variant) -> Loaded:
        with self._lock:
            hit = self._models.get(variant.id)
            if hit is not None:
                self._models.move_to_end(variant.id)
                return hit
        loaded = self.build(variant)
        with self._lock:
            self._models[variant.id] = loaded
            while len(self._models) > self.cache_size:
                victim = next((k for k in self._models if k != PINNED), None)
                if victim is None:
                    break
                del self._models[victim]
                self.log("variant_evicted", variant=victim)
        if self.device == "cuda":
            torch.cuda.empty_cache()
        return loaded

    def loaded(self) -> list[str]:
        with self._lock:
            return list(self._models)

    def drop(self, variant_id: str) -> None:
        with self._lock:
            self._models.pop(variant_id, None)
        if self.device == "cuda":
            torch.cuda.empty_cache()

    # ---- one prediction (003 plan §6.4) -----------------------------------------------------------------------

    def infer(self, variant: Variant, x: np.ndarray, on_step: Callable[[str], None]) -> RawPrediction:
        if variant.id not in self.loaded():
            on_step("Loading model")
        m = self._ensure(variant)
        on_step("Running detection and segmentation")
        ns = self.ns
        assert ns is not None
        hw = (INPUT_H, INPUT_W)
        with torch.no_grad():
            imgs = torch.from_numpy(x).to(torch.device(self.device))
            self._sync()
            t0 = time.perf_counter()
            out = m.model(imgs)
            dets = ns["decode_detections"](m.model, out, hw, m.cfg) if m.det_on else None
            segs = ns["decode_masks"](out, hw, m.cfg) if m.seg_on else None
            self._sync()
            model_ms = (time.perf_counter() - t0) * 1000
        raw = RawPrediction.empty(model_ms)
        if dets and len(dets[0]["boxes"]) > 0:
            raw.boxes = dets[0]["boxes"].cpu().numpy()
            raw.box_scores = dets[0]["scores"].cpu().numpy()
            raw.box_labels = dets[0]["labels"].cpu().numpy()
        if segs and len(segs[0]["masks"]) > 0:
            # The evaluation's own conversion: m.numpy().astype(np.uint8), then RLE of that.
            raw.masks = segs[0]["masks"].cpu().numpy().astype(np.uint8).astype(bool)
            raw.mask_scores = segs[0]["scores"].cpu().numpy()
            raw.mask_labels = segs[0]["labels"].cpu().numpy()
        return raw

    def _sync(self) -> None:
        if self.device == "cuda":
            torch.cuda.synchronize()
