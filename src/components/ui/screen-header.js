import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import PhoneSearch from './phone-search'

/**
 * Top of a screen: optional back arrow, title, a line under it, and actions
 * on the right (round .btn-icon buttons or one .btn).
 * The back arrow doesn't prefetch, to save database requests.
 * `search` adds the round search button on phones.
 *   <ScreenHeader back="/dashboard/customers" title="New customer" />
 */
export default function ScreenHeader({ back, backLabel = 'Back', title, sub, search = false, children }) {
  return (
    <header className="page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px] mb-4 max-md:mb-[11px] md:mb-5 print:hidden">
      {back && (
        <Link href={back} prefetch={false} aria-label={backLabel} className="btn-icon-plain -ml-3">
          <ChevronLeft size={26} />
        </Link>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {(search || children) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {search && <PhoneSearch />}
          {children}
        </div>
      )}
    </header>
  )
}
