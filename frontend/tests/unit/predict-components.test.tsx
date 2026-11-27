// 010 T051: the predict page's small components (FR-003, FR-018, US2.4, US2.6, US3.1, US3.4, DS 9.4, 9.8, 9.16, 9.17).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { LayerToggles } from "@/components/predict/layer-toggles";
import { ModelMenu } from "@/components/predict/model-menu";
import { ResultList } from "@/components/predict/result-list";
import { HeadlineScore } from "@/components/predict/score";
import { StepList } from "@/components/predict/step-list";
import { copy } from "@/lib/predict/copy";
import { numberFinds, type Find } from "@/lib/predict/finds";
import type { MetricRef, PredictModel } from "@/lib/predict/types";

afterEach(cleanup);

describe("StepList (FR-003, DS 9.16)", () => {
  test("an ordered list; the current step has aria-current='step'; earlier ones say done", () => {
    const { container } = render(<StepList current={2} />);
    const list = container.querySelector("ol")!;
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]!.hasAttribute("aria-current")).toBe(false);
    expect(items[1]!.getAttribute("aria-current")).toBe("step");
    expect(items[2]!.hasAttribute("aria-current")).toBe(false);
    expect(items[0]!.textContent).toContain(copy.stepDone);
    expect(items[1]!.textContent).not.toContain(copy.stepDone);
    expect(items[1]!.textContent).toContain(copy.steps[1].title);
    expect(items[2]!.textContent).toContain("3");
  });

  test("step 1 current on first visit; step 3 after a result", () => {
    const first = render(<StepList current={1} />);
    expect(first.container.querySelectorAll('[aria-current="step"]')[0]!.textContent).toContain(copy.steps[0].title);
    cleanup();
    const last = render(<StepList current={3} />);
    expect(last.container.querySelectorAll('[aria-current="step"]')[0]!.textContent).toContain(copy.steps[2].title);
    expect(last.container.textContent?.match(new RegExp(copy.stepDone, "g"))).toHaveLength(2);
  });
});

describe("LayerToggles (US2.6, US3.3)", () => {
  test("pressed state per layer; a click asks to toggle", () => {
    const onToggle = vi.fn();
    render(<LayerToggles shown={{ masks: true, boxes: true }} can={{ masks: true, boxes: true }} onToggle={onToggle} />);
    const outlines = screen.getByRole("button", { name: copy.layers.masks });
    expect(outlines!.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: copy.layers.boxes }));
    expect(onToggle).toHaveBeenCalledWith("boxes");
    expect(screen.getByRole("group", { name: copy.layers.label })).toBeTruthy();
  });

  test("the last layer shown can't be turned off", () => {
    const onToggle = vi.fn();
    render(<LayerToggles shown={{ masks: true, boxes: false }} can={{ masks: true, boxes: true }} onToggle={onToggle} />);
    const outlines = screen.getByRole("button", { name: copy.layers.masks });
    expect(outlines!.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(outlines);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: copy.layers.boxes })!.getAttribute("aria-pressed")).toBe("false");
  });

  test("a layer the model can't draw is disabled and not pressed", () => {
    render(<LayerToggles shown={{ masks: false, boxes: true }} can={{ masks: false, boxes: true }} onToggle={() => {}} />);
    const outlines = screen.getByRole("button", { name: copy.layers.masks });
    expect((outlines as HTMLButtonElement).disabled).toBe(true);
    expect(outlines!.getAttribute("aria-pressed")).toBe("false");
  });
});

const ref = (path: MetricRef["path"], value: number): MetricRef => ({ path, value, unit: "fraction", runs: ["r"], split: "test", n: 1 });
function model(id: string, name: string, group: string | null, over: Partial<PredictModel> = {}): PredictModel {
  return {
    id,
    name,
    group,
    menuOrder: 1,
    description: `${name} description.`,
    drawsBoxes: true,
    drawsMasks: true,
    trained: true,
    boxAp: ref("variants[0].test_box_ap", 0.5),
    maskAp: ref("variants[0].test_mask_ap", 0.4),
    miou: null,
    ...over,
  };
}
const MODELS = [
  model("b0", "Final model", null),
  model("rgb_only", "RGB-only", "Without multicolor input"),
  model("cnn_only", "CNN-only", "One branch only"),
  model("vit_only", "ViT-only", "One branch only"),
  model("later", "Later", "One task only", { trained: false }),
];
const scores = Object.fromEntries(MODELS.map((m) => [m.id, <HeadlineScore key={m.id} model={m} />]));

