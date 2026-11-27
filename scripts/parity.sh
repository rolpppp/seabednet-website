#!/bin/sh
# Parity: the inference API against the thesis evaluation, for one variant (003 T052/T053; plan §6.10; IV.7).
#
#   SEABEDNET_REPO=/home/<you>/seabednet/2nd_sem sh scripts/parity.sh b0
#
# 1. The host GPU guard (refuses while training runs).
# 2. The reference, inside the API image: parity_reference.py writes data/parity/reference_<run>.json, only when it
#    is missing or the checkpoint's size or mtime changed. Its control must reproduce the stored test AP.
# 3. The API (ENGINE=seabednet) in the background, the same container serve.sh runs; wait for health "ok".
# 4. parity_check.py against it; then the API is stopped. Exit code is parity_check's: 0 only when 20/20 pass.
#
# The thesis repo and the hub cache are mounted read-only; only this repo's data/parity/ is written.
set -eu

variant=${1:-b0}
here=$(cd "$(dirname "$0")/.." && pwd)
: "${SEABEDNET_REPO:?set SEABEDNET_REPO to the thesis repo}"
case "$SEABEDNET_REPO" in
  /*) ;;
  *) echo "parity: SEABEDNET_REPO must be an absolute path, got '$SEABEDNET_REPO'" >&2; exit 2 ;;
esac
TORCH_HUB_DIR=${TORCH_HUB_DIR:-$HOME/seabednet/.cache/torch}
[ -d "$TORCH_HUB_DIR" ] || { echo "parity: TORCH_HUB_DIR $TORCH_HUB_DIR isn't a directory" >&2; exit 2; }

sh "$here/scripts/gpu_guard.sh"

tag=$(cat "$here/backend/Dockerfile" "$here/backend/requirements-container.txt" | sha256sum | cut -c1-12)
image="seabed-lens-api:$tag"
docker image inspect "$image" >/dev/null 2>&1 || docker build -t "$image" "$here/backend"

run=$(docker run --rm -v "$here/backend":/app:ro "$image" python3 -c "
import yaml, sys
v = {x['id']: x for x in yaml.safe_load(open('/app/variants.yaml'))['variants']}['$variant']
sys.exit('parity: $variant has no checkpoint yet') if not v.get('checkpoint_id') else print(v['checkpoint_id'])")

mkdir -p "$here/data/parity"
ref="$here/data/parity/reference_$run.json"
ckpt=$(readlink -f "$SEABEDNET_REPO/$run.pth")
now="$(stat -c %s "$ckpt") $(stat -c %Y "$ckpt")"
have=""
[ -f "$ref" ] && have=$(python3 -c "import json; c = json.load(open('$ref'))['checkpoint']; print(c['size'], c['mtime'])")

mounts="-v $SEABEDNET_REPO:/workspace/2nd_sem:ro -v $TORCH_HUB_DIR:/root/.cache/torch:ro"
if [ "$have" != "$now" ]; then
  echo "parity: building the reference for $run"
  # The checkpoint symlinks point into the repo's checkpoints/ folder, which the repo mount covers.
  # shellcheck disable=SC2086
  docker run --rm --gpus all --shm-size 1g $mounts \
    -v "$here/scripts":/parity:ro -v "$here/data/parity":/out \
    "$image" python3 /parity/parity_reference.py "$run" --out /out
else
  echo "parity: reference for $run is current"
fi

echo "parity: starting the API"
# shellcheck disable=SC2086
docker run -d --rm --name seabed-lens-parity --gpus all --network host --shm-size 1g $mounts \
  -v "$here/backend":/app:ro -e DEVICE=cuda "$image" >/dev/null
trap 'docker stop seabed-lens-parity >/dev/null 2>&1 || true' EXIT INT TERM

i=0
until [ "$(curl -s http://127.0.0.1:8000/api/v1/health | python3 -c 'import json,sys; print(json.load(sys.stdin)["status"])' 2>/dev/null)" = ok ]; do
  i=$((i + 1))
  if [ "$i" -gt 180 ] || ! docker inspect seabed-lens-parity >/dev/null 2>&1; then
    echo "parity: the API didn't become ready; its log:" >&2
    docker logs seabed-lens-parity 2>&1 | tail -30 >&2 || true
    exit 2
  fi
  sleep 1
done
echo "parity: API ready after ${i} s"
curl -s http://127.0.0.1:8000/api/v1/health; echo
nvidia-smi --query-gpu=memory.used --format=csv,noheader

set +e
# shellcheck disable=SC2086
docker run --rm --network host -v "$SEABEDNET_REPO":/workspace/2nd_sem:ro -v "$here/scripts":/parity:ro \
  -v "$here/data/parity":/ref:ro "$image" \
  python3 /parity/parity_check.py --api http://127.0.0.1:8000 --variant "$variant" \
  --reference "/ref/reference_$run.json" --repo /workspace/2nd_sem
status=$?
exit $status
