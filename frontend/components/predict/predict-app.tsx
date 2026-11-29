"use client";

// The predict page's one client island (010 plan §6.9). It owns the reducer and the effects (variants on mount, runs
// with abort and a run id, object-URL cleanup, Escape for the menu) and lays out the page: head → main → foot in DOM
// order, which is the phone's order; on wider screens head and foot share the navy left column (plan §6.11).
// The sidebar text and every score arrive as server-rendered nodes, so no formatting code ships here. The result
// view and the model menu are loaded with import() when they are about to be needed, not on first visit (R4).
import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { ApiError, getVariants, runPrediction } from "@/lib/predict/api";
import { SLOW_RUN_MS } from "@/lib/predict/config";
import { copy, runProblem } from "@/lib/predict/copy";
import { validateFile } from "@/lib/predict/file";
import { resultView } from "@/lib/predict/finds";
import {
  activeFind,
  canPredict,
  hint,
  initialState,
  isSelectable,
  modelById,
  predictLabel,
  reducer,
  step,
  visibleLayers,
} from "@/lib/predict/state";
import type { PredictModel } from "@/lib/predict/types";
import { FileRow } from "./file-row";
import { ImageWellPredict } from "./image-well-predict";
import { ModelPicker } from "./model-picker";
import { PredictButton } from "./predict-button";
import { ProblemMessage } from "./problem-message";
import { ResultSkeleton } from "./result-skeleton";
import { StepList } from "./step-list";

const loadResultParts = () => import("./result-parts");
const loadMenu = () => import("./model-menu");
const OverlayLayer = lazy(() => loadResultParts().then((m) => ({ default: m.OverlayLayer })));
const OverlayLabels = lazy(() => loadResultParts().then((m) => ({ default: m.OverlayLabels })));
const LayerToggles = lazy(() => loadResultParts().then((m) => ({ default: m.LayerToggles })));
const ResultSingle = lazy(() => loadResultParts().then((m) => ({ default: m.ResultSingle })));
const ModelMenu = lazy(() => loadMenu().then((m) => ({ default: m.ModelMenu })));

type Props = {
  models: PredictModel[];
  /** Each model's headline score, rendered on the server through <Num>. */
  scores: Record<string, ReactNode>;
  /** Sidebar title and tagline. */
  head: ReactNode;
  /** Sidebar architecture, metric line, byline and links. */
  about: ReactNode;
};

const MENU_ID = "model-menu";

