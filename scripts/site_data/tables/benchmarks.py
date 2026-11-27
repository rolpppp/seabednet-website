"""`benchmarks`: ours from evaluation sidecars, best published from published_results.yaml (002 plan E2)."""

from __future__ import annotations

from typing import Any

from ..files import ExportError
from ..metric import Context, from_sidecars
from ..sources import check_number_in_quote, quote_line

TASKS = {"box": "bbox", "mask": "segm"}


def published(ctx: Context, key: str, table: dict[str, Any]) -> dict[str, Any]:
    if key not in table:
        raise ExportError("published_results.yaml", f"no entry {key!r}")
    p = table[key]
    text = ctx.repo.read_text(p["file"])
    line = quote_line(text, p["value_quote"], p["file"])
    check_number_in_quote(p["value"], p["value_quote"], p["file"])
    quote_line(text, p["params_quote"], p["file"])
    check_number_in_quote(p["params_m"], p["params_quote"], p["file"])
    return {
        "model": p["model"],
        "value": p["value"],
        "unit": p["unit"],
        "params_m": p["params_m"],
        "citation": p["citation"],
        "source": ctx.repo.source(p["file"], f"line {line}: {p['value_quote']}"),
    }


def build(ctx: Context, sources: dict[str, Any], table: dict[str, Any], ours_params_m: float) -> list[dict[str, Any]]:
    rows = []
    for b in sources["benchmarks"]:
        cars = ctx.sidecars(b["runs"], dataset=b["dataset"])
        rows.append(
            {
                "benchmark": b["benchmark"],
                "task": b["task"],
                "protocol": b["protocol"],
                "ours": from_sidecars(ctx, cars, ["results", TASKS[b["task"]], "AP"]),
                "ours_params_m": ours_params_m,
                "best_published": published(ctx, b["published"], table),
                "notes": b["note"],
            }
        )
    return rows