function renderMenu(over: Partial<Parameters<typeof ModelMenu>[0]> = {}) {
  const props = {
    models: MODELS,
    value: "b0",
    scores,
    isSelectable: (id: string) => id !== "later",
    onChoose: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(<ModelMenu {...props} />);
  return props;
}

describe("ModelMenu (US3.1, US3.4, DS 9.4)", () => {
  test("a radio group labelled 'Model', grouped under quiet headings, the first group without one", () => {
    renderMenu();
    const group = screen.getByRole("radiogroup", { name: copy.menuLabel });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.querySelector("[data-name]")?.textContent)).toEqual(["Final model", "RGB-only", "CNN-only", "ViT-only", "Later"]);
    expect(within(group).getByText("Without multicolor input")).toBeTruthy();
    expect(within(group).getAllByText("One branch only")).toHaveLength(1);
    expect(radios[0]!.getAttribute("aria-checked")).toBe("true");
    expect(radios[1]!.getAttribute("aria-checked")).toBe("false");
    expect(radios[2]!.textContent).toContain("CNN-only description.");
    expect(radios[2]!.querySelector("[data-metric]")).not.toBeNull();
  });

  test("the checked option has focus on open; arrows move between the options that can be chosen", () => {
    renderMenu();
    const radios = screen.getAllByRole("radio");
    expect(document.activeElement).toBe(radios[0]);
    fireEvent.keyDown(radios[0]!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(radios[1]);
    fireEvent.keyDown(radios[1]!, { key: "End" });
    expect(document.activeElement).toBe(radios[3]); // "Later" can't be chosen, so it's skipped
    fireEvent.keyDown(radios[3]!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(radios[0]); // wraps
    fireEvent.keyDown(radios[0]!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(radios[3]);
  });

  test("choosing calls onChoose; Escape calls onClose", () => {
    const props = renderMenu();
    fireEvent.click(screen.getByRole("radio", { name: /CNN-only/ }));
    expect(props.onChoose).toHaveBeenCalledWith("cnn_only");
    fireEvent.keyDown(screen.getAllByRole("radio")[0]!, { key: "Escape" });
    expect(props.onClose).toHaveBeenCalled();
  });

  test("a model that can't be chosen is disabled with 'Pending ablation' (C-Art. I.6)", () => {
    const props = renderMenu();
    const later = screen.getByRole("radio", { name: /Later/ });
    expect(later!.getAttribute("aria-disabled")).toBe("true");
    expect(later!.textContent).toContain(copy.pending);
    expect(later!.textContent).not.toContain("Later description.");
    fireEvent.click(later);
    expect(props.onChoose).not.toHaveBeenCalled();
  });
});

describe("HeadlineScore (FR-012, DS 9.8)", () => {
  test("box AP for a model that draws boxes, mask AP otherwise, through <Num>", () => {
    const { container, rerender } = render(<HeadlineScore model={MODELS[0]!} />);
    expect(container.querySelector("[data-metric]")!.getAttribute("data-metric")).toBe("variants[0].test_box_ap");
    expect(container!.textContent).toMatch(/box AP$/);
    rerender(<HeadlineScore model={model("seg_only", "Segmentation-only", "One task only", { drawsBoxes: false, boxAp: null })} />);
    expect(container.querySelector("[data-metric]")!.getAttribute("data-metric")).toBe("variants[0].test_mask_ap");
    expect(container!.textContent).toMatch(/mask AP$/);
  });

  test("a value not yet exported is the .ph placeholder named 'not yet available'", () => {
    const { container } = render(<HeadlineScore model={model("x", "X", null, { boxAp: null })} />);
    const ph = container.querySelector(".ph")!;
    expect(ph).not.toBeNull();
    expect(ph!.textContent).toContain("—");
    expect(ph!.textContent).toContain("not yet available");
    expect(container.querySelector("[data-metric]")).toBeNull();
  });
});

function find(id: string, className: string, score: number, kind: Find["kind"] = "mask"): Find {
  return {
    id,
    kind,
    className,
    score,
    polygon: kind === "mask" ? [[0, 0], [64, 0], [64, 48]] : null,
    bbox: [0, 0, 64, 48],
    areaPct: kind === "mask" ? 0.5 : null,
    unsure: score < 0.5,
    label: "",
    colour: "",
  };
}

describe("ResultList (US2.4, DS 9.17)", () => {
  const finds = numberFinds([find("a", "sea cucumber", 0.94), find("b", "crab", 0.31), find("c", "sea cucumber", 0.6)]);

  test("a list of buttons whose names read the whole row; unsure rows say so", () => {
    render(<ResultList finds={finds} active={null} pin={null} onHover={() => {}} onPin={() => {}} />);
    const list = screen.getByRole("list", { name: copy.findsLabel });
    const rows = within(list).getAllByRole("button");
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([
      "Sea cucumber 1, 94 percent sure, covers 0.5 percent of the photo",
      "Sea cucumber 2, 60 percent sure, covers 0.5 percent of the photo",
      "Crab 1, 31 percent sure, covers 0.5 percent of the photo, unsure",
    ]);
    expect(rows[0]!.textContent).toContain("94%");
    expect(rows[2]!.textContent).toContain("unsure · 0.5% of photo");
  });

  test("each row's dot carries its own find colour, even within one class (DS 8)", () => {
    render(<ResultList finds={finds} active={null} pin={null} onHover={() => {}} onPin={() => {}} />);
    const rows = within(screen.getByRole("list", { name: copy.findsLabel })).getAllByRole("button");
    expect(rows.map((r) => r.style.getPropertyValue("--c"))).toEqual([
      "var(--ds-class-1)",
      "var(--ds-class-2)",
      "var(--ds-class-3)",
    ]);
  });

  test("hover and focus report the find; click pins; the pinned row is pressed", () => {
    const onHover = vi.fn();
    const onPin = vi.fn();
    render(<ResultList finds={finds} active="c" pin="c" onHover={onHover} onPin={onPin} />);
    const rows = screen.getAllByRole("button");
    fireEvent.pointerEnter(rows[0]!);
    expect(onHover).toHaveBeenLastCalledWith("a");
    fireEvent.pointerLeave(rows[0]!);
    expect(onHover).toHaveBeenLastCalledWith(null);
    fireEvent.focus(rows[2]!);
    expect(onHover).toHaveBeenLastCalledWith("b");
    fireEvent.click(rows[0]!);
    expect(onPin).toHaveBeenCalledWith("a");
    expect(rows[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(rows[1]!.getAttribute("data-active")).toBe("true");
    expect(rows[0]!.getAttribute("aria-pressed")).toBe("false");
  });
});
