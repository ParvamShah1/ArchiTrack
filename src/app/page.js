import Link from 'next/link'
import {
  Package, FileText, Users, BarChart3, Shield, Smartphone,
  ArrowRight, CheckCircle2, Layers, IndianRupee, Truck, ClipboardList
} from 'lucide-react'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white font-sans">
      {/* Nav */}
      <nav className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl border-b border-neutral-100">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-600 to-red-700 flex items-center justify-center">
              <Package size={18} className="text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight">SwatikPly</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-5 py-2 text-sm font-medium text-neutral-700 hover:text-black transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/login"
              className="px-5 py-2.5 text-sm font-medium bg-neutral-900 text-white rounded-xl hover:bg-black transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-red-50 text-red-700 rounded-full text-sm font-medium mb-8">
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            Built for Plywood & Board Businesses
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-neutral-900 leading-[1.1] mb-6">
            Manage your store.
            <br />
            <span className="bg-gradient-to-r from-red-600 to-red-500 bg-clip-text text-transparent">
              Not spreadsheets.
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-neutral-500 max-w-2xl mx-auto mb-10 leading-relaxed">
            Inventory, challans, customers, payments, and sales reports — everything a plywood business needs, in one beautiful app. No more paper registers.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 bg-neutral-900 text-white rounded-2xl text-base font-medium hover:bg-black transition-all hover:shadow-xl hover:shadow-neutral-900/10 active:scale-[0.98]"
            >
              Start Free
              <ArrowRight size={18} />
            </Link>
            <a
              href="#features"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 bg-neutral-100 text-neutral-700 rounded-2xl text-base font-medium hover:bg-neutral-200 transition-all"
            >
              See Features
            </a>
          </div>
        </div>
      </section>

      {/* Screenshot / Product Preview */}
      <section className="px-6 pb-24">
        <div className="max-w-5xl mx-auto">
          <div className="relative rounded-3xl border border-neutral-200 bg-gradient-to-b from-neutral-50 to-neutral-100 p-2 shadow-2xl shadow-neutral-900/5">
            <div className="rounded-2xl bg-white border border-neutral-100 overflow-hidden">
              {/* Fake browser chrome */}
              <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-100 bg-neutral-50">
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-400" />
                  <div className="w-3 h-3 rounded-full bg-yellow-400" />
                  <div className="w-3 h-3 rounded-full bg-green-400" />
                </div>
                <div className="flex-1 flex justify-center">
                  <div className="px-4 py-1 bg-white rounded-lg text-xs text-neutral-400 border border-neutral-200">
                    app.swatikply.com/dashboard
                  </div>
                </div>
              </div>
              {/* App preview content */}
              <div className="p-6 sm:p-8">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center">
                    <Package size={18} className="text-white" />
                  </div>
                  <div>
                    <p className="font-bold text-sm">Sharma Plywood</p>
                    <p className="text-xs text-neutral-400">owner@sharma.com</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                  {[
                    { label: 'Total Inventory', value: '2,847', sub: 'items', color: 'bg-blue-50 text-blue-700' },
                    { label: 'Active Customers', value: '156', sub: 'clients', color: 'bg-green-50 text-green-700' },
                    { label: 'This Month', value: '₹4.2L', sub: 'revenue', color: 'bg-amber-50 text-amber-700' },
                    { label: 'Pending', value: '₹89K', sub: 'payments', color: 'bg-red-50 text-red-700' },
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-2xl p-4 ${stat.color}`}>
                      <p className="text-2xl font-bold">{stat.value}</p>
                      <p className="text-xs mt-1 opacity-70">{stat.sub}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-neutral-100 overflow-hidden">
                  <div className="bg-neutral-50 px-4 py-2.5 text-xs font-semibold text-neutral-500 grid grid-cols-4">
                    <span>Challan #</span><span>Customer</span><span>Date</span><span className="text-right">Amount</span>
                  </div>
                  {[
                    { no: '047', name: 'Rajesh Interiors', date: '18 Apr 2026', amt: '₹24,500' },
                    { no: '046', name: 'Patel Construction', date: '17 Apr 2026', amt: '₹18,200' },
                    { no: '045', name: 'Modern Furniture', date: '16 Apr 2026', amt: '₹31,750' },
                  ].map((row) => (
                    <div key={row.no} className="px-4 py-3 text-sm grid grid-cols-4 border-t border-neutral-50 hover:bg-neutral-50 transition-colors">
                      <span className="font-medium">{row.no}</span>
                      <span className="text-neutral-600">{row.name}</span>
                      <span className="text-neutral-400">{row.date}</span>
                      <span className="text-right font-medium">{row.amt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="px-6 py-24 bg-neutral-50">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-sm font-semibold text-red-600 mb-3 uppercase tracking-wide">Features</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900 mb-4">
              Everything your store needs
            </h2>
            <p className="text-neutral-500 max-w-xl mx-auto">
              Purpose-built for plywood, board, MDF, and laminate businesses. Not a generic tool — built by people who understand your workflow.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: Package,
                title: 'Smart Inventory',
                desc: 'Track Plywood, Board, MDF & Flexi with auto-generated measurement and thickness combinations. Instant stock updates.',
                color: 'bg-blue-50 text-blue-600',
              },
              {
                icon: FileText,
                title: 'Delivery Challans',
                desc: 'Create professional challans with GST, transport & labour charges. Auto-deducts inventory. Print or download as PDF.',
                color: 'bg-amber-50 text-amber-600',
              },
              {
                icon: Users,
                title: 'Customer Management',
                desc: 'Track customers, their sites, and pending payments. Full payment history with date filters.',
                color: 'bg-green-50 text-green-600',
              },
              {
                icon: IndianRupee,
                title: 'Payment Tracking',
                desc: 'Record payments, see pending balances at a glance. Filter by date, month, or year. Manager-only access.',
                color: 'bg-purple-50 text-purple-600',
              },
              {
                icon: BarChart3,
                title: 'Sales Reports',
                desc: 'Drill-down analytics by product type, company, or grade. See what sells, when, and to whom.',
                color: 'bg-red-50 text-red-600',
              },
              {
                icon: ClipboardList,
                title: 'Site & Laminate Tracking',
                desc: 'Organize customer projects by site. Track laminate selections per room — model, description, notes.',
                color: 'bg-teal-50 text-teal-600',
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="bg-white rounded-2xl p-6 border border-neutral-200 hover:border-neutral-300 hover:shadow-lg hover:shadow-neutral-900/5 transition-all"
              >
                <div className={`w-11 h-11 rounded-xl ${feature.color} flex items-center justify-center mb-4`}>
                  <feature.icon size={20} />
                </div>
                <h3 className="text-base font-bold text-neutral-900 mb-2">{feature.title}</h3>
                <p className="text-sm text-neutral-500 leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why SwatikPly */}
      <section className="px-6 py-24">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div>
              <p className="text-sm font-semibold text-red-600 mb-3 uppercase tracking-wide">Why SwatikPly</p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900 mb-6">
                Built specifically for your business
              </h2>
              <div className="space-y-5">
                {[
                  {
                    title: 'No generic software',
                    desc: 'Every feature is tailored for plywood and board businesses — from 8x4 sheet measurements to GST challan formats.',
                  },
                  {
                    title: 'Your branding, everywhere',
                    desc: 'Your business name, logo, address, and GSTIN appear on every challan. Your brand color themes the entire app.',
                  },
                  {
                    title: 'Role-based access',
                    desc: 'Owner sees everything. Staff manages inventory and challans. Viewers can only browse. Control who sees financial data.',
                  },
                  {
                    title: 'Works on any device',
                    desc: 'Responsive design works on desktop, tablet, and phone. Create a challan from the shop floor on your mobile.',
                  },
                ].map((item) => (
                  <div key={item.title} className="flex gap-4">
                    <div className="flex-shrink-0 mt-0.5">
                      <CheckCircle2 size={20} className="text-green-500" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-neutral-900 mb-1">{item.title}</h3>
                      <p className="text-sm text-neutral-500 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Challan Preview Card */}
            <div className="bg-white rounded-3xl border border-neutral-200 p-6 shadow-xl shadow-neutral-900/5">
              <div className="text-center mb-4 pb-4 border-b border-neutral-100">
                <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-red-600 flex items-center justify-center">
                  <Package size={20} className="text-white" />
                </div>
                <p className="font-bold text-red-800">Sharma Ply & Laminates</p>
                <p className="text-[10px] text-neutral-400 mt-1">EXCLUSIVE SHOWROOM OF DESIGNER LAMINATES</p>
                <p className="text-[10px] text-neutral-400">Shop No 5, MG Road, Andheri (W), Mumbai</p>
              </div>
              <p className="text-xs font-bold text-center mb-4 text-neutral-700">DELIVERY CHALLAN</p>
              <div className="flex justify-between text-xs mb-3">
                <span>No. <strong>047</strong></span>
                <span>Date <strong>18/04/2026</strong></span>
              </div>
              <p className="text-xs mb-4">M/s <strong>Rajesh Interiors</strong></p>
              <div className="rounded-lg border border-neutral-200 overflow-hidden text-[11px] mb-4">
                <div className="grid grid-cols-4 bg-neutral-50 px-2 py-1.5 font-bold border-b border-neutral-200">
                  <span className="col-span-2">Description</span><span className="text-center">Qty</span><span className="text-right">Amt</span>
                </div>
                <div className="grid grid-cols-4 px-2 py-1.5 border-b border-neutral-50">
                  <span className="col-span-2">Century 8x4 18mm</span><span className="text-center">10</span><span className="text-right">₹24,500</span>
                </div>
                <div className="grid grid-cols-4 px-2 py-1.5 border-b border-neutral-50">
                  <span className="col-span-2">MDF Pink 12mm</span><span className="text-center">5</span><span className="text-right">₹8,200</span>
                </div>
                <div className="grid grid-cols-4 px-2 py-2 bg-neutral-50 font-bold">
                  <span className="col-span-3 text-right">Total</span><span className="text-right">₹32,700</span>
                </div>
              </div>
              <div className="flex justify-between text-[10px] text-neutral-400">
                <span>GSTIN: 27AABCU9603R1ZM</span>
                <span>For Sharma Ply & Laminates</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="px-6 py-24 bg-neutral-50">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-sm font-semibold text-red-600 mb-3 uppercase tracking-wide">Get Started</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900 mb-16">
            Up and running in 2 minutes
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {[
              { step: '1', title: 'Sign Up', desc: 'Create your account with email and password. Free to start.' },
              { step: '2', title: 'Set Up Business', desc: 'Add your business name, logo, address, GSTIN, and brand color.' },
              { step: '3', title: 'Start Managing', desc: 'Add companies, track inventory, create challans, manage customers.' },
            ].map((item) => (
              <div key={item.step} className="flex flex-col items-center">
                <div className="w-14 h-14 rounded-2xl bg-neutral-900 text-white flex items-center justify-center text-xl font-bold mb-4">
                  {item.step}
                </div>
                <h3 className="font-bold text-neutral-900 mb-2">{item.title}</h3>
                <p className="text-sm text-neutral-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 py-24">
        <div className="max-w-4xl mx-auto">
          <div className="bg-neutral-900 rounded-3xl p-10 sm:p-16 text-center">
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
              Ready to ditch the register?
            </h2>
            <p className="text-neutral-400 mb-8 max-w-lg mx-auto">
              Join plywood businesses across India who manage their entire operation from one app. Set up takes 2 minutes.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-neutral-900 rounded-2xl text-base font-medium hover:bg-neutral-100 transition-all active:scale-[0.98]"
            >
              Get Started Free
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="px-6 py-12 border-t border-neutral-100">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-600 to-red-700 flex items-center justify-center">
              <Package size={14} className="text-white" />
            </div>
            <span className="text-sm font-semibold">SwatikPly</span>
          </div>
          <p className="text-sm text-neutral-400">
            Built for plywood businesses, with care.
          </p>
        </div>
      </footer>
    </div>
  )
}
