import Link from "next/link";

type SourceLineProps = {
  runs: string[];
  split: "test" | "val";
  seeds?: number;
  dataset?: string;
  href?: string;
};

/**
 * DS 9.6: one quiet sentence under every table and figure, for example
 * "Source: <run> · 3 seeds · JODD test split  Sources & data →". Run IDs are the only mono text.
 */
export function SourceLine({ runs, split, seeds, dataset = "JODD", href = "/results#sources" }: SourceLineProps) {
  return (
    <p className="text-small text-muted-foreground">
      Source:{" "}
      {runs.map((run, i) => (
        <span key={run}>
          {i > 0 ? ", " : null}
          <span className="font-mono text-code">{run}</span>
        </span>
      ))}
      {seeds === undefined ? null : ` · ${seeds} ${seeds === 1 ? "seed" : "seeds"}`}
      {` · ${dataset} ${split} split`}{" "}
      <Link href={href} className="text-foreground underline decoration-input underline-offset-4">
        Sources &amp; data →
      </Link>
    </p>
  );
}
