#!/bin/sh
# Refuses while the GPU is in use (constitution Art. IV.8; 003 plan §6.9, FR-012). Host only. To use the GPU, stop
# the training queue first.
#
#   sh scripts/gpu_guard.sh                  # exit 0 = free, 1 = busy (prints what it found), 2 = can't tell
#   QUEUE_PAUSED=1 sh scripts/gpu_guard.sh   # Rolf paused the queue on purpose (runner and training stopped)
#
# eta.py reads the run's files, so a deliberately paused run still reads [RUNNING]. QUEUE_PAUSED=1 accepts that only
# when the GPU has no compute processes AND the training container has no queue_runner.py or run_*.py process.
# Nothing else is relaxed. Restart the queue afterwards with `docker exec seabednet sh /workspace/2nd_sem/queue_boot.sh`.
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
    procs=$(docker exec "$TRAINING_CONTAINER" sh -c \
      'ps -eo pid,cmd | grep -E "python3? (queue_runner|run_[A-Za-z0-9_]+)\.py" | grep -v grep' || true)
    if [ "${QUEUE_PAUSED:-0}" = 1 ] && [ -z "$procs" ] && [ "$busy" -eq 0 ]; then
      echo "gpu_guard: QUEUE_PAUSED=1 and no queue or training process in $TRAINING_CONTAINER; eta.py says:"
      echo "$running" | sed 's/^/  /'
    else
      echo "gpu_guard: a training row is running in $TRAINING_CONTAINER:"
      echo "$eta" | sed -n '1,4p' | sed 's/^/  /'
      [ -n "$procs" ] && echo "$procs" | sed 's/^/  process: /'
      busy=1
    fi
  fi
fi

if [ "$busy" -ne 0 ]; then
  echo "gpu_guard: not starting. Wait for training to finish, or stop the queue yourself."
  exit 1
fi
echo "gpu_guard: the GPU is free"
