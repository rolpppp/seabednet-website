"""SeaBed Lens inference API, contract v2 under /api/v1 (feature 003; plan §6.2, §6.7).

`uvicorn app.main:app` builds the app from the environment. Tests call create_app() with their own settings and a
FakeEngine. The API layer never imports torch; only ENGINE=seabednet loads app.engine.seabednet.
"""

from __future__ import annotations

import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from .config import Settings
from .engine.base import Engine
from .errors import ApiError
from .jobs import Service
from .logging import EventLog
from .registry import ClassInfo, Registry, load_registry
from .uploads import FORM_OVERHEAD, decode_image, read_form

API = "/api/v1"
NO_STORE = {"Cache-Control": "no-store"}

# ENGINE=fake without a thesis repo (frontend smoke runs): neutral labels, not the thesis's classes.
FAKE_CLASSES = {0: ClassInfo(1, "class a"), 1: ClassInfo(2, "class b")}


def make_engine(settings: Settings, registry: Registry, log: EventLog) -> Engine:
    if settings.engine == "fake":
        from .engine.fake import FakeEngine

        return FakeEngine(settings.device)
    from .engine.seabednet import SeabednetEngine  # imports torch; container only

    return SeabednetEngine(settings, registry, log)


def create_app(
    settings: Settings | None = None,
    engine: Engine | None = None,
    *,
    log: EventLog | None = None,
    start_worker: bool = True,
) -> FastAPI:
    settings = settings or Settings.from_env()
    repo = settings.seabednet_repo
    if repo is None and settings.engine != "fake":
        raise RuntimeError("SEABEDNET_REPO must be set for ENGINE=seabednet")
    if repo is not None:
        registry = load_registry(settings.variants_file, repo, require_checkpoints=settings.engine != "fake")
        classes = registry.classes
    else:
        registry = load_registry(settings.variants_file, Path("."), require_checkpoints=False, classes=FAKE_CLASSES)
        classes = FAKE_CLASSES
    log = log or EventLog()
    engine = engine or make_engine(settings, registry, log)
    service = Service(settings, registry.variants, classes, engine, log)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if start_worker:
            service.start()  # returns at once; /health says "starting" until B0 is loaded (D10)
        yield
        service.stop()

    app = FastAPI(title="SeaBed Lens API", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.service = service
    app.state.settings = settings

    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError) -> JSONResponse:
        return JSONResponse(e.body(), status_code=e.status, headers={**NO_STORE, **e.headers})

    @app.get(f"{API}/health")
    def health() -> dict:
        return {
            "status": service.state,
            "device": engine.device,
            "loaded_variants": engine.loaded(),
            "queue_depth": service.queue_depth(),
        }

    @app.get(f"{API}/variants")
    def variants() -> list[dict]:
        loaded = set(engine.loaded())
        return [
            {
                "id": v.id,
                "draws_boxes": v.draws_boxes,
                "draws_masks": v.draws_masks,
                "status": v.status,
                "loaded": v.id in loaded,
            }
            for v in registry.variants.values()
        ]

    @app.get(f"{API}/samples")
    def samples() -> list[dict]:
        return []  # samples come with 005 (D7)

    @app.post(f"{API}/predict", status_code=202)
    async def predict(request: Request) -> JSONResponse:
        length = request.headers.get("content-length", "")
        if length.isdigit() and int(length) > settings.max_upload_bytes + FORM_OVERHEAD:
            raise ApiError("too_large")
        form = await read_form(request.headers.get("content-type", ""), request.stream(), settings.max_upload_bytes)
        image = form.files.get("image")
        sample = form.fields.get("sample_id", "").strip()
        if image is not None and sample:
            raise ApiError("invalid_request", "Send a photo or a sample, not both.")
        if sample:
            raise ApiError(
                "invalid_request",
                "Sample photos aren’t available yet. Please choose a JPG or PNG photo.",
            )
        if image is None:
            raise ApiError("invalid_request")
        tta = form.fields.get("tta", "false").strip().lower()
        if tta not in ("true", "false"):
            raise ApiError("invalid_request", "The tta field must be true or false.")
        service.require_ready()
        variant = registry.variants.get(form.fields.get("variant", "").strip() or "b0")
        if variant is None:
            raise ApiError("unknown_variant")
        if not variant.trained:
            raise ApiError("variant_pending")
        if tta == "true":
            raise ApiError("tta_unavailable")
        t0 = time.perf_counter()
        rgb = await run_in_threadpool(decode_image, image, settings.max_pixels)
        del image
        decode_ms = (time.perf_counter() - t0) * 1000
        job = service.submit(variant, rgb, decode_ms)
        body = {"job_id": job.id, "status": "queued", "estimate_ms": job.estimate_ms}
        return JSONResponse(body, status_code=202, headers=NO_STORE)

    @app.get(f"{API}/jobs/{{job_id}}")
    def job(job_id: str) -> JSONResponse:
        return JSONResponse(service.poll(job_id), headers=NO_STORE)

    return app


def __getattr__(name: str):
    """`app.main:app` for uvicorn, built on first access so importing this module in tests has no side effects."""
    if name == "app":
        global app
        app = create_app()
        return app
    raise AttributeError(name)
