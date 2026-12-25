export default function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center min-h-[400px]" role="status">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-[3px] border-neutral-200 dark:border-neutral-800 border-t-neutral-950 dark:border-t-neutral-50 animate-spin" />
        <p className="text-[15px] text-neutral-600 dark:text-neutral-400">Loading</p>
      </div>
    </div>
  )
}