export function PredictApp({ models, scores, head, about }: Props) {
  const [state, dispatch] = useReducer(reducer, models, initialState);
  const pickerRef = useRef<HTMLButtonElement>(null);

  // What the API has deployed. Failure means "not connected" (FR-017).
  useEffect(() => {
    const ctrl = new AbortController();
    getVariants(ctrl.signal).then(
      (variants) => dispatch({ type: "variantsLoaded", variants }),
      () => {
        if (!ctrl.signal.aborted) dispatch({ type: "connectionFailed" });
      },
    );
    return () => ctrl.abort();
  }, []);

  // A run: started by the reducer setting `run`; a newer run, a new photo or leaving the page aborts it.
  const { run, file } = state;
  useEffect(() => {
    if (!run || !file) return;
    const ctrl = new AbortController();
    runPrediction({
      file: file.file,
      variant: run.model,
      signal: ctrl.signal,
      onProgress: (progress) => dispatch({ type: "runProgress", runId: run.id, progress }),
    }).then(
      (result) => dispatch({ type: "runSucceeded", runId: run.id, result }),
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        const problem = err instanceof ApiError ? runProblem(err.kind, err.apiMessage) : copy.unreachable;
        dispatch({ type: "runFailed", runId: run.id, problem });
      },
    );
    return () => ctrl.abort();
  }, [run, file]);

  // The photo lives in memory as an object URL until another replaces it (C-Art. VIII.1).
  const url = file?.url;
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);

  // Escape closes the menu wherever focus is, and focus returns to the picker.
  const menuOpen = state.menuOpen;
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      dispatch({ type: "menuClosed" });
      pickerRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  function onFiles(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    const check = validateFile(f);
    if (check !== "ok") {
      dispatch({ type: "fileRejected", problem: check === "type" ? copy.notPhoto : copy.tooLarge });
      return;
    }
    dispatch({ type: "fileAccepted", file: { file: f, name: f.name, size: f.size, url: URL.createObjectURL(f) } });
    // A result can follow now: fetch its view while the visitor reaches for Predict.
    void loadResultParts();
  }

  const model = modelById(state, state.model) ?? models[0]!;
  const result = state.result;
  const resultModel = result ? (modelById(state, result.model) ?? model) : null;
  const view = useMemo(
    () => (result && resultModel ? resultView(result.data, resultModel, state.showUnsure) : null),
    [result, resultModel, state.showUnsure],
  );
  const shown = visibleLayers(state);
  const active = activeFind(state);
  const running = state.status === "running";
  const hover = (id: string | null) => dispatch({ type: "hovered", id });
  const pin = (id: string) => dispatch({ type: "pinned", id });

  const progress = state.progress;
  const status = running
    ? copy.looking + (progress && progress.elapsedMs >= SLOW_RUN_MS ? copy.slowSuffix(progress.elapsedMs, progress.estimateMs) : "")
    : null;
  const description = view ? copy.wellResult(view.count, view.sentence) : copy.wellPhoto(file?.name ?? "");

  return (
    // data-intro-*: where the intro (011, DS 12.1) hides the page, lands the title and staggers the entrances.
    <div
      data-intro-page=""
      className="grid min-h-dvh grid-cols-1 @min-[45rem]:grid-cols-[minmax(18.125rem,1fr)_minmax(0,3fr)] @min-[45rem]:grid-rows-[auto_1fr]"
    >
      <div
        data-intro-side=""
        className="side flex flex-col gap-2 px-5 pt-7 pb-6 @min-[45rem]:col-start-1 @min-[45rem]:row-start-1 @min-[45rem]:gap-3 @min-[45rem]:px-9 @min-[45rem]:pt-11 @min-[45rem]:pb-0"
      >
        {head}
      </div>

      <main
        id="main"
        className="flex min-w-0 flex-col gap-8 bg-background px-4 pt-6 pb-10 @min-[45rem]:col-start-2 @min-[45rem]:row-span-2 @min-[45rem]:row-start-1 @min-[45rem]:gap-7 @min-[45rem]:px-14 @min-[45rem]:pt-9 @min-[45rem]:pb-14"
      >
        <noscript>
          <p className="rounded-control bg-notice px-3.5 py-3 text-small text-notice-foreground">{copy.noScript}</p>
        </noscript>
        <div className="flex flex-wrap items-start gap-x-14 gap-y-8">
          <div data-intro-work="" className="flex min-w-0 max-w-180 flex-[1.55_1_27.5rem] flex-col gap-3.5">
            <ImageWellPredict
              file={file}
              size={result ? [result.data.image.original_width, result.data.image.original_height] : null}
              drag={state.drag}
              running={running}
              status={status}
              description={description}
              onFiles={onFiles}
              onDrag={(drag) => dispatch({ type: "dragChanged", drag })}
              overlay={
                view && resultModel ? (
                  <Suspense fallback={null}>
                    <OverlayLayer
                      finds={view.finds}
                      boxes={resultModel.drawsMasks ? view.boxes : []}
                      showFinds={resultModel.drawsMasks ? shown.masks : shown.boxes}
                      showBoxes={shown.boxes}
                      active={active}
                      onHover={hover}
                      onPin={pin}
                    />
                    <OverlayLabels
                      finds={view.finds}
                      active={active}
                      shown={resultModel.drawsMasks ? shown.masks : shown.boxes}
                    />
                  </Suspense>
                ) : null
              }
              controls={
                view && resultModel ? (
                  <Suspense fallback={null}>
                    <LayerToggles
                      shown={shown}
                      can={{ masks: resultModel.drawsMasks, boxes: resultModel.drawsBoxes }}
                      onToggle={(layer) => dispatch({ type: "layerToggled", layer })}
                    />
                  </Suspense>
                ) : null
              }
            />
            {file ? <FileRow name={file.name} size={file.size} onFiles={onFiles} /> : null}
            {state.problem ? <ProblemMessage message={state.problem} /> : null}
            <ModelPicker
              ref={pickerRef}
              slot={copy.modelSlot}
              name={model.name}
              score={scores[model.id]}
              open={state.menuOpen}
              menuId={MENU_ID}
              onToggle={() => dispatch({ type: "menuToggled" })}
              onIntent={() => void loadMenu()}
            />
            {state.menuOpen ? (
              <Suspense fallback={null}>
                <ModelMenu
                  id={MENU_ID}
                  models={models}
                  value={state.model}
                  scores={scores}
                  isSelectable={(id) => isSelectable(state, id)}
                  onChoose={(id) => {
                    dispatch({ type: "modelChosen", model: id });
                    pickerRef.current?.focus();
                  }}
                  onClose={() => {
                    dispatch({ type: "menuClosed" });
                    pickerRef.current?.focus();
                  }}
                />
              </Suspense>
            ) : null}
            <PredictButton
              label={predictLabel(state)}
              running={running}
              disabled={!canPredict(state)}
              hint={hint(state)}
              onPress={() => dispatch({ type: "predictPressed" })}
            />
          </div>

          <section
            data-testid="results"
            data-intro-work=""
            aria-live="polite"
            className="flex min-w-0 max-w-100 flex-[1_1_18.75rem] flex-col gap-5"
          >
            {view && resultModel ? (
              <Suspense fallback={<ResultSkeleton breathing />}>
                <ResultSingle
                  key={state.runs}
                  view={view}
                  model={resultModel}
                  showUnsure={state.showUnsure}
                  active={active}
                  pin={state.pin}
                  onHover={hover}
                  onPin={pin}
                  onToggleUnsure={() =>
                    dispatch({ type: "unsureToggled", unsureIds: view.finds.filter((f) => f.unsure).map((f) => f.id) })
                  }
                />
              </Suspense>
            ) : (
              <>
                <div className="flex flex-col gap-2.5">
                  <h2 className="text-h2">
                    {state.connection === "offline"
                      ? copy.notConnected
                      : running
                        ? copy.resultsRunningTitle
                        : copy.resultsEmptyTitle}
                  </h2>
                  {state.connection === "offline" ? null : (
                    <p className="text-body text-text-2">{running ? copy.resultsRunningText : copy.resultsEmptyText}</p>
                  )}
                </div>
                <ResultSkeleton breathing={running} />
              </>
            )}
          </section>
        </div>
      </main>

      <aside
        data-intro-side=""
        aria-label={copy.sidebarLabel}
        className="side flex flex-col gap-11 px-5 pt-9 pb-10 @min-[45rem]:col-start-1 @min-[45rem]:row-start-2 @min-[45rem]:px-9 @min-[45rem]:pt-11 @min-[45rem]:pb-9"
      >
        <div className="flex flex-col gap-4">
          <h2 className="text-caption font-medium text-muted-foreground">{copy.howItWorks}</h2>
          <StepList current={step(state)} />
        </div>
        <div className="mt-auto">{about}</div>
      </aside>
    </div>
  );
}
