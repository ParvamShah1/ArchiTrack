import LoadingSpinner from '@/classic/app-components/loading-spinner'

export default function Loading() {
  return (
    <div>
      <div className="mb-8">
        <div className="h-5 w-40 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse mb-4" />
        <div className="h-9 w-56 bg-neutral-200 dark:bg-neutral-700 rounded-lg animate-pulse" />
        <div className="h-5 w-72 bg-neutral-100 dark:bg-neutral-800 rounded mt-2 animate-pulse" />
      </div>
      <LoadingSpinner />
    </div>
  )
}
