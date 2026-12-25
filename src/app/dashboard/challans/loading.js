export default function Loading() {
  return (
    <div aria-busy="true">
      <div className="flex items-center justify-between gap-3 min-h-[48px] mb-4 md:mb-5">
        <div className="h-8 w-40 bg-neutral-200 dark:bg-neutral-800 rounded-lg animate-pulse" />
        <div className="h-12 w-32 bg-neutral-200 dark:bg-neutral-800 rounded-full animate-pulse" />
      </div>
      <div className="h-[52px] bg-neutral-100 dark:bg-neutral-800 rounded-full animate-pulse mb-4" />
      <div className="list-card">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="row">
            <div className="flex-1 flex flex-col gap-2">
              <div className="h-4 w-1/2 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
              <div className="h-3.5 w-1/3 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
            </div>
            <div className="h-4 w-20 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}
