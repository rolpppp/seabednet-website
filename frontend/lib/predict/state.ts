// The predict page's state: one reducer and its selectors (plan §6.5). Single mode; Compare's rules come in T062.
// The reducer never talks to the network: a run is started by setting `run`, and the island's effect sends it.
import { copy } from "./copy";
import type { ApiVariant, PredictModel, PredictionResult, RunProgress } from "./types";

/** The photo the visitor chose. The file stays in memory so another model can re-run it (FR-005). */
export type FileInfo = { file: File; name: string; size: number; url: string };
export type Status = "empty" | "ready" | "running" | "done" | "error";
export type Layer = "masks" | "boxes";

export type ViewState = {
  /** The menu's models, from site_data.json. */
  models: PredictModel[];
  connection: "checking" | "connected" | "offline";
  /** Ids `GET /variants` reports as trained; null until it answers. */
  deployed: string[] | null;
  model: string;
  file: FileInfo | null;
  status: Status;
  /** The run in flight. Ids rise with every run, so an answer for an older run is ignored. */
  run: { id: number; model: string } | null;
  runs: number;
  result: { model: string; data: PredictionResult } | null;
  progress: RunProgress | null;
  problem: string | null;
  /** What the visitor asked for; `visibleLayers` applies what the model can draw. */
  layers: Record<Layer, boolean>;
  showUnsure: boolean;
  hover: string | null;
  pin: string | null;
  menuOpen: boolean;
  drag: boolean;
};

export type Action =
  | { type: "variantsLoaded"; variants: ApiVariant[] }
  | { type: "connectionFailed" }
  | { type: "fileRejected"; problem: string }
  | { type: "fileAccepted"; file: FileInfo }
  | { type: "dragChanged"; drag: boolean }
  | { type: "predictPressed" }
  | { type: "runProgress"; runId: number; progress: RunProgress }
  | { type: "runSucceeded"; runId: number; result: PredictionResult }
  | { type: "runFailed"; runId: number; problem: string }
  | { type: "modelChosen"; model: string }
  | { type: "menuToggled" }
  | { type: "menuClosed" }
  | { type: "layerToggled"; layer: Layer }
  /** `unsureIds`: the unsure finds, so hiding them drops a hover or pin on one. */
  | { type: "unsureToggled"; unsureIds?: string[] }
  | { type: "hovered"; id: string | null }
  | { type: "pinned"; id: string };

/** The model the page opens with (plan §6.3). */
export const DEFAULT_MODEL = "b0";

export function initialState(models: PredictModel[]): ViewState {
  return {
    models,
    connection: "checking",
    deployed: null,
    model: models.some((m) => m.id === DEFAULT_MODEL) ? DEFAULT_MODEL : (models[0]?.id ?? DEFAULT_MODEL),
    file: null,
    status: "empty",
    run: null,
    runs: 0,
    result: null,
    progress: null,
    problem: null,
    layers: { masks: true, boxes: true },
    showUnsure: false,
    hover: null,
    pin: null,
    menuOpen: false,
    drag: false,
  };
}

export const modelById = (s: ViewState, id: string) => s.models.find((m) => m.id === id);

/** Trained in site_data.json and, once the API has answered, trained there too (C-Art. I.6). */
export function isSelectable(s: ViewState, id: string): boolean {
  const m = modelById(s, id);
  return !!m?.trained && (s.deployed === null || s.deployed.includes(id));
}

export function canPredict(s: ViewState): boolean {
  return !!s.file && s.connection === "connected" && s.status !== "running" && isSelectable(s, s.model);
}

function startRun(s: ViewState, model: string): ViewState {
  const id = s.runs + 1;
  return {
    ...s,
    model,
    status: "running",
    run: { id, model },
    runs: id,
    result: null,
    progress: null,
    problem: null,
    showUnsure: false,
    hover: null,
    pin: null,
    menuOpen: false,
  };
}

