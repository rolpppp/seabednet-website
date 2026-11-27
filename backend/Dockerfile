# SeaBed Lens inference API (feature 003; plan §6.9). Built and run by scripts/serve.sh on the lab PC.
#
# FROM the thesis training image, so torch, NumPy, OpenCV and pycocotools are the ones the evaluation used
# (constitution Art. IV.3). Only the web packages are added, with --no-deps so pip can't touch the model's libraries.
# backend/ is mounted read-only at /app at run time, and the thesis repo read-only at /workspace/2nd_sem.
FROM seabednet:v2

COPY requirements-container.txt /tmp/requirements-container.txt
RUN pip install --no-cache-dir --no-deps --require-hashes -r /tmp/requirements-container.txt \
 && rm /tmp/requirements-container.txt

# A silent upgrade of the model's libraries fails the build instead of changing the numbers.
RUN python3 -c "import torch, numpy, cv2, pycocotools, fastapi, starlette, uvicorn, python_multipart, yaml; \
import importlib.metadata as m; \
want = {'torch': '2.5.1+cu124', 'numpy': '2.1.2', 'opencv-python-headless': '5.0.0.93', 'pycocotools': '2.0.11', \
        'fastapi': '0.162.0', 'starlette': '1.10.0', 'uvicorn': '0.54.0', 'python-multipart': '0.0.33'}; \
got = {k: m.version(k) for k in want}; \
assert got == want, got; print('versions ok', got)"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ENGINE=seabednet \
    SEABEDNET_REPO=/workspace/2nd_sem

WORKDIR /app
EXPOSE 8000
# 127.0.0.1 only (FR-013): with --network host nothing listens on another interface. One worker: one GPU queue.
ENTRYPOINT []
CMD ["uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--workers", "1", "--no-access-log"]
