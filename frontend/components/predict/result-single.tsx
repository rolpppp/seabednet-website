import { copy } from "@/lib/predict/copy";
import type { ResultView } from "@/lib/predict/finds";
import type { ClassRanks, PredictModel } from "@/lib/predict/types";
import { ResultList } from "./result-list";

type Props = {
  view: ResultView;
  model: PredictModel;
  ranks: ClassRanks;
  showUnsure: boolean;
  active: string | null;
  pin: string | null;
  onHover: (id: string | null) => void;
  onPin: (id: string) => void;
  onToggleUnsure: () => void;
};

/**
 * US2.3–2.7, US3.3, FR-009: the count as a sentence headline (no tile), the kinds, the caption on separate boxes or
 * the note on a one-task model, the list, the unsure toggle and the note on the numbers.
 */
export function ResultSingle({ view, model, ranks, showUnsure, active, pin, onHover, onPin, onToggleUnsure }: Props) {
  const modelNote = !model.drawsMasks ? copy.boxOnlyNote(model.name) : !model.drawsBoxes ? copy.maskOnlyNote(model.name) : null;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex animate-heading-in flex-col gap-2.5">
        <h2 className="flex items-baseline gap-2.5">
          <span className="text-count text-found">{view.count}</span>{" "}
          <span className="text-h4">{copy.headlineUnit(view.count)}</span>
        </h2>
        <p className="text-body text-text-2">{view.sentence}</p>
        {view.caption ? <p className="text-caption text-muted-foreground">{view.caption}</p> : null}
        {modelNote ? <p className="text-caption text-muted-foreground">{modelNote}</p> : null}
      </div>
      {view.finds.length > 0 ? (
        <ResultList finds={view.finds} ranks={ranks} active={active} pin={pin} onHover={onHover} onPin={onPin} />
      ) : null}
      <div className="flex flex-col items-start gap-2">
        {view.unsureCount > 0 ? (
          <button
            type="button"
            onClick={onToggleUnsure}
            className="-mx-1 min-h-10 px-1 text-small font-medium text-primary underline decoration-transparent decoration-1 underline-offset-4 transition-control ease-out hover:text-primary-hover hover:decoration-current active:scale-97"
          >
            {showUnsure ? copy.hideUnsure : copy.showUnsure(view.unsureCount)}
          </button>
        ) : null}
        <p className="text-caption text-muted-foreground">{copy.resultsNote}</p>
      </div>
    </div>
  );
}
