export default function Loading() {
  return (
    <div className="max-w-5xl" aria-busy="true">
      <div className="flex items-center justify-between min-h-[48px] max-md:min-h-[44px] mb-4 md:mb-5">
        <div className="h-8 w-40 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
        <div className="h-12 max-md:h-[44px] w-32 rounded-xl bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      </div>
      <div className="h-[52px] max-md:h-[44px] rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse mb-4" />
      <div className="list-card">
        {[1, 2, 3, 4, 5, 6].map((row) => (
          <div key={row} className="row">
            <div className="flex-1 flex flex-col gap-2">
              <div className="h-4 w-1/2 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              <div className="h-3 w-1/3 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
            </div>
            <div className="h-4 w-20 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}
