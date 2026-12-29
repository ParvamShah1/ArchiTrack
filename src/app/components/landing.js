'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Menu, X, Play, Volume2, VolumeX, Plus, Search } from 'lucide-react'
import Modal from '@/components/modal'

// Palette shared with the marketing kit
const C = {
  bg: '#0F0F11',
  surface: '#17171A',
  line: 'rgba(255,255,255,0.08)',
  text: '#FAFAFA',
  body: '#C9C7C7',
  muted: '#8B8B90',
  lime: '#DFFC7F',
}

const font = { fontFamily: 'var(--font-poppins), "Helvetica Neue", Arial, sans-serif' }
// Headings use Agenor Neue, which only ships in 400 and 600
const display = {
  fontFamily: 'var(--font-agenor), var(--font-poppins), "Helvetica Neue", Arial, sans-serif',
  fontWeight: 600,
  letterSpacing: '-0.025em',
}
const hand = { fontFamily: 'var(--font-caveat), "Comic Sans MS", cursive' }

const PHONE_DISPLAY = '+91 91677 44522'
const PHONE_TEL = '+919167744522'
const EMAIL = 'parvashah2121@gmail.com'
const waLink = (text) => `https://wa.me/919167744522?text=${encodeURIComponent(text)}`
const DEMO_LINK = waLink("Hi, I'd like a free demo of ArchiTrack for my shop.")
const WHOLESALE_LINK = waLink("Hi, I run a wholesale business. I'd like to know about ArchiTrack's features for wholesalers.")

// One entry per video in /public/landing (from the marketing kit's feature ads)
const FEATURES = [
  {
    id: 'sites',
    title: 'Sites',
    tag: 'Room-wise laminate picks',
    body: "Every site of a customer, with each room's laminate and its sample photo. When he calls to ask what went in the living room, open the site and send him the PDF on WhatsApp.",
    points: ['Room-wise picks with photos', 'Site PDF to the customer in one tap'],
  },
  {
    id: 'code-to-code',
    title: 'Code to Code',
    tag: 'Every panel code in one table',
    body: 'Panel no., design code, category, sales and purchase price and wholesaler sit in one table. Search any code, or import your Excel list in one go.',
    points: ['Orders go to the wholesaler on WhatsApp, already typed', 'One cart per wholesaler'],
  },
  {
    id: 'quotations',
    title: 'Quotations',
    tag: 'Quotes with the laminate photos',
    body: 'Discount any line in ₹ or %, and the GST and totals are worked out for you. Send the PDF on WhatsApp, and when the customer says yes, turn the quote into a challan.',
    points: ['Laminate photos on the quote', 'Converts to a challan in one tap'],
  },
  {
    id: 'inventory',
    title: 'Inventory',
    tag: 'Size × thickness stock grid',
    body: 'A grid per company for Plywood, Board, MDF and Flexi. Make a challan for 10 sheets of 18mm and the count drops from 47 to 37, with nobody walking to the godown.',
    points: ['Fix a count in seconds', 'More than one godown? Move stock between them'],
  },
  {
    id: 'challans',
    title: 'Challans',
    tag: 'A challan in seconds',
    body: 'Pick the customer, add items from stock and tap Create Challan. It prints with your shop name and GSTIN, remembers the last rate you gave, and takes the sheets off stock.',
    points: ['Your name and GSTIN on the print', 'Stock updates when the challan is made'],
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    tag: 'Sales and dues at a glance',
    body: "This month's sales and pending payments, each laminate category's share of the panels you ordered, and your most-ordered designs.",
    points: ['Category share of panels ordered', 'Sales reports by product, company and size'],
  },
  {
    id: 'customers',
    title: 'Customers',
    tag: 'Ledgers your customers can read',
    body: 'Billed, paid and pending for every customer. Open one site for its own ledger, or pick This Month and the old balance carries forward as the opening balance.',
    points: ['Site-wise and period ledgers', 'Ledger PDF on WhatsApp'],
  },
  {
    id: 'purchases',
    title: 'Purchases',
    tag: 'What you owe each supplier',
    body: "Log each supplier bill against the creditor and the rates fill in from their price list. You get an A5 receipt as a PDF or print, and the amount you still owe, to the rupee.",
    points: ['Rates from the price list', 'Pending per creditor: purchased minus paid'],
  },
  {
    id: 'settings',
    title: 'Settings',
    tag: 'Your brand, your sizes, your staff',
    body: 'Your logo, name and GSTIN on challans, quotes and receipts. Your own sizes and thicknesses build the stock grid, and staff get their own login without the money pages.',
    points: ['Logo and brand colour', 'Staff roles'],
  },
]

const BEFORE_AFTER = [
  {
    job: 'Site selections',
    before: '"Which laminate did we pick for the living room?" Flip through old notebooks.',
    after: "Open the site and every room's pick is there with its sample photo. The PDF goes to the customer on WhatsApp.",
  },
  {
    job: 'Challans',
    before: 'Carbon challan book. Totals added by hand, rate written from memory.',
    after: 'Pick the customer and the stock, tap Create Challan. It prints clean with your GSTIN and the stock goes 47 → 37 by itself.',
  },
  {
    job: 'Stock',
    before: '"How many 18mm left?" Someone walks to the godown to count.',
    after: 'The size × thickness grid shows every sheet by company before the customer finishes asking.',
  },
  {
    job: 'Payments',
    before: 'Kapoor paid?? ✓ / ✗  Check the ledger book, then call to ask.',
    after: 'Billed, paid and pending for every customer and every site, with last month carried forward.',
  },
  {
    job: 'Wholesaler orders',
    before: 'Type every code and quantity into WhatsApp, one wholesaler at a time.',
    after: 'Build the order by panel code. Send Order via WhatsApp and the codes, quantities and totals are already typed.',
  },
]

