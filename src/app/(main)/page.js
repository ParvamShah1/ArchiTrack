import { Poppins } from 'next/font/google'
import localFont from 'next/font/local'
import Landing from '@/app/components/landing'

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
})

// Handwriting face for the "before" notebook cards only. Caveat (Open Font
// License), kept here because Google sometimes answers a build with a link
// format this Next version can't read, which fails the whole build.
const caveat = localFont({
  src: '../fonts/caveat-latin.woff2',
  weight: '500 600',
  variable: '--font-caveat',
  display: 'swap',
})

// Headings. Agenor Neue by Deepak Dogra (Graphite), Regular and SemiBold.
const agenor = localFont({
  src: [
    { path: '../fonts/agenor-neue-400.woff', weight: '400', style: 'normal' },
    { path: '../fonts/agenor-neue-600.woff', weight: '600', style: 'normal' },
  ],
  variable: '--font-agenor',
  display: 'swap',
})

export const metadata = {
  title: 'ArchiTrack | Shop management for plywood and laminate shops',
  description:
    'Site-wise laminate picks, panel codes, quotations, stock, challans and customer ledgers in one app for plywood, board and laminate shops. Book a free demo.',
}

export default function Page() {
  return (
    <div className={`${poppins.variable} ${caveat.variable} ${agenor.variable}`}>
      <Landing />
    </div>
  )
}
