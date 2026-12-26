'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Edit, Trash2 } from 'lucide-react'
import { useCan } from '@/components/permissions-context'
import SearchInput from '@/app/components/search-input'
import Pagination from '@/app/components/pagination'
import ScreenHeader from '@/components/ui/screen-header'
import { useOpenBeside } from '@/components/purchases/open-row'
import { AddLabel, BTN_ADD, LIST_HEADER } from '@/components/purchases/ui'
import { formatPhone } from '@/lib/utils'
import { CreditorForm, confirmDeleteCreditor } from './creditor-manage'

// Params of the creditor beside the list; they don't carry over to the next one
const PANEL_PARAMS = ['filter', 'year', 'startDate', 'endDate']

export default function CreditorsList({ creditors, currentPage, totalCount, pageSize, hasSearch, search = null, selectedId = null, panel = null }) {
  const can = useCan()
  const canEdit = can('creditors.edit')
  const canDelete = can('creditors.delete')
  const canCreate = can('creditors.create')
  const canLedger = can('creditors.ledger')
  const router = useRouter()
  // null: closed, 'new': a new creditor, else the creditor being edited
  const [form, setForm] = useState(null)
  const { openId, isOpening, open } = useOpenBeside(selectedId, PANEL_PARAMS)

  async function handleDelete(c) {
    if (await confirmDeleteCreditor(c)) router.refresh()
  }

  const none = <p className="muted py-4">{hasSearch ? 'No creditors match your search.' : 'No creditors added yet.'}</p>
  const searchBox = (className) => <SearchInput placeholder="Search creditors" paramKey="q" pageParam="page" className={className} />
  const pages = <Pagination currentPage={currentPage} totalCount={totalCount} pageSize={pageSize} pageParam="page" />

  return (
    <div>
      <div className={LIST_HEADER}>
        <ScreenHeader back="/dashboard/buy" backLabel="Back to Buy" title="Creditors">
          {search}
          {canCreate && (
            <button type="button" onClick={() => setForm('new')} aria-label="New creditor" className={BTN_ADD}>
              <AddLabel>New creditor</AddLabel>
            </button>
          )}
        </ScreenHeader>
      </div>

      {/* Phone and tablet */}
      <div className={panel ? 'lg:hidden' : ''}>
        {searchBox('w-full md:w-80 mb-4')}
        {creditors.length === 0 ? none : (
          <>
            {/* Phone: rows. Edit and delete are on the creditor's own screen. */}
            <div className="list-card md:hidden">
              {creditors.map(c => (
                <Link key={c.id} href={`/dashboard/creditors/${c.id}`} className="row">
                  <span className="flex-1 min-w-0 flex flex-col gap-px">
                    <span className="row-title">{c.name}</span>
                    {(c.phone || c.gstin) && (
                      <span className="row-sub break-words">{[formatPhone(c.phone), c.gstin].filter(Boolean).join(', ')}</span>
                    )}
                  </span>
                </Link>
              ))}
            </div>

            <div className="card overflow-hidden hidden md:block">
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>GSTIN</th>
                      <th className="num">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {creditors.map(c => (
                      <tr key={c.id}>
                        <td className="font-semibold">
                          <Link href={`/dashboard/creditors/${c.id}`} className="hover:underline underline-offset-[3px]">{c.name}</Link>
                        </td>
                        <td className="muted whitespace-nowrap">{c.phone || '—'}</td>
                        <td className="muted">{c.gstin || '—'}</td>
                        <td>
                          <div className="flex justify-end items-center gap-1">
                            {canLedger && (
                              <Link href={`/dashboard/creditors/${c.id}/payments`} className="btn btn-ghost btn-sm">Payments</Link>
                            )}
                            {canEdit && (
                              <button type="button" onClick={() => setForm(c)} title="Edit creditor" aria-label={`Edit ${c.name}`} className="btn-icon-plain">
                                <Edit size={18} />
                              </button>
                            )}
                            {canDelete && (
                              <button type="button" onClick={() => handleDelete(c)} title="Delete creditor" aria-label={`Delete ${c.name}`} className="btn-icon-plain text-red-700 dark:text-red-400">
                                <Trash2 size={18} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {pages}
          </>
        )}
      </div>

      {/* Computer: names on the left, the picked creditor on the right */}
      {panel && (
        <div className="hidden lg:grid items-start gap-[18px] grid-cols-[minmax(0,1fr)_minmax(0,2.14fr)]">
          <div className="card px-5 pt-4 pb-3 sticky top-[142px] max-h-[calc(100vh-160px)] overflow-y-auto">
            {searchBox('w-full mb-2')}
            <div className="flex flex-col gap-0.5 -mx-2.5">
              {creditors.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => open(c.id)}
                  aria-current={openId === c.id ? 'true' : undefined}
                  className={`flex flex-col justify-center min-h-[62px] px-3 py-1.5 rounded-[14px] text-left ${openId === c.id
                    ? 'bg-[color-mix(in_srgb,var(--color-brand)_45%,white)] dark:bg-[color-mix(in_srgb,var(--color-brand)_18%,#131315)]'
                    : 'hover:bg-neutral-50 dark:hover:bg-white/5'}`}
                >
                  <span className="font-semibold break-words">{c.name}</span>
                  {c.phone && <span className="row-sub">{formatPhone(c.phone)}</span>}
                </button>
              ))}
            </div>
            {pages}
          </div>
          <div className={`transition-opacity ${isOpening ? 'opacity-50' : ''}`}>{panel}</div>
        </div>
      )}

      {form && <CreditorForm creditor={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </div>
  )
}
