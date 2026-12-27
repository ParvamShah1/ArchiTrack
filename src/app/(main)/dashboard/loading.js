// Shown while a dashboard page loads: a title bar and card-shaped blocks.
export default function Loading() {
  return (
    <div className="flex flex-col gap-4 animate-pulse" role="status" aria-label="Loading">
      <div className="h-8 w-44 rounded-lg bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-36 rounded-[20px] max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-11 w-full max-w-sm rounded-xl bg-neutral-100 dark:bg-neutral-800" />
      <div className="h-64 rounded-2xl max-md:rounded-[16px] bg-neutral-100 dark:bg-neutral-800" />
    </div>
  )
}
