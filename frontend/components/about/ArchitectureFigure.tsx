/**
 * Figure 1: the deployed model B0, drawn as hairline boxes. Redrawn for this site from the model definition in
 * WEBSITE_HANDOFF_SEABED_LENS.md section 2; it is not a copy of a manuscript figure. Labels are the Handoff's own
 * ("CNN branch", "ViT branch"); no claims about what each branch learns.
 */

type Block = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  subs?: string[];
  /** Reserved for feature 008 (link each block to the ablation that tests it). Unused in v1. */
  href?: string;
};

const BLOCKS: Block[] = [
  { id: "input", x: 4.5, y: 62.5, w: 80, h: 45, label: "RGB image", subs: ["640 × 480"] },
  { id: "stems", x: 108.5, y: 54.5, w: 104, h: 61, label: "Colour stems", subs: ["RGB · RedComp", "Shades-of-Gray"] },
  { id: "cnn", x: 236.5, y: 24.5, w: 132, h: 41, label: "ConvNeXt-S", subs: ["CNN branch"] },
  { id: "vit", x: 236.5, y: 104.5, w: 132, h: 41, label: "DINOv2 ViT-L/14", subs: ["ViT branch"] },
  { id: "fusion", x: 392.5, y: 54.5, w: 112, h: 61, label: "Fusion", subs: ["convex gated,", "per pyramid level"] },
  { id: "fpn", x: 528.5, y: 62.5, w: 56, h: 45, label: "FPN" },
  { id: "det", x: 608.5, y: 30.5, w: 107, h: 41, label: "TOOD head", subs: ["class + box"] },
  { id: "mask", x: 608.5, y: 98.5, w: 107, h: 41, label: "SOLOv2 head", subs: ["instance masks"] },
];

/** Connectors between blocks; each ends in an open arrowhead. */
const ARROWS = [
  "M84.5 85h24",
  "M212.5 85c12 0 10-40 24-40",
  "M212.5 85c12 0 10 40 24 40",
  "M368.5 45c12 0 10 40 24 40",
  "M368.5 125c12 0 10-40 24-40",
  "M504.5 85h24",
  "M584.5 85c12 0 10-34 24-34",
  "M584.5 85c12 0 10 34 24 34",
];

const LINE = 15;

const TEXT_ALTERNATIVE = [
  "Input: RGB image, 640 by 480.",
  "Colour stems: three shallow ConvNeXt stems on RGB, RedComp and Shades-of-Gray, merged at stride 4.",
  "Two branches run in parallel with no mid-network exchange: ConvNeXt-S (CNN branch) and DINOv2 ViT-L/14 (ViT branch).",
  "Convex gated late fusion, once per pyramid level.",
  "FPN.",
  "Two decoupled heads, neither using the other's output: TOOD for detection (class and box) and SOLOv2 for instance masks, without boxes.",
];

export function ArchitectureFigure() {
  return (
    <figure aria-labelledby="figure-1-caption" className="flex flex-col gap-2">
      <div
        role="group"
        tabIndex={0}
        aria-label="Figure 1, scrolls sideways"
        className="overflow-x-auto text-muted-foreground"
      >
        <svg viewBox="0 0 720 170" aria-hidden="true" focusable="false" className="block w-full min-w-180">
          <defs>
            <marker id="arch-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
              <path d="M1 1l6 3-6 3" fill="none" stroke="currentColor" strokeWidth="1" />
            </marker>
          </defs>
          <g fill="none" stroke="currentColor" strokeWidth="1">
            {BLOCKS.map((b) => (
              <rect key={b.id} x={b.x} y={b.y} width={b.w} height={b.h} rx="7" fill="none" />
            ))}
            {ARROWS.map((d) => (
              <path key={d} d={d} markerEnd="url(#arch-arrow)" />
            ))}
          </g>
          {BLOCKS.map((b) => {
            const lines = 1 + (b.subs?.length ?? 0);
            const first = b.y + b.h / 2 - ((lines - 1) * LINE) / 2 + 4;
            const cx = b.x + b.w / 2;
            return (
              <g key={b.id} textAnchor="middle">
                <text x={cx} y={first} fill="currentColor" className="text-small text-foreground">
                  {b.label}
                </text>
                {b.subs?.map((s, i) => (
                  <text key={s} x={cx} y={first + LINE * (i + 1)} fill="currentColor" className="text-caption">
                    {s}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <ol aria-label="Figure 1 as text" className="sr-only">
        {TEXT_ALTERNATIVE.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <figcaption id="figure-1-caption" className="text-caption text-muted-foreground">
        Figure 1. The deployed model (B0). Redrawn for this site from the model definition.
      </figcaption>
    </figure>
  );
}
