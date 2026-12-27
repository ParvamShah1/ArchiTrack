export default function Loading() {
  return (
    <div>
      <div className="h-9 w-40 bg-neutral-100 dark:bg-neutral-800 rounded-lg animate-pulse mb-5" />
      <div className="h-[52px] max-md:h-[44px] bg-neutral-100 dark:bg-neutral-800 rounded-xl animate-pulse mb-4" />
      <div className="card px-4 divide-y divide-neutral-100 dark:divide-neutral-800">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center justify-between min-h-[64px] max-md:min-h-[54px]">
            <div className="h-5 w-28 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
            <div className="h-5 w-14 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}
