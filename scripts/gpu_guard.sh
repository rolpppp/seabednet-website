#!/bin/sh
# Refuses while the GPU is in use (constitution Art. IV.8; 003 plan §6.9, FR-012). Host only. No override flag:
# to use the GPU, stop the training queue first.
#
#   sh scripts/gpu_guard.sh        # exit 0 = free, 1 = busy (prints what it found), 2 = can't tell
set -eu

TRAINING_CONTAINER=${TRAINING_CONTAINER:-seabednet}
busy=0

if ! command -v nvidia-smi >/dev/null 2>&1; then
  echo "gpu_guard: nvidia-smi not found; can't tell whether the GPU is free" >&2
  exit 2
fi
apps=$(nvidia-smi --query-compute-apps=pid,process_name,used_memory --format=csv,noheader)
if [ -n "$apps" ]; then
  echo "gpu_guard: the GPU is in use:"
  echo "$apps" | sed 's/^/  /'
  busy=1
fi

if docker inspect -f '{{.State.Running}}' "$TRAINING_CONTAINER" 2>/dev/null | grep -qx true; then
  if ! eta=$(docker exec -w /workspace/2nd_sem "$TRAINING_CONTAINER" python3 eta.py 2>&1); then
    echo "gpu_guard: eta.py failed in $TRAINING_CONTAINER; can't tell whether training is running:" >&2
    echo "$eta" | sed 's/^/  /' >&2
    exit 2
  fi
  running=$(echo "$eta" | grep -E '\[RUNNING\]' || true)
  if [ -n "$running" ]; then
    echo "gpu_guard: a training row is running in $TRAINING_CONTAINER:"
    echo "$eta" | sed -n '1,4p' | sed 's/^/  /'
    busy=1
  fi
fi

if [ "$busy" -ne 0 ]; then
  echo "gpu_guard: not starting. Wait for training to finish, or stop the queue yourself."
  exit 1
fi
echo "gpu_guard: the GPU is free"
