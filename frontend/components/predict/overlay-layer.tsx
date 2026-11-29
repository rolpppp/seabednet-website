import { clsx } from "clsx";
import type { CSSProperties } from "react";
import { BOX_COLOUR } from "@/lib/predict/colours";
import { FRAME, UNSURE_THRESHOLD } from "@/lib/predict/config";
import type { Find } from "@/lib/predict/finds";
import { cornerPath, boxBounds, insetToFrame, polygonArea, polygonPath } from "@/lib/predict/geometry";
import type { Detection } from "@/lib/predict/types";

type Props = {
  /** The finds in the list (masks, or boxes for Detection-only), highest score first. */
  finds: Find[];
  /** The separate box layer of a model that also draws masks; never linked to a find (C-Art. IV.5). */
  boxes: Detection[];
  showFinds: boolean;
  showBoxes: boolean;
  active: string | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
};

const style = (c: string, i: number) => ({ "--c": c, "--i": i }) as CSSProperties;
const rectPath = ([x1, y1, x2, y2]: Find["bbox"]) => `M${x1} ${y1}H${x2}V${y2}H${x1}Z`;

/**
 * DS 8, FR-006, FR-009: one model's outlines and boxes on the photo, in the 640 × 480 frame. The SVG covers exactly
 * the photo's displayed rectangle (preserveAspectRatio "none"), so the frame maps back onto any photo shape.
 * On arrival each find traces in, then its fill and box corners follow (staggered by --i); unsure finds, shown on
 * request, and layers turned back on appear at once (DS 12). Hit paths let the photo drive the list. Each find draws
 * in its own colour; the separate boxes share the neutral box colour (DS 8).
 */
export function OverlayLayer({ finds, boxes, showFinds, showBoxes, active, onHover, onPin }: Props) {
  const dim = (id: string) => active !== null && active !== id;
  const masks = finds.filter((f) => f.kind === "mask");
  const boxFinds = finds.filter((f) => f.kind === "box");
  // Larger shapes first, so a small find on top of a large one can still be hovered.
  const hits = [...finds].sort((a, b) => area(b) - area(a));

  return (
    <svg
      viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 size-full overflow-visible"
    >
      {masks.length > 0 ? (
        <g data-layer="masks" className={clsx(!showFinds && "invisible")}>
          {masks.map((f, i) => {
            // Drawn 1 frame px inside the photo, so an outline along its edge isn't half clipped.
            const d = polygonPath(insetToFrame(f.polygon ?? []));
            const on = active === f.id;
            const enter = !f.unsure;
            return (
              <g key={f.id} data-find={f.id} data-dim={dim(f.id) || undefined} className={clsx(dim(f.id) && "find-dim")} style={style(f.colour, i)}>
                <path d={d} data-active={on || undefined} className={clsx("mask-fill", on && "mask-fill-active", enter && "animate-fill-in")} />
                <path d={d} pathLength={1} className={clsx("mask-halo", enter && "animate-trace")} />
                <path d={d} pathLength={1} className={clsx("mask-line", on && "mask-line-active", enter && "animate-trace")} />
              </g>
            );
          })}
        </g>
      ) : null}

      {boxFinds.length > 0 || boxes.length > 0 ? (
        <g data-layer="boxes" className={clsx(!(boxFinds.length ? showFinds : showBoxes) && "invisible")}>
          {boxFinds.map((f, i) => (
            <g key={f.id} data-find={f.id} data-dim={dim(f.id) || undefined} className={clsx(dim(f.id) && "find-dim", !f.unsure && "animate-box-only-in")} style={style(f.colour, i)}>
              <path d={cornerPath(f.bbox)} className="box-halo" />
              <path d={cornerPath(f.bbox)} data-active={active === f.id || undefined} className="box-line" />
            </g>
          ))}
          {boxes.map((b, i) => (
            // The separate box layer: no box is the active find, so all dim while one is active.
            <g key={b.id} className={clsx(active !== null && "find-dim", b.score >= UNSURE_THRESHOLD && "animate-box-in")} style={style(BOX_COLOUR, i)}>
              <path d={cornerPath(boxBounds(b.box))} className="box-halo" />
              <path d={cornerPath(boxBounds(b.box))} className="box-line" />
            </g>
          ))}
        </g>
      ) : null}

      {showFinds ? (
        <g data-layer="hits">
          {hits.map((f) => (
            <path
              key={f.id}
              d={f.polygon ? polygonPath(f.polygon) : rectPath(f.bbox)}
              data-hit={f.id}
              className="cursor-pointer fill-transparent"
              onPointerEnter={() => onHover(f.id)}
              onPointerLeave={() => onHover(null)}
              onClick={() => onPin(f.id)}
            />
          ))}
        </g>
      ) : null}
    </svg>
  );
}

function area(f: Find): number {
  if (f.polygon) return polygonArea(f.polygon);
  const [x1, y1, x2, y2] = f.bbox;
  return (x2 - x1) * (y2 - y1);
}
