import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

/**
 * Top of a screen: optional back arrow, title, a line under it, and actions
 * on the right (round .btn-icon buttons or one .btn).
 *   <ScreenHeader back="/dashboard/customers" title="New customer" />
 */
export default function ScreenHeader({ back, backLabel = 'Back', title, sub, children }) {
  return (
    <header className="flex items-center gap-2 min-h-[48px] mb-4 md:mb-5 print:hidden">
      {back && (
        <Link href={back} aria-label={backLabel} className="btn-icon-plain -ml-3">
          <ArrowLeft size={24} />
        </Link>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>}
    </header>
  )
}
