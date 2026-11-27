"""GET /api/v1/health and GET /api/v1/variants (003 plan §6.7; contract v2). Replaces 001's root /health test."""

from __future__ import annotations

from app.engine.fake import FakeEngine
from app.schemas import Health, VariantInfo


def test_health_ok_after_start(api) -> None:
    body = api.client.get("/api/v1/health").json()
    Health.model_validate(body)
    assert body == {"status": "ok", "device": "cpu", "loaded_variants": ["b0"], "queue_depth": 0}


def test_health_failed_when_b0_cannot_load(make) -> None:
    with make(FakeEngine("cpu", start_error=RuntimeError("skipped 3 tensors"))) as api:
        assert api.client.get("/api/v1/health").json()["status"] == "failed"
        failed = [e for e in api.events() if e["event"] == "service_failed"]
        assert failed and "skipped 3 tensors" in failed[0]["reason"]


def test_root_health_is_gone(api) -> None:
    assert api.client.get("/health").status_code == 404


def test_variants_in_file_order_with_status_and_loaded(api) -> None:
    body = api.client.get("/api/v1/variants").json()
    for v in body:
        VariantInfo.model_validate(v)
    assert [(v["id"], v["status"], v["loaded"]) for v in body] == [
        ("b0", "trained", True),
        ("rgb_only", "trained", False),
        ("det_only", "trained", False),
        ("seg_only", "trained", False),
        ("cnn_only", "pending", False),
    ]
    det, seg = body[2], body[3]
    assert (det["draws_boxes"], det["draws_masks"]) == (True, False)
    assert (seg["draws_boxes"], seg["draws_masks"]) == (False, True)


def test_samples_empty(api) -> None:
    assert api.client.get("/api/v1/samples").json() == []
