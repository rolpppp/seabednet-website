# Serving a thesis model from the lab PC and using it from a laptop

How SeaBed Lens runs a trained PyTorch model on a shared lab GPU PC and is reached from a laptop anywhere, without
exposing anything to the internet. It is written so you can copy the setup for your own model. Replace everything in
`<angle brackets>`.

## The shape of it

```
 laptop (anywhere)                         lab PC (GPU)
 ─────────────────                         ─────────────────────────────────────────────────────────────
 browser                                   website  (Next.js, `next start`)     listens on 127.0.0.1:3200
   http://localhost:3200  ── SSH tunnel ──▶   │  /api/v1/*  is proxied to ▼
                              (encrypted)     ▼
                                           API      (FastAPI + uvicorn, Docker)  listens on 127.0.0.1:8000
                                              │  --gpus all, one worker, one job at a time
                                              ▼
                                           GPU  ◀── shared with the training container (never at the same time)
                                              │
                                           thesis repo + model cache, mounted READ-ONLY into the API container
```

Four rules make this safe and simple:

1. **Nothing listens on a public interface.** Both servers bind `127.0.0.1`. The only way in is SSH, which you already
   have.
2. **One origin.** The browser only ever talks to the website; the website forwards `/api/v1/*` to the API on the same
   machine. No CORS, no second port to forward.
3. **The API reuses the training image.** Same PyTorch, CUDA, NumPy and OpenCV as the evaluation, so the numbers match.
4. **The GPU is never shared live with training.** A guard script refuses to start while training runs; you pause the
   queue at an epoch boundary when you need the GPU.

---

## 1. Prerequisites

On the lab PC:

- An NVIDIA GPU with the driver and the NVIDIA Container Toolkit (`docker run --gpus all` works).
- Docker, and the image your model was trained in (here `seabednet:v2`).
- Your thesis repo checked out somewhere, e.g. `/home/<user>/<project>/<thesis-repo>`.
- Node 24+ and pnpm (for the website), and SSH server running.

On the laptop: an SSH client (built into macOS, Linux and Windows 10+) and a browser.

## 2. The API image: build on top of the training image

Don't install a fresh PyTorch for serving. Start from the image you trained and evaluated in, and add only the web
packages. `--no-deps` stops pip from "helpfully" upgrading NumPy or torch underneath your model.

`backend/Dockerfile`:

```dockerfile
FROM <your-training-image>:<tag>

COPY requirements-container.txt /tmp/requirements-container.txt
# Web packages only, pinned with hashes; --no-deps so the model's libraries are never touched.
RUN pip install --no-cache-dir --no-deps --require-hashes -r /tmp/requirements-container.txt \
 && rm /tmp/requirements-container.txt

# Fail the build if a model library changed version (copy the versions from your training image).
RUN python3 -c "import importlib.metadata as m; \
want = {'torch': '<x.y.z+cuXXX>', 'numpy': '<x.y.z>'}; \
got = {k: m.version(k) for k in want}; assert got == want, got"

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
ENTRYPOINT []
# 127.0.0.1 only. One worker = one GPU queue.
CMD ["uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--workers", "1", "--no-access-log"]
```

`requirements-container.txt` lists `fastapi`, `starlette`, `uvicorn`, `python-multipart` and their small pure-Python
dependencies, each with `--hash=sha256:...` (get the hashes with `pip download <pkg>==<ver>` then `pip hash`).

Build it:

```sh
docker build -t <api-image>:<tag> backend
```

## 3. Run the API

```sh
docker run --rm --name <api-container> --gpus all --network host --shm-size 1g \
  -v <thesis-repo>:/workspace/<thesis-repo>:ro \
  -v $HOME/.cache/torch:/root/.cache/torch:ro \
  -v $PWD/backend:/app:ro \
  -e DEVICE=cuda -e SEABEDNET_REPO=/workspace/<thesis-repo> \
  <api-image>:<tag>
```

- `--network host` + uvicorn on `127.0.0.1` = reachable from the lab PC itself, from nowhere else.
- `:ro` on every mount: the service can't change your thesis repo, checkpoints or results, even by accident.
- The torch hub cache is mounted so model code that calls `torch.hub.load` works **offline** (check it once with
  `--network none` instead of `--network host`).
- Paths passed to the container must be **absolute** (a relative `SEABEDNET_REPO` was our first startup failure).

Check it:

```sh
curl -s http://127.0.0.1:8000/api/v1/health
# {"status":"starting",...}  while the model loads, then
# {"status":"ok","device":"cuda","loaded_variants":["b0"],"queue_depth":0}
```

Ours goes `starting` → `ok` in about 6 s and uses about 1.9 GB of GPU memory.

In SeaBed Lens, all of this is one command: `SEABEDNET_REPO=/abs/path/to/thesis sh scripts/serve.sh` (guard, build if
needed, run). Ctrl-C stops it and leaves nothing on disk.

## 4. Sharing the GPU with a training queue

A training run and a live API on the same GPU slow each other down and can run out of memory, so we never overlap
them.

**Check first.** `scripts/gpu_guard.sh` exits non-zero if `nvidia-smi` shows any compute process, or if the queue's
ETA script reports a running row:

```sh
nvidia-smi --query-compute-apps=pid,process_name,used_memory --format=csv,noheader   # empty = free
docker exec -w /workspace/<thesis-repo> <training-container> python3 eta.py           # your own status script
```

**Pausing training safely** (only if your training saves a resume checkpoint every epoch):

