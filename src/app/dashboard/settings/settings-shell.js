'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Building2, Palette, Package, Warehouse, FileText, Code2, Users, UserCheck, Calculator, ChevronRight, ArrowLeft } from 'lucide-react'

// Settings categories. Each renders the rows passed in from the server page
// under `sections[key]`; the active one lives in the URL (?tab=).
//
// Desktop: pill tabs + a panel of rows.
// Phone: two levels — no ?tab shows the category list, ?tab shows that
// category with a back link, so the browser back button returns to the list.
export const SETTINGS_CATEGORIES = [
  { key: 'business', label: 'Business', icon: Building2, hint: 'Name, address, GSTIN, IGST', description: 'Your business name, address, contact details, GSTIN and GST options.' },
  { key: 'team', label: 'Team', icon: Users, hint: 'Staff logins and roles', description: 'Invite staff by email and choose what each person can access.' },
  { key: 'appearance', label: 'Appearance', icon: Palette, hint: 'Brand colour', description: 'Brand colour used across the app, on buttons and on printed documents.' },
  { key: 'inventory', label: 'Inventory', icon: Package, hint: 'Product types, sizes, thicknesses', description: 'Product types and the sizes, thicknesses and grades that build each stock grid.' },
  { key: 'warehouses', label: 'Warehouses', icon: Warehouse, hint: 'Stock locations', description: 'Where stock is kept. Add a second warehouse to split and transfer stock between locations.' },
  { key: 'documents', label: 'Challans & Receipts', icon: FileText, hint: 'Headers, notes, tracking', description: 'What prints on challans, receipts and quotations, plus alternate headers and document tracking.' },
  { key: 'salespersons', label: 'Salespersons', icon: UserCheck, hint: 'Salesperson list, match old names', description: 'The salesperson list used on sites, challans and quotations, and matching names typed before it existed.' },
  { key: 'accounting', label: 'Accounting', icon: Calculator, hint: 'GST products, bank accounts', description: 'Products with HSN code and GST rate for tax invoices, and your bank accounts.' },
  { key: 'code', label: 'Code to Code', icon: Code2, hint: 'Panel categories', description: 'Panel categories offered when adding a Code to Code entry.' },
]

export default function SettingsShell({ sections }) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const requested = searchParams.get('tab')
  // A category whose section is null is hidden (e.g. a switched-off feature)
  const categories = SETTINGS_CATEGORIES.filter(c => sections[c.key] != null)
  const hasTab = categories.some(c => c.key === requested)
  const active = hasTab ? requested : categories[0].key
  const current = categories.find(c => c.key === active)

  // Desktop switches in place; the phone pushes so "back" returns to the list
  function selectDesktop(key) {
    if (key === active) return
    router.replace(`/dashboard/settings?tab=${key}`, { scroll: false })
  }
  function openMobile(key) {
    router.push(`/dashboard/settings?tab=${key}`)
  }
  function backToList() {
    router.push('/dashboard/settings')
  }

  const pageTitle = (
    <div className="mb-8">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-brand">Settings</h1>
      <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage your business configuration</p>
    </div>
  )

  return (
    <div>
      {/* ---------- Phone ---------- */}
      <div className="md:hidden">
        {!hasTab ? (
          <>
            {pageTitle}
            <ul className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-200 dark:divide-neutral-800 overflow-hidden">
              {categories.map(c => {
                const Icon = c.icon
                return (
                  <li key={c.key}>
                    <button
                      type="button"
                      onClick={() => openMobile(c.key)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 min-h-[56px] text-left active:bg-neutral-50 dark:active:bg-white/5"
                    >
                      <span className="flex-shrink-0 w-9 h-9 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">{c.label}</span>
                        <span className="block text-xs text-neutral-500 dark:text-neutral-400 truncate">{c.hint}</span>
                      </span>
                      <ChevronRight size={18} className="text-neutral-400 flex-shrink-0" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <>
            <div className="mb-6">
              <button
                type="button"
                onClick={backToList}
                className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-3 min-h-[44px] -ml-1 pr-2"
              >
                <ArrowLeft size={20} />
                Settings
              </button>
              <h1 className="text-2xl font-bold tracking-tight text-brand">{current.label}</h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{current.description}</p>
            </div>
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl px-4 py-5">
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
                {sections[active]}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ---------- Desktop ---------- */}
      <div className="hidden md:block">
        {pageTitle}
        <nav className="mb-8" aria-label="Settings sections">
          <div className="flex flex-wrap gap-1">
            {categories.map(c => {
              const isActive = c.key === active
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => selectDesktop(c.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors min-h-[40px] ${
                    isActive
                      ? 'bg-neutral-100 dark:bg-white/10 text-neutral-900 dark:text-neutral-100'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-white/5'
                  }`}
                >
                  {c.label}
                </button>
              )
            })}
          </div>
        </nav>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl px-8 py-8">
          <div className="pb-6 border-b border-neutral-200 dark:border-neutral-800">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">{current.label}</h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">{current.description}</p>
          </div>
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 [&>*]:py-6 [&>*:last-child]:pb-0">
            {sections[active]}
          </div>
        </div>
      </div>
    </div>
  )
}