const PLANS = [
  { label: '3 months', price: '5,999', perMonth: 'about ₹2,000 a month' },
  { label: '6 months', price: '9,999', perMonth: 'about ₹1,667 a month' },
  { label: '1 year', price: '16,999', perMonth: 'about ₹1,417 a month', best: true },
]

const FAQS = [
  { q: 'Do I need a computer?', a: 'No. ArchiTrack runs on your phone, and you can add it to your home screen so it opens like an app. A computer works too, with the same data on both.' },
  { q: 'Can my staff use it?', a: 'Yes. Invite them by email and they set their own password. Staff do the daily work without seeing the money pages or deleting anything.' },
  { q: 'Is my data private?', a: "Each business's data is kept separate, and only the people you invite can log in." },
  { q: 'Does it handle GST?', a: 'Yes. Add CGST and SGST on challans, quotations and purchase bills, and your GSTIN prints on them.' },
  { q: 'How do I get started?', a: 'Book a free demo on WhatsApp or by phone. We walk you through the app and get your shop set up.' },
]

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function Reveal({ children, className = '', delay = 0 }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setShown(true); io.disconnect() }
    }, { rootMargin: '0px 0px -8% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div
      ref={ref}
      className={`${className} transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 motion-reduce:opacity-100 motion-reduce:translate-y-0'}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}

function Eyebrow({ children, className = '' }) {
  return (
    <p className={`text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#DFFC7F] ${className}`}>
      {children}
    </p>
  )
}

function DemoButton({ className = '', children = 'Book a free demo', size = 'md' }) {
  const pad = size === 'lg' ? 'px-7 py-4 text-base' : 'px-5 py-3 text-sm'
  return (
    <a
      href={DEMO_LINK}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#DFFC7F] font-semibold text-[#0F0F11] transition-all hover:bg-[#d0f05f] hover:shadow-[0_0_40px_-8px_rgba(223,252,127,0.7)] active:scale-[0.98] min-h-[44px] ${pad} ${className}`}
    >
      {children}
      <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" />
    </a>
  )
}

/* ------------------------------------------------------------------ */
/* Hero demo video                                                     */
/* ------------------------------------------------------------------ */

function Paper({ className = '', style, children }) {
  return (
    <div
      className={`absolute rounded-[6px] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.75)] ${className}`}
      style={style}
    >
      {children}
    </div>
  )
}

