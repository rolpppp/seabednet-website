# 003 — Inference service: quickstart and recording checklist

For Rolf. The API runs on the lab PC only, on `127.0.0.1:8000`, and the laptop reaches it through an SSH port
forward (FR-013, FR-015). Commands run from this repo's root on the lab PC unless the step says "laptop".

## Once per machine

1. `SEABEDNET_REPO` is an **absolute** path to the thesis repo (for example `/home/cslab04/seabednet/2nd_sem`). A
   relative path such as `./2nd_sem/` works only from one directory and breaks the scripts.
2. `TORCH_HUB_DIR` points at the thesis's torch hub cache (default `$HOME/seabednet/.cache/torch`). It must hold
   `hub/facebookresearch_dinov2_main`.
3. The Docker image `seabednet:v2` exists (`docker images`). `scripts/serve.sh` builds `seabed-lens-api` on top of it
   the first time (a few minutes, no GPU).

## Recording checklist

Tick each step in order. Stop at the first one that fails.

1. **No training is running.** `nvidia-smi` lists no compute process, and `docker exec seabednet python3
   /workspace/2nd_sem/eta.py` shows no active row. (`scripts/gpu_guard.sh` checks both and says what it found.)
2. **Start the API:** `scripts/serve.sh`. Leave this terminal open. Wait for the log line `"event": "ready"` (B0
   loaded and warmed, usually under a minute). `curl -s 127.0.0.1:8000/api/v1/health` shows `"status": "ok"` and
   `"loaded_variants": ["b0"]`.
3. **Parity:** in a second terminal, `scripts/parity.sh b0`. It must end with `20/20 PASS`. The first run on a
   machine also builds the reference (about 4 minutes on the GPU). If it fails, don't record. Send Rolf's agent the
   printed table.
4. **Port forward, laptop:** `ssh -N -L 8000:127.0.0.1:8000 <user>@<lab-pc>`. Leave it open.
   `curl -s 127.0.0.1:8000/api/v1/health` on the laptop shows the same JSON as step 2.
5. **Frontend, laptop:** build with the real API and real site data: `API_BASE_URL=http://127.0.0.1:8000 pnpm
   --filter frontend build`, then `pnpm --filter frontend start`. (It needs a real `data/site_data.json` from 002.)
6. **Browser, laptop:** open `http://localhost:3000`, upload a photo, pick the final model, press Predict. Outlines,
   boxes and the list appear. Models without a checkpoint show "Pending ablation".
7. **After recording:** Ctrl-C in the `serve.sh` terminal stops the API, and with it every photo and result in
   memory. Close the SSH forward.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `serve.sh` stops with "GPU is busy" | training or another process holds the GPU | wait for the queue (`eta.py`), or stop it yourself |
| `/health` says `"failed"` | B0 didn't load; the log names the reason (missing file, skipped tensors) | check `checkpoint_id` in `backend/variants.yaml` and the file under `$SEABEDNET_REPO` |
| Browser says "The model isn't connected yet." | the frontend was built without `API_BASE_URL`, or the forward is down | rebuild with `API_BASE_URL`; check step 4 |
| Parity fails on scores only, by less than 0.01 | numerics (plan §9 R2) | don't record; report the table |
