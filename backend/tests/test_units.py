"""Config, registry, uploads, preprocessing, results and logging (003 T011–T020, T025)."""

from __future__ import annotations

import asyncio
import io
import json
import struct
import zlib
from pathlib import Path

import cv2
import numpy as np
import pytest
from apitest import FIXTURES, jpeg, png, with_orientation
from pycocotools import mask as mask_utils

from app.config import Settings
from app.engine.base import RawPrediction
from app.errors import ApiError
from app.logging import EventLog
from app.preprocess import to_input
from app.registry import RegistryError, load_registry
from app.results import build_result, polygon
from app.schemas import PredictionResult
from app.uploads import decode_image, read_form

# ---- config -------------------------------------------------------------------------------------------------


def test_settings_defaults() -> None:
    s = Settings.from_env({})
    assert (s.engine, s.device, s.model_cache_size, s.max_queue, s.job_ttl_s) == (
        "seabednet",
        "cuda",
        2,
        4,
        120.0,
    )
    assert s.max_upload_bytes == 10 * 1024 * 1024 and s.samples_enabled is False and s.seabednet_repo is None


@pytest.mark.parametrize(
    ("env", "match"),
    [
        ({"ENGINE": "torch"}, "ENGINE"),
        ({"DEVICE": "gpu"}, "DEVICE"),
        ({"MAX_QUEUE": "0"}, "at least 1"),
    ],
)
def test_settings_reject_bad_values(env: dict, match: str) -> None:
    with pytest.raises(ValueError, match=match):
        Settings.from_env(env)


# ---- registry -----------------------------------------------------------------------------------------------


def test_registry_trained_pending_and_labels(repo: Path) -> None:
    reg = load_registry(FIXTURES / "variants.yaml", repo, require_checkpoints=False)
    assert list(reg.variants) == ["b0", "rgb_only", "det_only", "seg_only", "cnn_only"]
    assert reg.variants["b0"].status == "trained" and reg.variants["cnn_only"].status == "pending"
    assert reg.checkpoint_path(repo, reg.variants["b0"]) == repo / "ckpt_b0.pth"
    assert {k: (c.category_id, c.name) for k, c in reg.classes.items()} == {
        0: (2, "fish"),
        1: (5, "crab"),
    }


def test_registry_missing_checkpoint_names_the_file(repo: Path) -> None:
    with pytest.raises(RegistryError, match="ckpt_b0.pth"):
        load_registry(FIXTURES / "variants.yaml", repo, require_checkpoints=True)
    for name in ("ckpt_b0", "ckpt_rgb", "ckpt_det", "ckpt_seg"):
        (repo / f"{name}.pth").write_bytes(b"")
    load_registry(FIXTURES / "variants.yaml", repo, require_checkpoints=True)


def test_registry_needs_b0(repo: Path, tmp_path: Path) -> None:
    f = tmp_path / "v.yaml"
    f.write_text(
        "notebook: n\nannotations: ann/test.json\nvariants:\n  - {id: x, draws_boxes: true, draws_masks: true}\n"
    )
    with pytest.raises(RegistryError, match="b0"):
        load_registry(f, repo, require_checkpoints=False)


def test_real_variants_yaml_parses(repo: Path) -> None:
    from app.main import FAKE_CLASSES

    reg = load_registry(
        Path(__file__).parents[1] / "variants.yaml",
        repo,
        require_checkpoints=False,
        classes=FAKE_CLASSES,
    )
    assert reg.variants["b0"].trained and len(reg.variants) == 6


# ---- uploads ------------------------------------------------------------------------------------------------


def multipart(parts: list[tuple[str, bytes, str | None]], boundary: str = "XyZ") -> tuple[str, bytes]:
    out = b""
    for name, data, filename in parts:
        disp = f'form-data; name="{name}"' + (f'; filename="{filename}"' if filename else "")
        out += f"--{boundary}\r\nContent-Disposition: {disp}\r\n\r\n".encode() + data + b"\r\n"
    return f"multipart/form-data; boundary={boundary}", out + f"--{boundary}--\r\n".encode()


