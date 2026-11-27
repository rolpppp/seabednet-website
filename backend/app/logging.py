"""JSON-lines event log with an allow-list of keys (spec FR-014; 003 plan §6.11).

Only the keys below can be logged, so a file name, an image or a byte string can't end up in the log.
"""

from __future__ import annotations

import json
import sys
import time
from typing import IO, Any

EVENTS = frozenset(
    {
        "service_starting",
        "service_ready",
        "service_failed",
        "job_created",
        "job_started",
        "job_done",
        "job_failed",
        "job_swept",
        "variant_loaded",
        "variant_evicted",
    }
)
KEYS = frozenset({"job_id", "variant", "queue_depth", "timing_ms", "error_code", "device", "reason"})
_SCALARS = (str, int, float, bool, type(None))


class EventLog:
    def __init__(self, stream: IO[str] | None = None) -> None:
        self.stream = stream

    def __call__(self, event: str, level: str = "info", **fields: Any) -> None:
        if event not in EVENTS:
            raise ValueError(f"unknown log event {event!r}")
        bad = sorted(set(fields) - KEYS)
        if bad:
            raise ValueError(f"log keys not allowed: {bad}")
        for k, v in fields.items():
            ok = isinstance(v, _SCALARS) or (
                k == "timing_ms" and isinstance(v, dict) and all(isinstance(x, int | float) for x in v.values())
            )
            if not ok:
                raise ValueError(f"log value for {k!r} must be a plain scalar")
        line = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "level": level,
            "event": event,
            **fields,
        }
        stream = self.stream or sys.stdout
        stream.write(json.dumps(line, ensure_ascii=True) + "\n")
        stream.flush()
