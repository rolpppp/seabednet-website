"use client";

import { useId } from "react";

type SliderProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  disabled?: boolean;
  "data-demo"?: string;
};

/** A native range input; the label row shows the value in tabular figures (DS 5). Not used by v5 pages yet. */
export function Slider({ label, value, onChange, min, max, step, format, disabled, ...rest }: SliderProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3 text-small">
        <label htmlFor={id} className="text-foreground">
          {label}
        </label>
        <output htmlFor={id} className="num text-small text-muted-foreground">
          {format ? format(value) : String(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        className="h-6 w-full cursor-pointer accent-primary disabled:cursor-not-allowed pointer-coarse:h-10"
        {...rest}
      />
    </div>
  );
}