async def _chunks(data: bytes, size: int = 7000):
    for i in range(0, len(data), size):
        yield data[i : i + size]


def parse(ctype: str, body: bytes, cap: int = 1_000_000):
    return asyncio.run(read_form(ctype, _chunks(body), cap))


def test_form_in_memory_fields_and_file() -> None:
    photo = jpeg()
    form = parse(*multipart([("variant", b"b0", None), ("image", photo, "a.jpg")]))
    assert form.fields == {"variant": "b0"} and form.files == {"image": photo}


def test_form_over_the_cap_is_too_large() -> None:
    with pytest.raises(ApiError) as e:
        parse(*multipart([("image", b"\xff\xd8\xff" + b"0" * 1001, "a.jpg")]), cap=1000)
    assert e.value.code == "too_large"


def test_form_not_multipart_is_invalid_request() -> None:
    with pytest.raises(ApiError) as e:
        parse("application/json", b"{}")
    assert e.value.code == "invalid_request"


def gif() -> bytes:
    return b"GIF89a\x01\x00\x01\x00\x00\x00\x00;"


def big_png(w: int, h: int) -> bytes:
    """A valid PNG header claiming w × h (the body is never decoded: the pixel cap refuses it first)."""
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    chunk = struct.pack(">I", len(ihdr)) + b"IHDR" + ihdr + struct.pack(">I", zlib.crc32(b"IHDR" + ihdr))
    return b"\x89PNG\r\n\x1a\n" + chunk


@pytest.mark.parametrize(
    "data",
    [gif(), b"just some text", jpeg()[:200], b"", big_png(10_000, 5_000)],
    ids=["gif", "text", "trunc", "0b", "50mp"],
)
def test_decode_refuses(data: bytes) -> None:
    with pytest.raises(ApiError) as e:
        decode_image(data, 40_000_000)
    assert e.value.code == "invalid_image"


def test_decode_jpeg_and_png_to_rgb() -> None:
    rgb = decode_image(jpeg(colour=(0, 0, 255)), 40_000_000)  # BGR red
    assert rgb.shape == (48, 64, 3) and rgb.dtype == np.uint8
    assert rgb[..., 0].mean() > 200 and rgb[..., 2].mean() < 50  # now R first
    assert decode_image(png(), 40_000_000).shape == (48, 64, 3)


def test_decode_applies_exif_orientation() -> None:
    rgb = decode_image(with_orientation(jpeg(64, 48), 6), 40_000_000)
    assert rgb.shape == (64, 48, 3)  # rotated upright: width and height swap


# ---- preprocessing ------------------------------------------------------------------------------------------


def test_to_input_matches_the_dataset_transform() -> None:
    rgb = np.array([[[255, 0, 0], [0, 255, 0]], [[0, 0, 255], [255, 255, 255]]], np.uint8)
    x = to_input(rgb)
    want = cv2.resize(rgb, (640, 480), interpolation=cv2.INTER_LINEAR).astype(np.float32).transpose(2, 0, 1) / 255.0
    assert x.shape == (1, 3, 480, 640) and x.dtype == np.float32
    np.testing.assert_array_equal(x[0], want)
    assert x[0, 0, 0, 0] == 1.0 and x[0, 1, 0, 0] == 0.0  # top-left pixel is red, channel 0 is R


def test_to_input_stretches_without_letterbox() -> None:
    x = to_input(np.full((270, 480, 3), 200, np.uint8))
    assert np.allclose(x, 200 / 255)  # every pixel filled: no padding


# ---- results ------------------------------------------------------------------------------------------------


@pytest.fixture
def classes(repo: Path):
    return load_registry(FIXTURES / "variants.yaml", repo, require_checkpoints=False).classes


@pytest.fixture
def variants(repo: Path):
    return load_registry(FIXTURES / "variants.yaml", repo, require_checkpoints=False).variants


