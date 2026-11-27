import { AlertIcon } from "@/components/icons";

/** DS 9.18, FR-015: one plain sentence on what happened and what to do, under the file row. */
export function ProblemMessage({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-2.5 rounded-control bg-notice px-3.5 py-3 text-small text-notice-foreground">
      <AlertIcon className="mt-px size-4.5 shrink-0" />
      {message}
    </p>
  );
}