/** The layers shown: what the visitor asked for, limited to what the result's model draws, never none. */
export function visibleLayers(s: ViewState): Record<Layer, boolean> {
  const m = modelById(s, s.result?.model ?? s.model);
  const can = { masks: m?.drawsMasks ?? true, boxes: m?.drawsBoxes ?? true };
  const shown = { masks: can.masks && s.layers.masks, boxes: can.boxes && s.layers.boxes };
  return shown.masks || shown.boxes ? shown : can;
}

export function reducer(s: ViewState, a: Action): ViewState {
  const current = (runId: number) => s.run?.id === runId;
  switch (a.type) {
    case "variantsLoaded": {
      const next: ViewState = {
        ...s,
        connection: "connected",
        deployed: a.variants.filter((v) => v.status === "trained").map((v) => v.id),
      };
      if (isSelectable(next, next.model)) return next;
      const first = next.models.find((m) => isSelectable(next, m.id));
      return first ? { ...next, model: first.id } : next;
    }
    case "connectionFailed":
      return { ...s, connection: "offline" };
    case "fileRejected":
      return { ...s, problem: a.problem };
    case "fileAccepted":
      return {
        ...s,
        file: a.file,
        status: "ready",
        run: null,
        result: null,
        progress: null,
        problem: null,
        showUnsure: false,
        hover: null,
        pin: null,
        drag: false,
      };
    case "dragChanged":
      return s.drag === a.drag ? s : { ...s, drag: a.drag };
    case "predictPressed":
      return canPredict(s) ? startRun(s, s.model) : s;
    case "runProgress":
      return current(a.runId) ? { ...s, progress: a.progress } : s;
    case "runSucceeded":
      if (!current(a.runId)) return s;
      return { ...s, status: "done", result: { model: s.run!.model, data: a.result }, run: null, progress: null };
    case "runFailed":
      if (!current(a.runId)) return s;
      return { ...s, status: "error", problem: a.problem, run: null, progress: null };
    case "modelChosen": {
      if (!isSelectable(s, a.model)) return s;
      const rerun = !!s.file && (s.status === "done" || s.status === "running") && s.connection === "connected";
      return rerun ? startRun(s, a.model) : { ...s, model: a.model, menuOpen: false };
    }
    case "menuToggled":
      return { ...s, menuOpen: !s.menuOpen };
    case "menuClosed":
      return s.menuOpen ? { ...s, menuOpen: false } : s;
    case "layerToggled": {
      const shown = visibleLayers(s);
      const other: Layer = a.layer === "masks" ? "boxes" : "masks";
      const m = modelById(s, s.result?.model ?? s.model);
      const can = a.layer === "masks" ? (m?.drawsMasks ?? true) : (m?.drawsBoxes ?? true);
      // A layer the model can't draw, or the last one shown, stays as it is.
      if (!can || (shown[a.layer] && !shown[other])) return s;
      return { ...s, layers: { [a.layer]: !shown[a.layer], [other]: shown[other] } as Record<Layer, boolean> };
    }
    case "unsureToggled": {
      const hiding = s.showUnsure;
      const drop = (id: string | null) => (hiding && id && a.unsureIds?.includes(id) ? null : id);
      return { ...s, showUnsure: !hiding, hover: drop(s.hover), pin: drop(s.pin) };
    }
    case "hovered":
      return s.hover === a.id ? s : { ...s, hover: a.id };
    case "pinned":
      return { ...s, pin: s.pin === a.id ? null : a.id };
  }
}

/** FR-003: 1 with no photo, 3 with a result, otherwise 2. */
export function step(s: ViewState): 1 | 2 | 3 {
  if (!s.file) return 1;
  return s.status === "done" ? 3 : 2;
}

export const predictLabel = (s: ViewState) => (s.status === "running" ? copy.predicting : copy.predict);

/** The line under Predict (FR-016, FR-017). */
export function hint(s: ViewState): string {
  if (s.connection === "offline") return copy.notConnected;
  return s.file ? copy.hintPrivacy : copy.hintNoPhoto;
}

/** The find highlighted on the photo and in the list: the hovered one, else the pinned one. */
export const activeFind = (s: ViewState) => s.hover ?? s.pin;
