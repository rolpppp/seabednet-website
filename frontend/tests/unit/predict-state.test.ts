// 010 T049: the predict page's reducer and selectors, single mode (plan §6.5; FR-003, FR-005, FR-008, edge cases).
// Compare's rules come in T062.
import { describe, expect, test } from "vitest";
import { copy } from "@/lib/predict/copy";
import {
  canPredict,
  hint,
  initialState,
  isSelectable,
  predictLabel,
  reducer,
  step,
  visibleLayers,
  type Action,
  type FileInfo,
  type ViewState,
} from "@/lib/predict/state";
import type { ApiVariant, PredictModel, PredictionResult } from "@/lib/predict/types";

function model(id: string, drawsBoxes = true, drawsMasks = true, trained = true): PredictModel {
  return {
    id,
    name: id,
    group: null,
    menuOrder: 1,
    description: "",
    drawsBoxes,
    drawsMasks,
    trained,
    boxAp: null,
    maskAp: null,
    miou: null,
  };
}

const MODELS = [model("b0"), model("cnn_only"), model("det_only", true, false), model("seg_only", false, true), model("later", true, true, false)];
const VARIANTS: ApiVariant[] = MODELS.filter((m) => m.trained).map((m) => ({
  id: m.id,
  draws_boxes: m.drawsBoxes,
  draws_masks: m.drawsMasks,
  status: "trained",
  loaded: true,
}));

const photo = (name = "a.jpg"): FileInfo => ({ file: new File(["x"], name, { type: "image/jpeg" }), name, size: 1, url: `blob:${name}` });
const RESULT = { variant: "b0", masks: [], detections: [] } as unknown as PredictionResult;

const run = (state: ViewState, ...actions: Action[]) => actions.reduce(reducer, state);
const connected = () => run(initialState(MODELS), { type: "variantsLoaded", variants: VARIANTS });
const withPhoto = () => run(connected(), { type: "fileAccepted", file: photo() });
const running = () => run(withPhoto(), { type: "predictPressed" });
const done = () => {
  const s = running();
  return run(s, { type: "runSucceeded", runId: s.run!.id, result: RESULT });
};

describe("first visit", () => {
  test("opens on the final model, nothing chosen, step 1, Predict off", () => {
    const s = initialState(MODELS);
    expect(s.model).toBe("b0");
    expect(s.connection).toBe("checking");
    expect(s.status).toBe("empty");
    expect(step(s)).toBe(1);
    expect(canPredict(s)).toBe(false);
    expect(hint(s)).toBe(copy.hintNoPhoto);
    expect(predictLabel(s)).toBe(copy.predict);
  });

  test("variants: pending or unlisted models can't be chosen (C-Art. I.6)", () => {
    const s = run(initialState(MODELS), {
      type: "variantsLoaded",
      variants: VARIANTS.map((v) => (v.id === "cnn_only" ? { ...v, status: "pending" as const } : v)),
    });
    expect(s.connection).toBe("connected");
    expect(isSelectable(s, "b0")).toBe(true);
    expect(isSelectable(s, "cnn_only")).toBe(false);
    expect(isSelectable(s, "later")).toBe(false); // pending in site_data
    expect(isSelectable(s, "nope")).toBe(false);
    // A trained variant that isn't in GPU memory can still be requested (contract v2 `loaded`).
    const notLoaded = run(initialState(MODELS), { type: "variantsLoaded", variants: VARIANTS.map((v) => ({ ...v, loaded: false })) });
    expect(isSelectable(notLoaded, "cnn_only")).toBe(true);
  });

  test("not connected: Predict stays off with the hint, even with a photo (FR-017)", () => {
    const s = run(initialState(MODELS), { type: "connectionFailed" }, { type: "fileAccepted", file: photo() });
    expect(s.connection).toBe("offline");
    expect(canPredict(s)).toBe(false);
    expect(hint(s)).toBe(copy.notConnected);
  });
});

