import Link from 'next/link'
import { Plus, Search } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'

/**
 * Top of a list screen. Phone: back arrow, title, search button and a short
 * "Add". Computer: no arrow (the tabs above do that job), `children`, then the
 * full button. `deskTitle` replaces the title on a computer; `addShort` is the
 * word on the phone's button.
 */
export default function ListHeader({ title, deskTitle = null, addHref, addLabel, addShort = 'Add', children }) {
  return (
    <div className="md:[&>header>a]:hidden">
      <ScreenHeader back="/dashboard/sell" backLabel="Back to Sell" title={deskTitle ? <><span className="md:hidden">{title}</span><span className="hidden md:inline tabular-nums">{deskTitle}</span></> : title}>
        <Link href="/dashboard/search" prefetch={false} aria-label="Search everything" className="btn-icon md:hidden">
          <Search size={20} />
        </Link>
        {children}
        {addHref && (
          <>
            <Link href={addHref} className="btn btn-primary h-[46px] max-md:h-[44px] gap-1.5 pl-3 pr-4 md:hidden">
              <Plus size={20} />
              {addShort}
            </Link>
            <Link href={addHref} className="btn btn-primary hidden md:inline-flex">
              <Plus size={20} />
              {addLabel}
            </Link>
          </>
        )}
      </ScreenHeader>
    </div>
  )
}
