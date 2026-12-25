export default function Loading() {
  return (
    <div className="max-w-4xl flex flex-col gap-5" aria-busy="true">
      <div className="flex items-center gap-3 min-h-[48px]">
        <div className="h-8 w-56 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      </div>
      <div className="h-[104px] rounded-[22px] bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      <div className="flex gap-2.5">
        <div className="h-12 w-36 rounded-full bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div className="h-12 w-36 rounded-full bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
      <div className="h-64 rounded-2xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
    </div>
  )
}
