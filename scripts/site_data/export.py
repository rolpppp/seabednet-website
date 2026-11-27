"""Builds the whole SiteData object in schema order and writes it (002 plan §6)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from . import meta
from .files import ExportError, Repo
from .metric import Context, warn
from .sources import PUBLISHED_SCHEMA, SOURCES_SCHEMA, load_yaml
from .tables import benchmarks, classes, config_changes, headline, tta, variants
from .write import validate, write_atomic

WEBSITE = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Paths:
    out: Path = WEBSITE / "data/site_data.json"
    sources: Path = WEBSITE / "scripts/site_data_sources.yaml"
    published: Path = WEBSITE / "scripts/published_results.yaml"
    variants: Path = WEBSITE / "backend/variants.yaml"
    schema: Path = WEBSITE / "specs/002-site-data/contracts/site-data.schema.json"


def check_repo(repo: Path) -> None:
    if not (repo / "eval_test_verified.py").is_file():
        raise ExportError(
            repo,
            "SEABEDNET_REPO (or --repo) must point at the thesis repo; it has no eval_test_verified.py here",
        )


def build(repo_root: Path, paths: Paths, *, allow_partial: bool = False, now: datetime | None = None) -> dict:
    check_repo(repo_root)
    repo = Repo(repo_root)
    sources = load_yaml(paths.sources, SOURCES_SCHEMA)
    published = load_yaml(paths.published, PUBLISHED_SCHEMA)
    registry = variants.load(paths.variants)
    b0 = next((v for v in registry["variants"] if v["id"] == "b0"), None)
    if b0 is None:
        raise ExportError(paths.variants, "no variant with id b0")

    ctx = Context(repo, sources["sidecar"], allow_partial=allow_partial)
    head, params = headline.build(ctx, sources, b0["name"])
    changes, rule = config_changes.build(repo, sources)
    data: dict[str, Any] = {
        **meta.header(repo_root, now),
        "headline": head,
        "tta": tta.build(ctx, sources),
        "benchmarks": benchmarks.build(ctx, sources, published, params),
        "config_changes": changes,
        "config_changes_rule": rule,
        "variants": variants.build(ctx, sources, registry),
        "classes": classes.build(repo, sources, registry),
        "object_size": dict(headline.OBJECT_SIZE),
    }
    for w in ctx.warnings:
        warn(w)
    validate(data, paths.schema, "generated site data")
    return data


def export(repo_root: Path, paths: Paths, *, allow_partial: bool = False, now: datetime | None = None) -> dict:
    data = build(repo_root, paths, allow_partial=allow_partial, now=now)
    write_atomic(data, paths.out)
    return data


def check(paths: Paths) -> None:
    """--check: validate an existing file without the thesis repo (spec FR-007)."""
    if not paths.out.is_file():
        raise ExportError(paths.out, "file not found; run the export first")
    try:
        data = json.loads(paths.out.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ExportError(paths.out, f"not valid JSON: {e}") from e
    validate(data, paths.schema, str(paths.out))
    if str(data.get("generator_version", "")).startswith("FIXTURE"):
        raise ExportError(paths.out, "is fixture data, not an export")
