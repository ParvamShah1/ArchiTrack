import LoadingSpinner from '@/classic/app-components/loading-spinner'

export default function Loading() {
  return (
    <div>
      {/* Header Skeleton */}
      <div className="mb-8">
        <div className="h-9 w-48 bg-neutral-200 dark:bg-neutral-700 rounded-lg animate-pulse"></div>
        <div className="h-5 w-80 bg-neutral-100 dark:bg-neutral-800 rounded mt-2 animate-pulse"></div>
      </div>

      {/* Search Box Skeleton */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 mb-6">
        <div className="h-5 w-32 bg-neutral-200 dark:bg-neutral-700 rounded mb-3 animate-pulse"></div>
        <div className="h-10 bg-neutral-100 dark:bg-neutral-800 rounded-lg animate-pulse"></div>
      </div>

      {/* Content Skeleton */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12">
        <LoadingSpinner />
      </div>
    </div>
  )
}
