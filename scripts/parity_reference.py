"""Reference outputs for the parity check (003 T051; plan §6.10; FR-011; constitution IV.7).

Runs inside the API image (FROM seabednet:v2), GPU only, after the host guard (scripts/parity.sh):

    python3 /parity/parity_reference.py ab_vitl_acc_s3 --out /out

It rebuilds the checkpoint and runs eval_test_verified.evaluate_checkpoint's own loop (lines 183-231) over the whole
JODD test split of test_merged_2026-09-14.json, with the same build_loader call, so preprocessing and batching are
the evaluation's. It is a copy of that loop, not the API's code, so the API is compared with the evaluation itself.

- Control: the native-size predictions are scored with COCOeval as lines 316-324 do, and box AP and mask AP must equal
  <run>.pth.test_eval_verified.json within 1e-6. Otherwise it exits 1 and writes nothing.
- Output: <out>/reference_<run>.json for the 20 images of parity_images.json, made in a second pass at batch 1 (as the
  service runs): raw xyxy boxes, scores and labels in the 640 x 480 frame, and 640 x 480 masks (decode_masks without
  out_hw) as RLE. Nothing is written to the thesis repo.

fp32 under no_grad, no autocast, as the evaluation (constitution IV.4).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
from pathlib import Path

REPO = "/workspace/2nd_sem"
NOTEBOOK = "seabednet_v5_run.ipynb"
GT = "data/jodd/annotations/test_merged_2026-09-14.json"
IMG_DIR = "data/jodd/images"
CONTROL_TOL = 1e-6
HERE = Path(__file__).resolve().parent


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("run", help="checkpoint run name, e.g. ab_vitl_acc_s3")
    ap.add_argument("--out", required=True, type=Path)
    a = ap.parse_args()

    images = json.loads((HERE / "parity_images.json").read_text())
    assert images["gt_file"] == GT, images["gt_file"]
    wanted = {im["id"]: im for im in images["images"]}

    os.chdir(REPO)
    sys.path.insert(0, REPO)
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415
    import torch  # noqa: PLC0415
    from eval_test_verified import COCO_METRICS, _hub_offline_fallback  # noqa: PLC0415
    from pycocotools import mask as mask_utils  # noqa: PLC0415
    from pycocotools.cocoeval import COCOeval  # noqa: PLC0415
    from qa_full_smoke import load_ns  # noqa: PLC0415

    ckpt = f"{a.run}.pth"
    sidecar = json.loads(Path(f"{ckpt}.test_eval_verified.json").read_text())
    assert sidecar["ann"] == GT, f"sidecar was scored on {sidecar['ann']}, not {GT}"
    assert sidecar["notebook"] == NOTEBOOK, sidecar["notebook"]

    _hub_offline_fallback()
    ns = load_ns(NOTEBOOK)
    saved = torch.load(ckpt, map_location="cpu", weights_only=False)
    saved_cfg = dict(saved["cfg"])
    saved_cfg.setdefault("fusion_mode", "fcu_residual")  # F19/F21 guard
    cfg = ns["Config"](**saved_cfg)
    assert saved_cfg.get("stage", "jodd") == "jodd"
    device = torch.device("cuda")
    cnn_feat, vit = ns["build_branches"](
        pretrained=False, cnn_arch=cfg.cnn_arch, vit_arch=getattr(cfg, "vit_arch", "vits14")
    )
    model = ns["SeaBedNetV2"](cfg, cnn_feat, vit)
    state = saved["model"] if "model" in saved else saved
    loaded, skipped = ns["transfer_weights"](model, state, verbose=False)
    assert skipped == 0, f"STRICT LOAD FAILED: {skipped} tensors skipped"
    del saved, state
    model.to(device).eval()

    seg_on = cfg.head_mode in ("dual", "solov2_only")
    det_on = bool(cfg.det_enabled)
    loader = ns["build_loader"](IMG_DIR, GT, batch_size=4, train=False, require_masks=seg_on, workers=2)
    coco = loader.dataset.coco
    label2cat = {v: k for k, v in loader.dataset.cat2label.items()}
    decode_detections, decode_masks = ns["decode_detections"], ns["decode_masks"]

    det_json, seg_json, seen = [], [], []
    t0 = time.time()
    with torch.no_grad():
        for bi, (imgs, targets) in enumerate(loader):
            imgs = imgs.to(device)
            out = model(imgs)
            H, W = imgs.shape[-2:]
            dets = decode_detections(model, out, (H, W), cfg) if det_on else None
            segs = decode_masks(out, (H, W), cfg, out_hw=[t["orig_size"] for t in targets]) if seg_on else None
            for i, t in enumerate(targets):
                img_id = t["image_id"]
                seen.append(img_id)
                h0, w0 = t["orig_size"]
                sx, sy = w0 / W, h0 / H
                if dets and i < len(dets) and len(dets[i]["boxes"]) > 0:
                    for b, s, lab in zip(
                        dets[i]["boxes"].cpu().numpy(),
                        dets[i]["scores"].cpu().numpy(),
                        dets[i]["labels"].cpu().numpy(),
                        strict=True,
                    ):
                        x1, y1, x2, y2 = b
                        det_json.append(
                            {
                                "image_id": img_id,
                                "category_id": label2cat[int(lab)],
                                "bbox": [float(x1 * sx), float(y1 * sy), float((x2 - x1) * sx), float((y2 - y1) * sy)],
                                "score": float(s),
                            }
                        )
                if segs and i < len(segs) and len(segs[i]["masks"]) > 0:
                    for m, s, lab in zip(
                        segs[i]["masks"].cpu(),
                        segs[i]["scores"].cpu().numpy(),
                        segs[i]["labels"].cpu().numpy(),
                        strict=True,
                    ):
                        mn = m.numpy().astype(np.uint8)
                        m0 = mn if mn.shape == (h0, w0) else cv2.resize(mn, (w0, h0), interpolation=cv2.INTER_NEAREST)
                        r = mask_utils.encode(np.asfortranarray(m0))
                        r["counts"] = r["counts"].decode("utf-8")
                        seg_json.append(
                            {
                                "image_id": img_id,
                                "category_id": label2cat[int(lab)],
                                "segmentation": r,
                                "score": float(s),
                            }
                        )

            if bi % 100 == 0:
                print(f"  batch {bi} ({time.time() - t0:.0f}s)", flush=True)

    results = {}
    for task, preds in (("bbox", det_json), ("segm", seg_json)):
        if not preds:
            continue
        ev = COCOeval(coco, coco.loadRes([dict(p) for p in preds]), task)
        ev.params.imgIds = sorted(set(seen))
        ev.evaluate()
        ev.accumulate()
        ev.summarize()
        results[task] = {k: float(v) for k, v in zip(COCO_METRICS, ev.stats, strict=True)}

    control = {}
    ok = True
    for task in ("bbox", "segm"):
        want = sidecar["results"].get(task, {}).get("AP")
        got = results.get(task, {}).get("AP")
        control[task] = {"reproduced": got, "sidecar": want}
        if want is None or got is None or abs(got - want) > CONTROL_TOL:
            ok = False
    print(f"control: {json.dumps(control)}", flush=True)
    if not ok:
        print(
            "CONTROL FAILED: the reference loop doesn't reproduce the stored evaluation; nothing written.", flush=True
        )
        return 1

    # Pass 2: the 20 images one at a time (batch 1, as the service runs), through the same build_loader on a
    # test-split annotation file cut down to them, written outside the repo (as evaluate_checkpoint's only_files does).
    # Batch 4 vs batch 1 moves a few boxes by ~1 px in fp32 (T053, image 375), so per-image parity compares like with
    # like; the control above already showed the loop is the evaluation's.
    full = json.loads(Path(GT).read_text())
    sub = dict(
        full,
        images=[im for im in full["images"] if im["id"] in wanted],
        annotations=[x for x in full["annotations"] if x["image_id"] in wanted],
    )
    sub_file = Path(tempfile.mkdtemp(prefix="parity_ann_")) / "parity_test.json"
    sub_file.write_text(json.dumps(sub))
    loader1 = ns["build_loader"](IMG_DIR, str(sub_file), batch_size=1, train=False, require_masks=seg_on, workers=0)
    records = {}
    with torch.no_grad():
        for imgs, targets in loader1:
            imgs = imgs.to(device)
            out = model(imgs)
            H, W = imgs.shape[-2:]
            dets = decode_detections(model, out, (H, W), cfg) if det_on else None
            segs_net = decode_masks(out, (H, W), cfg) if seg_on else None
            for i, t in enumerate(targets):
                img_id = t["image_id"]
                if img_id in wanted:
                    rec = {
                        "id": img_id,
                        "file_name": wanted[img_id]["file_name"],
                        "frame": [int(W), int(H)],
                        "label2cat": {str(k): int(v) for k, v in label2cat.items()},
                        "boxes": [],
                        "box_scores": [],
                        "box_labels": [],
                        "masks": [],
                        "mask_scores": [],
                        "mask_labels": [],
                    }
                    if dets and i < len(dets) and len(dets[i]["boxes"]) > 0:
                        rec["boxes"] = dets[i]["boxes"].cpu().numpy().astype(float).tolist()
                        rec["box_scores"] = dets[i]["scores"].cpu().numpy().astype(float).tolist()
                        rec["box_labels"] = dets[i]["labels"].cpu().numpy().astype(int).tolist()
                    if segs_net and i < len(segs_net) and len(segs_net[i]["masks"]) > 0:
                        for m in segs_net[i]["masks"].cpu().numpy().astype(np.uint8):
                            assert m.shape == (H, W), m.shape
                            r = mask_utils.encode(np.asfortranarray(m))
                            rec["masks"].append(
                                {"size": [int(r["size"][0]), int(r["size"][1])], "counts": r["counts"].decode("ascii")}
                            )
                        rec["mask_scores"] = segs_net[i]["scores"].cpu().numpy().astype(float).tolist()
                        rec["mask_labels"] = segs_net[i]["labels"].cpu().numpy().astype(int).tolist()
                    records[img_id] = rec
    missing = sorted(set(wanted) - set(records))
    assert not missing, f"parity images not seen in the test split: {missing}"

    st = os.stat(ckpt)
    out = {
        "run": a.run,
        "notebook": NOTEBOOK,
        "gt_file": GT,
        "checkpoint": {"size": st.st_size, "mtime": int(st.st_mtime)},
        "torch": torch.__version__,
        "precision": "fp32, no_grad, no autocast",
        "batch_size": {"control": 4, "per_image": 1},
        "control": control,
        "elapsed_s": round(time.time() - t0, 1),
        "when": time.strftime("%FT%T"),
        "images": [records[im["id"]] for im in images["images"]],
    }
    a.out.mkdir(parents=True, exist_ok=True)
    tmp = a.out / f".reference_{a.run}.json.tmp"
    tmp.write_text(json.dumps(out) + "\n")
    tmp.replace(a.out / f"reference_{a.run}.json")
    print(f"wrote {a.out / f'reference_{a.run}.json'} ({len(records)} images)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
