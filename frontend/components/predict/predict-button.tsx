type Props = {
  label: string;
  running: boolean;
  disabled: boolean;
  hint: string;
  onPress: () => void;
};

/**
 * DS 9.1, FR-014, FR-016: the page's one primary action, 54 px, the largest target in its column. While running a
 * spinner sits before "Predicting…". The hint line under it reserves its height.
 */
export function PredictButton({ label, running, disabled, hint, onPress }: Props) {
  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        disabled={disabled}
        onClick={onPress}
        className="inline-flex h-13.5 w-full items-center justify-center gap-2.5 rounded-control bg-primary px-5 text-lead font-medium text-primary-foreground shadow-button transition-control ease-out hover:bg-primary-hover hover:shadow-button-hover active:scale-98 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
      >
        {running ? (
          <svg aria-hidden="true" viewBox="0 0 17 17" className="size-4.25 animate-spin">
            <circle cx="8.5" cy="8.5" r="7.3" fill="none" stroke="currentColor" strokeWidth="2.4" opacity=".3" />
            <path d="M8.5 1.2a7.3 7.3 0 0 1 7.3 7.3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        ) : null}
        {label}
      </button>
      <p className="min-h-5 text-center text-caption text-muted-foreground">{hint}</p>
    </div>
  );
}
