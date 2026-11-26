// @vitest-environment node
// 010 T035–T037: the development mock of inference API contract v2 (FR-015, FR-017; plan §6.4) and its canned
// results. Runs the real server on an ephemeral port; the job clock is injected, so nothing here waits.
import { readdirSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import type { ApiErrorBody, ApiVariant, Job, PredictAccepted, PredictionResult } from "@/lib/predict/types";
// @ts-expect-error plain .mjs script without type declarations
import { createMockApi as createMockApiJs, optionsFromEnv as optionsFromEnvJs } from "../../scripts/mock-api.mjs";

type Server = import("node:http").Server;
const createMockApi = createMockApiJs as (opts?: { delayMs?: number; now?: () => number }) => Server;
const optionsFromEnv = optionsFromEnvJs as (env: Record<string, string | undefined>) => {
  port: number;
  delayMs: number;
};

const RESULTS_DIR = path.resolve(import.meta.dirname, "../fixtures/mock-results");
const MARKER = ["MOCK", "API", "DO", "NOT", "SHIP"].join("-");
const VARIANTS = ["b0", "rgb_only", "cnn_only", "vit_only", "det_only", "seg_only"];
const FIXTURE_CLASSES = ["sea cucumber", "brittle star", "sea anemone", "crab"];
const MB = 1024 * 1024;

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((resolve) => s.close(resolve))));
});

/** A running mock with a hand-moved clock. */
async function start(delayMs = 300) {
  const clock = { t: 1_000_000 };
  const server = createMockApi({ delayMs, now: () => clock.t });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  return { base, clock };
}

/** A PNG whose header says `width` × `height` (the mock reads the size from the header only). */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

/** A JPEG holding only SOI and a SOF0 segment saying `width` × `height`. */
function jpeg(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0, 0, 0, 0, 0x03, ...new Array(12).fill(0)]);
  new DataView(bytes.buffer).setUint16(7, height);
  new DataView(bytes.buffer).setUint16(9, width);
  return bytes;
}

function form(file: File | null, variant?: string): FormData {
  const body = new FormData();
  if (file) body.set("image", file);
  if (variant) body.set("variant", variant);
  body.set("tta", "false");
  return body;
}

const photo = (name = "photo.jpg", bytes: Uint8Array = jpeg(640, 480), type = "image/jpeg") =>
  new File([bytes as BlobPart], name, { type });

async function post(base: string, body: FormData) {
  const res = await fetch(`${base}/predict`, { method: "POST", body });
  return { res, json: (await res.json()) as unknown };
}

async function job(base: string, id: string) {
  const res = await fetch(`${base}/jobs/${id}`);
  return { res, json: (await res.json()) as Job };
}

/** Posts a photo, moves the clock past the job's end and returns the finished job. */
async function runToEnd(base: string, clock: { t: number }, file: File, variant?: string, ms = 300) {
  const { res, json } = await post(base, form(file, variant));
  expect(res.status).toBe(202);
  clock.t += ms;
  return job(base, (json as PredictAccepted).job_id);
}

