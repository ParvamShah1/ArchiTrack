import Link from 'next/link'

// Shared look of the screens outside the dashboard (log in, reset password,
// choose a shop, set up a business, inactive account). The tenant's brand
// colour is not set here, so the main button uses the ArchiTrack lime itself.
export const authField = 'field focus:ring-neutral-950 dark:focus:ring-[#DFFC7F]'
export const authButton = 'btn btn-lg w-full bg-[#DFFC7F] text-[#131315] hover:bg-[#d2f060] disabled:opacity-50'

export default function AuthShell({ title, sub, children }) {
  return (
    <div className="min-h-dvh bg-[#FCFCFA] text-[#131315] dark:bg-[#131315] dark:text-[#FAFAFA]">
      <div className="mx-auto w-full max-w-[420px] px-5 pt-10 md:pt-20 pb-[max(2rem,env(safe-area-inset-bottom))] flex flex-col gap-4">
        <Link href="/" className="self-start flex items-center gap-2.5 min-h-[44px] mb-2 font-semibold hover:opacity-80 transition-opacity">
          <span className="grid place-items-center shrink-0 w-[34px] h-[34px] rounded-[9px] bg-[#131315] dark:bg-[#2A2A2F]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architrack-mark.png" alt="" className="w-5 h-5 object-contain" />
          </span>
          ArchiTrack
        </Link>
        <header>
          <h1 className="page-title">{title}</h1>
          {sub && <p className="muted mt-1">{sub}</p>}
        </header>
        {children}
      </div>
    </div>
  )
}
