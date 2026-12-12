'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRightLeft, Check, ChevronDown, FileText, UserX } from 'lucide-react'
import { convertQuotation } from '@/app/actions/quotations'

export default function ConvertQuotationButton({ quotationId, alreadyConverted, walkinEnabled = true }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function handleConvert(asWalkin) {
    setBusy(true)
    setOpen(false)
    const label = asWalkin ? 'walk-in receipt' : 'challan'
    if (!confirm(`Convert this quotation to a ${label}? Inventory will be deducted for any linked items.`)) {
      setBusy(false)
      return
    }
    const result = await convertQuotation(quotationId, { isWalkin: asWalkin })
    if (result.error) {
      alert('Error: ' + result.error)
      setBusy(false)
    } else {
      router.push(`/dashboard/challans/${result.challanId}`)
    }
  }

  if (alreadyConverted) {
    return (
      <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-300">
        <Check size={16} />
        Converted
      </span>
    )
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        disabled={busy}
        className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50"
      >
        <ArrowRightLeft size={18} />
        {busy ? 'Converting...' : 'Convert'}
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-lg overflow-hidden z-20">
          <button
            type="button"
            onClick={() => handleConvert(false)}
            className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
          >
            <FileText size={18} className="text-brand mt-0.5 shrink-0" />
            <div>
              <div className="font-medium text-neutral-900 dark:text-neutral-100">Challan</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">Customer delivery note. Next challan number used.</div>
            </div>
          </button>
          {walkinEnabled && (<>
          <div className="h-px bg-neutral-200 dark:bg-neutral-800" />
          <button
            type="button"
            onClick={() => handleConvert(true)}
            className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
          >
            <UserX size={18} className="text-amber-600 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium text-neutral-900 dark:text-neutral-100">Walk-in Receipt</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">Cash sale receipt — no customer ledger linkage.</div>
            </div>
          </button>
          </>)}
        </div>
      )}
    </div>
  )
}
