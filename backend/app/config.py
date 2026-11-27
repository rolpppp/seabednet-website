"""Settings from the environment (003 plan §6.8). Read once at start-up; invalid values stop the service."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def _int(env: Mapping[str, str], key: str, default: int, minimum: int) -> int:
    raw = env.get(key, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as e:
        raise ValueError(f"{key} must be a whole number, got {raw!r}") from e
    if value < minimum:
        raise ValueError(f"{key} must be at least {minimum}, got {value}")
    return value


def _choice(env: Mapping[str, str], key: str, default: str, allowed: tuple[str, ...]) -> str:
    value = env.get(key, "").strip() or default
    if value not in allowed:
        raise ValueError(f"{key} must be one of {', '.join(allowed)}, got {value!r}")
    return value


@dataclass(frozen=True)
class Settings:
    engine: str = "seabednet"  # "fake" for tests and frontend smoke runs
    device: str = "cuda"
    seabednet_repo: Path | None = None
    variants_file: Path = BACKEND / "variants.yaml"
    model_cache_size: int = 2
    max_queue: int = 4
    job_ttl_s: float = 120.0
    max_upload_bytes: int = 10 * 1024 * 1024
    max_pixels: int = 40_000_000
    samples_enabled: bool = False

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> Settings:
        env = os.environ if env is None else env
        repo = env.get("SEABEDNET_REPO", "").strip()
        variants = env.get("VARIANTS_FILE", "").strip()
        return cls(
            engine=_choice(env, "ENGINE", "seabednet", ("seabednet", "fake")),
            device=_choice(env, "DEVICE", "cuda", ("cuda", "cpu")),
            seabednet_repo=Path(repo) if repo else None,
            variants_file=Path(variants) if variants else BACKEND / "variants.yaml",
            model_cache_size=_int(env, "MODEL_CACHE_SIZE", 2, 1),
            max_queue=_int(env, "MAX_QUEUE", 4, 1),
            job_ttl_s=float(_int(env, "JOB_TTL_S", 120, 1)),
            max_upload_bytes=_int(env, "MAX_UPLOAD_BYTES", 10 * 1024 * 1024, 1),
            samples_enabled=env.get("SAMPLES_ENABLED", "").strip().lower() == "true",
        )
