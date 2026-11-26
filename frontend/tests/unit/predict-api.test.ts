// 010 T041: the browser client for inference API contract v2 (FR-005, FR-014, FR-015; plan §6.4). A fake fetch
// answers each request; fake timers drive the 500 ms polling.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError, getVariants, POLL_MS, runPrediction } from "@/lib/predict/api";
import type { ApiVariant, Job, PredictionResult, RunProgress } from "@/lib/predict/types";

type Call = { url: string; init: RequestInit | undefined };
type Responder = (call: Call) => Response | Promise<Response>;

const calls: Call[] = [];
let respond: Responder;

beforeEach(() => {
  calls.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    if (init?.signal?.aborted) return Promise.reject(init.signal.reason);
    return Promise.resolve(respond(call));
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const apiError = (status: number, code: string, message: string) => json(status, { error: { code, message } });

const RESULT: PredictionResult = {
  variant: "b0",
  tta: false,
  image: { width: 640, height: 480, original_width: 640, original_height: 480, source: "upload" },
  detections: [],
  masks: [],
  counts: {},
  timing_ms: { preprocess: 1, model: 1, postprocess: 1, total: 3 },
  ground_truth: null,
};

function jobBody(status: Job["status"], extra: Partial<Job> = {}): Job {
  return {
    job_id: "j_1",
    status,
    step: status === "running" ? "Running detection and segmentation" : null,
    elapsed_ms: 0,
    estimate_ms: 9000,
    device: "cuda",
    variant: "b0",
    tta: false,
    result: status === "done" ? RESULT : null,
    error: null,
    ...extra,
  };
}

const photo = () => new File([new Uint8Array([0xff, 0xd8])], "reef.jpg", { type: "image/jpeg" });
const gets = () => calls.filter((c) => (c.init?.method ?? "GET") === "GET");

/** Runs `promise` to its end while advancing fake time; returns its value or its error. */
async function settle<T>(promise: Promise<T>, ms = 60_000): Promise<{ value?: T; error?: unknown }> {
  const out: { value?: T; error?: unknown } = {};
  const done = promise.then(
    (value) => void (out.value = value),
    (error: unknown) => void (out.error = error),
  );
  await vi.advanceTimersByTimeAsync(ms);
  await done;
  return out;
}

describe("getVariants", () => {
  test("returns the list from GET /api/v1/variants", async () => {
    const list: ApiVariant[] = [{ id: "b0", draws_boxes: true, draws_masks: true, status: "trained", loaded: true }];
    respond = () => json(200, list);
    const signal = new AbortController().signal;
    await expect(getVariants(signal)).resolves.toEqual(list);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/v1/variants");
    expect(calls[0]!.init?.signal).toBe(signal);
  });

  test("a failing API is an ApiError", async () => {
    respond = () => json(502, "<html>Bad gateway</html>");
    const error = (await getVariants().catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe("failed");
    expect(error.apiMessage).toBeNull();
  });

  test("no answer is unreachable", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    const error = (await getVariants().catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe("unreachable");
  });

  test("a body that isn't a list is failed", async () => {
    respond = () => json(200, { variants: [] });
    expect(((await getVariants().catch((e: unknown) => e)) as ApiError).kind).toBe("failed");
  });
});

describe("runPrediction", () => {
  test("posts the photo, the model and tta=false as multipart to /api/v1/predict", async () => {
    respond = () => json(200, { job_id: "j_1", status: "done", result: RESULT });
    const file = photo();
    await expect(runPrediction({ file, variant: "cnn_only" })).resolves.toEqual(RESULT);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/v1/predict");
    expect(calls[0]!.init?.method).toBe("POST");
    const body = calls[0]!.init?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect((body.get("image") as File).name).toBe("reef.jpg");
    expect(body.get("variant")).toBe("cnn_only");
    expect(body.get("tta")).toBe("false");
  });

  test("202 → polls GET /api/v1/jobs/{id} every 500 ms → done, reporting progress", async () => {
    expect(POLL_MS).toBe(500);
    const polls = [
      jobBody("queued", { elapsed_ms: 400 }),
      jobBody("running", { elapsed_ms: 900 }),
      jobBody("done", { elapsed_ms: 1400 }),
    ];
    respond = ({ url }) =>
      url === "/api/v1/predict" ? json(202, { job_id: "j_1", status: "queued", estimate_ms: 9000 }) : json(200, polls.shift());
    const progress: RunProgress[] = [];
    const run = runPrediction({ file: photo(), variant: "b0", onProgress: (p) => progress.push(p) });

    await vi.advanceTimersByTimeAsync(POLL_MS - 1);
    expect(gets()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(gets()).toHaveLength(1);
    expect(gets()[0]!.url).toBe("/api/v1/jobs/j_1");
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(gets()).toHaveLength(2);

    const { value } = await settle(run);
    expect(value).toEqual(RESULT);
    expect(gets()).toHaveLength(3);
    expect(progress).toEqual([
      { elapsedMs: 0, estimateMs: 9000 },
      { elapsedMs: 400, estimateMs: 9000 },
      { elapsedMs: 900, estimateMs: 9000 },
    ]);
  });

  test("abort stops polling and rejects with the abort reason", async () => {
    respond = ({ url }) =>
      url === "/api/v1/predict"
        ? json(202, { job_id: "j_1", status: "queued", estimate_ms: 9000 })
        : json(200, jobBody("running"));
    const controller = new AbortController();
    const run = runPrediction({ file: photo(), variant: "b0", signal: controller.signal });
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(gets()).toHaveLength(2);
    expect(calls.every((c) => c.init?.signal === controller.signal)).toBe(true);

    controller.abort();
    const { error } = await settle(run, POLL_MS * 10);
    expect((error as DOMException).name).toBe("AbortError");
    expect(error).not.toBeInstanceOf(ApiError);
    expect(gets()).toHaveLength(2);
  });

  test("an abort before the POST answers rejects without polling", async () => {
    const controller = new AbortController();
    controller.abort();
    respond = () => json(202, { job_id: "j_1", status: "queued", estimate_ms: 9000 });
    const { error } = await settle(runPrediction({ file: photo(), variant: "b0", signal: controller.signal }));
    expect((error as DOMException).name).toBe("AbortError");
    expect(gets()).toHaveLength(0);
  });

  test("429 → busy with the API's message", async () => {
    const message = "The model is busy with other photos. Please try again in a few seconds.";
    respond = () => json(429, { error: { code: "busy", message } }, { "retry-after": "5" });
    const { error } = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "busy", apiMessage: message });
  });

  test.each([
    [413, "too_large", "too_large"],
    [415, "invalid_image", "invalid"],
    [400, "invalid_image", "invalid"],
    [503, "not_ready", "not_ready"],
    [409, "variant_pending", "failed"],
    [500, "internal", "failed"],
  ] as const)("%i %s → %s with the API's message", async (status, code, kind) => {
    respond = () => apiError(status, code, `Plain words for ${code}.`);
    const { error } = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind, apiMessage: `Plain words for ${code}.` });
  });

  test("an error without the contract's body has no API message", async () => {
    respond = () => new Response("Request Entity Too Large", { status: 413 });
    const { error } = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(error).toMatchObject({ kind: "too_large", apiMessage: null });
  });

  test("a network error is unreachable, on the POST or while polling", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const first = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(first.error).toMatchObject({ kind: "unreachable", apiMessage: null });

    let n = 0;
    vi.stubGlobal("fetch", () =>
      n++ === 0
        ? Promise.resolve(json(202, { job_id: "j_1", status: "queued", estimate_ms: 9000 }))
        : Promise.reject(new TypeError("Failed to fetch")),
    );
    const second = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(second.error).toMatchObject({ kind: "unreachable" });
  });

  test("a failed job → failed with the job's message", async () => {
    respond = ({ url }) =>
      url === "/api/v1/predict"
        ? json(202, { job_id: "j_1", status: "queued", estimate_ms: 9000 })
        : json(200, jobBody("failed", { error: { code: "inference_failed", message: "It couldn’t finish." } }));
    const { error } = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "failed", apiMessage: "It couldn’t finish." });
  });

  test("a job that disappears while polling (404) is failed", async () => {
    respond = ({ url }) =>
      url === "/api/v1/predict"
        ? json(202, { job_id: "j_1", status: "queued", estimate_ms: 9000 })
        : apiError(404, "not_found", "Not found.");
    const { error } = await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(error).toMatchObject({ kind: "failed" });
  });

  test("the job id is escaped into the polling URL", async () => {
    respond = ({ url }) =>
      url === "/api/v1/predict"
        ? json(202, { job_id: "j/../x", status: "queued", estimate_ms: 9000 })
        : json(200, jobBody("done"));
    await settle(runPrediction({ file: photo(), variant: "b0" }));
    expect(gets()[0]!.url).toBe("/api/v1/jobs/j%2F..%2Fx");
  });
});
