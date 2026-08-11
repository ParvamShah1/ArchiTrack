import { requireModule } from '@/app/actions/modules'
import { MODULES } from '@/lib/modules'
import Link from 'next/link'
import { ArrowLeft, Hammer } from 'lucide-react'

export default async function Page() {
  await requireModule(MODULES.ACCOUNTING)

  return (
    <div>
      <Link
        href="/dashboard/accounting"
        className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
      >
        <ArrowLeft size={20} />
        Back to Accounting
      </Link>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand mb-8">Credit Notes</h1>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-12 text-center">
        <Hammer size={40} className="mx-auto text-neutral-400 dark:text-neutral-500 mb-4" />
        <p className="text-neutral-600 dark:text-neutral-400 text-lg">Coming soon</p>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          This part of the accounting module is being built.
        </p>
      </div>
    </div>
  )
}
