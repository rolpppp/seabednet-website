"""Parity check: the running API against the evaluation's reference (003 T052; plan §6.10; FR-011; constitution IV.7).

    python3 parity_check.py --api http://127.0.0.1:8000 --variant b0 \
        --reference data/parity/reference_ab_vitl_acc_s3.json

For each of the 20 images it posts the original JPEG bytes from $SEABEDNET_REPO/data/jodd/images/ to
POST /api/v1/predict, polls until the job is done, and compares with the reference (parity_lib.match). It prints one
row per image and a summary with timing p50/p95 (SC-002). Exit 0 only when 20/20 pass; 1 on any mismatch; 2 when the
run itself can't complete. Standard library + parity_lib only.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import parity_lib as P  # noqa: E402

POLL_S = 0.5
TIMEOUT_S = 300


def _multipart(fields: dict[str, str], file_name: str, data: bytes) -> tuple[bytes, str]:
    boundary = uuid.uuid4().hex
    parts = []
    for k, v in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{file_name}"\r\n'
        f"Content-Type: image/jpeg\r\n\r\n".encode()
        + data
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def _json(req: urllib.request.Request) -> dict:
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def predict(api: str, variant: str, path: Path) -> dict:
    body, ctype = _multipart({"variant": variant, "tta": "false"}, path.name, path.read_bytes())
    while True:
        try:
            job = _json(urllib.request.Request(f"{api}/api/v1/predict", data=body, headers={"Content-Type": ctype}))
            break
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(float(e.headers.get("Retry-After", "2")))
                continue
            raise
    deadline = time.time() + TIMEOUT_S
    while time.time() < deadline:
        state = _json(urllib.request.Request(f"{api}/api/v1/jobs/{job['job_id']}"))
        if state["status"] == "done":
            return state["result"]
        if state["status"] == "failed":
            raise RuntimeError(f"job failed: {state.get('error')}")
        time.sleep(POLL_S)
    raise TimeoutError(f"{path.name}: no result after {TIMEOUT_S} s")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--variant", default="b0")
    ap.add_argument("--reference", required=True, type=Path)
    ap.add_argument("--repo", default=os.environ.get("SEABEDNET_REPO", ""))
    a = ap.parse_args()
    if not os.path.isabs(a.repo):
        print("parity_check: SEABEDNET_REPO (or --repo) must be an absolute path", file=sys.stderr)
        return 2

    ref = json.loads(a.reference.read_text())
    frozen = json.loads((Path(__file__).resolve().parent / "parity_images.json").read_text())
    if [r["id"] for r in ref["images"]] != [i["id"] for i in frozen["images"]]:
        print("parity_check: the reference wasn't made for parity_images.json", file=sys.stderr)
        return 2

    print(f"reference {a.reference.name}: control {json.dumps(ref['control'])}")
    print(
        f"{'id':>5} {'file':<28} {'boxes':>7} {'masks':>7} {'max|ds|':>9} "
        f"{'minIoUb':>8} {'minIoUm':>8} {'ms':>6}  result"
    )
    passed, totals = 0, []
    for r in ref["images"]:
        try:
            res = predict(a.api.rstrip("/"), a.variant, Path(a.repo) / "data/jodd/images" / r["file_name"])
        except Exception as e:  # noqa: BLE001 -- report and stop: a run that can't complete isn't a parity result
            print(f"{r['id']:>5} {r['file_name']:<28} ERROR {e}")
            return 2
        m = P.match(r, res)
        totals.append(float(res["timing_ms"]["total"]))
        passed += m.ok
        print(
            f"{r['id']:>5} {r['file_name'][:28]:<28} "
            f"{m.n_boxes[0]:>3}/{m.n_boxes[1]:<3} {m.n_masks[0]:>3}/{m.n_masks[1]:<3} "
            f"{m.worst_score_delta:>9.2e} {m.min_box_iou:>8.4f} {m.min_mask_iou:>8.4f} {totals[-1]:>6.0f}  "
            f"{'PASS' if m.ok else 'FAIL: ' + '; '.join(m.problems[:3])}"
        )
    n = len(ref["images"])
    print(f"\n{passed}/{n} pass · total ms p50 {P.percentile(totals, 50):.0f} · p95 {P.percentile(totals, 95):.0f}")
    return 0 if passed == n else 1


if __name__ == "__main__":
    sys.exit(main())
