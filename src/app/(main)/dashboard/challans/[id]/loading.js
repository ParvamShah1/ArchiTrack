import LoadingSpinner from '@/app/components/loading-spinner'

export default function Loading() {
  return (
    <div aria-busy="true">
      <div className="page-top flex items-center gap-3 min-h-[48px] max-md:min-h-[44px] mb-4 max-md:mb-[11px] md:mb-5">
        <div className="h-8 w-48 bg-neutral-200 dark:bg-neutral-800 rounded-lg animate-pulse" />
      </div>
      <div className="h-[66px] w-44 bg-neutral-200 dark:bg-neutral-800 rounded-lg animate-pulse mb-4" />
      <LoadingSpinner />
    </div>
  )
}
