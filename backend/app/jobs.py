"""Jobs, the single worker thread, estimates, the sweeper and retention (003 plan §6.5; spec FR-006; C-Art. VIII.1).

One worker runs one job at a time, in FIFO order, so the GPU never sees two requests at once. A finished job lives
until the response that carries its result has been built (then it is removed, so the next read is 404), or for
JOB_TTL_S if nobody reads it. The photo's pixels are released as soon as the worker has preprocessed them.
"""

from __future__ import annotations

import secrets
import statistics
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from .config import Settings
from .engine.base import Engine
from .errors import BUSY_RETRY_AFTER_S, INFERENCE_FAILED, ApiError
from .logging import EventLog
from .preprocess import to_input
from .registry import ClassInfo, Variant
from .results import build_result

DEFAULT_MODEL_MS = 1000.0  # before any timing exists for a variant
DEFAULT_LOAD_MS = 30_000.0  # before any load has been measured
SWEEP_EVERY_S = 10.0
RECENT = 20


@dataclass
class Job:
    id: str
    variant: Variant
    created: float
    last_polled: float
    estimate_ms: int
    image: np.ndarray | None
    original_size: tuple[int, int]
    decode_ms: float
    status: str = "queued"
    step: str | None = None
    result: dict[str, Any] | None = None
    error: dict[str, str] | None = None
    finished_at: float | None = None

    @property
    def finished(self) -> bool:
        return self.status in ("done", "failed")


