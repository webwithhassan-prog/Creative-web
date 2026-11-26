// Shown instantly on navigation while the page's data loads.
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <div className="mb-6 border-b border-rule pb-5">
        <div className="h-7 w-56 max-w-full rounded-sm bg-rule" />
        <div className="mt-2 h-4 w-72 max-w-full rounded-sm bg-rule/70" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="ledger-sheet h-24 rounded-md" />
        ))}
      </div>
      <div className="ledger-sheet rounded-md p-4 sm:p-6">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-rule py-3 last:border-0">
            <div className="h-4 w-24 shrink-0 rounded-sm bg-rule/80" />
            <div className="h-4 flex-1 rounded-sm bg-rule/60" />
            <div className="h-4 w-20 shrink-0 rounded-sm bg-rule/80" />
          </div>
        ))}
      </div>
    </div>
  );
}
