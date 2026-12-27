export default function Loading() {
  return (
    <div aria-busy="true">
      <div className="h-8 w-28 mb-5 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
      <div className="h-[52px] max-md:h-[44px] mb-5 rounded-xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
      <div className="list-card">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="row">
            <div className="h-5 w-2/3 rounded bg-neutral-100 dark:bg-white/5 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}
