"""backend/variants.yaml: the variants, their checkpoints and the class names (003 plan §6.3, F7; spec FR-002)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import yaml


class RegistryError(Exception):
    pass


@dataclass(frozen=True)
class Variant:
    id: str
    draws_boxes: bool
    draws_masks: bool
    checkpoint_id: str | None

    @property
    def trained(self) -> bool:
        return bool(self.checkpoint_id)

    @property
    def status(self) -> str:
        return "trained" if self.trained else "pending"


@dataclass(frozen=True)
class ClassInfo:
    category_id: int
    name: str


@dataclass(frozen=True)
class Registry:
    notebook: str
    annotations: str
    variants: dict[str, Variant]  # in file order
    classes: dict[int, ClassInfo]  # decoder label → category

    def checkpoint_path(self, repo: Path, variant: Variant) -> Path:
        if not variant.checkpoint_id:
            raise RegistryError(f"{variant.id} has no checkpoint")
        return repo / f"{variant.checkpoint_id}.pth"


def load_classes(path: Path) -> dict[int, ClassInfo]:
    """label = index of the category id in sorted order, as CocoDetSegDataset.cat2label builds it (003 plan F7)."""
    try:
        cats = json.loads(path.read_text(encoding="utf-8"))["categories"]
    except (OSError, ValueError, KeyError) as e:
        raise RegistryError(f"{path}: can't read the annotation categories ({e})") from e
    names = {int(c["id"]): str(c["name"]) for c in cats}
    if not names:
        raise RegistryError(f"{path}: no categories")
    return {label: ClassInfo(cid, names[cid]) for label, cid in enumerate(sorted(names))}


def load_registry(
    variants_file: Path,
    repo: Path,
    *,
    require_checkpoints: bool,
    classes: dict[int, ClassInfo] | None = None,
) -> Registry:
    """`classes` replaces the annotation file only for ENGINE=fake without a thesis repo."""
    try:
        data = yaml.safe_load(variants_file.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError) as e:
        raise RegistryError(f"{variants_file}: {e}") from e
    if not isinstance(data, dict):
        raise RegistryError(f"{variants_file}: expected a mapping")
    for key in ("notebook", "annotations", "variants"):
        if key not in data:
            raise RegistryError(f"{variants_file}: missing {key!r}")
    variants: dict[str, Variant] = {}
    for entry in data["variants"]:
        try:
            v = Variant(
                id=str(entry["id"]),
                draws_boxes=bool(entry["draws_boxes"]),
                draws_masks=bool(entry["draws_masks"]),
                checkpoint_id=entry.get("checkpoint_id") or None,
            )
        except (KeyError, TypeError) as e:
            raise RegistryError(f"{variants_file}: variant entry {entry!r} lacks {e}") from e
        if v.id in variants:
            raise RegistryError(f"{variants_file}: duplicate variant {v.id!r}")
        variants[v.id] = v
    if "b0" not in variants or not variants["b0"].trained:
        raise RegistryError(f"{variants_file}: b0 must be registered with a checkpoint_id")
    reg = Registry(
        notebook=str(data["notebook"]),
        annotations=str(data["annotations"]),
        variants=variants,
        classes=classes if classes is not None else load_classes(repo / str(data["annotations"])),
    )
    if require_checkpoints:
        for v in variants.values():
            if v.trained and not reg.checkpoint_path(repo, v).is_file():
                raise RegistryError(f"checkpoint for {v.id} not found: {reg.checkpoint_path(repo, v)}")
    return reg
