'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { SettingsViewProvider, SettingsHeader, useSettingsView } from './settings-view'

// Settings categories. Each renders the sections passed in from the server
// page under `sections[key]`; the active one lives in the URL (?tab=).
//
// Computer: the category list on the left, the picked category on the right.
// Phone: two levels. No ?tab shows the category list; ?tab shows that
// category as its own screen with a back arrow.
//   phone:  the name in the phone's list (and hintPhone, the line under it)
//   order:  its place in the phone's list
//   screen: the heading once it is open (when it differs from the label)
//   sub:    a line under the heading
//   add:    label of the button beside the heading; opens ?view=add
export const SETTINGS_CATEGORIES = [
  { key: 'business', label: 'Business', order: 'max-md:order-1', hintPhone: 'Name, address, GSTIN, logo and GST', hint: 'Name, address, GSTIN, IGST', deskSub: 'These details are printed on your challans and quotations.' },
  { key: 'team', label: 'Team', order: 'max-md:order-2', hintPhone: 'Staff logins and access', hint: 'Staff logins and what they can see', sub: 'Tap a person to choose what they can see and do.', add: 'Invite' },
  { key: 'appearance', label: 'Appearance', phone: 'Colour', order: 'max-md:order-6', hintPhone: 'Your brand colour', screen: 'Brand colour', hint: 'Your shop colour', sub: 'Used on your buttons and printed documents.' },
  { key: 'inventory', label: 'Inventory', phone: 'Sizes', order: 'max-md:order-4', hintPhone: 'Product types, sizes and thicknesses', screen: 'Product types', hint: 'Sizes, thicknesses, product types', deskSub: 'Changes apply to every company and warehouse.', add: 'Add' },
  { key: 'warehouses', label: 'Warehouses', order: 'max-md:order-5', hintPhone: 'Stock locations', hint: 'Where you keep stock', deskSub: 'Sizes and companies are shared between warehouses. Only the quantities differ.', add: 'Add' },
  { key: 'documents', label: 'Challans and receipts', phone: 'Bill printing', order: 'max-md:order-3', hintPhone: 'Headers, notes and tracking', screen: 'Bill printing', hint: 'What gets printed, extra features' },
  { key: 'salespersons', label: 'Salespersons', phone: 'Staff names', order: 'max-md:order-7', hintPhone: 'Salesperson list', screen: 'Salesperson list', hint: 'Names on challans, match old names', sub: 'Switched-off names stay on old challans but are hidden on new ones.', add: 'Add' },
  { key: 'code', label: 'Code to Code', phone: 'Panel categories', order: 'max-md:order-8', hintPhone: 'For Code to Code', screen: 'Panel categories', hint: 'Panel categories', add: 'Add' },
]

export default function SettingsShell(props) {
  return (
    <SettingsViewProvider>
      <Shell {...props} />
    </SettingsViewProvider>
  )
}

function Shell({ sections }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { view, open } = useSettingsView()

  const requested = searchParams.get('tab')
  // A category whose section is null is hidden (e.g. a switched-off feature)
  const categories = SETTINGS_CATEGORIES.filter(c => sections[c.key] != null)
  const hasTab = categories.some(c => c.key === requested)
  const active = hasTab ? requested : categories[0].key
  const current = categories.find(c => c.key === active)
  const heading = current.screen || current.label

  // Computer switches in place; the phone pushes so "back" returns to the list
  function openCategory(key) {
    const wide = window.matchMedia?.('(min-width: 768px)').matches
    const url = `/dashboard/settings?tab=${key}`
    if (!wide) router.push(url)
    else if (key !== active || view) router.replace(url, { scroll: false })
  }

  const addButton = current.add && (
    <button type="button" onClick={() => open('add')} className="btn btn-primary h-[46px] max-md:h-[44px] pl-3 pr-3.5 gap-1.5 shrink-0">
      <Plus size={20} /> {current.add}
    </button>
  )

  return (
    <div>
      <h1 className="page-title mb-5 hidden md:block">Settings</h1>
      {!hasTab && (
        <div className="md:hidden">
          <SettingsHeader onBack={() => router.push('/dashboard')} title="Settings" search className="mb-[11px]" />
        </div>
      )}

      <div className="md:grid md:grid-cols-[minmax(250px,1fr)_minmax(0,2.15fr)] md:gap-[18px] md:items-start">
        {/* ---------- Category list (phone: only when no category is open) ---------- */}
        <nav
          aria-label="Settings sections"
          className={`list-card md:p-2.5 md:divide-y-0 md:gap-0.5 ${hasTab ? 'hidden md:flex' : ''}`}
        >
          {categories.map(c => {
            const isActive = c.key === active
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => openCategory(c.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`row ${c.order} w-full text-left md:min-h-[62px] md:px-3 md:rounded-[14px] transition-colors ${
                  isActive ? 'md:bg-[#EFF9CB] md:dark:bg-white/10' : 'md:hover:bg-neutral-50 md:dark:hover:bg-white/5'
                }`}
              >
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="row-title md:text-base md:leading-snug"><span className="md:hidden">{c.phone || c.label}</span><span className="hidden md:inline">{c.label}</span></span>
                  <span className="row-sub leading-[1.35]"><span className="md:hidden">{c.hintPhone || c.hint}</span><span className="hidden md:inline">{c.hint}</span></span>
                </span>
              </button>
            )
          })}
          <Link href="/dashboard/account" prefetch={false} className="row max-md:order-last md:hidden">
            <span className="flex-1 min-w-0 flex flex-col">
              <span className="row-title">Account</span>
              <span className="row-sub leading-[1.35]">Dark mode, switch shop, log out</span>
            </span>
          </Link>
        </nav>

        {/* ---------- The open category ---------- */}
        <div
          data-closed={hasTab ? undefined : ''}
          className={`min-w-0 md:min-h-[560px] md:px-5 md:pt-3 md:pb-5 md:rounded-2xl md:bg-white md:border md:border-neutral-200 md:dark:bg-neutral-900 md:dark:border-neutral-800 ${hasTab ? '' : 'hidden md:block'}`}
        >
          {!view && (
            <>
              <SettingsHeader onBack={() => router.push('/dashboard/settings')} title={heading} search className="md:hidden">
                {addButton}
              </SettingsHeader>
              {current.sub && <p className="muted mt-4 leading-[1.35] md:hidden">{current.sub}</p>}

              <div className="hidden md:flex items-center justify-between gap-3 min-h-[46px]">
                <h2 className="text-[17px] max-md:text-[15px] font-semibold">{heading}</h2>
                {addButton}
              </div>
              {(current.deskSub || current.sub) && <p className="muted hidden md:block">{current.deskSub || current.sub}</p>}
            </>
          )}

          <div className={`flex flex-col gap-4 md:gap-5 md:max-w-[680px] ${view ? '' : 'mt-4'}`}>
            {sections[active]}
          </div>
        </div>
      </div>
    </div>
  )
}
