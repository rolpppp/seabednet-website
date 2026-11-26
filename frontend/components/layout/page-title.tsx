/** The one <h1> per page: h1 scale (DS 5.1), with an optional one-line note in --text-2 under it. */
export function PageTitle({ children, note }: { children: string; note?: string }) {
  return (
    <div className="flex flex-col gap-2 py-8">
      <h1 className="text-h1 text-foreground">{children}</h1>
      {note ? <p className="text-body text-text-2">{note}</p> : null}
    </div>
  );
}