describe("photos", () => {
  test("an accepted photo: step 2, Predict on, the privacy hint", () => {
    const s = withPhoto();
    expect(s.status).toBe("ready");
    expect(s.file?.name).toBe("a.jpg");
    expect(step(s)).toBe(2);
    expect(canPredict(s)).toBe(true);
    expect(hint(s)).toBe(copy.hintPrivacy);
  });

  test("a rejected file shows a problem and changes nothing else (US1.3–1.4)", () => {
    const before = done();
    const after = run(before, { type: "fileRejected", problem: copy.tooLarge });
    expect(after.problem).toBe(copy.tooLarge);
    expect({ ...after, problem: null }).toEqual({ ...before, problem: null });
  });

  test("a new photo after a result clears it, its pins and problems (edge case)", () => {
    const s = run(done(), { type: "pinned", id: "m1" }, { type: "unsureToggled" }, { type: "fileAccepted", file: photo("b.png") });
    expect(s.status).toBe("ready");
    expect(s.result).toBeNull();
    expect(s.pin).toBeNull();
    expect(s.showUnsure).toBe(false);
    expect(s.file?.name).toBe("b.png");
    expect(step(s)).toBe(2);
  });

  test("a new photo during a run cancels it", () => {
    const s = run(running(), { type: "fileAccepted", file: photo("b.png") });
    expect(s.run).toBeNull();
    expect(s.status).toBe("ready");
  });

  test("drag state", () => {
    expect(run(withPhoto(), { type: "dragChanged", drag: true }).drag).toBe(true);
    expect(run(withPhoto(), { type: "dragChanged", drag: true }, { type: "fileAccepted", file: photo() }).drag).toBe(false);
  });
});

describe("runs", () => {
  test("Predict starts a run with the chosen model: Predicting…, Predict off", () => {
    const s = running();
    expect(s.status).toBe("running");
    expect(s.run).toEqual({ id: 1, model: "b0" });
    expect(predictLabel(s)).toBe(copy.predicting);
    expect(canPredict(s)).toBe(false);
    expect(step(s)).toBe(2);
  });

  test("the result arrives: step 3, kept with the model that made it", () => {
    const s = done();
    expect(s.status).toBe("done");
    expect(s.result).toEqual({ model: "b0", data: RESULT });
    expect(s.run).toBeNull();
    expect(step(s)).toBe(3);
    expect(canPredict(s)).toBe(true);
  });

  test("progress is kept for the status on the photo", () => {
    const s = running();
    const p = run(s, { type: "runProgress", runId: s.run!.id, progress: { elapsedMs: 12000, estimateMs: 9000 } });
    expect(p.progress).toEqual({ elapsedMs: 12000, estimateMs: 9000 });
  });

  test("a failed run: the problem, the photo stays, Predict on again (edge cases)", () => {
    const s = running();
    const f = run(s, { type: "runFailed", runId: s.run!.id, problem: copy.busy });
    expect(f.status).toBe("error");
    expect(f.problem).toBe(copy.busy);
    expect(f.file).not.toBeNull();
    expect(f.result).toBeNull();
    expect(canPredict(f)).toBe(true);
    expect(step(f)).toBe(2);
  });

  test("a new run clears the last problem", () => {
    const s = running();
    const again = run(s, { type: "runFailed", runId: s.run!.id, problem: copy.busy }, { type: "predictPressed" });
    expect(again.problem).toBeNull();
    expect(again.run?.id).toBe(2);
  });

  test("answers for an older run are ignored (only the latest choice is shown)", () => {
    const first = running();
    const second = run(first, { type: "modelChosen", model: "cnn_only" });
    expect(second.run).toEqual({ id: 2, model: "cnn_only" });
    const stale = run(
      second,
      { type: "runProgress", runId: 1, progress: { elapsedMs: 1, estimateMs: 1 } },
      { type: "runSucceeded", runId: 1, result: RESULT },
      { type: "runFailed", runId: 1, problem: "old" },
    );
    expect(stale).toEqual(second);
  });

  test("Predict does nothing while a run is in flight", () => {
    const s = running();
    expect(run(s, { type: "predictPressed" })).toEqual(s);
  });
});

