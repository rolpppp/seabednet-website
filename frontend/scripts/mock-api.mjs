// Development mock of the inference API, contract v2 (specs/003-inference-service/contracts/api.md; 010 FR-017,
// plan §6.4). For `pnpm mock:api` and Playwright only. It must never ship: nothing in app/, components/ or lib/ may
// import it, and check-no-fixture.mjs fails the gate if it or its canned results reach a build.
//
// Serves invented results from tests/fixtures/mock-results/<variant>.json (blob and star shapes, not model output).
// It keeps nothing: the upload is read for its type, size and header dimensions and dropped; a job holds only its
// variant and timing, and is deleted once its final status has been sent.
//
// Special file names: busy.jpg → 429 · fail.jpg → failed job · slow.jpg → 11 s job (9 s estimate) ·
// unsure.jpg → every find under 50 %.
//
// Environment: MOCK_API_PORT (default 8001), MOCK_DELAY_MS (default 1600; e2e uses 300).
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

const BASE = "/api/v1";
const RESULTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../tests/fixtures/mock-results");
const MAX_BYTES = 10 * 1024 * 1024;
const FRAME = { width: 640, height: 480 };
const SLOW = { durationMs: 11_000, estimateMs: 9000 };
// Drop jobs nobody polled to the end, so the mock holds nothing for long.
const ABANDONED_MS = 5 * 60_000;

// What backend/variants.yaml registers (contract v2 `GET /variants`). All trained and loaded, so every model can be
// chosen; tests that need a pending one change the response in the browser.
const VARIANTS = [
  { id: "b0", draws_boxes: true, draws_masks: true },
  { id: "rgb_only", draws_boxes: true, draws_masks: true },
  { id: "cnn_only", draws_boxes: true, draws_masks: true },
  { id: "vit_only", draws_boxes: true, draws_masks: true },
  { id: "det_only", draws_boxes: true, draws_masks: false },
  { id: "seg_only", draws_boxes: false, draws_masks: true },
].map((v) => ({ ...v, status: "trained", loaded: true }));

const MESSAGES = {
  busy: "The model is busy with other photos. Please try again in a few seconds.",
  invalid: "That file isn’t a JPG or PNG photo. Please choose another one.",
  noPhoto: "No photo was sent. Please choose a JPG or PNG photo.",
  tooLarge: "That photo is larger than 10 MB. Please choose a smaller one.",
  failed: "The model couldn’t finish this photo. Please try again.",
  pending: "That model isn’t available yet.",
  notFound: "Not found.",
};

/** `{ port, delayMs }` from MOCK_API_PORT and MOCK_DELAY_MS. */
export function optionsFromEnv(env) {
  const int = (raw, fallback) => {
    const n = Number(raw);
    return raw !== undefined && raw.trim() !== "" && Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  return { port: int(env.MOCK_API_PORT, 8001), delayMs: int(env.MOCK_DELAY_MS, 1600) };
}

const canned = new Map();
/** The canned result `name`, without its MOCK-API marker. */
function cannedResult(name) {
  if (!canned.has(name)) {
    const { _marker, _note, ...result } = JSON.parse(readFileSync(path.join(RESULTS_DIR, `${name}.json`), "utf8"));
    void _marker;
    void _note;
    canned.set(name, result);
  }
  return structuredClone(canned.get(name));
}

/** Width and height from a PNG or JPEG header, or null. */
function imageSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(12) === 0x49484452) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) return { width: view.getUint16(i + 7), height: view.getUint16(i + 5) };
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) i += 2;
    else i += 2 + view.getUint16(i + 2);
  }
  return null;
}

function isJpegOrPng(file) {
  const name = file.name.toLowerCase();
  const jpeg = file.type === "image/jpeg" && /\.(jpe?g)$/.test(name);
  const png = file.type === "image/png" && name.endsWith(".png");
  return jpeg || png;
}

/** A full PredictionResult for `variant`, from the canned file `name`. */
function buildResult(name, variant, tta, size) {
  const flags = VARIANTS.find((v) => v.id === variant);
  const result = cannedResult(name);
  result.variant = variant;
  result.tta = tta;
  result.image = {
    ...FRAME,
    original_width: size?.width ?? FRAME.width,
    original_height: size?.height ?? FRAME.height,
    source: "upload",
  };
  if (!flags.draws_masks) result.masks = [];
  if (!flags.draws_boxes) result.detections = [];
  const counts = {};
  for (const d of result.detections) (counts[d.class_name] ??= { boxes: 0, masks: 0 }).boxes++;
  for (const m of result.masks) (counts[m.class_name] ??= { boxes: 0, masks: 0 }).masks++;
  result.counts = counts;
  return result;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

const fail = (res, status, code, message, headers) => send(res, status, { error: { code, message } }, headers);

/** The request as a web Request, so the built-in `formData()` parses the multipart body. */
function toWebRequest(req) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) headers.append(name, v);
  }
  return new Request(`http://mock${req.url}`, { method: req.method, headers, body: Readable.toWeb(req), duplex: "half" });
}

