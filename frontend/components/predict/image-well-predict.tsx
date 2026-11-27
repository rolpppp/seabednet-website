import { clsx } from "clsx";
import { useState, type DragEvent, type ReactNode } from "react";
import { UploadIcon } from "@/components/icons";
import { ACCEPT_ATTRIBUTE } from "@/lib/predict/config";
import { copy } from "@/lib/predict/copy";
import { photoRectInWell } from "@/lib/predict/geometry";
import type { FileInfo } from "@/lib/predict/state";

type Props = {
  file: FileInfo | null;
  /** The photo's size as the API saw it (`original_width/height`); before a result, the image's own size is used. */
  size: [number, number] | null;
  drag: boolean;
  running: boolean;
  /** The run status on the photo, or null. */
  status: string | null;
  /** Text alternative for the photo and what is marked on it (FR-018). */
  description: string;
  onFiles: (files: FileList | null) => void;
  onDrag: (drag: boolean) => void;
  /** Overlays and labels, placed over exactly the photo's rectangle. */
  overlay?: ReactNode;
  /** Controls on the image (the layer toggles). */
  controls?: ReactNode;
};

/**
 * DS 9.14–9.15: the neutral 4:3 well. Empty, it is the drop zone: a <label> around a hidden file input. With a photo,
 * it shows the photo whole (letterboxed, never cropped) with the overlay over the photo's rectangle; a file dragged
 * over it offers to replace it; while running the photo dims and the run status sits at the bottom.
 */
export function ImageWellPredict({ file, size, drag, running, status, description, onFiles, onDrag, overlay, controls }: Props) {
  const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes("Files");
  const handlers = {
    onDragEnter: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      onDrag(true);
    },
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onDrag(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      onDrag(false);
      onFiles(e.dataTransfer.files);
    },
  };

  return (
    <div
      data-testid="image-well"
      {...handlers}
      className="relative isolate aspect-4/3 w-full overflow-hidden rounded-control bg-well shadow-well @min-[45rem]:rounded-well"
    >
      {file ? (
        <>
          <Photo key={file.url} url={file.url} size={size} running={running} description={description}>
            {overlay}
          </Photo>
          {controls}
          <div role="status" className="pointer-events-none absolute inset-x-0 bottom-4.5 flex justify-center px-4">
            {status ? (
              <span className="flex animate-status-in items-center gap-2 rounded-full bg-chrome px-3.5 py-2 text-small font-medium text-chrome-foreground num">
                <span aria-hidden="true" className="size-1.75 shrink-0 animate-breathe rounded-full bg-chrome-foreground" />
                {status}
              </span>
            ) : null}
          </div>
          {drag ? (
            <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-chrome p-6 text-center">
              <span aria-hidden="true" className="absolute inset-2.5 rounded-control border border-dashed border-(--ds-replace-edge)" />
              <span className="text-h3 text-on-well">{copy.dropToReplace}</span>
            </div>
          ) : null}
        </>
      ) : (
        <label
          data-drag={drag || undefined}
          className="group absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-3 p-6 text-center transition-colors duration-ui ease-out hover:bg-well-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-6 has-[:focus-visible]:outline-cue data-drag:bg-well-hover"
        >
          <input
            type="file"
            accept={ACCEPT_ATTRIBUTE}
            aria-label={copy.choosePhoto}
            className="sr-only"
            onChange={(e) => {
              onFiles(e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-control border border-dashed border-(--ds-drop-edge) transition-[inset,border-color] duration-drag ease-out group-data-drag:inset-2.5 group-data-drag:border-(--ds-drop-edge-active)"
          />
          <span
            aria-hidden="true"
            className="grid size-16 place-items-center rounded-full bg-(--ds-drop-circle) text-(--ds-drop-icon) transition-transform duration-drag ease-out group-data-drag:-translate-y-1 group-data-drag:scale-104"
          >
            <UploadIcon className="size-6.5" />
          </span>
          <span className="mt-1 text-h3 text-on-well">{drag ? copy.dropToAdd : copy.dropTitle}</span>
          <span className="text-small text-chrome-muted">{copy.dropHint}</span>
          <span className="mt-2 inline-flex h-11 items-center rounded-control bg-well-button px-5 text-body font-medium text-side-bg transition-control ease-out group-hover:bg-well-button-hover group-active:scale-97">
            {copy.choosePhoto}
          </span>
        </label>
      )}
    </div>
  );
}

/** The photo and its overlay, in the photo's own rectangle inside the well. Keyed by the file, so it focuses in once. */
function Photo({ url, size, running, description, children }: { url: string; size: [number, number] | null; running: boolean; description: string; children: ReactNode }) {
  const [natural, setNatural] = useState<[number, number] | null>(null);
  const [w, h] = size ?? natural ?? [4, 3];
  const r = photoRectInWell(w, h);
  return (
    <div
      role="img"
      aria-label={description}
      data-testid="photo"
      data-running={running || undefined}
      className={clsx("overlay-frame absolute transition-[opacity,scale] duration-reveal ease-expo", running && "photo-running")}
      style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL of the visitor's photo, not an asset */}
      <img
        src={url}
        alt=""
        draggable={false}
        onLoad={(e) => setNatural([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
        className="block size-full animate-focus-in select-none"
      />
      {children}
    </div>
  );
}
