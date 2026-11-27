import { clsx } from "clsx";
import { copy } from "@/lib/predict/copy";
import type { Layer } from "@/lib/predict/state";

type Props = {
  /** What is on the photo now. */
  shown: Record<Layer, boolean>;
  /** What the result's model draws. */
  can: Record<Layer, boolean>;
  onToggle: (layer: Layer) => void;
};

/**
 * DS 10.1: "Outlines | Boxes" on the photo, top right, on --chrome. Toggles show and hide at once (DS 12). A layer the
 * model can't draw is disabled; the last layer shown can't be turned off (aria-disabled, so it stays focusable).
 */
export function LayerToggles({ shown, can, onToggle }: Props) {
  const layers: Layer[] = ["masks", "boxes"];
  return (
    <div
      role="group"
      aria-label={copy.layers.label}
      className="on-image absolute top-3 right-3 z-10 flex animate-chrome-in gap-0.5 rounded-control bg-chrome p-[3px]"
    >
      {layers.map((layer) => {
        const last = shown[layer] && !shown[layer === "masks" ? "boxes" : "masks"];
        return (
          <button
            key={layer}
            type="button"
            aria-pressed={shown[layer]}
            disabled={!can[layer]}
            aria-disabled={last || undefined}
            onClick={() => (last ? undefined : onToggle(layer))}
            className={clsx(
              "h-8 rounded-item px-3 text-micro font-medium text-chrome-muted transition-control ease-out pointer-coarse:h-11",
              "aria-pressed:bg-chrome-active aria-pressed:text-chrome-foreground not-disabled:active:scale-97",
              "hover:text-chrome-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-default",
            )}
          >
            {copy.layers[layer]}
          </button>
        );
      })}
    </div>
  );
}
