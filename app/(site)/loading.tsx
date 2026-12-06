/** Shown while a page is loading during navigation. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-6">
      <span className="sr-only">Loading</span>
      <div className="skeleton h-10 w-2/3 max-w-lg" />
      <div className="skeleton h-5 w-full max-w-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-40" />
        ))}
      </div>
    </div>
  );
}
