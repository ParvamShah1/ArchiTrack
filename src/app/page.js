'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import {
  Package, FileText, Users, BarChart3, ClipboardList,
  ArrowRight, CheckCircle2, Asterisk, Menu, X, LayoutDashboard, Home,
  ShoppingCart, Building2, Shield, Calendar, Crown, BadgeCheck,
  Mail, Phone
} from 'lucide-react'

// ArchiTrack palette
// #131315 surface / #FAFAFA primary text / #C9C7C7 body / #6B6B6B muted / #DFFC7F accent

const interStyle = { fontFamily: 'var(--font-inter), "Helvetica Neue", Helvetica, Arial, sans-serif' }
const headingStyle = { ...interStyle, letterSpacing: '-0.035em' }

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (menuOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  const navLinks = [
    { href: '#features', label: 'Features' },
    { href: '#why', label: 'Why ArchiTrack' },
    { href: '#pricing', label: 'Pricing' },
    { href: '#contact', label: 'Contact' },
  ]

  return (
    <div className="bg-[#131315] text-[#FAFAFA]" style={interStyle}>
      {/* ===================== NAV ===================== */}
      <nav className="sticky top-0 z-30 bg-[#131315]/80 backdrop-blur-md border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-4 flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-10 sm:h-12 w-auto" />
          </Link>

          {/* Desktop nav */}
          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map(link => (
              <a key={link.href} href={link.href} className="text-sm text-[#C9C7C7] hover:text-[#FAFAFA] transition-colors">
                {link.label}
              </a>
            ))}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-3 sm:gap-5">
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center bg-[#DFFC7F] hover:bg-[#cdee69] text-[#131315] text-sm font-semibold px-5 py-2.5 rounded-full transition-colors"
            >
              Sign in
            </Link>
            <button
              onClick={() => setMenuOpen(v => !v)}
              className="lg:hidden relative flex items-center justify-center w-10 h-10 rounded-full bg-white/5 border border-white/10 text-[#FAFAFA] transition-all hover:bg-white/10"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            >
              <Menu className={`w-5 h-5 absolute transition-all duration-300 ${menuOpen ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'}`} />
              <X className={`w-5 h-5 absolute transition-all duration-300 ${menuOpen ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'}`} />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-20 transition-opacity duration-300 ${menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setMenuOpen(false)}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      </div>
      <div
        className={`lg:hidden fixed top-0 right-0 bottom-0 z-20 w-[85%] max-w-sm bg-[#131315] border-l border-white/10 shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex flex-col h-full pt-24 px-8 pb-8">
          {navLinks.map((link, i) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className={`text-2xl font-semibold text-[#FAFAFA] py-4 border-b border-white/5 transition-all duration-500 ${menuOpen ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'}`}
              style={{ ...headingStyle, transitionDelay: menuOpen ? `${150 + i * 70}ms` : '0ms' }}
            >
              {link.label}
            </a>
          ))}
          <div
            className={`mt-8 flex flex-col gap-3 transition-all duration-500 ${menuOpen ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'}`}
            style={{ transitionDelay: menuOpen ? '400ms' : '0ms' }}
          >
            <Link href="/login" onClick={() => setMenuOpen(false)} className="bg-[#DFFC7F] hover:bg-[#cdee69] text-[#131315] text-sm font-semibold px-5 py-3 rounded-full transition-colors text-center">
              Sign in
            </Link>
          </div>
        </div>
      </div>

      {/* ===================== HERO ===================== */}
      <section className="relative pt-12 sm:pt-16 lg:pt-20 pb-16 sm:pb-20 lg:pb-24 px-4 sm:px-6 lg:px-10 overflow-hidden">
        {/* Soft accent glow */}
        <div className="absolute top-1/2 right-0 -z-0 w-[700px] h-[500px] rounded-full blur-[160px] opacity-25" style={{ background: '#DFFC7F' }} />

        <div className="relative max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[1.05fr_1.15fr] gap-10 lg:gap-12 items-center">
          {/* Left column — text + features + CTAs */}
          <div className="relative z-10">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/5 border border-white/10 rounded-full text-xs sm:text-sm text-[#C9C7C7] mb-6 sm:mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-[#DFFC7F]" />
              Built for interior showrooms. Powered For Growth
            </div>

            {/* Heading */}
            <h1 className="text-[2rem] sm:text-5xl md:text-6xl lg:text-[4.5rem] xl:text-[5rem] font-bold leading-[1.02] text-[#FAFAFA]" style={headingStyle}>
              <span className="block">Carry Your Entire Showroom</span>
              <span className="text-[#DFFC7F]">In Your Pocket</span>
            </h1>

            {/* Sub */}
            <p className="mt-8 sm:mt-10 text-[#C9C7C7] text-base sm:text-lg max-w-md leading-relaxed">
              Inventory, Challans, Customers, Site Details, Panel Codes, Sales Report. Everything an interior showroom needs in one smart software. Replace registers with ArchiTrack.
            </p>

            {/* Feature highlights */}
            <div className="mt-6 sm:mt-8 space-y-3 max-w-md">
              {[
                { icon: BarChart3, title: 'Real-time Insights', desc: 'Make smarter business decisions.' },
                { icon: Shield, title: 'Secure & Reliable', desc: 'Your data is safe, always.' },
              ].map(f => (
                <div key={f.title} className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl border border-[#DFFC7F]/30 bg-[#DFFC7F]/10 text-[#DFFC7F] flex items-center justify-center flex-shrink-0">
                    <f.icon size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#FAFAFA]" style={headingStyle}>{f.title}</p>
                    <p className="text-xs text-[#C9C7C7]">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* CTAs */}
            <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4">
              <Link
                href="#contact"
                className="inline-flex items-center justify-center gap-2 bg-[#DFFC7F] hover:bg-[#cdee69] text-[#131315] text-base font-semibold px-7 py-3.5 rounded-full transition-all active:scale-[0.98]"
              >
                Contact Sales
                <ArrowRight size={18} />
              </Link>
              <a
                href="#pricing"
                className="inline-flex items-center justify-center bg-transparent hover:bg-white/5 text-[#FAFAFA] text-base font-semibold px-7 py-3.5 rounded-full border border-white/15 transition-colors"
              >
                See pricing
              </a>
            </div>
          </div>

          {/* Right column — laptop + phone dashboard preview */}
          <div className="relative lg:-mr-10 xl:-mr-20 mt-2 lg:mt-0">
          {/* Phone mockup — overlaps the laptop's bottom-left corner */}
          <div className="hidden sm:block absolute -left-4 sm:-left-6 lg:-left-10 bottom-0 lg:-bottom-10 z-20 w-[140px] sm:w-[160px] lg:w-[180px] aspect-[9/19] rounded-[2rem] border-[6px] border-[#0a0a0c] bg-[#131315] shadow-[0_30px_60px_-15px_rgba(0,0,0,0.7)]">
            {/* Notch */}
            <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-14 h-3 bg-[#0a0a0c] rounded-full z-10" />

            {/* Screen */}
            <div className="absolute inset-0 rounded-[1.5rem] overflow-hidden flex flex-col">
              {/* Status bar */}
              <div className="flex items-center justify-between px-4 pt-3 pb-1">
                <span className="text-[8px] font-semibold text-[#FAFAFA]">9:41</span>
                <span className="text-[8px] text-[#FAFAFA]">●●●●</span>
              </div>

              {/* Header */}
              <div className="px-3 pt-4 flex items-center gap-1.5">
                <Asterisk className="w-3 h-3 text-[#DFFC7F]" strokeWidth={2.5} />
                <span className="text-[9px] font-bold text-[#FAFAFA]" style={headingStyle}>ArchiTrack</span>
              </div>

              {/* Title */}
              <p className="px-3 mt-3 text-[11px] font-bold text-[#FAFAFA]" style={headingStyle}>Dashboard</p>

              {/* Mini stat */}
              <div className="px-3 mt-2">
                <div className="rounded-lg border border-white/5 bg-white/[0.04] p-2">
                  <p className="text-[7px] uppercase tracking-wider text-[#6B6B6B]">Total Sales</p>
                  <p className="text-[13px] font-bold text-[#FAFAFA] mt-0.5" style={headingStyle}>₹24.8L</p>
                  <p className="text-[7px] text-[#DFFC7F] mt-0.5">+12.5% this month</p>
                </div>
              </div>

              {/* Mini stat 2 */}
              <div className="px-3 mt-2">
                <div className="rounded-lg border border-white/5 bg-white/[0.04] p-2">
                  <p className="text-[7px] uppercase tracking-wider text-[#6B6B6B]">Pending</p>
                  <p className="text-[12px] font-bold text-[#FAFAFA] mt-0.5" style={headingStyle}>₹6.4L</p>
                </div>
              </div>

              {/* Mini chart */}
              <div className="px-3 mt-2 flex-1">
                <div className="rounded-lg border border-white/5 bg-white/[0.04] p-2 h-full">
                  <p className="text-[7px] font-semibold text-[#FAFAFA] mb-1.5">Sales</p>
                  <div className="flex items-end gap-0.5 h-12">
                    {[30, 50, 35, 65, 45, 80, 60, 90, 70].map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-sm"
                        style={{ height: `${h}%`, background: i === 7 ? '#DFFC7F' : 'rgba(223,252,127,0.25)' }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Home indicator */}
              <div className="flex justify-center pb-1.5 pt-2">
                <div className="w-10 h-0.5 rounded-full bg-white/40" />
              </div>
            </div>
          </div>

          {/* ===== Laptop Screen ===== */}
          <div className="relative rounded-2xl sm:rounded-3xl bg-[#0a0a0c] p-3 sm:p-4 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8)]">
            {/* Tiny webcam dot in top bezel */}
            <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1f1f22]" />

            <div className="rounded-xl sm:rounded-2xl border border-white/5 bg-[#131315] overflow-hidden">
              <div className="grid grid-cols-12 min-h-[340px] sm:min-h-[380px]">
                {/* Sidebar */}
                <aside className="hidden md:flex md:col-span-3 lg:col-span-2 flex-col border-r border-white/5 p-4">
                  <div className="flex items-center gap-2 mb-8 pl-2">
                    <Asterisk className="w-5 h-5 text-[#DFFC7F]" strokeWidth={2.5} />
                    <span className="text-sm font-bold" style={headingStyle}>ArchiTrack</span>
                  </div>
                  {[
                    { icon: LayoutDashboard, label: 'Dashboard', active: true },
                    { icon: Package, label: 'Inventory' },
                    { icon: FileText, label: 'Challans' },
                    { icon: Users, label: 'Customers' },
                    { icon: Building2, label: 'Sites' },
                    { icon: BarChart3, label: 'Reports' },
                  ].map(item => (
                    <div
                      key={item.label}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm mb-1 ${
                        item.active ? 'bg-white/5 text-[#FAFAFA]' : 'text-[#6B6B6B]'
                      }`}
                    >
                      <item.icon size={16} />
                      {item.label}
                    </div>
                  ))}
                </aside>

                {/* Main */}
                <main className="col-span-12 md:col-span-9 lg:col-span-10 p-5 sm:p-7">
                  <h3 className="text-xl font-bold mb-5" style={headingStyle}>Dashboard</h3>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mb-5">
                    {[
                      { label: 'Total Sales', value: '₹24.8L', sub: '+12.5%', subColor: 'text-[#DFFC7F]' },
                      { label: 'Pending', value: '₹6.4L', sub: '32 inv.', subColor: 'text-[#C9C7C7]' },
                      { label: 'Inventory', value: '12,850', sub: 'PLY · MDF', subColor: 'text-[#6B6B6B]' },
                      { label: 'Customers', value: '1,248', sub: '+18', subColor: 'text-[#DFFC7F]' },
                    ].map(stat => (
                      <div key={stat.label} className="rounded-xl border border-white/5 bg-white/[0.03] p-2.5 sm:p-3 min-w-0">
                        <p className="text-[9px] sm:text-[10px] uppercase tracking-wide text-[#6B6B6B] mb-1.5 truncate">{stat.label}</p>
                        <p className="text-sm sm:text-base lg:text-lg font-bold text-[#FAFAFA] truncate" style={headingStyle}>{stat.value}</p>
                        <p className={`text-[9px] sm:text-[10px] mt-0.5 truncate ${stat.subColor}`}>{stat.sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
                      <div className="flex justify-between items-center mb-3">
                        <p className="text-sm font-semibold text-[#FAFAFA]">Sales Overview</p>
                        <span className="text-[11px] text-[#6B6B6B]">This Month</span>
                      </div>
                      <div className="flex items-end gap-1.5 h-24">
                        {[40, 55, 35, 70, 50, 85, 65, 95, 75].map((h, i) => (
                          <div key={i} className="flex-1 rounded-t" style={{ height: `${h}%`, background: i === 7 ? '#DFFC7F' : 'rgba(223,252,127,0.25)' }} />
                        ))}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
                      <div className="flex justify-between items-center mb-3">
                        <p className="text-sm font-semibold text-[#FAFAFA]">Recent Challans</p>
                        <span className="text-[11px] text-[#DFFC7F]">View all</span>
                      </div>
                      <div className="space-y-2.5">
                        {[
                          { no: '047', name: 'Rajesh Interiors', amt: '₹24,500' },
                          { no: '046', name: 'Patel Construction', amt: '₹18,200' },
                          { no: '045', name: 'Modern Furniture', amt: '₹31,750' },
                        ].map(r => (
                          <div key={r.no} className="flex justify-between text-sm">
                            <span className="text-[#6B6B6B]">#{r.no}</span>
                            <span className="text-[#C9C7C7] flex-1 px-3 truncate">{r.name}</span>
                            <span className="text-[#FAFAFA] font-medium">{r.amt}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </main>
              </div>
            </div>
          </div>
          {/* ===== Hinge ===== */}
          <div
            className="relative mx-auto bg-gradient-to-b from-[#1a1a1d] to-[#0a0a0c] h-1.5"
            style={{ width: 'calc(100% + 14px)', marginLeft: '-7px' }}
          />
          {/* ===== Laptop Base (trapezoidal) ===== */}
          <div
            className="relative mx-auto bg-gradient-to-b from-[#2a2a2d] via-[#1a1a1d] to-[#0a0a0c] h-3 sm:h-4 shadow-[0_30px_50px_-10px_rgba(0,0,0,0.6)]"
            style={{
              width: 'calc(100% + 60px)',
              marginLeft: '-30px',
              clipPath: 'polygon(2% 0, 98% 0, 100% 100%, 0 100%)',
            }}
          >
            {/* Trackpad indent */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[18%] h-[3px] sm:h-1 bg-[#0a0a0c] rounded-b" />
          </div>
          </div>
        </div>
      </section>

      {/* ===================== FEATURES ===================== */}
      <section id="features" className="px-4 sm:px-6 lg:px-10 py-20 sm:py-28">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-14 sm:mb-16">
            <p className="text-xs sm:text-sm font-semibold text-[#DFFC7F] mb-3 uppercase tracking-wider">Features</p>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold leading-[1.05] text-[#FAFAFA]" style={headingStyle}>
              Everything your store needs
            </h2>
            <p className="mt-4 text-[#C9C7C7] text-base sm:text-lg">
              Purpose-built for plywood, board, MDF and laminate businesses — by people who understand the workflow.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { icon: Package, title: 'Smart Inventory', desc: 'Track Plywood, Board, MDF & Flexi with auto-generated measurement and thickness combinations. Instant stock updates.' },
              { icon: FileText, title: 'Delivery Challans', desc: 'Create professional challans with GST, transport & labour. Auto-deducts inventory. Print or download as PDF.' },
              { icon: Users, title: 'Customer & Payment Tracking', desc: 'Track customers, their sites, billed totals and pending balances. Record payments, filter by date, month or year — full ledger in one place.' },
              { icon: ShoppingCart, title: 'Code to Code Orders', desc: 'Maintain panel/design codes by creditor. Search a code, build an order, send it to the supplier on WhatsApp in two taps.' },
              { icon: BarChart3, title: 'Sales Reports', desc: 'Drill-down analytics by product type, company or grade. See what sells, when and to whom.' },
              { icon: ClipboardList, title: 'Site Tracking', desc: 'Organize customer projects by site. Track laminate selections per room — model, description, notes.' },
            ].map(f => (
              <div
                key={f.title}
                className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 hover:border-[#DFFC7F]/30 hover:bg-white/[0.05] transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-[#DFFC7F]/10 border border-[#DFFC7F]/20 flex items-center justify-center text-[#DFFC7F] mb-5">
                  <f.icon size={20} />
                </div>
                <h3 className="text-base font-semibold text-[#FAFAFA] mb-2" style={headingStyle}>{f.title}</h3>
                <p className="text-sm text-[#C9C7C7] leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== WHY ARCHITRACK ===================== */}
      <section id="why" className="px-4 sm:px-6 lg:px-10 py-20 sm:py-28 border-t border-white/5">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div>
            <p className="text-xs sm:text-sm font-semibold text-[#DFFC7F] mb-3 uppercase tracking-wider">Why ArchiTrack</p>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold leading-[1.05] text-[#FAFAFA] mb-6" style={headingStyle}>
              Built specifically for your <span className="text-[#DFFC7F]">business</span>
            </h2>
            <div className="space-y-5">
              {[
                { title: 'Look the part, every time', desc: 'GST-ready delivery challans, clean invoices and instant PDF or WhatsApp share. Your customers see a professional business, not a paper register.' },
                { title: 'Easy on the shop floor', desc: 'Find a customer, pick stock, generate a challan in under 30 seconds. No training needed — built for the way your staff actually works.' },
                { title: 'Made for the new era', desc: 'Phone, tablet or laptop — everything stays in sync in real time. Cloud-backed, accessible from the showroom, the warehouse or home.' },
                { title: 'Role-based access', desc: 'Owner sees everything. Staff manages inventory and challans. Viewers can only browse. Control who sees financial data.' },
              ].map(item => (
                <div key={item.title} className="flex gap-4">
                  <CheckCircle2 size={20} className="text-[#DFFC7F] flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-[#FAFAFA] mb-1" style={headingStyle}>{item.title}</h3>
                    <p className="text-sm text-[#C9C7C7] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Challan preview */}
          <div className="rounded-3xl border border-white/10 bg-[#FAFAFA] text-[#131315] p-6 shadow-2xl shadow-black/40">
            <div className="text-center mb-4 pb-4 border-b border-[#131315]/10">
              <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-[#131315] flex items-center justify-center">
                <Asterisk className="w-6 h-6 text-[#DFFC7F]" strokeWidth={2.5} />
              </div>
              <p className="font-bold text-[#131315]" style={headingStyle}>Sharma Ply &amp; Laminates</p>
              <p className="text-[10px] text-[#6B6B6B] mt-1 tracking-wide">EXCLUSIVE SHOWROOM OF DESIGNER LAMINATES</p>
              <p className="text-[10px] text-[#6B6B6B]">Shop No 5, MG Road, Andheri (W), Mumbai</p>
            </div>
            <p className="text-xs font-bold text-center mb-4 tracking-wider">DELIVERY CHALLAN</p>
            <div className="flex justify-between text-xs mb-3">
              <span>No. <strong>047</strong></span>
              <span>Date <strong>27/05/2026</strong></span>
            </div>
            <p className="text-xs mb-4">M/s <strong>Rajesh Interiors</strong></p>
            <div className="rounded-xl border border-[#131315]/10 overflow-hidden text-[11px] mb-4">
              <div className="grid grid-cols-4 bg-[#131315]/5 px-2 py-1.5 font-bold border-b border-[#131315]/10">
                <span className="col-span-2">Description</span><span className="text-center">Qty</span><span className="text-right">Amt</span>
              </div>
              <div className="grid grid-cols-4 px-2 py-1.5 border-b border-[#131315]/5">
                <span className="col-span-2">Century 8x4 18mm</span><span className="text-center">10</span><span className="text-right">₹24,500</span>
              </div>
              <div className="grid grid-cols-4 px-2 py-1.5 border-b border-[#131315]/5">
                <span className="col-span-2">MDF Pink 12mm</span><span className="text-center">5</span><span className="text-right">₹8,200</span>
              </div>
              <div className="grid grid-cols-4 px-2 py-2 bg-[#131315]/5 font-bold">
                <span className="col-span-3 text-right">Total</span><span className="text-right">₹32,700</span>
              </div>
            </div>
            <div className="flex justify-between text-[10px] text-[#6B6B6B]">
              <span>GSTIN: 27AABCU9603R1ZM</span>
              <span>For Sharma Ply &amp; Laminates</span>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== PRICING ===================== */}
      <section id="pricing" className="px-4 sm:px-6 lg:px-10 py-20 sm:py-28 border-t border-white/5">
        <div className="max-w-6xl mx-auto">
          {/* Section header with asterisks */}
          <div className="flex items-center justify-center gap-5 sm:gap-8 mb-12 sm:mb-14">
            <Asterisk className="w-5 h-5 sm:w-6 sm:h-6 text-[#DFFC7F]" strokeWidth={2.5} />
            <h2 className="text-xs sm:text-sm font-bold tracking-[0.3em] text-[#DFFC7F] uppercase">
              Choose Your Plan
            </h2>
            <Asterisk className="w-5 h-5 sm:w-6 sm:h-6 text-[#DFFC7F]" strokeWidth={2.5} />
          </div>

          {/* Plans grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 max-w-5xl mx-auto">
            {[
              { label: '3 Months', price: '5,999', icon: Calendar, popular: false },
              { label: '6 Months', price: '9,999', icon: BadgeCheck, popular: false },
              { label: '1 Year', price: '16,999', icon: Crown, popular: true },
            ].map(plan => (
              <div
                key={plan.label}
                className={`relative rounded-3xl p-7 sm:p-8 text-center transition-all ${
                  plan.popular
                    ? 'border-2 border-[#DFFC7F] bg-white/[0.02] shadow-[0_0_60px_-10px_rgba(223,252,127,0.4)]'
                    : 'border border-white/10 bg-white/[0.02] hover:border-white/20'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className="inline-block px-4 py-1 bg-[#DFFC7F] text-[#131315] text-[10px] font-bold tracking-wider uppercase rounded-md">
                      Most Popular
                    </span>
                  </div>
                )}

                <p className="text-xs sm:text-sm font-medium tracking-[0.25em] text-[#FAFAFA] uppercase mb-3">
                  {plan.label}
                </p>
                <div className="w-8 h-px bg-white/20 mx-auto mb-4" />
                <p className={`text-4xl sm:text-5xl font-bold mb-8 ${plan.popular ? 'text-[#DFFC7F]' : 'text-[#FAFAFA]'}`} style={headingStyle}>
                  Rs. {plan.price}
                </p>
                <div className="flex items-center justify-center">
                  <plan.icon
                    size={56}
                    strokeWidth={1.25}
                    className={plan.popular ? 'text-[#DFFC7F]/70' : 'text-white/15'}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Tagline strip */}
          <div className="mt-10 sm:mt-12 max-w-5xl mx-auto rounded-2xl border border-white/10 bg-white/[0.02] px-5 sm:px-7 py-4 sm:py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl border border-[#DFFC7F]/30 bg-[#DFFC7F]/10 text-[#DFFC7F] flex items-center justify-center flex-shrink-0">
                <Shield size={18} />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-sm font-semibold text-[#FAFAFA]" style={headingStyle}>Smart management. Stronger business.</p>
                <p className="text-xs text-[#C9C7C7]">All in one place.</p>
              </div>
            </div>
            <Link href="/login" className="flex items-center hover:opacity-80 transition-opacity">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-9 w-auto" />
            </Link>
          </div>

          {/* Fine print */}
          <p className="text-center text-xs text-[#6B6B6B] mt-6 tracking-wide">
            TnC Applied <span className="mx-2">|</span> non-refundable
          </p>
        </div>
      </section>

      {/* ===================== CONTACT ===================== */}
      <section id="contact" className="px-4 sm:px-6 lg:px-10 py-20 sm:py-28 border-t border-white/5">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12 sm:mb-14">
            <p className="text-xs sm:text-sm font-semibold text-[#DFFC7F] mb-3 uppercase tracking-wider">Contact</p>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold leading-[1.05] text-[#FAFAFA] mb-4" style={headingStyle}>
              Let&apos;s talk about your <span className="text-[#DFFC7F]">showroom</span>
            </h2>
            <p className="text-[#C9C7C7] text-base sm:text-lg max-w-xl mx-auto">
              Queries or a quick demo - reach out and we&apos;ll get back within a working day.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 max-w-2xl mx-auto">
            {[
              { icon: Mail, label: 'Email', value: 'parvashah2121@gmail.com', href: 'mailto:parvashah2121@gmail.com' },
              { icon: Phone, label: 'Phone', value: '+91 91677 44522', href: 'tel:+919167744522' },
            ].map(item => (
              <a
                key={item.label}
                href={item.href}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 flex flex-col items-center text-center gap-3 hover:border-[#DFFC7F]/30 hover:bg-white/[0.05] transition-all"
              >
                <div className="w-12 h-12 rounded-xl border border-[#DFFC7F]/30 bg-[#DFFC7F]/10 text-[#DFFC7F] flex items-center justify-center">
                  <item.icon size={20} />
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6B6B]">{item.label}</p>
                <p className="text-sm sm:text-base font-semibold text-[#FAFAFA] break-all" style={headingStyle}>{item.value}</p>
              </a>
            ))}
          </div>

        </div>
      </section>

      {/* ===================== FOOTER ===================== */}
      <footer className="px-4 sm:px-6 lg:px-10 py-10 border-t border-white/5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-10 w-auto" />
          </div>
          <p className="text-sm text-[#6B6B6B]">
            Built for plywood businesses, with care.
          </p>
        </div>
      </footer>
    </div>
  )
}
