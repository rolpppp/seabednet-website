#!/bin/sh
# Runs the inference API on the lab PC in one command (003 plan §6.9, FR-015). Host only; Ctrl-C stops it.
#
#   SEABEDNET_REPO=/home/<you>/seabednet/2nd_sem sh scripts/serve.sh
#
# Checks the GPU is free, builds the API image (FROM seabednet:v2) if this Dockerfile + requirements haven't been
# built yet, then runs it in the foreground: http://127.0.0.1:8000/api/v1/health. The thesis repo, the torch hub cache
# and backend/ are mounted read-only; nothing is written to any of them.
set -eu

here=$(cd "$(dirname "$0")/.." && pwd)
: "${SEABEDNET_REPO:?set SEABEDNET_REPO to the thesis repo}"
case "$SEABEDNET_REPO" in
  /*) ;;
  *) echo "serve: SEABEDNET_REPO must be an absolute path, got '$SEABEDNET_REPO'" >&2; exit 2 ;;
esac
TORCH_HUB_DIR=${TORCH_HUB_DIR:-$HOME/seabednet/.cache/torch}
[ -d "$SEABEDNET_REPO" ] || { echo "serve: $SEABEDNET_REPO isn't a directory" >&2; exit 2; }
[ -d "$TORCH_HUB_DIR" ] || { echo "serve: TORCH_HUB_DIR $TORCH_HUB_DIR isn't a directory" >&2; exit 2; }

sh "$here/scripts/gpu_guard.sh"

tag=$(cat "$here/backend/Dockerfile" "$here/backend/requirements-container.txt" | sha256sum | cut -c1-12)
image="seabed-lens-api:$tag"
if ! docker image inspect "$image" >/dev/null 2>&1; then
  echo "serve: building $image"
  docker build -t "$image" "$here/backend"
fi

# Optional settings pass through when set (plan §6.8).
set --
for var in MODEL_CACHE_SIZE MAX_QUEUE JOB_TTL_S MAX_UPLOAD_BYTES; do
  eval "val=\${$var:-}"
  [ -n "$val" ] && set -- "$@" -e "$var=$val"
done

exec docker run --rm --name seabed-lens-api --gpus all --network host --shm-size 1g \
  -v "$SEABEDNET_REPO":/workspace/2nd_sem:ro \
  -v "$TORCH_HUB_DIR":/root/.cache/torch:ro \
  -v "$here/backend":/app:ro \
  -e DEVICE=cuda "$@" \
  "$image"
