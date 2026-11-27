"""Shared fixtures for the 003 API tests: an app on the FakeEngine, and small photos built in memory."""

from __future__ import annotations

import io
import json
import struct
import time
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.engine.fake import FakeEngine
from app.logging import EventLog
from app.main import create_app

FIXTURES = Path(__file__).parent / "fixtures"
# Category ids deliberately unsorted in the file, so label order (sorted ids) is tested: label 0 → 2, label 1 → 5.
CATEGORIES = [{"id": 5, "name": "crab"}, {"id": 2, "name": "fish"}]


def jpeg(w: int = 64, h: int = 48, colour=(10, 120, 200)) -> bytes:
    """A JPEG of a flat BGR colour."""
    img = np.zeros((h, w, 3), np.uint8)
    img[:] = colour
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def png(w: int = 64, h: int = 48) -> bytes:
    ok, buf = cv2.imencode(".png", np.full((h, w, 3), 90, np.uint8))
    assert ok
    return buf.tobytes()


def with_orientation(data: bytes, orientation: int) -> bytes:
    """Inserts an APP1 Exif segment holding only the Orientation tag right after the JPEG's SOI marker."""
    ifd = struct.pack(">H", 1) + struct.pack(">HHIHH", 0x0112, 3, 1, orientation, 0) + struct.pack(">I", 0)
    tiff = b"MM\x00\x2a" + struct.pack(">I", 8) + ifd
    payload = b"Exif\x00\x00" + tiff
    app1 = b"\xff\xe1" + struct.pack(">H", len(payload) + 2) + payload
    return data[:2] + app1 + data[2:]


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    root = tmp_path / "thesis"
    (root / "ann").mkdir(parents=True)
    (root / "ann/test.json").write_text(json.dumps({"categories": CATEGORIES}), encoding="utf-8")
    return root


@pytest.fixture
def settings(repo: Path) -> Settings:
    return Settings(engine="fake", device="cpu", seabednet_repo=repo, variants_file=FIXTURES / "variants.yaml")


class Api:
    def __init__(self, client: TestClient, engine: FakeEngine, log: io.StringIO) -> None:
        self.client = client
        self.engine = engine
        self.log = log
        self.service = client.app.state.service

    def predict(self, data: bytes | None = None, *, name: str = "photo.jpg", **fields: str):
        files = {"image": (name, data, "image/jpeg")} if data is not None else None
        return self.client.post("/api/v1/predict", files=files, data=fields or None)

    def wait_ready(self) -> None:
        deadline = time.monotonic() + 5
        while self.service.state == "starting" and time.monotonic() < deadline:
            time.sleep(0.01)

    def wait(self, job_id: str, status: str = "done") -> dict:
        """Polls the service directly (without consuming the job) until it reaches `status`."""
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            with self.service._cv:
                job = self.service._jobs.get(job_id)
                if job is not None and job.status == status:
                    return {"status": job.status, "step": job.step}
            time.sleep(0.01)
        raise AssertionError(f"{job_id} never reached {status}")

    def events(self) -> list[dict]:
        return [json.loads(ln) for ln in self.log.getvalue().splitlines()]


def make_api(settings: Settings, engine: FakeEngine | None = None) -> Iterator[Api]:
    engine = engine or FakeEngine("cpu")
    log = io.StringIO()
    app = create_app(settings, engine, log=EventLog(log))
    with TestClient(app) as client:
        api = Api(client, engine, log)
        api.wait_ready()
        yield api


@pytest.fixture
def api(settings: Settings) -> Iterator[Api]:
    yield from make_api(settings)


@pytest.fixture
def make(settings: Settings):
    """make(engine=..., **settings overrides) → a context-managed Api."""
    from contextlib import contextmanager

    @contextmanager
    def _make(engine: FakeEngine | None = None, **overrides):
        gen = make_api(replace(settings, **overrides), engine)
        try:
            yield next(gen)
        finally:
            gen.close()

    return _make
