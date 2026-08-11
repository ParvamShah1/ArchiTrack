'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addBankAccount, deleteBankAccount } from '@/app/actions/bank-accounts'
import { Landmark, Plus, Trash2, X } from 'lucide-react'

export default function BankAccountsEditor({ accounts = [] }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  async function handleAdd(e) {
    e.preventDefault()
    setSaving(true)
    const result = await addBankAccount(new FormData(e.target))
    setSaving(false)
    if (result?.error) {
      alert('Error: ' + result.error)
    } else {
      e.target.reset()
      setIsOpen(false)
      router.refresh()
    }
  }

  async function handleDelete(account) {
    if (!confirm(`Remove ${account.bank_name} account ending ${account.account_number.slice(-4)}?`)) return
    setBusyId(account.id)
    const result = await deleteBankAccount(account.id)
    setBusyId(null)
    if (result?.error) alert('Error: ' + result.error)
    else router.refresh()
  }

  const inputClass = 'w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-brand">Bank Accounts</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Your business bank accounts, for sharing payment details with customers.
          </p>
        </div>
        {!isOpen && (
          <button
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium text-sm transition-colors"
          >
            <Plus size={17} />
            Add Account
          </button>
        )}
      </div>

      {/* Existing accounts */}
      {accounts.length === 0 && !isOpen ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400 py-6 text-center">
          No bank accounts added yet.
        </p>
      ) : (
        <div className="space-y-3">
          {accounts.map(acc => (
            <div
              key={acc.id}
              className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-neutral-100 dark:bg-white/5 flex items-center justify-center text-neutral-600 dark:text-neutral-300">
                <Landmark size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-neutral-900 dark:text-neutral-100">{acc.bank_name}</div>
                <div className="text-sm text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 break-all">
                  A/C {acc.account_number} · {acc.ifsc}
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {acc.branch}{acc.account_holder ? ` · ${acc.account_holder}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  onClick={() => handleDelete(acc)}
                  disabled={busyId === acc.id}
                  title="Remove account"
                  className="inline-flex items-center justify-center w-11 h-11 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add form */}
      {isOpen && (
        <form onSubmit={handleAdd} className="mt-4 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-900 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Add Bank Account</h3>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center justify-center w-9 h-9 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
              aria-label="Cancel"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bank_name" className="block text-sm font-medium mb-2">
                Bank Name <span className="text-red-500">*</span>
              </label>
              <input type="text" id="bank_name" name="bank_name" required className={inputClass} placeholder="HDFC Bank" />
            </div>
            <div>
              <label htmlFor="branch" className="block text-sm font-medium mb-2">
                Branch <span className="text-red-500">*</span>
              </label>
              <input type="text" id="branch" name="branch" required className={inputClass} placeholder="Andheri East" />
            </div>
            <div>
              <label htmlFor="account_number" className="block text-sm font-medium mb-2">
                Account Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text" id="account_number" name="account_number" required
                inputMode="numeric" maxLength={20}
                className={`${inputClass} font-mono`}
                placeholder="50100123456789"
              />
            </div>
            <div>
              <label htmlFor="ifsc" className="block text-sm font-medium mb-2">
                IFSC Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text" id="ifsc" name="ifsc" required
                maxLength={11}
                onChange={(e) => { e.target.value = e.target.value.toUpperCase() }}
                className={`${inputClass} font-mono uppercase`}
                placeholder="HDFC0001234"
              />
            </div>
          </div>

          <div>
            <label htmlFor="account_holder" className="block text-sm font-medium mb-2">
              Account Holder <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input type="text" id="account_holder" name="account_holder" className={inputClass} placeholder="Name as per bank records" />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Add Account'}
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