1. Wait until an epoch has just finished **and its resume file has stopped changing** (it can be several GB; killing
   during the write corrupts it):
   ```sh
   ls -la --time-style=+%T <thesis-repo>/resume_<run>.pt      # mtime just updated, size stable for ~1 min
   ```
2. Stop the queue runner **first**, then the training process. Otherwise the runner restarts the job straight away.
   ```sh
   docker exec <training-container> sh -c 'ps -eo pid,cmd | grep -E "queue_runner|run_" | grep -v grep'
   docker exec <training-container> kill -TERM <runner-pid>
   docker exec <training-container> kill -TERM <training-pid>
   ```
3. Confirm the GPU is empty (`nvidia-smi`), then start the API. (Our guard accepts `QUEUE_PAUSED=1` only when there is
   no GPU process and no queue or training process left.)
4. When done: stop the API (Ctrl-C or `docker stop <api-container>`), check the GPU is empty, and restart the queue
   with its own boot script. Check the log says it **resumed** at the right epoch, not from epoch 1.

Know your queue's retry limit: each pause counts as an interrupted attempt. Ours allows 6 per job, so pause sparingly.

## 5. The website: one origin, proxied API

The browser calls `/api/v1/*` on the website's own address. Next.js forwards it to the API (a rewrite in
`next.config.ts`):

```ts
rewrites: async () => {
  const base = process.env.API_BASE_URL?.trim().replace(/\/+$/, "");
  return base ? [{ source: "/api/v1/:path*", destination: `${base}/api/v1/:path*` }] : [];
},
```

The rewrite is fixed **at build time**, so build with the API's address, then start:

```sh
cd frontend
API_BASE_URL=http://127.0.0.1:8000 pnpm exec next build
pnpm exec next start --port 3200 --hostname 127.0.0.1
```

`--hostname 127.0.0.1` matters: the default listens on every interface.

## 6. Remote access from the laptop: an SSH tunnel

Run this **on the laptop** and leave it open (it prints nothing while it works):

```sh
ssh -N -L 3200:127.0.0.1:3200 <user>@<lab-pc-address>
```

Then open **http://localhost:3200** in the laptop's browser.

- `-L 3200:127.0.0.1:3200` = "my laptop's port 3200 goes to port 3200 *on the lab PC itself*".
- `-N` = no shell, just the tunnel.
- It works over the campus network or the internet (WAN) the same way; everything inside is encrypted by SSH.
- You only forward the website. The API is reached through the website's proxy, on the lab PC.
- Windows: the same command works in PowerShell. PuTTY: Connection → SSH → Tunnels, source port `3200`,
  destination `127.0.0.1:3200`, Add.

**"channel 2: open failed: connect failed: Connection refused"** means the tunnel itself is fine, but nothing is
listening on the lab PC's port 3200 yet. Start the website (and the API), then reload.

**"The model isn't connected"** on the page means the website is up but the API isn't (yet). Wait for `/health` to say
`ok`, then reload.

## 7. Security checklist

- [ ] Both servers bind `127.0.0.1` (check: `ss -ltnp | grep -E ':(3200|8000) '` shows `127.0.0.1:`, not `*:` or
      `0.0.0.0:`).
- [ ] No router port-forwarding or firewall opening for 3200/8000. SSH (22) is the only door.
- [ ] SSH uses keys, not passwords, if the PC has a public address: `ssh-keygen -t ed25519` on the laptop,
      `ssh-copy-id <user>@<lab-pc-address>`, then set `PasswordAuthentication no` in `/etc/ssh/sshd_config` (ask
      whoever administers the PC before changing it).
- [ ] Thesis repo, checkpoints and caches are mounted read-only.
- [ ] Uploaded photos are kept in memory only and deleted with the result (no upload folder on disk).
- [ ] No API keys or passwords in the repo; settings come from environment variables.
- [ ] Test/mock servers are stopped after use (some listen on all interfaces).

## 8. Before you trust the outputs: a parity check

Serving code can silently differ from your evaluation (preprocessing, resize, precision, decoding). We check it:

1. Rerun the evaluation's own loop over the test split and require it to reproduce the stored test AP **exactly**
   (proves the reference is the evaluation).
2. Save that loop's raw outputs for ~20 fixed test images, **at the same batch size the API uses** (batch 4 vs batch 1
   moved one box by ~1.7 px for us).
3. Send the same 20 original files through the running API and compare: same counts, labels exact, score Δ ≤ 1e-3,
   box IoU ≥ 0.99, mask IoU ≥ 0.98, pairing predictions **by IoU within each label** (pairing by score order swaps
   near-tied predictions).

Ours: control reproduced to every digit, 20/20 pass, worst score Δ 5e-5, p95 171 ms per image. Use the same precision
as your evaluation (we serve fp32 because the evaluation ran fp32).

## 9. Quick reference

| What | Where / command |
|---|---|
| Is the GPU free? | `nvidia-smi` and your queue's ETA script |
| Start API | `docker run ... <api-image>` (section 3) |
| API health | `curl -s http://127.0.0.1:8000/api/v1/health` |
| Build + start website | `API_BASE_URL=http://127.0.0.1:8000 pnpm exec next build` then `next start --port 3200 --hostname 127.0.0.1` |
| Laptop tunnel | `ssh -N -L 3200:127.0.0.1:3200 <user>@<lab-pc-address>` |
| Open | http://localhost:3200 |
| What's listening | `ss -ltnp` |
| Stop | Ctrl-C the API (or `docker stop <api-container>`), `kill` the `next-server` process |
