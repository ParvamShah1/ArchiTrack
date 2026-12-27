import LoadingSpinner from '@/classic/app-components/loading-spinner'

export default function Loading() {
  return (
    <div>
      <div className="mb-8">
        <div className="h-9 w-48 bg-neutral-200 dark:bg-neutral-700 rounded-lg animate-pulse"></div>
        <div className="h-5 w-64 bg-neutral-100 dark:bg-neutral-800 rounded mt-2 animate-pulse"></div>
      </div>
      <LoadingSpinner />
    </div>
  )
}
