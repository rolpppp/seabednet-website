"""The schema's `Metric`: one number with its provenance (constitution Art. I.2; 002 plan §6.3)."""

from __future__ import annotations

import statistics
import sys
from dataclasses import dataclass
from typing import Any

from .files import ExportError, Repo, dig, number

ROUND_DP = 6  # derived values (means, sd) only; stored values are copied as they are (US1 AS3)


@dataclass(frozen=True)
class Sidecar:
    run: str
    file: str
    data: dict[str, Any]

    @property
    def ground_truth(self) -> str | None:
        return self.data.get("ann")


class Context:
    """What every table builder needs: the thesis repo, the sidecar file pattern and the partial-seed policy."""

    def __init__(self, repo: Repo, sidecar_pattern: str, allow_partial: bool = False) -> None:
        self.repo = repo
        self.sidecar_pattern = sidecar_pattern
        self.allow_partial = allow_partial
        self.warnings: list[str] = []

    def sidecar_file(self, run: str) -> str:
        return self.sidecar_pattern.format(run=run)

    def sidecars(self, runs: list[str], *, dataset: str, split: str = "test") -> list[Sidecar]:
        """Loads one evaluation sidecar per run. Every seed must exist (spec edge case), share one GT file and one
        notebook, be on the expected dataset and split, and have loaded with zero skipped tensors."""
        found: list[Sidecar] = []
        for run in runs:
            rel = self.sidecar_file(run)
            if not self.repo.exists(rel):
                if self.allow_partial:
                    self.warnings.append(f"{rel}: missing; dropped from n (--allow-partial)")
                    continue
                raise ExportError(rel, "file not found (use --allow-partial to record a smaller n)")
            data = self.repo.read_json(rel)
            for key, want in (("dataset", dataset), ("split", split)):
                if data.get(key) != want:
                    raise ExportError(rel, f"{key} is {data.get(key)!r}, expected {want!r}")
            if data.get("skipped") != 0:
                raise ExportError(rel, f"skipped tensors {data.get('skipped')!r}; the number can't be trusted")
            found.append(Sidecar(run, rel, data))
        if not found:
            raise ExportError(self.sidecar_file(runs[0]), "no sidecar of this table exists")
        for key in ("ann", "notebook"):
            values = {s.data.get(key) for s in found}
            if len(values) > 1:
                raise ExportError(found[0].file, f"seed files disagree on {key}: {sorted(map(str, values))}")
        return found


def summarise(values: list[float]) -> tuple[float, float | None]:
    if len(values) == 1:
        return values[0], None
    return round(statistics.fmean(values), ROUND_DP), round(statistics.stdev(values), ROUND_DP)


def from_values(
    values: list[float],
    runs: list[str],
    source: dict[str, Any],
    *,
    split: str,
    unit: str = "fraction",
    tta: bool = False,
) -> dict[str, Any]:
    value, sd = summarise(values)
    return {
        "value": value,
        "unit": unit,
        "split": split,
        "n": len(values),
        "runs": list(runs),
        "sd": sd,
        "per_seed": list(values),
        "per_seed_runs": list(runs),
        "tta": tta,
        "source": source,
    }


def from_sidecars(ctx: Context, cars: list[Sidecar], keys: list[str]) -> dict[str, Any]:
    """One metric at `keys` (for example ["results", "bbox", "AP"]) over every seed's sidecar."""
    values = [number(dig(c.data, keys, c.file), c.file, ".".join(keys)) for c in cars]
    first = cars[0]
    source = ctx.repo.source(first.file, ".".join(keys), first.ground_truth)
    return from_values(values, [c.run for c in cars], source, split=first.data["split"])


def warn(message: str) -> None:
    print(f"export_site_data: warning: {message}", file=sys.stderr)
