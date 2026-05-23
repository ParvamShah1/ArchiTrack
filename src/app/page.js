'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import {
  Package, FileText, Users, BarChart3, IndianRupee, ClipboardList,
  ArrowRight, CheckCircle2, LogIn, UserPlus, Sparkles, Play, Menu, X
} from 'lucide-react'

// Warm-tone palette tuned to SwatikPly's brand red
const COLORS = {
  ink: '#2a1614',       // dark warm — text/buttons
  inkHover: '#3a1f1c',  // button hover
  body: '#6b5a52',      // body text
  brand: '#B01C1E',     // existing brand red — heading primary
  accent: '#d99588',    // warm rose — heading accent
  deep: '#5a2820',      // bottom-left text
}

const displayFont = {
  fontFamily: 'var(--font-inter), "Helvetica Neue", Helvetica, Arial, sans-serif',
  letterSpacing: '-0.035em',
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (menuOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  const navLinks = [
    { href: '#features', label: 'Features' },
    { href: '#how', label: 'How it works' },
    { href: '#why', label: 'Why SwatikPly' },
  ]

  return (
    <div className="bg-[#F7F1E8] text-[#2a1614]" style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      {/* ================= HERO ================= */}
      <section className="relative w-full min-h-screen sm:h-screen overflow-hidden">
        {/* Animated backdrop */}
        <div className="absolute inset-0 -z-10 bg-[#F7F1E8]">
          <div className="absolute -top-40 -left-32 w-[620px] h-[620px] rounded-full blur-3xl opacity-70 animate-blob-a" style={{ background: 'radial-gradient(closest-side, #f1c9b0 0%, transparent 70%)' }} />
          <div className="absolute top-1/4 -right-40 w-[560px] h-[560px] rounded-full blur-3xl opacity-60 animate-blob-b" style={{ background: 'radial-gradient(closest-side, #e9b09e 0%, transparent 70%)' }} />
          <div className="absolute -bottom-44 left-1/4 w-[700px] h-[700px] rounded-full blur-3xl opacity-50 animate-blob-c" style={{ background: 'radial-gradient(closest-side, #B01C1E 0%, transparent 70%)' }} />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#F7F1E8]" />
        </div>

        {/* Nav */}
        <nav className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-4 sm:px-6 md:px-10 py-4 sm:py-6">
          <div className="flex items-center gap-2 sm:gap-3 text-[#2a1614]">
            <div className="w-9 h-9 rounded-xl overflow-hidden bg-white/80 backdrop-blur-md border border-white/60 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.jpg" alt="SwatikPly" className="w-full h-full object-cover" />
            </div>
            <span className="text-lg sm:text-xl md:text-2xl font-semibold tracking-tight" style={displayFont}>
              SwatikPly<sup className="text-[10px] sm:text-xs font-medium">TM</sup>
            </span>
          </div>

          {/* Desktop glass pill */}
          <div className="hidden lg:flex items-center gap-1 bg-white/70 backdrop-blur-md rounded-full pl-6 pr-1 py-1 shadow-sm border border-white/60">
            {navLinks.map((link, i) => (
              <a
                key={link.href}
                href={link.href}
                className={`text-sm px-3 py-2 transition-colors ${
                  i === 0 ? 'font-semibold text-[#2a1614]' : 'font-medium text-[#6b5a52] hover:text-[#2a1614]'
                }`}
              >
                {link.label}
              </a>
            ))}
            <Link
              href="/login"
              className="ml-2 bg-[#2a1614] hover:bg-[#3a1f1c] text-white text-sm font-medium px-5 py-2.5 rounded-full transition-colors"
            >
              Try it Live
            </Link>
          </div>

          <div className="flex items-center gap-3 sm:gap-6 text-[#2a1614]">
            <Link href="/login" className="hidden sm:flex items-center gap-2 text-sm font-medium hover:opacity-80 transition-opacity">
              <UserPlus className="w-4 h-4" />
              Sign Me Up!
            </Link>
            <Link href="/login" className="hidden sm:flex items-center gap-2 text-sm font-medium hover:opacity-80 transition-opacity">
              <LogIn className="w-4 h-4" />
              Sign In
            </Link>
            <button
              onClick={() => setMenuOpen(v => !v)}
              className="lg:hidden relative flex items-center justify-center w-10 h-10 rounded-full bg-white/70 backdrop-blur-md border border-white/60 text-[#2a1614] transition-all duration-300 hover:bg-white/90"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              <Menu className={`w-5 h-5 absolute transition-all duration-300 ${menuOpen ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'}`} />
              <X className={`w-5 h-5 absolute transition-all duration-300 ${menuOpen ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'}`} />
            </button>
          </div>
        </nav>

        {/* Mobile overlay */}
        <div
          className={`lg:hidden fixed inset-0 z-20 transition-opacity duration-300 ${menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
          onClick={() => setMenuOpen(false)}
        >
          <div className="absolute inset-0 bg-[#2a1614]/40 backdrop-blur-sm" />
        </div>

        {/* Mobile drawer */}
        <div
          className={`lg:hidden fixed top-0 right-0 bottom-0 z-20 w-[85%] max-w-sm bg-white/95 backdrop-blur-xl shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? 'translate-x-0' : 'translate-x-full'}`}
        >
          <div className="flex flex-col h-full pt-24 px-8 pb-8">
            <div className="flex flex-col gap-1">
              {navLinks.map((link, i) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`text-2xl font-semibold text-[#2a1614] py-4 border-b border-[#2a1614]/10 transition-all duration-500 ${menuOpen ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'}`}
                  style={{ transitionDelay: menuOpen ? `${150 + i * 70}ms` : '0ms' }}
                >
                  {link.label}
                </a>
              ))}
            </div>

            <div
              className={`mt-8 flex flex-col gap-4 transition-all duration-500 ${menuOpen ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'}`}
              style={{ transitionDelay: menuOpen ? '400ms' : '0ms' }}
            >
              <Link href="/login" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-sm font-medium text-[#2a1614] sm:hidden">
                <UserPlus className="w-4 h-4" />
                Sign Me Up!
              </Link>
              <Link href="/login" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-sm font-medium text-[#2a1614] sm:hidden">
                <LogIn className="w-4 h-4" />
                Sign In
              </Link>
              <Link href="/login" onClick={() => setMenuOpen(false)} className="mt-2 bg-[#2a1614] hover:bg-[#3a1f1c] text-white text-sm font-semibold px-5 py-3 rounded-full transition-colors text-center">
                Try it Live
              </Link>
            </div>
          </div>
        </div>

        {/* Hero copy */}
        <div className="relative z-10 flex flex-col items-center text-center pt-24 sm:pt-28 md:pt-32 px-4 sm:px-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/60 backdrop-blur-sm border border-white/70 text-[#5a2820] rounded-full text-xs sm:text-sm font-medium mb-6 sm:mb-8 shadow-sm">
            <span className="w-1.5 h-1.5 bg-[#B01C1E] rounded-full animate-pulse" />
            Built for Plywood &amp; Board Businesses
          </div>

          <h1
            className="font-normal leading-[0.95] text-[#B01C1E] text-[2rem] sm:text-4xl md:text-5xl lg:text-[4.75rem] xl:text-[5.25rem] max-w-5xl"
            style={displayFont}
          >
            Manage your store.{' '}
            <span className="text-[#d99588]">
              Not<br className="hidden sm:block" /> spreadsheets.
            </span>
          </h1>

          <p className="mt-6 sm:mt-8 text-[#6b5a52] text-sm sm:text-base md:text-lg leading-relaxed max-w-md px-2">
            Inventory, challans, customers, payments and sales reports — everything a plywood business needs, in one beautiful app.
          </p>
        </div>

        {/* Bottom-left CTA block */}
        <div className="absolute left-4 right-4 sm:right-auto sm:left-6 md:left-10 bottom-6 sm:bottom-8 md:bottom-10 z-10 max-w-sm">
          <div className="flex items-center gap-2 text-[#5a2820] mb-3">
            <Sparkles className="w-4 h-4" />
            <span className="text-sm font-semibold">
              ChallanEngine<sup className="text-[10px]">TM</sup>
            </span>
          </div>
          <p className="text-[#5a2820]/85 text-xs leading-relaxed mb-6 max-w-xs font-medium">
            From shop floor to dashboard — SwatikPly turns inventory checks, challans and payments into a few taps. No paper registers.
          </p>
          <div className="flex items-center gap-4 flex-wrap">
            <Link
              href="/login"
              className="bg-[#2a1614] hover:bg-[#3a1f1c] text-white text-sm font-semibold px-5 sm:px-6 py-2.5 sm:py-3 rounded-full transition-colors shadow-sm"
            >
              Start Free
            </Link>
            <a href="#features" className="text-[#5a2820] text-sm font-semibold hover:opacity-80 transition-opacity">
              See features.
            </a>
          </div>
        </div>

        {/* Bottom-right demo cue */}
        <div className="hidden sm:flex absolute right-6 md:right-10 bottom-8 md:bottom-10 z-10 items-center gap-2 text-[#2a1614]/80 text-sm">
          <a href="#how" className="flex items-center justify-center w-6 h-6 rounded-full bg-[#2a1614]/15 backdrop-blur-sm hover:bg-[#2a1614]/25 transition-colors">
            <Play className="w-3 h-3 fill-[#2a1614] text-[#2a1614] ml-0.5" />
          </a>
          <a href="#how" className="font-medium hover:opacity-80 transition-opacity">How it works</a>
          <span className="text-[#2a1614]/50">2 min</span>
        </div>
      </section>

      {/* ================= FEATURES ================= */}
      <section id="features" className="px-6 py-24 sm:py-28 bg-[#F7F1E8]">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14 sm:mb-16">
            <p className="text-xs sm:text-sm font-semibold text-[#B01C1E] mb-3 uppercase tracking-wide">Features</p>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight text-[#2a1614] mb-4" style={displayFont}>
              Everything your store needs
            </h2>
            <p className="text-[#6b5a52] max-w-xl mx-auto text-sm sm:text-base">
              Purpose-built for plywood, board, MDF and laminate businesses — by people who understand the workflow.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { icon: Package, title: 'Smart Inventory', desc: 'Track Plywood, Board, MDF & Flexi with auto-generated measurement and thickness combinations. Instant stock updates.' },
              { icon: FileText, title: 'Delivery Challans', desc: 'Create professional challans with GST, transport & labour. Auto-deducts inventory. Print or download as PDF.' },
              { icon: Users, title: 'Customer Management', desc: 'Track customers, their sites and pending payments. Full payment history with date filters.' },
              { icon: IndianRupee, title: 'Payment Tracking', desc: 'Record payments, see pending balances at a glance. Filter by date, month or year. Manager-only access.' },
              { icon: BarChart3, title: 'Sales Reports', desc: 'Drill-down analytics by product type, company or grade. See what sells, when and to whom.' },
              { icon: ClipboardList, title: 'Site & Laminate Tracking', desc: 'Organize customer projects by site. Track laminate selections per room — model, description, notes.' },
            ].map((f) => (
              <div
                key={f.title}
                className="bg-white/70 backdrop-blur-sm rounded-3xl p-6 border border-white/80 hover:border-[#B01C1E]/20 hover:shadow-lg hover:shadow-[#B01C1E]/5 transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-[#B01C1E]/10 text-[#B01C1E] flex items-center justify-center mb-4">
                  <f.icon size={20} />
                </div>
                <h3 className="text-base font-semibold text-[#2a1614] mb-2" style={displayFont}>{f.title}</h3>
                <p className="text-sm text-[#6b5a52] leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= WHY ================= */}
      <section id="why" className="px-6 py-24 sm:py-28 bg-white/40">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-[#B01C1E] mb-3 uppercase tracking-wide">Why SwatikPly</p>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight text-[#2a1614] mb-6 leading-[1.05]" style={displayFont}>
                Built specifically for your <span className="text-[#d99588]">business</span>
              </h2>
              <div className="space-y-5">
                {[
                  { title: 'No generic software', desc: 'Every feature is tailored for plywood and board businesses — from 8x4 sheet measurements to GST challan formats.' },
                  { title: 'Your branding, everywhere', desc: 'Your business name, logo, address and GSTIN appear on every challan. Your brand color themes the entire app.' },
                  { title: 'Role-based access', desc: 'Owner sees everything. Staff manages inventory and challans. Viewers can only browse. Control who sees financial data.' },
                  { title: 'Works on any device', desc: 'Responsive design works on desktop, tablet and phone. Create a challan from the shop floor on your mobile.' },
                ].map((item) => (
                  <div key={item.title} className="flex gap-4">
                    <CheckCircle2 size={20} className="text-[#B01C1E] flex-shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-[#2a1614] mb-1" style={displayFont}>{item.title}</h3>
                      <p className="text-sm text-[#6b5a52] leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Challan preview card */}
            <div className="bg-white rounded-3xl border border-white/80 p-6 shadow-xl shadow-[#2a1614]/5">
              <div className="text-center mb-4 pb-4 border-b border-[#2a1614]/10">
                <div className="w-12 h-12 mx-auto mb-3 rounded-xl overflow-hidden bg-[#F7F1E8] border border-[#2a1614]/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo.jpg" alt="" className="w-full h-full object-cover" />
                </div>
                <p className="font-semibold text-[#B01C1E]" style={displayFont}>Sharma Ply &amp; Laminates</p>
                <p className="text-[10px] text-[#6b5a52] mt-1 tracking-wide">EXCLUSIVE SHOWROOM OF DESIGNER LAMINATES</p>
                <p className="text-[10px] text-[#6b5a52]">Shop No 5, MG Road, Andheri (W), Mumbai</p>
              </div>
              <p className="text-xs font-bold text-center mb-4 text-[#2a1614] tracking-wider">DELIVERY CHALLAN</p>
              <div className="flex justify-between text-xs mb-3 text-[#2a1614]">
                <span>No. <strong>047</strong></span>
                <span>Date <strong>23/05/2026</strong></span>
              </div>
              <p className="text-xs mb-4 text-[#2a1614]">M/s <strong>Rajesh Interiors</strong></p>
              <div className="rounded-xl border border-[#2a1614]/10 overflow-hidden text-[11px] mb-4">
                <div className="grid grid-cols-4 bg-[#F7F1E8] px-2 py-1.5 font-bold border-b border-[#2a1614]/10 text-[#2a1614]">
                  <span className="col-span-2">Description</span><span className="text-center">Qty</span><span className="text-right">Amt</span>
                </div>
                <div className="grid grid-cols-4 px-2 py-1.5 border-b border-[#2a1614]/5 text-[#2a1614]">
                  <span className="col-span-2">Century 8x4 18mm</span><span className="text-center">10</span><span className="text-right">₹24,500</span>
                </div>
                <div className="grid grid-cols-4 px-2 py-1.5 border-b border-[#2a1614]/5 text-[#2a1614]">
                  <span className="col-span-2">MDF Pink 12mm</span><span className="text-center">5</span><span className="text-right">₹8,200</span>
                </div>
                <div className="grid grid-cols-4 px-2 py-2 bg-[#F7F1E8] font-bold text-[#2a1614]">
                  <span className="col-span-3 text-right">Total</span><span className="text-right">₹32,700</span>
                </div>
              </div>
              <div className="flex justify-between text-[10px] text-[#6b5a52]">
                <span>GSTIN: 27AABCU9603R1ZM</span>
                <span>For Sharma Ply &amp; Laminates</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="how" className="px-6 py-24 sm:py-28 bg-[#F7F1E8]">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-xs sm:text-sm font-semibold text-[#B01C1E] mb-3 uppercase tracking-wide">Get Started</p>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight text-[#2a1614] mb-14 sm:mb-16 leading-[1.05]" style={displayFont}>
            Up and running in <span className="text-[#d99588]">2 minutes</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {[
              { step: '1', title: 'Sign Up', desc: 'Create your account with email and password. Free to start.' },
              { step: '2', title: 'Set Up Business', desc: 'Add your business name, logo, address, GSTIN and brand color.' },
              { step: '3', title: 'Start Managing', desc: 'Add companies, track inventory, create challans, manage customers.' },
            ].map((item) => (
              <div key={item.step} className="flex flex-col items-center">
                <div className="w-14 h-14 rounded-2xl bg-[#2a1614] text-white flex items-center justify-center text-xl font-bold mb-4" style={displayFont}>
                  {item.step}
                </div>
                <h3 className="font-semibold text-[#2a1614] mb-2" style={displayFont}>{item.title}</h3>
                <p className="text-sm text-[#6b5a52] max-w-xs">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="px-6 py-24 sm:py-28 bg-[#F7F1E8]">
        <div className="max-w-4xl mx-auto">
          <div className="relative overflow-hidden bg-[#2a1614] rounded-[2rem] p-10 sm:p-16 text-center">
            <div className="absolute -top-20 -right-20 w-[300px] h-[300px] rounded-full blur-3xl opacity-30" style={{ background: 'radial-gradient(closest-side, #B01C1E 0%, transparent 70%)' }} />
            <div className="absolute -bottom-20 -left-20 w-[300px] h-[300px] rounded-full blur-3xl opacity-25" style={{ background: 'radial-gradient(closest-side, #d99588 0%, transparent 70%)' }} />

            <div className="relative">
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-normal text-white mb-4 leading-[1.05]" style={displayFont}>
                Ready to ditch the <span className="text-[#d99588]">register?</span>
              </h2>
              <p className="text-white/70 mb-8 max-w-lg mx-auto text-sm sm:text-base">
                Join plywood businesses across India who manage their entire operation from one app. Set up takes 2 minutes.
              </p>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-8 py-4 bg-white text-[#2a1614] rounded-full text-base font-semibold hover:bg-[#F7F1E8] transition-all active:scale-[0.98]"
              >
                Get Started Free
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="px-6 py-12 border-t border-[#2a1614]/10 bg-[#F7F1E8]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#2a1614]/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.jpg" alt="SwatikPly" className="w-full h-full object-cover" />
            </div>
            <span className="text-sm font-semibold text-[#2a1614]" style={displayFont}>SwatikPly</span>
          </div>
          <p className="text-sm text-[#6b5a52]">
            Built for plywood businesses, with care.
          </p>
        </div>
      </footer>
    </div>
  )
}
