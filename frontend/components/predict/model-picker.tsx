import type { ReactNode, Ref } from "react";
import { ChevronIcon } from "@/components/icons";

type Props = {
  ref?: Ref<HTMLButtonElement>;
  /** "Model" (or "Left side" / "Right side" in Compare). */
  slot: string;
  name: string;
  score: ReactNode;
  open: boolean;
  menuId: string;
  onToggle: () => void;
  /** The pointer or focus reached the picker: a chance to fetch the menu before it opens. */
  onIntent?: () => void;
};

/**
 * DS 9.3: a button that opens the model menu in the flow beneath it. 60 px, --surface, a quiet edge (the label and
 * chevron identify it); open: --accent edge and a 3 px ring, the chevron turned.
 */
export function ModelPicker({ ref, slot, name, score, open, menuId, onToggle, onIntent }: Props) {
  return (
    <button
      ref={ref}
      type="button"
      data-testid="model-picker"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      onClick={onToggle}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      className="group flex min-h-15 w-full items-center gap-3 rounded-control border border-input bg-card px-4 py-2 text-left shadow-raise-rest transition-control ease-out hover:border-input-hover aria-expanded:border-primary aria-expanded:ring-3 aria-expanded:ring-(--ds-accent-ring)"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-micro text-muted-foreground">{slot}</span>
        <span className="truncate text-body font-medium">{name}</span>
      </span>
      {score != null ? <span className="shrink-0 text-micro num text-muted-foreground">{score}</span> : null}
      <ChevronIcon className="size-4 shrink-0 text-text-2 transition-transform duration-chevron ease-out group-aria-expanded:rotate-180" />
    </button>
  );
}