@dataclass
class Service:
    settings: Settings
    variants: dict[str, Variant]
    classes: dict[int, ClassInfo]
    engine: Engine
    log: EventLog = field(default_factory=EventLog)
    clock: Callable[[], float] = time.monotonic
    sweep_every_s: float = SWEEP_EVERY_S

    def __post_init__(self) -> None:
        self.state = "starting"
        self._cv = threading.Condition()
        self._jobs: dict[str, Job] = {}
        self._queue: deque[str] = deque()
        self._model_ms: dict[str, deque[float]] = {}
        self._load_ms = DEFAULT_LOAD_MS
        self._stop = False
        self._last_sweep = self.clock()
        self._thread = threading.Thread(target=self._run, name="inference-worker", daemon=True)

    # ---- lifecycle -------------------------------------------------------------------------------------------

    def start(self) -> None:
        self._thread.start()

    def stop(self, timeout: float = 5.0) -> None:
        with self._cv:
            self._stop = True
            self._cv.notify_all()
        if self._thread.is_alive():
            self._thread.join(timeout)

    def _start_engine(self) -> bool:
        self.log("service_starting", device=self.engine.device)
        try:
            warm_ms = self.engine.start()
        except Exception as e:  # B0 can't be loaded: /health says "failed", the log says why
            with self._cv:
                self.state = "failed"
            self.log("service_failed", level="error", reason=f"{type(e).__name__}: {e}"[:1000])
            return False
        with self._cv:
            self._model_ms.setdefault("b0", deque(maxlen=RECENT)).append(float(warm_ms))
            self.state = "ok"
        self.log("service_ready", device=self.engine.device)
        return True

    # ---- API side --------------------------------------------------------------------------------------------

    def require_ready(self) -> None:
        if self.state != "ok":
            raise ApiError("not_ready")

    def queue_depth(self) -> int:
        with self._cv:
            return self._depth()

    def _depth(self) -> int:
        return sum(1 for j in self._jobs.values() if not j.finished)

    def _waiting(self) -> int:
        return sum(1 for j in self._jobs.values() if j.status == "queued")

    def _estimate(self, variant: Variant, ahead: int) -> int:
        recent = self._model_ms.get(variant.id)
        per_job = statistics.median(recent) if recent else DEFAULT_MODEL_MS
        load = 0.0 if variant.id in self.engine.loaded() else self._load_ms
        return round((ahead + 1) * per_job + load)

    def submit(self, variant: Variant, rgb: np.ndarray, decode_ms: float) -> Job:
        with self._cv:
            if self._waiting() >= self.settings.max_queue:
                raise ApiError("busy", headers={"Retry-After": str(BUSY_RETRY_AFTER_S)})
            now = self.clock()
            job = Job(
                id="j_" + secrets.token_urlsafe(12),
                variant=variant,
                created=now,
                last_polled=now,
                estimate_ms=self._estimate(variant, self._depth()),
                image=rgb,
                original_size=(int(rgb.shape[1]), int(rgb.shape[0])),
                decode_ms=decode_ms,
            )
            self._jobs[job.id] = job
            self._queue.append(job.id)
            depth = self._depth()
            self._cv.notify_all()
        self.log("job_created", job_id=job.id, variant=variant.id, queue_depth=depth)
        return job

    def poll(self, job_id: str) -> dict[str, Any]:
        """The job's status. When it is finished this is the last response: the job is removed before returning."""
        with self._cv:
            job = self._jobs.get(job_id)
            if job is None:
                raise ApiError("not_found")
            now = self.clock()
            job.last_polled = now
            body = {
                "job_id": job.id,
                "status": job.status,
                "step": job.step,
                "elapsed_ms": round(((job.finished_at or now) - job.created) * 1000),
                "estimate_ms": job.estimate_ms,
                "device": self.engine.device,
                "variant": job.variant.id,
                "tta": False,
                "result": job.result,
                "error": job.error,
            }
            if job.finished:
                del self._jobs[job.id]
        return body

    def job_count(self) -> int:
        with self._cv:
            return len(self._jobs)

    # ---- retention -------------------------------------------------------------------------------------------

    def sweep(self) -> list[str]:
        with self._cv:
            return self._sweep_locked()

    def _sweep_locked(self) -> list[str]:
        now = self.clock()
        ttl = self.settings.job_ttl_s
        gone = [
            j.id
            for j in self._jobs.values()
            if (j.finished and now - (j.finished_at or now) >= ttl)
            or (j.status == "queued" and now - j.last_polled >= ttl)
        ]
        for jid in gone:
            job = self._jobs.pop(jid)
            job.image = None
            job.result = None
        self._last_sweep = now
        for jid in gone:
            self.log("job_swept", job_id=jid)
        return gone

    # ---- worker ----------------------------------------------------------------------------------------------

    def _next(self) -> Job | None:
        with self._cv:
            while not self._stop:
                if self.clock() - self._last_sweep >= self.sweep_every_s:
                    self._sweep_locked()
                while self._queue:
                    job = self._jobs.get(self._queue.popleft())
                    if job is not None and job.status == "queued":
                        job.status = "running"
                        return job
                self._cv.wait(timeout=min(1.0, self.sweep_every_s))
        return None

    def _run(self) -> None:
        if not self._start_engine():
            return
        while (job := self._next()) is not None:
            self._process(job)

    def _set_step(self, job: Job, step: str) -> None:
        with self._cv:
            job.step = step

    def _process(self, job: Job) -> None:
        variant = job.variant
        self.log("job_started", job_id=job.id, variant=variant.id)
        try:
            with self._cv:
                rgb, job.image = job.image, None
            t0 = time.perf_counter()
            x = to_input(rgb)
            del rgb
            t1 = time.perf_counter()
            was_loaded = variant.id in self.engine.loaded()
            raw = self.engine.infer(variant, x, lambda s: self._set_step(job, s))
            t2 = time.perf_counter()
            pre_ms = job.decode_ms + (t1 - t0) * 1000
            infer_ms = (t2 - t1) * 1000
            timing = {
                "preprocess": round(pre_ms),
                "model": round(raw.model_ms),
                "postprocess": 0,
                "total": 0,
            }
            result = build_result(raw, variant, self.classes, job.original_size, timing)
            post_ms = (time.perf_counter() - t2) * 1000
            timing["postprocess"] = round(post_ms)
            timing["total"] = round(pre_ms + infer_ms + post_ms)
        except Exception as e:  # the job fails; the next one reloads the variant and runs
            self.engine.drop(variant.id)
            with self._cv:
                job.status, job.step, job.error, job.finished_at = (
                    "failed",
                    None,
                    dict(INFERENCE_FAILED),
                    self.clock(),
                )
            self.log(
                "job_failed",
                level="error",
                job_id=job.id,
                variant=variant.id,
                error_code=INFERENCE_FAILED["code"],
                reason=f"{type(e).__name__}: {e}"[:1000],
            )
            return
        with self._cv:
            self._model_ms.setdefault(variant.id, deque(maxlen=RECENT)).append(float(raw.model_ms))
            if not was_loaded:
                self._load_ms = max(0.0, infer_ms - raw.model_ms)
            job.status, job.step, job.result, job.finished_at = "done", None, result, self.clock()
            depth = self._depth()
        if not was_loaded:
            self.log("variant_loaded", variant=variant.id, timing_ms={"load": round(self._load_ms)})
        self.log("job_done", job_id=job.id, variant=variant.id, queue_depth=depth, timing_ms=timing)
