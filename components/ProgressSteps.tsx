/**
 * Progress while a guide is generated. The server answers once, at the end, and reports no
 * stages, so this shows one honest status and the time waited. It never claims a stage is done.
 */
export function GenerationProgress({ name, elapsedSeconds }: { name: string; elapsedSeconds: number }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:p-5">
      {/* The announced text does not change every second; the counter is for sighted users. */}
      <p role="status" aria-live="polite" className="flex items-center gap-3 text-sm font-medium">
        <span aria-hidden="true" className="skeleton size-2 shrink-0 rounded-full bg-accent" />
        Researching {name ? `${name}\u2019s` : "the app\u2019s"} public documentation and writing your guide…
      </p>
      <p className="pl-5 text-sm text-muted">
        <span aria-hidden="true" className="tabular-nums">
          {elapsedSeconds} s ·{" "}
        </span>
        Usually under a minute.
      </p>
    </div>
  );
}
