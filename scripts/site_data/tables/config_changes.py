"""`config_changes` and `config_changes_rule` from RUNS_2026-09-28_TO_2026-10-09.md (002 plan F7, E4)."""

from __future__ import annotations

import re
from typing import Any

from ..files import ExportError, Repo
from ..markdown import find_row, pair, plain, preamble, section, table
from ..sources import check_number_in_quote, quote_line

REFERENCE_HEADER = ["reference", "val bbox / segm", "test bbox / segm (bbox AP50)"]
ROW_HEADER = [
    "run",
    "started",
    "what changed",
    "control",
    "val bbox / segm",
    "Δ vs control",
    "test bbox / segm (AP50)",
    "verdict",
    "finding",
]
COL = {name: i for i, name in enumerate(ROW_HEADER)}


def reading(dbox: float, dmask: float, n: int, rule: dict[str, Any], label: str, file: str) -> str:
    """The no-detectable-difference rule (constitution Art. I.5). Never guesses a mixed row."""
    if n != rule["applies_when_n"]:
        return "pending_export"
    mde = rule["mde"]
    up = dbox >= mde or dmask >= mde
    down = dbox <= -mde or dmask <= -mde
    if up and down:
        raise ExportError(file, f"{label}: one delta is above +{mde} and the other below -{mde}; needs a decision")
    if up:
        return "improved"
    if down:
        return "worse"
    return "no_detectable_difference"


def slug(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")


def findings(cell: str) -> list[str]:
    return re.findall(r"F\d+", cell)


def build(repo: Repo, sources: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    spec = sources["config_changes"]
    rel = spec["file"]
    text = repo.read_text(rel)
    mtime = repo.mtime(rel)
    rule = spec["rule"]

    line = quote_line(text, rule["quote"], rel)
    check_number_in_quote(rule["mde"], rule["quote"], rel)
    rule_out = {
        "mde": rule["mde"],
        "applies_when_n": rule["applies_when_n"],
        "source": {
            "file": rel,
            "mtime": mtime,
            "locator": f"line {line}: {rule['quote']}",
            "ground_truth": None,
        },
    }

    base = spec["baseline"]
    ref_rows = table(preamble(text), REFERENCE_HEADER, rel, "reference table")
    find_row(ref_rows, base["label"], rel, "reference table")
    rows: list[dict[str, Any]] = [
        {
            "id": base["id"],
            "change": base["label"],
            "control": None,
            "runs": [base["run"]],
            "is_baseline": True,
            "split": "val",
            "n": base["n"],
            "delta_unit": "fraction",
            "delta_box_ap": None,
            "delta_mask_ap": None,
            "reading": "baseline",
            "source": {
                "file": rel,
                "mtime": mtime,
                "locator": f"reference table, row {base['label']}",
                "ground_truth": None,
            },
        }
    ]

    for r in spec["rows"]:
        heading, body = section(text, r["section"], rel)
        where = f"§{heading}"
        row = find_row(table(body, ROW_HEADER, rel, where), r["label"], rel, where)
        control = plain(row[COL["control"]])
        if control != base["run"]:
            raise ExportError(rel, f"{where}, {r['label']}: control is {control!r}, expected {base['run']!r}")
        dbox, dmask = pair(row[COL["Δ vs control"]], rel, f"{where}, {r['label']}")
        evidence = list(dict.fromkeys([*r.get("evidence", []), *findings(row[COL["finding"]])]))
        if r.get("reading") == "dropped":
            read = "dropped"
        else:
            read = reading(dbox, dmask, r["n"], rule, r["label"], rel)
            says_ndd = "no detectable" in plain(row[COL["verdict"]]).lower()
            if (read == "no_detectable_difference") != says_ndd:
                raise ExportError(
                    rel,
                    f"{r['label']}: the 0.03 rule reads {read!r} but the thesis verdict is "
                    f"{plain(row[COL['verdict']])!r}",
                )
        out = {
            "id": slug(r["label"]),
            "change": plain(row[COL["what changed"]]),
            "control": control,
            "runs": [r["label"], control],
            "is_baseline": False,
            "split": "val",
            "n": r["n"],
            "delta_unit": "fraction",
            "delta_box_ap": dbox,
            "delta_mask_ap": dmask,
            "reading": read,
        }
        if evidence:
            out["evidence"] = evidence
        out["source"] = {
            "file": rel,
            "mtime": mtime,
            "locator": f"{where}, row {r['label']}, column Δ vs control",
            "ground_truth": None,
        }
        rows.append(out)
    return rows, rule_out
