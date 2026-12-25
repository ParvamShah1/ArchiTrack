import LoadingSpinner from '@/app/components/loading-spinner'

export default function Loading() {
  return (
    <div>
      <div className="h-8 w-40 mb-5 bg-neutral-100 dark:bg-neutral-800 rounded-lg animate-pulse" />
      <LoadingSpinner />
    </div>
  )
}
