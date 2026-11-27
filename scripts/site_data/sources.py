"""The two reviewed input files (002 plan E1, E2): which sources the export reads, and the published values.

Both are checked against a strict schema, so a typo in a key fails the export instead of silently dropping a table.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator

from .files import ExportError

_STR = {"type": "string", "minLength": 1}
_RUNS = {"type": "array", "minItems": 1, "items": _STR}
_QUOTED = {
    "type": "object",
    "required": ["value", "file", "quote"],
    "additionalProperties": False,
    "properties": {"value": {}, "file": _STR, "quote": _STR},
}

SOURCES_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "ground_truth",
        "sidecar",
        "headline",
        "tta",
        "benchmarks",
        "config_changes",
        "variants",
        "classes",
    ],
    "properties": {
        "ground_truth": _STR,
        "sidecar": {"type": "string", "pattern": r"\{run\}"},
        "headline": {
            "type": "object",
            "additionalProperties": False,
            "required": ["config", "params", "runs"],
            "properties": {"config": _QUOTED, "params": _QUOTED, "runs": _RUNS},
        },
        "tta": {
            "type": "object",
            "additionalProperties": False,
            "required": ["file", "checkpoints"],
            "properties": {"file": _STR, "checkpoints": _RUNS},
        },
        "benchmarks": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": [
                    "benchmark",
                    "task",
                    "protocol",
                    "dataset",
                    "runs",
                    "published",
                    "note",
                ],
                "properties": {
                    "benchmark": {"enum": ["RUOD", "UIIS10K"]},
                    "task": {"enum": ["box", "mask"]},
                    "protocol": _STR,
                    "dataset": _STR,
                    "runs": _RUNS,
                    "published": _STR,
                    "note": _STR,
                },
            },
        },
        "config_changes": {
            "type": "object",
            "additionalProperties": False,
            "required": ["file", "rule", "baseline", "rows"],
            "properties": {
                "file": _STR,
                "rule": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["mde", "applies_when_n", "quote"],
                    "properties": {
                        "mde": {"type": "number", "exclusiveMinimum": 0},
                        "applies_when_n": {"type": "integer", "minimum": 1},
                        "quote": _STR,
                    },
                },
                "baseline": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["id", "label", "run", "n"],
                    "properties": {
                        "id": _STR,
                        "label": _STR,
                        "run": _STR,
                        "n": {"type": "integer", "minimum": 1},
                    },
                },
                "rows": {
                    "type": "array",
                    "minItems": 1,
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": ["section", "label", "n"],
                        "properties": {
                            "section": {"type": "integer", "minimum": 1},
                            "label": _STR,
                            "n": {"type": "integer", "minimum": 1},
                            "reading": {"const": "dropped"},
                            "evidence": {"type": "array", "items": _STR},
                        },
                    },
                },
            },
        },
        "variants": {
            "type": "object",
            "additionalProperties": False,
            "required": ["metric_runs"],
            "properties": {
                "metric_runs": {"type": "object", "additionalProperties": _RUNS},
                # 002 plan E5: no mIoU is exported yet. A non-empty mapping fails until the exporter learns the
                # mIoU file's shape, so a value can't appear without its reader being written and reviewed.
                "miou": {"type": "object", "maxProperties": 0},
            },
        },
        "classes": {
            "type": "object",
            "additionalProperties": False,
            "required": ["names_from", "rank_from"],
            "properties": {"names_from": _STR, "rank_from": _STR},
        },
    },
}

PUBLISHED_SCHEMA: dict[str, Any] = {
    "type": "object",
    "minProperties": 1,
    "additionalProperties": {
        "type": "object",
        "additionalProperties": False,
        "required": [
            "model",
            "value",
            "unit",
            "params_m",
            "citation",
            "file",
            "value_quote",
            "params_quote",
        ],
        "properties": {
            "model": _STR,
            "value": {"type": "number"},
            "unit": {"enum": ["fraction", "percent"]},
            "params_m": {"type": "number", "exclusiveMinimum": 0},
            "citation": _STR,
            "file": _STR,
            "value_quote": _STR,
            "params_quote": _STR,
        },
    },
}


def load_yaml(path: Path, schema: dict[str, Any]) -> dict[str, Any]:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except FileNotFoundError as e:
        raise ExportError(path, "file not found") from e
    except yaml.YAMLError as e:
        raise ExportError(path, f"not valid YAML: {e}") from e
    errors = sorted(Draft202012Validator(schema).iter_errors(data), key=lambda e: list(e.path))
    if errors:
        where = "; ".join(f"{'.'.join(map(str, e.path)) or '(top)'}: {e.message}" for e in errors)
        raise ExportError(path, f"doesn't match its expected shape: {where}")
    return data


def number_forms(x: float) -> set[str]:
    """How a number may be written in a quote: 62.0 → {"62.0", "62"}, 69.5 → {"69.5"}, 632.3 → {"632.3", "632.30"}."""
    forms = {f"{x:g}", repr(x)}
    for dp in (1, 2):
        forms.add(f"{x:.{dp}f}")
    return forms


def quote_line(text: str, quote: str, file: str) -> int:
    """1-based line number of a verbatim quote; fails when it is missing or spans lines."""
    for i, line in enumerate(text.splitlines(), start=1):
        if quote in line:
            return i
    raise ExportError(file, f"quote not found verbatim: {quote!r}")


def check_number_in_quote(x: float, quote: str, file: str) -> None:
    if not any(form in quote for form in number_forms(x)):
        raise ExportError(file, f"quote {quote!r} doesn't contain the value {x:g}")
