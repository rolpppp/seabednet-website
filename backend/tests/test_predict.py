"""POST /predict and GET /jobs: lifecycle, errors, queue, retention (003 T022; US1, US4, edge cases, SC-004)."""

from __future__ import annotations

import os
import sys
import tempfile
import threading
from pathlib import Path

from apitest import jpeg

from app.engine.fake import FakeEngine
from app.schemas import ErrorResponse, JobStatus, Queued


def error(res, status: int, code: str) -> dict:
    assert res.status_code == status, res.text
    body = res.json()
    ErrorResponse.model_validate(body)
    assert body["error"]["code"] == code and body["error"]["message"]
    return body


def test_lifecycle_queued_running_done(make) -> None:
    engine = FakeEngine("cpu")
    engine.gate = threading.Event()
    with make(engine) as api:
        res = api.predict(jpeg())
        assert res.status_code == 202
        body = Queued.model_validate(res.json())
        assert engine.started.wait(5)
        assert api.wait(body.job_id, "running")["step"] == "Running detection and segmentation"
        running = api.client.get(f"/api/v1/jobs/{body.job_id}").json()
        assert running["status"] == "running" and running["result"] is None
        engine.gate.set()
        api.wait(body.job_id, "done")
        done = api.client.get(f"/api/v1/jobs/{body.job_id}")
        assert done.headers["cache-control"] == "no-store"
        job = JobStatus.model_validate(done.json())
        assert job.status == "done" and job.error is None and job.variant == "b0" and job.device == "cpu"
        r = job.result
        assert r is not None and len(r.detections) == 2 and len(r.masks) == 1
        assert (r.image.original_width, r.image.original_height) == (64, 48)
        assert r.timing_ms.model == 40  # the fake engine's claimed model time
        assert r.detections[0].class_name == "fish" and r.detections[1].class_name == "crab"


def test_finished_job_is_gone_after_one_read(api) -> None:
    job_id = api.predict(jpeg()).json()["job_id"]
    api.wait(job_id)
    assert api.client.get(f"/api/v1/jobs/{job_id}").json()["status"] == "done"
    error(api.client.get(f"/api/v1/jobs/{job_id}"), 404, "not_found")
    assert api.service.job_count() == 0


def test_unknown_job_is_404(api) -> None:
    error(api.client.get("/api/v1/jobs/j_nothing_here_123456"), 404, "not_found")


def test_variant_errors(api) -> None:
    error(api.predict(jpeg(), variant="nope"), 404, "unknown_variant")
    error(api.predict(jpeg(), variant="cnn_only"), 409, "variant_pending")
    error(api.predict(jpeg(), tta="true"), 400, "tta_unavailable")
    error(api.predict(jpeg(), tta="maybe"), 400, "invalid_request")
    assert api.service.job_count() == 0


def test_request_errors_create_no_job(api) -> None:
    error(api.predict(), 400, "invalid_request")
    error(api.predict(None, sample_id="s01"), 400, "invalid_request")
    error(api.predict(b"not a photo", name="x.jpg"), 400, "invalid_image")
    error(api.client.post("/api/v1/predict", json={"image": "x"}), 400, "invalid_request")
    error(api.predict(b"\xff\xd8\xff" + b"0" * (10 * 1024 * 1024)), 413, "too_large")
    assert api.service.job_count() == 0


def test_det_only_and_seg_only(api) -> None:
    for vid, boxes, masks in (("det_only", 2, 0), ("seg_only", 0, 1)):
        job_id = api.predict(jpeg(), variant=vid).json()["job_id"]
        api.wait(job_id)
        r = api.client.get(f"/api/v1/jobs/{job_id}").json()["result"]
        assert (len(r["detections"]), len(r["masks"])) == (boxes, masks)


def test_loading_step_for_unloaded_variant(make) -> None:
    engine = FakeEngine("cpu")
    steps: list[str] = []
    real = engine.infer

    def spy(variant, x, on_step):
        return real(variant, x, lambda s: (steps.append(s), on_step(s)))

    engine.infer = spy
    with make(engine) as api:
        job_id = api.predict(jpeg(), variant="rgb_only").json()["job_id"]
        api.wait(job_id)
        assert steps == ["Loading model", "Running detection and segmentation"]
        assert "rgb_only" in api.client.get("/api/v1/health").json()["loaded_variants"]


def test_fifo_estimate_and_busy(make) -> None:
    engine = FakeEngine("cpu", model_ms=100.0)
    engine.gate = threading.Event()
    with make(engine, max_queue=2) as api:
        first = api.predict(jpeg()).json()
        api.wait(first["job_id"], "running")
        second = api.predict(jpeg()).json()
        third = api.predict(jpeg(), variant="det_only").json()
        assert first["estimate_ms"] == 100 and second["estimate_ms"] == 200
        # det_only has no timing yet (default 1000 ms per job) and isn't loaded (default 30 s load)
        assert third["estimate_ms"] == 3 * 1000 + 30_000
        busy = error(api.predict(jpeg()), 429, "busy")
        assert busy and api.predict(jpeg()).headers["retry-after"] == "10"
        assert api.client.get("/api/v1/health").json()["queue_depth"] == 3
        engine.gate.set()
        for j in (first, second, third):
            api.wait(j["job_id"])
        assert engine.calls == ["b0", "b0", "det_only"]


