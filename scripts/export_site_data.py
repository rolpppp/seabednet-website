#!/usr/bin/env python3
"""Writes data/site_data.json from the thesis results (feature 002). Reads the thesis repo only.

    uv run --directory backend python ../scripts/export_site_data.py            # export (repo from $SEABEDNET_REPO)
    uv run --directory backend python ../scripts/export_site_data.py --check    # validate the existing file only

Exit codes: 0 written or valid · 1 a source or validation problem (each line names the file) · 2 bad arguments.
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from site_data.export import Paths, check, export  # noqa: E402
from site_data.files import ExportError  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    defaults = Paths()
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument(
        "--repo",
        default=os.environ.get("SEABEDNET_REPO"),
        help="thesis repo (default $SEABEDNET_REPO)",
    )
    ap.add_argument("--out", type=Path, default=defaults.out)
    ap.add_argument(
        "--check",
        action="store_true",
        help="validate --out against the schema; no thesis repo needed",
    )
    ap.add_argument(
        "--allow-partial",
        action="store_true",
        help="record a smaller n when a seed file is missing",
    )
    ap.add_argument("--sources", type=Path, default=defaults.sources, help=argparse.SUPPRESS)
    ap.add_argument("--published", type=Path, default=defaults.published, help=argparse.SUPPRESS)
    ap.add_argument("--variants", type=Path, default=defaults.variants, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    paths = Paths(out=a.out, sources=a.sources, published=a.published, variants=a.variants)
    try:
        if a.check:
            check(paths)
            print(f"export_site_data: {a.out} is valid")
            return 0
        if not a.repo:
            ap.error("set SEABEDNET_REPO or pass --repo")
        data = export(Path(a.repo).resolve(), paths, allow_partial=a.allow_partial)
    except ExportError as e:
        print(f"export_site_data: error: {e}", file=sys.stderr)
        return 1
    print(f"export_site_data: wrote {a.out} ({len(data['variants'])} variants, {len(data['classes'])} classes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
