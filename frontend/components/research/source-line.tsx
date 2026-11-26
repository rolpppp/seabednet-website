import Link from "next/link";

type SourceLineProps = {
  runs: string[];
  split: "test" | "val";
  seeds?: number;
  dataset?: string;
  href?: string;
};

/**
 * DS 9.6: one quiet sentence (13 px, --text-3) under every table and figure, for example
 * "Source: <run> · 3 seeds · JODD test split  Sources & data →". Run IDs are the only mono text.
 */
export function SourceLine({ runs, split, seeds, dataset = "JODD", href = "/results#sources" }: SourceLineProps) {
  return (
    <p className="text-caption text-muted-foreground">
      Source:{" "}
      {runs.map((run, i) => (
        <span key={run}>
          {i > 0 ? ", " : null}
          <span className="text-code">{run}</span>
        </span>
      ))}
      {seeds === undefined ? null : ` · ${seeds} ${seeds === 1 ? "seed" : "seeds"}`}
      {` · ${dataset} ${split} split`}{" "}
      <Link
        href={href}
        className="font-medium text-primary underline decoration-1 underline-offset-4 transition-control hover:text-primary-hover"
      >
        Sources &amp; data →
      </Link>
    </p>
  );
}
