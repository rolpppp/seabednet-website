// Browser client for the inference API, contract v2 (specs/003-inference-service/contracts/api.md; plan §6.4).
// Requests go to /api/v1/* on the app origin; next.config.ts proxies them to API_BASE_URL (FR-005).
import type {
  ApiErrorBody,
  ApiErrorKind,
  ApiVariant,
  Job,
  PredictAccepted,
  PredictDone,
  PredictionResult,
  RunProgress,
} from "./types";

export const API_BASE = "/api/v1";
/** The contract's polling interval. */
export const POLL_MS = 500;

/** A request that failed. `apiMessage` is the API's plain-language text, or null when it sent none (FR-015). */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly apiMessage: string | null;

  constructor(kind: ApiErrorKind, apiMessage: string | null) {
    super(apiMessage ?? kind);
    this.name = "ApiError";
    this.kind = kind;
    this.apiMessage = apiMessage;
  }
}

function kindForStatus(status: number): ApiErrorKind {
  if (status === 429) return "busy";
  if (status === 400 || status === 415) return "invalid";
  if (status === 413) return "too_large";
  if (status === 503) return "not_ready";
  return "failed";
}

/** The contract's `error.message`, if the body has one. */
async function messageOf(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as Partial<ApiErrorBody> | null;
    const message = body?.error?.message;
    return typeof message === "string" && message.trim() !== "" ? message : null;
  } catch {
    return null;
  }
}

/** fetch, with a network failure turned into `unreachable`; an abort passes through unchanged. */
async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { cache: "no-store", ...init });
  } catch {
    if (init.signal?.aborted) throw init.signal.reason;
    throw new ApiError("unreachable", null);
  }
}

/** The parsed body of a 2xx response, or the response's error. */
async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) throw new ApiError(kindForStatus(res.status), await messageOf(res));
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError("failed", null);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** `GET /variants`: what is deployed. Throws ApiError when the API can't be used ("not connected"). */
export async function getVariants(signal?: AbortSignal): Promise<ApiVariant[]> {
  const list = await readJson<unknown>(await request(`${API_BASE}/variants`, { signal }));
  if (!Array.isArray(list)) throw new ApiError("failed", null);
  return list as ApiVariant[];
}

export type RunOptions = {
  file: File;
  variant: string;
  signal?: AbortSignal;
  onProgress?: (progress: RunProgress) => void;
};

/**
 * Sends the photo to `POST /predict` and resolves with the result: at once on `200 done`, or after polling
 * `GET /jobs/{id}` every 500 ms on `202`. Rejects with an ApiError, or with the signal's reason when aborted.
 */
export async function runPrediction({ file, variant, signal, onProgress }: RunOptions): Promise<PredictionResult> {
  const body = new FormData();
  body.append("image", file, file.name);
  body.append("variant", variant);
  body.append("tta", "false");
  const posted = await readJson<PredictAccepted | PredictDone>(
    await request(`${API_BASE}/predict`, { method: "POST", body, signal }),
  );
  signal?.throwIfAborted();
  if (posted.status === "done") return posted.result;

  onProgress?.({ elapsedMs: 0, estimateMs: posted.estimate_ms ?? null });
  const url = `${API_BASE}/jobs/${encodeURIComponent(posted.job_id)}`;
  for (;;) {
    await sleep(POLL_MS, signal);
    const job = await readJson<Job>(await request(url, { signal }));
    signal?.throwIfAborted();
    if (job.status === "done" && job.result) return job.result;
    if (job.status === "failed" || job.status === "done") {
      throw new ApiError("failed", job.error?.message?.trim() ? job.error.message : null);
    }
    onProgress?.({ elapsedMs: job.elapsed_ms, estimateMs: job.estimate_ms ?? null });
  }
}
