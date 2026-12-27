import Link from 'next/link'

// Shared look of the screens outside the dashboard (log in, reset password,
// choose a shop, set up a business, inactive account). The tenant's brand
// colour is not set here, so the main button uses the ArchiTrack lime itself.
export const authField = 'field focus:ring-neutral-950 dark:focus:ring-[#DFFC7F] placeholder:font-semibold placeholder:text-neutral-500'
export const authButton = 'btn btn-lg w-full bg-[#DFFC7F] text-[#131315] hover:bg-[#d2f060] disabled:bg-neutral-100 disabled:text-neutral-600 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-400'
// The quieter button under the main one
export const authButtonSoft = 'btn w-full h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] bg-[#EFF9CB] text-[#131315] hover:bg-[#e4f2b4] dark:bg-white/10 dark:text-neutral-50 dark:hover:bg-white/15'

const chevron = (
  <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 5l-7 7 7 7" />
  </svg>
)

/** `back`: a path, or a function for screens that switch in place. */
export default function AuthShell({ title, sub, back, backLabel = 'Back', children }) {
  return (
    <div className="min-h-dvh bg-[#FCFCFA] text-[#131315] dark:bg-[#131315] dark:text-[#FAFAFA]">
      <div className="mx-auto w-full max-w-[420px] px-5 pt-[max(1.5rem,env(safe-area-inset-top))] max-md:pt-[calc(8px+env(safe-area-inset-top))] md:pt-20 pb-[max(2rem,env(safe-area-inset-bottom))] has-[.action-bar]:pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:has-[.action-bar]:pb-8 min-h-dvh md:min-h-0 flex flex-col gap-4">
        {/* Phone: at the foot of the screen, so the title comes first */}
        <Link href="/" className="order-last mt-auto self-center md:order-none md:mt-0 md:self-start flex items-center gap-2.5 min-h-[44px] font-semibold hover:opacity-80 transition-opacity">
          <span className="grid place-items-center shrink-0 w-[34px] h-[34px] rounded-[9px] bg-[#131315] dark:bg-[#2A2A2F]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architrack-mark.png" alt="" className="w-5 h-5 object-contain" />
          </span>
          ArchiTrack
        </Link>
        <header className="page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px]">
          {typeof back === 'string' && <Link href={back} aria-label={backLabel} className="btn-icon-plain -ml-3">{chevron}</Link>}
          {typeof back === 'function' && <button type="button" onClick={back} aria-label={backLabel} className="btn-icon-plain -ml-3">{chevron}</button>}
          <h1 className="page-title flex-1 min-w-0">{title}</h1>
        </header>
        {sub && <p className="muted">{sub}</p>}
        {children}
      </div>
    </div>
  )
}
