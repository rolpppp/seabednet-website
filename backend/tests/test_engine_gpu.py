"""The torch engine on the real B0 checkpoint (003 T035; US2 AS2, FR-006, FR-010). Container and GPU only.

Skipped unless torch imports, CUDA is visible and SEABEDNET_REPO points at the thesis repo. Run it in the API image
after scripts/gpu_guard.sh says the GPU is free (constitution Art. IV.8); the host suite skips it.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

torch = pytest.importorskip("torch")
REPO = os.environ.get("SEABEDNET_REPO", "")
pytestmark = pytest.mark.skipif(
    not (torch.cuda.is_available() and REPO and (Path(REPO) / "eval_test_verified.py").is_file()),
    reason="needs the API container with a GPU and the thesis repo",
)

BACKEND = Path(__file__).parents[1]


@pytest.fixture(scope="module")
def engine():
    from app.config import Settings
    from app.engine.seabednet import SeabednetEngine
    from app.registry import load_registry

    settings = Settings.from_env({**os.environ, "DEVICE": "cuda"})
    registry = load_registry(settings.variants_file, Path(REPO), require_checkpoints=True)
    eng = SeabednetEngine(settings, registry)
    cwd = os.getcwd()
    eng.warm_ms = eng.start()
    os.chdir(cwd)
    return eng


def test_b0_loads_strictly_and_warms(engine) -> None:
    assert engine.loaded() == ["b0"] and engine.warm_ms > 0


def test_zero_image_gives_valid_lists(engine) -> None:
    raw = engine.infer(engine.registry.variants["b0"], np.zeros((1, 3, 480, 640), np.float32), lambda _: None)
    assert raw.boxes.shape[1:] == (4,) and len(raw.boxes) == len(raw.box_scores) == len(raw.box_labels)
    assert raw.masks.shape[1:] == (480, 640) and raw.masks.dtype == bool
    assert all(0.05 <= s <= 1 for s in raw.box_scores)


def _patched_build(engine, change):
    b0 = engine.registry.variants["b0"]
    real = engine.read_checkpoint

    def patched(path):
        saved = real(path)
        change(saved["model"] if "model" in saved else saved)
        return saved

    engine.read_checkpoint = patched
    try:
        engine.build(b0)
    finally:
        engine.read_checkpoint = real


def test_one_wrong_shape_tensor_refuses(engine) -> None:
    """What the evaluation's own assertion catches: a checkpoint tensor that doesn't fit (skipped == 1)."""

    def reshape_one(state):
        k = next(k for k, v in state.items() if v.ndim >= 1 and v.shape[0] > 1)
        state[k] = state[k][:-1].clone()

    with pytest.raises(RuntimeError, match=r"strict load failed .* 1 tensors skipped"):
        _patched_build(engine, reshape_one)


def test_one_missing_tensor_refuses(engine) -> None:
    """transfer_weights doesn't count a tensor the checkpoint lacks; the engine's completeness check does."""
    with pytest.raises(RuntimeError, match=r"strict load failed .* 1 model tensors missing"):
        _patched_build(engine, lambda state: state.pop(next(iter(state))))


def test_lru_never_evicts_b0(engine) -> None:
    others = [v for v in engine.registry.variants.values() if v.trained and v.id != "b0"]
    if len(others) < engine.cache_size:
        pytest.skip("needs more trained variants than cache slots")
    for v in others:
        engine.infer(v, np.zeros((1, 3, 480, 640), np.float32), lambda _: None)
    assert "b0" in engine.loaded() and len(engine.loaded()) == engine.cache_size


def test_refuses_cuda_when_unavailable() -> None:
    code = (
        "from app.config import Settings; from app.engine.seabednet import SeabednetEngine; "
        "SeabednetEngine(Settings(device='cuda', seabednet_repo='x'), None)"
    )
    env = {**os.environ, "CUDA_VISIBLE_DEVICES": ""}
    res = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert res.returncode != 0 and "CUDA isn't available; set DEVICE=cpu" in res.stderr
