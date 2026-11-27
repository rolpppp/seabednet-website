import { ACCEPT_ATTRIBUTE } from "@/lib/predict/config";
import { copy } from "@/lib/predict/copy";
import { formatSize } from "@/lib/predict/file";

type Props = { name: string; size: number; onFiles: (files: FileList | null) => void };

/** DS 10.1: the chosen photo's name (mono) and size, with "Choose another photo" (a text button over a file input). */
export function FileRow({ name, size, onFiles }: Props) {
  return (
    <div data-testid="file-row" className="flex min-h-10 items-center gap-3">
      <span className="min-w-0 truncate text-code text-text-2">{name}</span>
      <span className="shrink-0 text-micro num text-muted-foreground">{formatSize(size)}</span>
      <label className="ml-auto inline-flex min-h-10 shrink-0 cursor-pointer items-center px-1 text-small font-medium text-primary underline decoration-transparent decoration-1 underline-offset-4 transition-control ease-out hover:text-primary-hover hover:decoration-current active:scale-97 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring">
        <input
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          aria-label={copy.chooseAnother}
          className="sr-only"
          onChange={(e) => {
            onFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        {copy.chooseAnother}
      </label>
    </div>
  );
}
