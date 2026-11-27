"""`classes`: names and ids from the annotation file's `categories` (constitution Art. IV.9; 002 plan E7)."""

from __future__ import annotations

from collections import Counter
from typing import Any

from ..files import ExportError, Repo


def build(repo: Repo, sources: dict[str, Any], registry: dict[str, Any]) -> list[dict[str, Any]]:
    spec = sources["classes"]
    names_from, rank_from = spec["names_from"], spec["rank_from"]
    if names_from != registry["annotations"]:
        raise ExportError(
            names_from,
            f"classes come from this file, but backend/variants.yaml names {registry['annotations']!r}; "
            "the API and the site must name classes from the same file",
        )
    cats = repo.read_json(names_from).get("categories")
    if not isinstance(cats, list) or not cats:
        raise ExportError(names_from, "no categories")
    ranked = repo.read_json(rank_from)
    rank_cats = {c["id"]: c["name"] for c in ranked.get("categories", [])}
    names = {c["id"]: c["name"] for c in cats}
    if rank_cats != names:
        raise ExportError(rank_from, f"categories differ from {names_from}")
    counts = Counter(a["category_id"] for a in ranked.get("annotations", []))
    order = sorted(names, key=lambda cid: (-counts[cid], cid))
    rank = {cid: i + 1 for i, cid in enumerate(order)}
    return [
        {
            "id": cid,
            "name": names[cid],
            "frequency_rank": rank[cid],
            "instances": counts[cid],
            "reviewed_fraction": None,
        }
        for cid in sorted(names)
    ]