describe("mock API (contract v2)", () => {
  test("GET /health", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ status: "ok", queue_depth: 0 });
    expect(["cuda", "cpu"]).toContain(body.device);
    expect(body.loaded_variants).toEqual(expect.arrayContaining(["b0"]));
  });

  test("GET /variants lists the six predict variants with the contract's fields", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/variants`);
    expect(res.status).toBe(200);
    const list = (await res.json()) as ApiVariant[];
    expect(list.map((v) => v.id).sort()).toEqual([...VARIANTS].sort());
    for (const v of list) {
      expect(Object.keys(v).sort()).toEqual(["draws_boxes", "draws_masks", "id", "loaded", "status"]);
      expect(v.status).toBe("trained");
    }
    const byId = Object.fromEntries(list.map((v) => [v.id, v]));
    expect(byId.det_only).toMatchObject({ draws_boxes: true, draws_masks: false });
    expect(byId.seg_only).toMatchObject({ draws_boxes: false, draws_masks: true });
    expect(byId.b0).toMatchObject({ draws_boxes: true, draws_masks: true, loaded: true });
  });

  test("POST /predict → 202 → polls → done, then the job is gone", async () => {
    const { base, clock } = await start(300);
    const { res, json } = await post(base, form(photo(), "b0"));
    expect(res.status).toBe(202);
    const accepted = json as PredictAccepted;
    expect(accepted).toMatchObject({ status: "queued", estimate_ms: 300 });
    expect(accepted.job_id).toMatch(/^j_/);

    clock.t += 150;
    const running = await job(base, accepted.job_id);
    expect(running.res.status).toBe(200);
    expect(running.json).toMatchObject({
      job_id: accepted.job_id,
      status: "running",
      elapsed_ms: 150,
      estimate_ms: 300,
      variant: "b0",
      tta: false,
      result: null,
      error: null,
    });
    expect(["Loading model", "Running detection and segmentation"]).toContain(running.json.step);
    expect(["cuda", "cpu"]).toContain(running.json.device);

    clock.t += 150;
    const done = await job(base, accepted.job_id);
    expect(done.json).toMatchObject({ status: "done", step: null, error: null, variant: "b0" });
    const result = done.json.result!;
    expect(result.variant).toBe("b0");
    expect(result.tta).toBe(false);
    expect(result.masks.length).toBeGreaterThan(0);
    expect(result.detections.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toContain(MARKER);
    expect(Object.keys(result).sort()).toEqual(
      ["counts", "detections", "ground_truth", "image", "masks", "timing_ms", "tta", "variant"].sort(),
    );

    // Contract v2: once done or failed has been sent, the job and its result are deleted.
    const after = await fetch(`${base}/jobs/${accepted.job_id}`);
    expect(after.status).toBe(404);
    expect(((await after.json()) as ApiErrorBody).error.code).toBe("not_found");
  });

  test("the job's length follows MOCK_DELAY_MS", async () => {
    expect(optionsFromEnv({})).toEqual({ port: 8001, delayMs: 1600 });
    expect(optionsFromEnv({ MOCK_DELAY_MS: "300", MOCK_API_PORT: "8123" })).toEqual({ port: 8123, delayMs: 300 });

    const { base, clock } = await start(optionsFromEnv({ MOCK_DELAY_MS: "1000" }).delayMs);
    const { json } = await post(base, form(photo()));
    const id = (json as PredictAccepted).job_id;
    expect((json as PredictAccepted).estimate_ms).toBe(1000);
    clock.t += 999;
    expect((await job(base, id)).json.status).toBe("running");
    clock.t += 1;
    expect((await job(base, id)).json.status).toBe("done");
  });

  test("an unknown job is 404 not_found", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/jobs/j_nope`);
    expect(res.status).toBe(404);
    expect(((await res.json()) as ApiErrorBody).error.code).toBe("not_found");
  });

  test("the variant defaults to b0", async () => {
    const { base, clock } = await start();
    const done = await runToEnd(base, clock, photo());
    expect(done.json.variant).toBe("b0");
    expect(done.json.result!.variant).toBe("b0");
  });

  test("each variant gets its own canned result; det_only has no masks, seg_only no boxes", async () => {
    const { base, clock } = await start();
    const results: Record<string, PredictionResult> = {};
    for (const id of VARIANTS) results[id] = (await runToEnd(base, clock, photo(), id)).json.result!;
    expect(results.det_only!.masks).toEqual([]);
    expect(results.det_only!.detections.length).toBeGreaterThan(0);
    expect(results.seg_only!.detections).toEqual([]);
    expect(results.seg_only!.masks.length).toBeGreaterThan(0);
    for (const id of VARIANTS) expect(results[id]!.variant).toBe(id);
    for (const id of VARIANTS.slice(1)) expect(results[id]).not.toEqual({ ...results.b0, variant: id });
  });

  test("reports the photo's own size as original_width/height (PNG and JPEG headers)", async () => {
    const { base, clock } = await start();
    const wide = await runToEnd(base, clock, photo("wide.png", png(1920, 1080), "image/png"));
    expect(wide.json.result!.image).toEqual({
      width: 640,
      height: 480,
      original_width: 1920,
      original_height: 1080,
      source: "upload",
    });
    const tall = await runToEnd(base, clock, photo("tall.jpg", jpeg(600, 800)));
    expect(tall.json.result!.image).toMatchObject({ original_width: 600, original_height: 800 });
  });

  test("busy.jpg → 429 busy with Retry-After and a plain message", async () => {
    const { base } = await start();
    const { res, json } = await post(base, form(photo("busy.jpg")));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toMatch(/^\d+$/);
    expect((json as ApiErrorBody).error).toEqual({
      code: "busy",
      message: "The model is busy with other photos. Please try again in a few seconds.",
    });
  });

  test("fail.jpg → the job ends failed with a plain message, then is gone", async () => {
    const { base, clock } = await start();
    const failed = await runToEnd(base, clock, photo("fail.jpg"));
    expect(failed.json).toMatchObject({ status: "failed", result: null });
    expect(failed.json.error!.code).toBeTruthy();
    expect(failed.json.error!.message).toMatch(/\.$/);
    expect((await fetch(`${base}/jobs/${failed.json.job_id}`)).status).toBe(404);
  });

  test("slow.jpg → an 11 s job with a 9 s estimate, whatever MOCK_DELAY_MS says", async () => {
    const { base, clock } = await start(300);
    const { json } = await post(base, form(photo("slow.jpg")));
    const id = (json as PredictAccepted).job_id;
    expect((json as PredictAccepted).estimate_ms).toBe(9000);
    clock.t += 10_999;
    expect((await job(base, id)).json).toMatchObject({ status: "running", elapsed_ms: 10_999, estimate_ms: 9000 });
    clock.t += 1;
    expect((await job(base, id)).json.status).toBe("done");
  });

  test("unsure.jpg → a result with every find under 50 %, keeping the variant's empty layer", async () => {
    const { base, clock } = await start();
    const b0 = (await runToEnd(base, clock, photo("unsure.jpg"))).json.result!;
    const finds = [...b0.masks, ...b0.detections];
    expect(b0.masks.length).toBeGreaterThan(0);
    expect(b0.detections.length).toBeGreaterThan(0);
    for (const f of finds) expect(f.score).toBeLessThan(0.5);

    const det = (await runToEnd(base, clock, photo("unsure.jpg"), "det_only")).json.result!;
    expect(det.masks).toEqual([]);
    expect(Object.values(det.counts).every((c) => c.masks === 0)).toBe(true);
    const seg = (await runToEnd(base, clock, photo("unsure.jpg"), "seg_only")).json.result!;
    expect(seg.detections).toEqual([]);
    expect(Object.values(seg.counts).every((c) => c.boxes === 0)).toBe(true);
  });

  test("a file that isn't a JPEG or PNG → 400 invalid_image with a plain message", async () => {
    const { base } = await start();
    for (const file of [
      photo("notes.txt", new Uint8Array([1, 2, 3]), "text/plain"),
      photo("photo.gif", new Uint8Array([1, 2, 3]), "image/gif"),
      photo("photo.png", new Uint8Array([1, 2, 3]), "text/plain"),
    ]) {
      const { res, json } = await post(base, form(file));
      expect(res.status).toBe(400);
      expect((json as ApiErrorBody).error).toEqual({
        code: "invalid_image",
        message: "That file isn’t a JPG or PNG photo. Please choose another one.",
      });
    }
  });

  test("no photo → 400 invalid_image", async () => {
    const { base } = await start();
    const { res, json } = await post(base, form(null));
    expect(res.status).toBe(400);
    expect((json as ApiErrorBody).error.code).toBe("invalid_image");
  });

  test("a photo over 10 MB → 413 too_large with a plain message; exactly 10 MB is fine", async () => {
    const { base } = await start();
    const over = new Uint8Array(10 * MB + 1);
    over.set(jpeg(640, 480));
    const { res, json } = await post(base, form(photo("big.jpg", over)));
    expect(res.status).toBe(413);
    expect((json as ApiErrorBody).error).toEqual({
      code: "too_large",
      message: "That photo is larger than 10 MB. Please choose a smaller one.",
    });

    const exact = new Uint8Array(10 * MB);
    exact.set(jpeg(640, 480));
    expect((await post(base, form(photo("ten.jpg", exact)))).res.status).toBe(202);
  });

  test("an unknown variant → 409 variant_pending", async () => {
    const { base } = await start();
    const { res, json } = await post(base, form(photo(), "b7"));
    expect(res.status).toBe(409);
    expect((json as ApiErrorBody).error.code).toBe("variant_pending");
  });

  test("an unknown path → 404 with the error shape", async () => {
    const { base } = await start();
    const res = await fetch(`${base}/compare-later`);
    expect(res.status).toBe(404);
    expect(((await res.json()) as ApiErrorBody).error.code).toBe("not_found");
  });
});