def raw_two_parts() -> RawPrediction:
    raw = RawPrediction.empty(12.0)
    raw.boxes = np.array([[10.0, 20.0, 60.0, 100.0]], np.float32)
    raw.box_scores = np.array([0.91], np.float32)
    raw.box_labels = np.array([1])
    m = np.zeros((1, 480, 640), bool)
    m[0, 10:30, 10:30] = True  # 400 px
    m[0, 100:200, 300:400] = True  # 10 000 px, the largest part
    raw.masks, raw.mask_scores, raw.mask_labels = m, np.array([0.8], np.float32), np.array([0])
    return raw


TIMING = {"preprocess": 1, "model": 12, "postprocess": 2, "total": 15}


def test_result_shape_and_fields(variants, classes) -> None:
    res = build_result(raw_two_parts(), variants["b0"], classes, (1920, 1080), TIMING)
    PredictionResult.model_validate(res)
    assert res["image"] == {
        "width": 640,
        "height": 480,
        "original_width": 1920,
        "original_height": 1080,
        "source": "upload",
    }
    d = res["detections"][0]
    assert d == {
        "id": "d1",
        "class_id": 5,
        "class_name": "crab",
        "score": 0.91,
        "box": [10.0, 20.0, 50.0, 80.0],
    }
    m = res["masks"][0]
    assert (m["id"], m["class_id"], m["class_name"], m["area"]) == ("m1", 2, "fish", 10_400)
    assert res["counts"] == {"crab": {"boxes": 1, "masks": 0}, "fish": {"boxes": 0, "masks": 1}}
    assert not any("mask" in k for k in d) and not any(k in m for k in ("box", "detection_id"))


def test_rle_round_trip(variants, classes) -> None:
    raw = raw_two_parts()
    m = build_result(raw, variants["b0"], classes, (640, 480), TIMING)["masks"][0]
    assert m["rle"]["size"] == [480, 640] and isinstance(m["rle"]["counts"], str)
    back = mask_utils.decode({"size": m["rle"]["size"], "counts": m["rle"]["counts"].encode()})
    np.testing.assert_array_equal(back.astype(bool), raw.masks[0])


def test_polygon_is_the_largest_part() -> None:
    m = raw_two_parts().masks[0]
    pts = np.array(polygon(m))
    assert pts[:, 0].min() >= 299 and pts[:, 0].max() <= 400 and pts[:, 1].min() >= 99 and pts[:, 1].max() <= 200


def test_empty_prediction(variants, classes) -> None:
    res = build_result(RawPrediction.empty(), variants["b0"], classes, (640, 480), TIMING)
    assert res["detections"] == [] and res["masks"] == [] and res["counts"] == {}


def test_det_only_and_seg_only_have_one_layer(variants, classes) -> None:
    raw = raw_two_parts()
    assert build_result(raw, variants["det_only"], classes, (640, 480), TIMING)["masks"] == []
    assert build_result(raw, variants["seg_only"], classes, (640, 480), TIMING)["detections"] == []


def test_unknown_label_fails(variants, classes) -> None:
    raw = raw_two_parts()
    raw.box_labels = np.array([7])
    with pytest.raises(ValueError, match="label 7"):
        build_result(raw, variants["b0"], classes, (640, 480), TIMING)


# ---- logging ------------------------------------------------------------------------------------------------


def test_log_allows_only_listed_keys() -> None:
    out = io.StringIO()
    log = EventLog(out)
    log("job_done", job_id="j_x", variant="b0", queue_depth=0, timing_ms={"total": 10})
    line = json.loads(out.getvalue())
    assert line["event"] == "job_done" and set(line) == {
        "ts",
        "level",
        "event",
        "job_id",
        "variant",
        "queue_depth",
        "timing_ms",
    }
    with pytest.raises(ValueError, match="not allowed"):
        log("job_done", filename="fish.jpg")
    with pytest.raises(ValueError, match="plain scalar"):
        log("job_done", reason=b"\xff\xd8")
    with pytest.raises(ValueError, match="unknown"):
        log("upload_received")
