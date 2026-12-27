'use client'

import { createContext, useCallback, useContext, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { SearchButton } from '@/components/ui/hub'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'

// Inside one settings category there can be a second screen: a form ("add",
// "edit") or one record ("member-<id>"). Which one is open lives in the URL
// (?tab=team&view=add) so the phone's back button closes it. The sections of
// a category stay mounted meanwhile, so nothing typed or switched is lost.

const ViewContext = createContext({ view: null, open() {}, back() {}, close() {} })

export const useSettingsView = () => useContext(ViewContext)

export function SettingsViewProvider({ children }) {
  const params = useSearchParams()
  const view = params.get('view')
  const pushed = useRef(false)

  const urlFor = useCallback((next) => {
    const q = new URLSearchParams(window.location.search)
    if (next) q.set('view', next)
    else q.delete('view')
    return `${window.location.pathname}?${q}`
  }, [])

  const open = useCallback((next) => {
    pushed.current = true
    window.history.pushState(null, '', urlFor(next))
    window.scrollTo(0, 0)
  }, [urlFor])

  // After a save or delete: swap the screen without touching the history stack
  const close = useCallback(() => {
    pushed.current = false
    window.history.replaceState(null, '', urlFor(null))
    window.scrollTo(0, 0)
  }, [urlFor])

  // Back arrow and Escape
  const back = useCallback(() => {
    if (pushed.current) {
      pushed.current = false
      window.history.back()
    } else close()
  }, [close])

  return <ViewContext.Provider value={{ view, open, back, close }}>{children}</ViewContext.Provider>
}

/** Top of a settings screen: back arrow, title, a line under it, buttons on the right. */
export function SettingsHeader({ onBack, title, sub, search = false, className = '', children }) {
  return (
    <header className={`page-top flex items-center gap-2 min-h-[48px] max-md:min-h-[44px] ${className}`}>
      <button type="button" onClick={onBack} aria-label="Back" className="btn-icon-plain -ml-3">
        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl max-md:text-[20px] md:text-xl font-semibold leading-tight tracking-tight break-words">{title}</h1>
        {sub && <p className="page-sub break-all leading-[1.35]">{sub}</p>}
      </div>
      {search && <span className="md:hidden"><SearchButton /></span>}
      {children}
    </header>
  )
}

/** A second screen inside a category. Renders only while its view is open. */
export function SubScreen({ name, title, sub, search = false, children }) {
  const { view, back } = useSettingsView()
  const isOpen = view === name
  useEscapeKey(back, isOpen)
  if (!isOpen) return null
  return (
    <div className="flex flex-col gap-4">
      <SettingsHeader onBack={back} title={title} sub={sub} search={search} />
      {children}
    </div>
  )
}

// The pale lime button (a screen's second action) and the pale red one
export const SOFT_BUTTON = 'btn w-full md:w-auto md:self-start h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] bg-[#EFF9CB] text-neutral-950 hover:bg-[#E5F2B8] dark:bg-white/10 dark:text-neutral-50 dark:hover:bg-white/15 disabled:opacity-50'
export const SOFT_DANGER = 'btn w-full md:w-auto md:self-start h-[50px] max-md:h-[44px] text-[17px] max-md:text-[15px] bg-[#FBEAE7] text-[#B42318] hover:bg-[#F7DCD7] dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 disabled:opacity-50'
// A form's Save, pinned to the bottom of a phone. .save-bar hides the tab bar
// under it (globals.css), since these forms share their address with the list.
export const SAVE_BAR = 'action-bar save-bar md:justify-start md:mt-0'
export const SAVE_BUTTON = 'btn btn-primary btn-lg'
export const PAIR_BUTTON = 'btn btn-secondary h-[50px] max-md:h-[44px] px-2.5'

/** A row in a .list-card that opens something (or just states a fact without onClick). */
export function ItemRow({ title, sub, value, valueSub, onClick, disabled, label }) {
  const inner = (
    <>
      <span className="flex-1 min-w-0 flex flex-col gap-px">
        <span className="row-title [overflow-wrap:anywhere]">{title}</span>
        {sub && <span className="row-sub leading-[1.35]">{sub}</span>}
      </span>
      {(value || valueSub) && (
        <span className="shrink-0 max-w-[46%] flex flex-col items-end text-right">
          {value && <span className="row-value">{value}</span>}
          {valueSub && <span className="row-sub font-semibold leading-[1.35]">{valueSub}</span>}
        </span>
      )}
    </>
  )
  if (!onClick) return <div className="row">{inner}</div>
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="row w-full text-left disabled:opacity-50">
      {inner}
    </button>
  )
}