describe("choosing a model (US3.2)", () => {
  test("before a result it only changes the model", () => {
    const s = run(withPhoto(), { type: "menuToggled" }, { type: "modelChosen", model: "cnn_only" });
    expect(s.model).toBe("cnn_only");
    expect(s.run).toBeNull();
    expect(s.menuOpen).toBe(false);
  });

  test("with a result on screen it runs again straight away", () => {
    const s = run(done(), { type: "modelChosen", model: "det_only" });
    expect(s.model).toBe("det_only");
    expect(s.status).toBe("running");
    expect(s.run).toEqual({ id: 2, model: "det_only" });
    expect(s.result).toBeNull();
  });

  test("a model that can't be chosen is ignored", () => {
    const s = done();
    expect(run(s, { type: "modelChosen", model: "later" })).toEqual(s);
  });

  test("the menu opens, closes and toggles", () => {
    const s = run(withPhoto(), { type: "menuToggled" });
    expect(s.menuOpen).toBe(true);
    expect(run(s, { type: "menuToggled" }).menuOpen).toBe(false);
    expect(run(s, { type: "menuClosed" }).menuOpen).toBe(false);
  });
});

describe("layers (US2.6, FR-008)", () => {
  test("both on by default; one can be turned off, the last one can't", () => {
    const s = done();
    expect(visibleLayers(s)).toEqual({ masks: true, boxes: true });
    const noBoxes = run(s, { type: "layerToggled", layer: "boxes" });
    expect(visibleLayers(noBoxes)).toEqual({ masks: true, boxes: false });
    expect(run(noBoxes, { type: "layerToggled", layer: "masks" })).toEqual(noBoxes);
    expect(visibleLayers(run(noBoxes, { type: "layerToggled", layer: "boxes" }))).toEqual({ masks: true, boxes: true });
  });

  test("a layer the model can't draw is off and can't be toggled", () => {
    const s = run(done(), { type: "modelChosen", model: "det_only" });
    const d = run(s, { type: "runSucceeded", runId: s.run!.id, result: RESULT });
    expect(visibleLayers(d)).toEqual({ masks: false, boxes: true });
    expect(run(d, { type: "layerToggled", layer: "masks" })).toEqual(d);
    expect(run(d, { type: "layerToggled", layer: "boxes" })).toEqual(d);
  });

  test("a model that draws only what was turned off still shows its layer", () => {
    const noBoxes = run(done(), { type: "layerToggled", layer: "boxes" });
    const s = run(noBoxes, { type: "modelChosen", model: "det_only" });
    const d = run(s, { type: "runSucceeded", runId: s.run!.id, result: RESULT });
    expect(visibleLayers(d)).toEqual({ masks: false, boxes: true });
  });
});

describe("unsure finds, hover and pinning make no request (FR-008, US2.4–2.5)", () => {
  test("none of them starts a run", () => {
    const s = done();
    const after = run(s, { type: "unsureToggled" }, { type: "hovered", id: "m1" }, { type: "pinned", id: "m2" }, { type: "layerToggled", layer: "boxes" });
    expect(after.run).toBeNull();
    expect(after.status).toBe("done");
  });

  test("unsure finds toggle", () => {
    const s = run(done(), { type: "unsureToggled" });
    expect(s.showUnsure).toBe(true);
    expect(run(s, { type: "unsureToggled" }).showUnsure).toBe(false);
  });

  test("hiding unsure finds drops a hover or pin on one of them", () => {
    const s = run(done(), { type: "unsureToggled" }, { type: "pinned", id: "u1" }, { type: "hovered", id: "u2" });
    const hidden = run(s, { type: "unsureToggled", unsureIds: ["u1", "u2"] });
    expect(hidden.pin).toBeNull();
    expect(hidden.hover).toBeNull();
  });

  test("click pins, a second click unpins; hover is separate", () => {
    const s = run(done(), { type: "pinned", id: "m1" });
    expect(s.pin).toBe("m1");
    expect(run(s, { type: "pinned", id: "m2" }).pin).toBe("m2");
    expect(run(s, { type: "pinned", id: "m1" }).pin).toBeNull();
    expect(run(s, { type: "hovered", id: "m3" }).hover).toBe("m3");
    expect(run(s, { type: "hovered", id: "m3" }, { type: "hovered", id: null }).hover).toBeNull();
  });
});