function HeroCollage({ onWatch }) {
  const ruled = {
    backgroundColor: '#F4EEDC',
    backgroundImage: 'repeating-linear-gradient(transparent 0 21px, rgba(60,90,160,0.22) 21px 22px)',
  }
  return (
    <div className="relative mx-auto w-full max-w-[540px] h-[470px] sm:h-[600px]">
      {/* Notebook page */}
      <Paper className="left-0 top-[4%] w-[47%] -rotate-[8deg] px-4 py-3 text-[#2B3A67]" style={ruled}>
        <span className="absolute left-3 top-0 bottom-0 w-px bg-[#E07070]/60" />
        <div className="pl-3 whitespace-nowrap overflow-hidden text-[13px] sm:text-[16px] xl:text-[17px] leading-[22px]" style={hand}>
          <p>12/10 Rajesh · Ply ×10</p>
          <p>13/10 Patel · MDF ×25</p>
          <p>14/10 Kapoor · 1021 SF</p>
          <p>Stock 8×4: <s className="text-[#C0392B]">47</s> <span className="text-[#C0392B]">37? 40??</span></p>
          <p>Kapoor paid?? ✓ / ✗</p>
        </div>
      </Paper>

      {/* Carbon challan */}
      <Paper className="right-0 top-0 w-[45%] rotate-[7deg] bg-[#F6D9DE] px-4 pt-4 pb-3 text-[#2B3A67]">
        <p className="whitespace-nowrap text-center text-[9px] sm:text-[11px] font-bold tracking-[0.12em] text-[#A3122A]" style={font}>DELIVERY CHALLAN</p>
        <div className="mt-2 flex justify-between text-[10px] sm:text-[11px] text-[#A3122A]" style={font}>
          <span>No. <b>047</b></span><span>Date 14/10</span>
        </div>
        <div className="mt-1 whitespace-nowrap text-[13px] sm:text-[15px] xl:text-[16px] leading-[22px]" style={hand}>
          <p><span className="text-[#A3122A] text-[11px]" style={font}>M/s </span>Modern Furn.</p>
          <p className="flex justify-between border-b border-[#A3122A]/25"><span>Board 8×4 19mm</span><span>8</span></p>
          <p className="flex justify-between border-b border-[#A3122A]/25"><span>MDF Pink 6mm</span><span>12</span></p>
          <p className="text-[#C0392B]">Rate??</p>
        </div>
      </Paper>

      {/* Sticky note */}
      <Paper className="left-[3%] bottom-[3%] w-[37%] -rotate-[5deg] bg-[#F7D96B] px-4 py-4 text-[#2B2B2B]">
        <div className="text-[14px] sm:text-[18px] leading-[24px]" style={hand}>
          <p>8×4 18mm left?</p>
          <p className="text-[#C0392B]">47? 37? 40??</p>
          <p>Call Mehta!!</p>
        </div>
      </Paper>

      {/* WhatsApp chats */}
      <Paper className="right-[1%] bottom-[7%] w-[44%] rotate-[5deg] bg-[#111B21] px-3 py-3 text-white" style={font}>
        <p className="text-[11px] font-semibold">WhatsApp</p>
        {[
          ['RI', 'Rajesh Interiors', 'Rate for 1021 SF?', 3],
          ['PC', 'Patel Construction', 'Where is my challan??', 12],
          ['KH', 'Kapoor Homes', 'Payment done, check', 2],
        ].map(([ini, name, msg, n]) => (
          <div key={name} className="mt-2 flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#DFFC7F] text-[8px] font-bold text-[#111]">{ini}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[10px] font-semibold">{name}</span>
              <span className="block truncate text-[9px] text-white/55">{msg}</span>
            </span>
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#25D366] px-1 text-[8px] font-bold text-[#111]">{n}</span>
          </div>
        ))}
      </Paper>

      {/* The app, on top of all of it */}
      <div className="absolute left-1/2 top-1/2 z-10 w-[52%] max-w-[260px] -translate-x-1/2 -translate-y-1/2">
        <div className="rounded-[2.2rem] border border-white/15 bg-[#050505] p-[6px] shadow-[0_50px_90px_-20px_rgba(0,0,0,0.95)]">
          <div className="relative aspect-[9/16] overflow-hidden rounded-[1.8rem] bg-black">
            <video
              className="h-full w-full object-cover"
              src="/landing/demo-9x16.mp4#t=7.5"
              autoPlay
              muted
              playsInline
              preload="metadata"
              onEnded={e => { const v = e.currentTarget; v.currentTime = 7.5; v.play().catch(() => {}) }}
            />
            <button
              type="button"
              onClick={onWatch}
              className="absolute inset-x-3 bottom-3 flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-black/65 text-xs font-semibold text-white backdrop-blur hover:bg-black/80"
            >
              <Play size={12} fill="currentColor" /> Watch with sound
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function DemoModal({ onClose }) {
  return (
    <Modal onClose={onClose} panelClassName="relative w-full max-w-5xl">
      <button
        type="button"
        onClick={onClose}
        className="absolute -top-12 right-0 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        aria-label="Close video"
      >
        <X size={20} />
      </button>
      <video
        className="aspect-video w-full rounded-2xl bg-black"
        src="/landing/demo-16x9.mp4"
        poster="/landing/demo-16x9.jpg"
        controls
        autoPlay
        playsInline
      />
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Feature tour: one short video per feature                           */
/* ------------------------------------------------------------------ */

function FeatureTour() {
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true)
  const [inView, setInView] = useState(false)
  const [progress, setProgress] = useState(0)
  const sectionRef = useRef(null)
  const videoRef = useRef(null)
  const chipsRef = useRef(null)

  const f = FEATURES[active]

  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Play only while the section is on screen
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.muted = muted
    if (inView) v.play().catch(() => {})
    else v.pause()
  }, [inView, active, muted])

  // Keep the active chip visible on phones without moving the page
  useEffect(() => {
    const box = chipsRef.current
    const chip = box?.children[active]
    if (!box || !chip) return
    box.scrollTo({ left: chip.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' })
  }, [active])

  const select = (i) => { setActive(i); setProgress(0) }

  return (
    <section id="features" ref={sectionRef} className="relative scroll-mt-20 border-t border-white/5 px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <Eyebrow>Feature tour</Eyebrow>
          <h2 className="mt-3 text-3xl sm:text-5xl font-bold leading-[1.05] text-[#FAFAFA]" style={display}>
            Watch each feature <span className="text-[#DFFC7F]">in about 20 seconds</span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-[#C9C7C7]">
            Nine short videos, each showing a job from the shop counter and the screens that handle it. Pick one, or let them play in order.
          </p>
        </Reveal>

        {/* Phone: chips */}
        <div
          ref={chipsRef}
          className="lg:hidden -mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {FEATURES.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => select(i)}
              className={`shrink-0 rounded-full border px-4 min-h-[40px] text-sm font-medium transition-colors ${i === active ? 'border-[#DFFC7F] bg-[#DFFC7F] text-[#0F0F11]' : 'border-white/10 bg-white/[0.03] text-[#C9C7C7]'}`}
            >
              {item.title}
            </button>
          ))}
        </div>

        <div className="mt-6 lg:mt-14 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-8 lg:gap-16 items-start">
          {/* Desktop: list */}
          <div className="hidden lg:block">
            <ol className="divide-y divide-white/5 border-y border-white/5">
              {FEATURES.map((item, i) => {
                const on = i === active
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => select(i)}
                      className={`w-full text-left py-4 pl-4 pr-2 transition-colors relative ${on ? 'bg-white/[0.03]' : 'hover:bg-white/[0.02]'}`}
                      aria-current={on ? 'true' : undefined}
                    >
                      <span className={`absolute left-0 top-0 bottom-0 w-[3px] rounded-full transition-colors ${on ? 'bg-[#DFFC7F]' : 'bg-transparent'}`} />
                      <div className="flex items-baseline gap-4">
                        <span className={`text-xs tabular-nums ${on ? 'text-[#DFFC7F]' : 'text-[#8B8B90]'}`}>{String(i + 1).padStart(2, '0')}</span>
                        <span className={`text-lg font-semibold ${on ? 'text-[#FAFAFA]' : 'text-[#C9C7C7]'}`} style={display}>{item.title}</span>
                        <span className="text-sm text-[#8B8B90] truncate">{item.tag}</span>
                      </div>
                      <div className={`grid transition-[grid-template-rows,opacity] duration-500 ${on ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                        <div className="overflow-hidden">
                          <p className="pl-9 pt-3 text-[15px] leading-relaxed text-[#C9C7C7]">{item.body}</p>
                          <ul className="pl-9 pt-3 flex flex-wrap gap-x-5 gap-y-1.5">
                            {item.points.map(p => (
                              <li key={p} className="inline-flex items-center gap-2 text-[13px] text-[#E8F9B0]">
                                <span className="h-1.5 w-1.5 bg-[#DFFC7F]" /> {p}
                              </li>
                            ))}
                          </ul>
                          <div className="ml-9 mt-4 h-[2px] rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full bg-[#DFFC7F] transition-[width] duration-200 ease-linear" style={{ width: `${on ? progress * 100 : 0}%` }} />
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>

          {/* Phone frame with the active video */}
          <div className="mx-auto w-full max-w-[280px] sm:max-w-[300px] lg:sticky lg:top-24">
            <div className="relative">
              <div className="absolute -inset-8 rounded-[3rem] bg-[#DFFC7F]/15 blur-3xl pointer-events-none" />
              <div className="relative rounded-[2.4rem] border border-white/10 bg-[#0A0A0B] p-2 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.9)]">
                <div className="relative aspect-[9/16] overflow-hidden rounded-[1.9rem] bg-black">
                  <video
                    key={f.id}
                    ref={videoRef}
                    className="h-full w-full object-cover"
                    src={`/landing/${f.id}.mp4`}
                    poster={`/landing/${f.id}.jpg`}
                    muted
                    playsInline
                    preload="metadata"
                    onTimeUpdate={e => {
                      const v = e.currentTarget
                      if (v.duration) setProgress(v.currentTime / v.duration)
                    }}
                    onEnded={() => select((active + 1) % FEATURES.length)}
                  />
                  <button
                    type="button"
                    onClick={() => setMuted(m => !m)}
                    className="absolute right-3 top-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-black/60 px-3 text-xs font-medium text-white backdrop-blur hover:bg-black/80"
                    aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
                  >
                    {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    {muted ? 'Sound off' : 'Sound on'}
                  </button>
                </div>
              </div>
            </div>
            {/* progress on phones */}
            <div className="lg:hidden mt-4 h-[2px] rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-[#DFFC7F] transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>

          {/* Phone: text for the active feature */}
          <div className="lg:hidden">
            <p className="text-xs uppercase tracking-[0.2em] text-[#8B8B90]">{String(active + 1).padStart(2, '0')} / {FEATURES.length}</p>
            <h3 className="mt-2 text-2xl font-bold text-[#FAFAFA]" style={display}>{f.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-[#C9C7C7]">{f.body}</p>
            <ul className="mt-4 space-y-2">
              {f.points.map(p => (
                <li key={p} className="flex items-center gap-3 text-sm text-[#E8F9B0]">
                  <span className="h-1.5 w-1.5 shrink-0 bg-[#DFFC7F]" /> {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const [openFaq, setOpenFaq] = useState(0)
  const [showBar, setShowBar] = useState(false)
  const [wsClosed, setWsClosed] = useState(false)

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  useEffect(() => {
    const onScroll = () => {
      const nearEnd = window.innerHeight + window.scrollY > document.body.scrollHeight - 700
      setShowBar(window.scrollY > 700 && !nearEnd)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const navLinks = [
    { href: '#features', label: 'Features' },
    { href: '#why', label: 'Why switch' },
    { href: '#pricing', label: 'Pricing' },
    { href: '#faq', label: 'FAQ' },
  ]

  return (
    <div className="min-h-screen bg-[#0F0F11] text-[#FAFAFA] antialiased overflow-x-clip" style={font}>
      {/* ===================== NAV ===================== */}
      <nav className="sticky top-0 z-40 border-b border-white/5 bg-[#0F0F11]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-10 py-3">
          <Link href="/" className="flex items-center" aria-label="ArchiTrack home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-9 sm:h-11 w-auto" />
          </Link>
          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map(l => (
              <a key={l.href} href={l.href} className="text-sm text-[#C9C7C7] transition-colors hover:text-[#FAFAFA]">{l.label}</a>
            ))}
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/login" className="hidden sm:inline-flex min-h-[44px] items-center px-3 text-sm font-medium text-[#C9C7C7] hover:text-[#FAFAFA]">
              Sign in
            </Link>
            <DemoButton className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={() => setMenuOpen(v => !v)}
              className="lg:hidden flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      <div className={`lg:hidden fixed inset-0 z-30 transition-opacity duration-300 ${menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
        <div className={`absolute right-0 top-0 bottom-0 w-[85%] max-w-sm border-l border-white/10 bg-[#0F0F11] px-6 pt-24 pb-[max(2rem,env(safe-area-inset-bottom))] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          {navLinks.map(l => (
            <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className="block border-b border-white/5 py-4 text-2xl font-semibold" style={display}>
              {l.label}
            </a>
          ))}
          <div className="mt-8 flex flex-col gap-3">
            <DemoButton />
            <Link href="/login" onClick={() => setMenuOpen(false)} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/15 text-sm font-semibold">
              Sign in
            </Link>
          </div>
        </div>
      </div>

      {/* ===================== HERO ===================== */}
      <header className="relative px-4 sm:px-6 lg:px-10 pt-10 sm:pt-16 pb-20 sm:pb-28">
        <div className="mx-auto grid max-w-7xl grid-cols-1 lg:grid-cols-[1.2fr_1fr] items-center gap-14 lg:gap-8">
          <div>
            <Reveal delay={80}>
              <h1 className="text-[2.6rem] leading-[1] sm:text-[4.25rem] lg:text-[3.5rem] xl:text-[4.4rem] font-bold" style={display}>
                Your complete showroom,
                <br />
                <span className="text-[#DFFC7F]">in one app.</span>
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="mt-7 max-w-xl text-base sm:text-lg leading-relaxed text-[#C9C7C7]">
                Save every site&apos;s laminate picks, find any panel code, make quotations and challans, and see who owes you what.
                Stock updates when you make a challan, and every PDF goes to WhatsApp from your phone&apos;s share sheet.
              </p>
            </Reveal>
            <Reveal delay={240}>
              <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-6">
                <DemoButton size="lg" />
                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="group inline-flex min-h-[44px] items-center justify-center gap-3 text-base font-semibold"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 transition-colors group-hover:border-[#DFFC7F] group-hover:text-[#DFFC7F]">
                    <Play size={15} className="ml-0.5" fill="currentColor" />
                  </span>
                  <span className="whitespace-nowrap underline decoration-white/25 underline-offset-[6px] group-hover:decoration-[#DFFC7F]">Watch the 35-second demo</span>
                </button>
              </div>
            </Reveal>
            <Reveal delay={300}>
              <p className="mt-10 max-w-md border-t border-white/10 pt-5 text-sm leading-relaxed text-[#8B8B90]">
                <span className="text-[#FAFAFA]">Used by 20+ showrooms across Mumbai.</span> Runs on your phone and your computer, and the yearly plan works out to about ₹1,417 a month.
              </p>
            </Reveal>
          </div>

          <Reveal delay={200}>
            <HeroCollage onWatch={() => setDemoOpen(true)} />
          </Reveal>
        </div>
      </header>
      {demoOpen && <DemoModal onClose={() => setDemoOpen(false)} />}

      {/* ===================== PROOF ===================== */}
      <section className="border-y border-white/5 px-4 sm:px-6 lg:px-10 py-7 sm:py-8">
        <Reveal className="mx-auto flex max-w-6xl flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-8">
          <p className="flex items-baseline gap-3 sm:gap-4">
            <span className="text-3xl sm:text-4xl leading-none text-[#DFFC7F]" style={display}>20+</span>
            <span className="text-base sm:text-lg text-[#E6E6E6]">showrooms in Mumbai already manage their operations on ArchiTrack.</span>
          </p>
          <a
            href={DEMO_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 text-sm font-semibold text-[#DFFC7F] underline decoration-[#DFFC7F]/40 underline-offset-[6px] hover:decoration-[#DFFC7F]"
          >
            See how they use it <ArrowRight size={15} />
          </a>
        </Reveal>
      </section>

      {/* ===================== BEFORE / AFTER ===================== */}
      <section className="border-t border-white/5 px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl">
          <Reveal className="max-w-2xl">
            <Eyebrow>Notebooks · Challan books · WhatsApp · Memory</Eyebrow>
            <h2 className="mt-3 text-3xl sm:text-5xl font-bold leading-[1.05]" style={display}>
              Five jobs most ply shops <span className="text-[#DFFC7F]">still do on paper</span>
            </h2>
            <p className="mt-4 text-base sm:text-lg text-[#C9C7C7]">
              Same shop, same customers, a much easier day.
            </p>
          </Reveal>

          <div className="mt-12 space-y-4">
            {BEFORE_AFTER.map((row, i) => (
              <Reveal key={row.job} delay={i * 60}>
                <div className="grid grid-cols-1 md:grid-cols-[180px_1fr_1fr] overflow-hidden rounded-2xl border border-white/10 bg-[#141416]">
                  <div className="flex items-center gap-3 border-b md:border-b-0 md:border-r border-white/10 px-5 py-4">
                    <span className="text-xs tabular-nums text-[#8B8B90]">{String(i + 1).padStart(2, '0')}</span>
                    <span className="font-semibold" style={display}>{row.job}</span>
                  </div>
                  <div
                    className="relative px-5 py-4 md:border-r border-white/10 bg-[#F4EEDC] text-[#3A3530]"
                    style={{ backgroundImage: 'repeating-linear-gradient(transparent 0 27px, rgba(60,90,160,0.18) 27px 28px)' }}
                  >
                    <span className="absolute left-3 top-0 bottom-0 w-px bg-[#E07070]/50" />
                    <p className="pl-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9C3B3B]" style={font}>Before</p>
                    <p className="pl-3 mt-1 text-xl leading-7" style={hand}>{row.before}</p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#DFFC7F]">With ArchiTrack</p>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-[#E6E6E6]">{row.after}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== FEATURE TOUR ===================== */}
      <FeatureTour />

      {/* ===================== WHATSAPP BAND ===================== */}
      <section className="border-t border-white/5 px-4 sm:px-6 lg:px-10 py-20 sm:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 lg:grid-cols-[1fr_1fr] items-center gap-12">
          <Reveal>
            <Eyebrow>Sharing</Eyebrow>
            <h2 className="mt-3 text-3xl sm:text-5xl font-bold leading-[1.05]" style={display}>
              Everything goes out <span className="text-[#5BE39A]">on WhatsApp</span>
            </h2>
            <p className="mt-4 max-w-md text-base sm:text-lg text-[#C9C7C7]">
              Tap Share and pick the chat. The customer gets a clean PDF, and the wholesaler gets an order with the codes, quantities and totals already typed.
            </p>
            <ul className="mt-7 space-y-3 text-[15px] text-[#E6E6E6]">
              {['Site selections, room by room', 'Quotations with laminate photos', 'Challans with your GSTIN', 'Customer ledgers', 'Orders to your wholesaler'].map(t => (
                <li key={t} className="flex items-center gap-3">
                  <span className="h-1.5 w-1.5 shrink-0 bg-[#5BE39A]" />{t}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={120}>
            <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0B141A] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.9)]">
              <div className="flex items-center gap-3 bg-[#1F2C34] px-4 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DFFC7F] text-xs font-bold text-[#111]">RI</span>
                <div>
                  <p className="text-sm font-semibold">Rajesh Interiors</p>
                  <p className="text-[11px] text-white/50">online</p>
                </div>
              </div>
              <div
                className="space-y-2.5 px-4 py-5"
                style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)', backgroundSize: '14px 14px' }}
              >
                <p className="mx-auto w-fit rounded-md bg-[#1F2C34] px-2.5 py-1 text-[10px] uppercase tracking-wider text-white/50">Today</p>
                {[
                  ['Site_A-1202_Sunrise_Heights.pdf', '11:02'],
                  ['Quotation_012.pdf', '11:20'],
                  ['Challan_048.pdf', '15:41'],
                  ['Ledger_Rajesh_Interiors.pdf', '18:05'],
                ].map(([file, time]) => (
                  <div key={file} className="ml-auto w-[86%] rounded-xl rounded-tr-sm bg-[#005C4B] p-1.5">
                    <div className="flex items-center gap-2.5 rounded-lg bg-black/15 px-2.5 py-2">
                      <span className="flex h-9 w-7 shrink-0 items-center justify-center rounded-[3px] bg-[#E2453C] text-[8px] font-bold">PDF</span>
                      <span className="min-w-0 truncate text-[13px]">{file}</span>
                    </div>
                    <p className="pr-1 pt-1 text-right text-[10px] text-white/60">{time} <span className="text-[#53BDEB]">✓✓</span></p>
                  </div>
                ))}
                <div className="w-fit max-w-[70%] rounded-xl rounded-tl-sm bg-[#1F2C34] px-3 py-2 text-[13px]">
                  Got it, thanks <span className="ml-2 text-[10px] text-white/45">18:07</span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===================== WHY SWITCH (bento) ===================== */}
      <section id="why" className="scroll-mt-20 border-t border-white/5 px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl">
          <Reveal className="max-w-2xl">
            <Eyebrow>Why shop owners switch</Eyebrow>
            <h2 className="mt-3 text-3xl sm:text-5xl font-bold leading-[1.05]" style={display}>
              Less writing by hand, <span className="text-[#DFFC7F]">and money you can see</span>
            </h2>
          </Reveal>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Maths */}
            <Reveal className="md:col-span-2">
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                <div>
                  <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>01</span>
                  <h3 className="mt-3 text-2xl font-bold" style={display}>The maths, done for you</h3>
                  <p className="mt-2 text-[#C9C7C7]">Amounts, line discounts in ₹ or %, CGST, SGST, transport and round-off are worked out as you add items.</p>
                </div>
                <div className="rounded-2xl bg-white p-4 text-[#1B1B1B] text-[13px] shadow-xl">
                  {[
                    ['Subtotal', '₹45,245.00'],
                    ['CGST (9%)', '₹4,072.05'],
                    ['SGST (9%)', '₹4,072.05'],
                    ['Transport', '₹500.00'],
                    ['Round off', '−₹0.10'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-black/5 py-1.5">
                      <span className="text-black/60">{k}</span><span className="tabular-nums">{v}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex justify-between rounded-lg bg-[#DFFC7F]/60 px-2 py-2 font-bold">
                    <span>Total</span><span className="tabular-nums">₹53,889.00</span>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Money */}
            <Reveal delay={80}>
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8">
                <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>02</span>
                <h3 className="mt-3 text-2xl font-bold" style={display}>Always know your money</h3>
                <p className="mt-2 text-[#C9C7C7]">Who owes you, what you owe suppliers, and this month&apos;s sales.</p>
                <div className="mt-5 space-y-2">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                    <p className="text-xs text-[#8B8B90]">Total billed</p>
                    <p className="text-xl font-bold tabular-nums" style={display}>₹88,250</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-[#25D366]/25 bg-[#25D366]/10 px-4 py-3">
                      <p className="text-xs text-[#8B8B90]">Paid</p>
                      <p className="text-lg font-bold tabular-nums text-[#5BE39A]" style={display}>₹57,600</p>
                    </div>
                    <div className="rounded-xl border border-[#DFFC7F]/30 bg-[#DFFC7F]/10 px-4 py-3">
                      <p className="text-xs text-[#8B8B90]">Pending</p>
                      <p className="text-lg font-bold tabular-nums text-[#DFFC7F]" style={display}>₹30,650</p>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Brand */}
            <Reveal>
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8">
                <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>03</span>
                <h3 className="mt-3 text-2xl font-bold" style={display}>Prints like a big brand</h3>
                <p className="mt-2 text-[#C9C7C7]">Challans and quotes carry your logo, name, address and GSTIN.</p>
                <div className="mt-5 rounded-2xl bg-white p-4 text-center text-[#1B1B1B] shadow-xl">
                  <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-[#C62828] text-xs font-bold text-white">S</div>
                  <p className="mt-2 text-sm font-bold text-[#C62828]">Sharma Ply &amp; Laminates</p>
                  <p className="text-[10px] text-black/50">Shop 4, Timber Market, Mumbai 400 010</p>
                  <p className="mt-2 text-[11px] font-semibold tracking-[0.15em]">DELIVERY CHALLAN</p>
                  <div className="mt-2 flex justify-between text-[10px] text-black/60"><span>No. 048</span><span>GSTIN 27ABCDE1234F1Z5</span></div>
                </div>
              </div>
            </Reveal>

            {/* Search */}
            <Reveal delay={80} className="md:col-span-2">
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                <div>
                  <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>04</span>
                  <h3 className="mt-3 text-2xl font-bold" style={display}>Find anything in seconds</h3>
                  <p className="mt-2 text-[#C9C7C7]">Search any customer by name or phone, or any panel code like 1021 SF, and it&apos;s there.</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0F0F11] p-3">
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-[#8B8B90]">
                    <Search size={15} /> Search by name, phone or code
                  </div>
                  {[
                    { n: 'Kapoor Homes', s: '98201 44556', a: '₹5,000', t: 'pending' },
                    { n: 'Rajesh Interiors', s: 'Site A-1202, Andheri W', a: '₹26,900', t: 'pending' },
                    { n: 'Modern Furniture', s: '99300 21876', a: '₹0', t: 'pending' },
                  ].map(r => (
                    <div key={r.n} className="mt-2 flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
                      <div>
                        <p className="text-sm font-semibold">{r.n}</p>
                        <p className="text-xs text-[#8B8B90]">{r.s}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums text-[#DFFC7F]">{r.a}</p>
                        <p className="text-[10px] uppercase tracking-wider text-[#8B8B90]">{r.t}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>

            {/* Phone */}
            <Reveal>
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8">
                <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>05</span>
                <h3 className="mt-3 text-xl font-bold" style={display}>Runs on your phone</h3>
                <p className="mt-2 text-[#C9C7C7]">Bill at the counter, save picks at the site and check your money at home. Add it to your home screen and it opens like an app, with no app store.</p>
              </div>
            </Reveal>

            <Reveal delay={60}>
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8">
                <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>06</span>
                <h3 className="mt-3 text-xl font-bold" style={display}>Staff see only their work</h3>
                <p className="mt-2 text-[#C9C7C7]">Invite your team by email. Staff handle the day-to-day work without seeing the money pages or deleting anything.</p>
              </div>
            </Reveal>

            <Reveal delay={120}>
              <div className="h-full rounded-3xl border border-white/10 bg-[#141416] p-6 sm:p-8">
                <span className="text-5xl font-bold text-transparent [-webkit-text-stroke:1.5px_#DFFC7F]" style={display}>07</span>
                <h3 className="mt-3 text-xl font-bold" style={display}>Already on Excel?</h3>
                <p className="mt-2 text-[#C9C7C7]">Download the template, fill in your panels and tap Import Excel. Your whole code list comes in at once.</p>
              </div>
            </Reveal>
          </div>
          <p className="mt-6 text-xs text-[#8B8B90]">Names and amounts shown are sample data.</p>
        </div>
      </section>

      {/* ===================== PRICING ===================== */}
      <section id="pricing" className="scroll-mt-20 border-t border-white/5 px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <div className="mx-auto max-w-5xl">
          <Reveal className="text-center">
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-3 text-3xl sm:text-5xl font-bold leading-[1.05]" style={display}>
              Pick a plan after <span className="text-[#DFFC7F]">a free demo</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[#C9C7C7]">Book a free demo first. We walk you through the app and set up your shop on the plan you choose.</p>
          </Reveal>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {PLANS.map((p, i) => (
              <Reveal key={p.label} delay={i * 80}>
                <div className={`relative flex h-full flex-col rounded-3xl p-7 sm:p-8 ${p.best ? 'border-2 border-[#DFFC7F] bg-[#DFFC7F]/[0.05] shadow-[0_0_60px_-15px_rgba(223,252,127,0.5)]' : 'border border-white/10 bg-[#141416]'}`}>
                  {p.best && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-[#DFFC7F] px-4 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0F0F11]">
                      Best value
                    </span>
                  )}
                  <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#C9C7C7]">{p.label}</p>
                  <p className={`mt-4 text-5xl font-bold tabular-nums ${p.best ? 'text-[#DFFC7F]' : ''}`} style={display}>₹{p.price}</p>
                  <p className="mt-2 text-sm text-[#8B8B90]">{p.perMonth}</p>
                  <a
                    href={waLink(`Hi, I'm interested in the ${p.label} ArchiTrack plan. Can I book a demo?`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-8 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-colors ${p.best ? 'bg-[#DFFC7F] text-[#0F0F11] hover:bg-[#d0f05f]' : 'border border-white/15 hover:bg-white/5'}`}
                  >
                    Ask about this plan <ArrowRight size={16} />
                  </a>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-6 text-center text-xs tracking-wide text-[#8B8B90]">T&amp;C apply · Non-refundable</p>
        </div>
      </section>

      {/* ===================== FAQ ===================== */}
      <section id="faq" className="scroll-mt-20 border-t border-white/5 px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-10 lg:gap-16">
          <Reveal>
            <Eyebrow>FAQ</Eyebrow>
            <h2 className="mt-3 text-3xl sm:text-5xl font-bold leading-[1.05]" style={display}>Questions shop owners ask us</h2>
            <p className="mt-4 text-[#C9C7C7]">Anything else, ask us on WhatsApp or in the demo.</p>
          </Reveal>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {FAQS.map((item, i) => {
              const on = openFaq === i
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(on ? -1 : i)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left min-h-[44px]"
                    aria-expanded={on}
                  >
                    <span className="text-lg font-semibold" style={display}>{item.q}</span>
                    <Plus size={20} className={`shrink-0 text-[#DFFC7F] transition-transform duration-300 ${on ? 'rotate-45' : ''}`} />
                  </button>
                  <div className={`grid transition-[grid-template-rows] duration-300 ${on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <p className="overflow-hidden pr-8 text-[15px] leading-relaxed text-[#C9C7C7]">
                      <span className="block pb-5">{item.a}</span>
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ===================== FINAL CTA ===================== */}
      <section id="contact" className="scroll-mt-20 px-4 sm:px-6 lg:px-10 pb-20 sm:pb-28">
        <Reveal className="mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#DFFC7F] px-6 py-14 sm:px-14 sm:py-20 text-[#0F0F11]">
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.12]"
              style={{ backgroundImage: 'radial-gradient(#0F0F11 1px, transparent 1px)', backgroundSize: '18px 18px' }}
            />
            <div className="relative grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-10 items-center">
              <div>
                <h2 className="text-4xl sm:text-6xl font-bold leading-[1.02]" style={display}>
                  Close the notebook.
                  <br />
                  Open ArchiTrack.
                </h2>
                <p className="mt-5 max-w-lg text-base sm:text-lg text-[#0F0F11]/75">
                  Book a free demo and we&apos;ll walk you through the app and get your shop set up. We reply within a working day.
                </p>
                <a
                  href={DEMO_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-8 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0F0F11] px-7 py-4 text-base font-semibold text-[#DFFC7F] transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  Book a free demo on WhatsApp <ArrowRight size={18} />
                </a>
              </div>
              <div className="divide-y divide-[#0F0F11]/15 border-y border-[#0F0F11]/15">
                {[
                  { label: 'Call', value: PHONE_DISPLAY, href: `tel:${PHONE_TEL}` },
                  { label: 'Email', value: EMAIL, href: `mailto:${EMAIL}` },
                ].map(c => (
                  <a key={c.label} href={c.href} className="group flex items-baseline justify-between gap-4 py-5">
                    <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0F0F11]/55">{c.label}</span>
                    <span className="truncate text-lg sm:text-xl font-semibold underline decoration-[#0F0F11]/25 underline-offset-4 group-hover:decoration-[#0F0F11]">{c.value}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ===================== FOOTER ===================== */}
      <footer className="border-t border-white/5 px-4 sm:px-6 lg:px-10 py-10 pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+5rem))] sm:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-9 w-auto" />
          <div className="flex items-center gap-6 text-sm text-[#8B8B90]">
            <a href="#features" className="hover:text-[#FAFAFA]">Features</a>
            <a href="#pricing" className="hover:text-[#FAFAFA]">Pricing</a>
            <Link href="/login" className="hover:text-[#FAFAFA]">Sign in</Link>
          </div>
          <p className="text-sm text-[#8B8B90]">© {new Date().getFullYear()} ArchiTrack</p>
        </div>
      </footer>

      {/* Wholesaler card: desktop corner card, phone pill above the demo bar */}
      <div
        className={`fixed z-30 left-4 sm:left-6 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] sm:bottom-6 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${showBar && !wsClosed && !menuOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}
        role="complementary"
        aria-label="For wholesalers"
      >
        {/* phone */}
        <div className="sm:hidden flex items-center gap-1 rounded-full border border-white/10 bg-[#1B1B1F]/95 pl-4 pr-1 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.8)] backdrop-blur">
          <a href={WHOLESALE_LINK} target="_blank" rel="noopener noreferrer" className="flex min-h-[40px] items-center gap-2 text-[13px] font-medium">
            Wholesaler? <span className="font-semibold text-[#DFFC7F]">We have more for you</span>
          </a>
          <button type="button" onClick={() => setWsClosed(true)} className="flex h-9 w-9 items-center justify-center text-[#8B8B90]" aria-label="Close">
            <X size={15} />
          </button>
        </div>
        {/* desktop */}
        <div className="relative hidden sm:block w-[300px] rounded-2xl border border-white/10 bg-[#1B1B1F]/95 p-5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] backdrop-blur">
          <button type="button" onClick={() => setWsClosed(true)} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full text-[#8B8B90] hover:text-[#FAFAFA]" aria-label="Close">
            <X size={16} />
          </button>
          <p className="pr-6 text-lg" style={display}>Are you a wholesaler?</p>
          <p className="mt-1.5 text-sm leading-relaxed text-[#C9C7C7]">
            We have extra features built for wholesale businesses. Ask us what they are.
          </p>
          <a
            href={WHOLESALE_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#DFFC7F] underline decoration-[#DFFC7F]/40 underline-offset-[5px] hover:decoration-[#DFFC7F]"
          >
            Talk to us on WhatsApp <ArrowRight size={15} />
          </a>
        </div>
      </div>

      {/* Mobile sticky CTA */}
      <div
        className={`sm:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0F0F11]/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md transition-transform duration-300 ${showBar && !menuOpen ? 'translate-y-0' : 'translate-y-full'}`}
      >
        <DemoButton className="w-full" />
      </div>
    </div>
  )
}