/** An http.Server (not yet listening) that answers contract v2 under /api/v1. `now` is injectable for tests. */
export function createMockApi({ delayMs = 1600, now = Date.now } = {}) {
  /** job id → { createdAt, durationMs, estimateMs, variant, tta, outcome, resultName, size } */
  const jobs = new Map();

  function jobView(id, job) {
    const elapsed = now() - job.createdAt;
    const finished = elapsed >= job.durationMs;
    const status = finished ? job.outcome : elapsed < job.durationMs * 0.1 ? "queued" : "running";
    const step =
      status !== "running" ? null : elapsed < job.durationMs * 0.4 ? "Loading model" : "Running detection and segmentation";
    return {
      job_id: id,
      status,
      step,
      elapsed_ms: Math.min(elapsed, job.durationMs),
      estimate_ms: job.estimateMs,
      device: "cpu",
      variant: job.variant,
      tta: job.tta,
      result: status === "done" ? buildResult(job.resultName, job.variant, job.tta, job.size) : null,
      error: status === "failed" ? { code: "inference_failed", message: MESSAGES.failed } : null,
    };
  }

  async function predict(req, res) {
    let form;
    try {
      form = await toWebRequest(req).formData();
    } catch {
      return fail(res, 400, "invalid_image", MESSAGES.noPhoto);
    }
    const file = form.get("image");
    if (!(file instanceof File)) return fail(res, 400, "invalid_image", MESSAGES.noPhoto);
    if (!isJpegOrPng(file)) return fail(res, 400, "invalid_image", MESSAGES.invalid);
    if (file.size > MAX_BYTES) return fail(res, 413, "too_large", MESSAGES.tooLarge);

    const variant = String(form.get("variant") || "b0");
    if (!VARIANTS.some((v) => v.id === variant)) return fail(res, 409, "variant_pending", MESSAGES.pending);
    const name = file.name.toLowerCase();
    if (name === "busy.jpg") return fail(res, 429, "busy", MESSAGES.busy, { "retry-after": "5" });

    // Only the header is read, for original_width/height; the photo itself is not kept.
    const size = imageSize(new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer()));
    const slow = name === "slow.jpg";
    const id = `j_${randomUUID().slice(0, 12)}`;
    jobs.set(id, {
      createdAt: now(),
      durationMs: slow ? SLOW.durationMs : delayMs,
      estimateMs: slow ? SLOW.estimateMs : delayMs,
      variant,
      tta: form.get("tta") === "true",
      outcome: name === "fail.jpg" ? "failed" : "done",
      resultName: name === "unsure.jpg" ? "unsure" : variant,
      size,
    });
    send(res, 202, { job_id: id, status: "queued", estimate_ms: jobs.get(id).estimateMs });
  }

  return createServer((req, res) => {
    for (const [id, job] of jobs) if (now() - job.createdAt > job.durationMs + ABANDONED_MS) jobs.delete(id);
    const { pathname } = new URL(req.url ?? "/", "http://mock");
    const route = pathname.startsWith(`${BASE}/`) ? pathname.slice(BASE.length) : null;

    if (req.method === "GET" && route === "/health") {
      const queueDepth = [...jobs.values()].filter((j) => now() - j.createdAt < j.durationMs).length;
      return send(res, 200, {
        status: "ok",
        device: "cpu",
        loaded_variants: VARIANTS.filter((v) => v.loaded).map((v) => v.id),
        queue_depth: queueDepth,
      });
    }
    if (req.method === "GET" && route === "/variants") return send(res, 200, VARIANTS);
    if (req.method === "POST" && route === "/predict") {
      return predict(req, res).catch(() => fail(res, 500, "internal", MESSAGES.failed));
    }
    const jobMatch = req.method === "GET" && route?.match(/^\/jobs\/([^/]+)$/);
    if (jobMatch && jobs.has(jobMatch[1])) {
      const view = jobView(jobMatch[1], jobs.get(jobMatch[1]));
      // Contract v2: once done or failed has been sent, the job and its result are deleted.
      if (view.status === "done" || view.status === "failed") jobs.delete(jobMatch[1]);
      return send(res, 200, view);
    }
    req.resume();
    fail(res, 404, "not_found", MESSAGES.notFound);
  });
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const { port, delayMs } = optionsFromEnv(process.env);
  createMockApi({ delayMs }).listen(port, () => {
    console.log(`mock-api: contract v2 on http://localhost:${port}${BASE} (jobs take ${delayMs} ms). Development only.`);
  });
}