def test_not_ready_while_starting_and_after_failure(make, settings) -> None:
    from fastapi.testclient import TestClient

    from app.main import create_app

    app = create_app(settings, FakeEngine("cpu"), start_worker=False)
    with TestClient(app) as client:
        assert client.get("/api/v1/health").json()["status"] == "starting"
        error(
            client.post("/api/v1/predict", files={"image": ("a.jpg", jpeg(), "image/jpeg")}),
            503,
            "not_ready",
        )
    with make(FakeEngine("cpu", start_error=RuntimeError("no"))) as api:
        error(api.predict(jpeg()), 503, "not_ready")


def test_engine_error_fails_job_and_next_job_runs(api) -> None:
    api.engine.fail_next = RuntimeError("CUDA out of memory")
    bad = api.predict(jpeg()).json()["job_id"]
    api.wait(bad, "failed")
    body = api.client.get(f"/api/v1/jobs/{bad}").json()
    assert body["status"] == "failed" and body["result"] is None
    assert body["error"] == {
        "code": "inference_failed",
        "message": "The model couldn’t finish this photo. Please try again.",
    }
    assert api.engine.dropped == ["b0"]
    good = api.predict(jpeg()).json()["job_id"]
    api.wait(good)
    failed = [e for e in api.events() if e["event"] == "job_failed"]
    assert failed[0]["error_code"] == "inference_failed" and "out of memory" in failed[0]["reason"]


def test_ttl_sweep_removes_unread_and_abandoned_jobs(make) -> None:
    engine = FakeEngine("cpu")
    engine.gate = threading.Event()
    with make(engine, job_ttl_s=120.0) as api:
        now = [1000.0]
        api.service.clock = lambda: now[0]
        running = api.predict(jpeg()).json()["job_id"]
        api.wait(running, "running")
        queued = api.predict(jpeg()).json()["job_id"]
        now[0] += 121
        assert api.service.sweep() == [queued]  # queued and not polled for 120 s; the running job stays
        engine.gate.set()
        api.wait(running)
        now[0] += 119
        assert api.service.sweep() == []
        now[0] += 2
        assert api.service.sweep() == [running]  # finished, nobody read it for 120 s
        error(api.client.get(f"/api/v1/jobs/{running}"), 404, "not_found")
        assert engine.calls == ["b0"]  # the swept queued job never ran
        assert any(e["event"] == "job_swept" for e in api.events())


def test_pixels_released_once_running(make) -> None:
    engine = FakeEngine("cpu")
    engine.gate = threading.Event()
    with make(engine) as api:
        job_id = api.predict(jpeg()).json()["job_id"]
        assert engine.started.wait(5)
        assert api.service._jobs[job_id].image is None
        engine.gate.set()


def test_nothing_written_to_disk(api, tmp_path: Path) -> None:
    data_dir = Path(__file__).parents[2] / "data"
    tmp = Path(tempfile.gettempdir())

    def snapshot() -> set[str]:
        files: set[str] = set()
        for root in (data_dir, tmp):
            if root.is_dir():
                files |= {str(p) for p in root.iterdir()}
        return files

    before = snapshot()
    # Over Starlette's 1 MB spool limit: the size at which its own form parser would write a temporary file.
    padded = jpeg(1600, 1200) + b"\x00" * (2 * 1024 * 1024)
    job_id = api.predict(padded).json()["job_id"]
    api.wait(job_id)
    api.client.get(f"/api/v1/jobs/{job_id}")
    assert snapshot() - before == set()


def test_log_lines_have_no_image_data(api) -> None:
    job_id = api.predict(jpeg(), name="secret-reef-photo.jpg").json()["job_id"]
    api.wait(job_id)
    assert "secret-reef-photo" not in api.log.getvalue()
    assert [e["event"] for e in api.events() if e.get("job_id") == job_id] == [
        "job_created",
        "job_started",
        "job_done",
    ]


def test_api_layer_imports_no_torch() -> None:
    import subprocess

    code = "import sys, app.main, app.jobs, app.results; print('torch' in sys.modules)"
    out = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, text=True, cwd=Path(__file__).parents[1],
        env={**os.environ, "ENGINE": "fake"}, check=True,
    )  # fmt: skip
    assert out.stdout.strip() == "False"


def test_no_cors_headers(api) -> None:
    res = api.client.get("/api/v1/health", headers={"Origin": "https://example.org"})
    assert not any(h.lower().startswith("access-control-") for h in res.headers)


def test_engine_module_has_no_write_mode_open() -> None:
    text = (Path(__file__).parents[1] / "app/engine/seabednet.py").read_text(encoding="utf-8")
    for bad in ("open(", "write_text", "write_bytes", "torch.save"):
        assert bad not in text, bad
