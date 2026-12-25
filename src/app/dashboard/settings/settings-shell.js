'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Building2, Palette, Package, Warehouse, FileText, Code2, Users, UserCheck, ChevronRight, ArrowLeft } from 'lucide-react'

// Settings categories. Each renders the rows passed in from the server page
// under `sections[key]`; the active one lives in the URL (?tab=).
//
// Computer: the category list on the left, the picked category on the right.
// Phone: two levels. No ?tab shows the category list; ?tab shows that
// category with a back arrow and chips to switch, so the browser back button
// returns to the list.
export const SETTINGS_CATEGORIES = [
  { key: 'business', label: 'Business', icon: Building2, hint: 'Name, address, GSTIN, IGST', description: 'Your business name, address, contact details, GSTIN and GST options.' },
  { key: 'team', label: 'Team', icon: Users, hint: 'Staff logins and roles', description: 'Invite staff by email and choose what each person can access.' },
  { key: 'appearance', label: 'Appearance', icon: Palette, hint: 'Brand colour', description: 'Brand colour used across the app, on buttons and on printed documents.' },
  { key: 'inventory', label: 'Inventory', icon: Package, hint: 'Product types, sizes, thicknesses', description: 'Product types and the sizes, thicknesses and grades that build each stock grid.' },
  { key: 'warehouses', label: 'Warehouses', icon: Warehouse, hint: 'Stock locations', description: 'Where stock is kept. Add a second warehouse to split and transfer stock between locations.' },
  { key: 'documents', label: 'Challans and receipts', icon: FileText, hint: 'Headers, notes, tracking', description: 'What prints on challans, receipts and quotations, plus alternate headers and document tracking.' },
  { key: 'salespersons', label: 'Salespersons', icon: UserCheck, hint: 'Salesperson list, match old names', description: 'The salesperson list used on sites, challans and quotations, and matching names typed before it existed.' },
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

  // Computer switches in place; the phone pushes so "back" returns to the list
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
  function openFromList(key) {
    const wide = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches
    if (wide) selectDesktop(key)
    else openMobile(key)
  }

  return (
    <div className="md:grid md:grid-cols-[280px_minmax(0,1fr)] md:gap-8 md:items-start">
      {/* ---------- Category list (phone: only when no category is open) ---------- */}
      <div className={hasTab ? 'hidden md:block' : ''}>
        <h1 className="page-title mb-4 md:mb-5">Settings</h1>
        <nav aria-label="Settings sections" className="list-card md:px-2 md:py-2 md:divide-y-0 md:gap-0.5">
          {categories.map(c => {
            const isActive = c.key === active
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => openFromList(c.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`row w-full text-left md:px-3 md:rounded-xl transition-colors md:hover:bg-neutral-50 md:dark:hover:bg-white/5 ${
                  isActive ? 'md:bg-[#EFF9CB] md:hover:bg-[#EFF9CB] md:text-neutral-950 md:dark:bg-white/10 md:dark:hover:bg-white/10 md:dark:text-neutral-50' : ''
                }`}
              >
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="row-title">{c.label}</span>
                  <span className={`row-sub ${isActive ? 'md:text-neutral-600 md:dark:text-neutral-400' : ''}`}>{c.hint}</span>
                </span>
                <ChevronRight size={20} className="shrink-0 text-neutral-600 dark:text-neutral-400 md:hidden" />
              </button>
            )
          })}
        </nav>
      </div>

      {/* ---------- The open category ---------- */}
      <div className={`min-w-0 max-w-3xl ${hasTab ? '' : 'hidden md:block'}`}>
        <header className="flex items-center gap-2 min-h-[48px] mb-4 md:mb-5">
          <button type="button" onClick={backToList} aria-label="Back to settings" className="btn-icon-plain -ml-3 md:hidden">
            <ArrowLeft size={24} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="page-title md:hidden">{current.label}</h1>
            <h2 className="page-title hidden md:block">{current.label}</h2>
            <p className="page-sub">{current.description}</p>
          </div>
        </header>

        <div className="chips mb-5 md:hidden" role="tablist" aria-label="Settings sections">
          {categories.map(c => (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={c.key === active}
              onClick={() => { if (c.key !== active) router.replace(`/dashboard/settings?tab=${c.key}`, { scroll: false }) }}
              className="chip"
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-8">
          {sections[active]}
        </div>
      </div>
    </div>
  )
}
