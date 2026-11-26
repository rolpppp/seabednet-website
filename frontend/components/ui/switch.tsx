"use client";

import { useId } from "react";

type SwitchProps = {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "data-demo"?: string;
};

/** A native checkbox with role="switch", drawn as a 32 x 18 track; the off track is --text-3 so it reaches 3:1. */
export function Switch({ label, checked, onCheckedChange, disabled, ...rest }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-3 text-small pointer-coarse:min-h-11">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onCheckedChange(e.currentTarget.checked)}
        className={[
          "peer relative h-4.5 w-8 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground",
          "transition-colors duration-micro ease-out checked:bg-primary disabled:cursor-not-allowed disabled:opacity-50",
          "after:absolute after:left-0.5 after:top-0.5 after:size-3.5 after:rounded-full after:bg-card",
          "after:transition-transform after:duration-micro after:ease-out checked:after:translate-x-3.5",
        ].join(" ")}
        {...rest}
      />
      <label htmlFor={id} className="text-foreground">
        {label}
      </label>
    </div>
  );
}
