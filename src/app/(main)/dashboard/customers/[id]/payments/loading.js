export default function Loading() {
  return (
    <div className="max-w-4xl flex flex-col gap-5" aria-busy="true">
      <div className="page-top flex items-center gap-3 min-h-[48px] max-md:min-h-[44px]">
        <div className="h-8 w-56 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      </div>
      <div className="h-[104px] rounded-[20px] max-md:rounded-[16px] bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
      <div className="flex gap-2.5">
        <div className="h-12 max-md:h-[44px] w-36 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div className="h-12 max-md:h-[44px] w-36 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
      <div className="h-64 rounded-2xl max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
    </div>
  )
}