describe("canned results (tests/fixtures/mock-results)", () => {
  const files = readdirSync(RESULTS_DIR).filter((f) => f.endsWith(".json"));
  const read = (f: string) => JSON.parse(readFileSync(path.join(RESULTS_DIR, f), "utf8")) as PredictionResult & {
    _marker?: string;
  };

  test("one per variant plus the all-unsure result, each marked MOCK-API-DO-NOT-SHIP", () => {
    expect(files.sort()).toEqual([...VARIANTS, "unsure"].map((v) => `${v}.json`).sort());
    for (const f of files) expect(read(f)._marker).toBe(MARKER);
  });

  test("use the fixture's class names, in the 640 × 480 frame, with counts that match the lists", () => {
    for (const f of files) {
      const r = read(f);
      const counts: Record<string, { boxes: number; masks: number }> = {};
      for (const d of r.detections) {
        expect(FIXTURE_CLASSES).toContain(d.class_name);
        const [x, y, w, h] = d.box;
        expect(x >= 0 && y >= 0 && x + w <= 640 && y + h <= 480).toBe(true);
        (counts[d.class_name] ??= { boxes: 0, masks: 0 }).boxes++;
      }
      for (const m of r.masks) {
        expect(FIXTURE_CLASSES).toContain(m.class_name);
        expect(m.rle.size).toEqual([480, 640]);
        expect(m.area).toBeGreaterThan(0);
        for (const [x, y] of m.polygon) expect(x >= 0 && x <= 640 && y >= 0 && y <= 480).toBe(true);
        (counts[m.class_name] ??= { boxes: 0, masks: 0 }).masks++;
      }
      expect(r.counts, f).toEqual(counts);
    }
  });

  test("have scores on both sides of 50 % (b0), and the unsure result has none at or above it", () => {
    const b0 = read("b0.json");
    const scores = [...b0.masks, ...b0.detections].map((f) => f.score);
    expect(scores.some((s) => s >= 0.5)).toBe(true);
    expect(scores.some((s) => s < 0.5)).toBe(true);
    const unsure = read("unsure.json");
    expect([...unsure.masks, ...unsure.detections].every((f) => f.score < 0.5)).toBe(true);
  });
});
