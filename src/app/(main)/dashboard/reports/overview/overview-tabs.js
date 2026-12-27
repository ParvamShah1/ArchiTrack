'use client'

import { createContext, useContext, useState } from 'react'

// Phone: the overview is split into Sales, Money and Stock, each with its own
// big figure. A computer shows everything, one after another.
const TabContext = createContext('')

/** tabs: [{ key, label, figure: { label, value, bad? } }] */
export default function OverviewTabs({ tabs, children }) {
  const [tab, setTab] = useState(tabs[0]?.key)
  const figure = tabs.find(t => t.key === tab)?.figure

  return (
    <TabContext.Provider value={tab}>
      {figure && (
        <div className="flex flex-col gap-1.5 md:hidden">
          <span className="muted">{figure.label}</span>
          <span className={`text-[42px] max-md:text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums break-words ${figure.bad ? 'text-[#B42318] dark:text-red-400' : ''}`}>{figure.value}</span>
        </div>
      )}
      {tabs.length > 1 && (
        <div className="tabs md:hidden" role="group" aria-label="Overview">
          {tabs.map(t => (
            <button key={t.key} type="button" className="tab" aria-pressed={t.key === tab} onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
      )}
      {children}
    </TabContext.Provider>
  )
}

/** Part of one tab. Stays mounted, so filters picked in it are kept. */
export function Pane({ tab, className = '', children }) {
  const open = useContext(TabContext)
  return <div className={`flex flex-col gap-4 md:gap-5 ${open === tab ? '' : 'max-md:hidden'} ${className}`}>{children}</div>
}
