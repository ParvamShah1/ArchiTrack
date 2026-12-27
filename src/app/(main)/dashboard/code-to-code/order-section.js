'use client'

import { useState, useEffect } from 'react'
import { searchPanels, createCodeOrder } from '@/app/actions/code-to-code'
import { useDebounce } from '@/lib/hooks/use-debounce'
import { Search, Plus, Minus, Trash2, MessageSquare } from 'lucide-react'
import ScreenHeader from '@/components/ui/screen-header'

// Before anything is typed, this many panels are listed
const SHOWN = 8

// The order being built. Phone: its own screen (when `open`) with a list to
// add from. Computer: a card beside the panels table, always there; panels are
// added from the table.
export default function OrderSection({ open, showroomName, panels, cart, setCart, creditor, onAdd }) {
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [orderNotes, setOrderNotes] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const lockedCreditorId = creditor?.id || null
  const lockedCreditorName = creditor?.name || ''

  useEffect(() => {
    let stale = false
    async function doSearch() {
      const results = debouncedSearch ? await searchPanels(debouncedSearch) : []
      if (!stale) setSearchResults(results)
    }
    doSearch()
    return () => { stale = true }
  }, [debouncedSearch])

  function addPanel(panel) {
    if (onAdd(panel)) setSearch('')
  }

  function updateQuantity(panelId, qty) {
    setCart(cart.map(item =>
      item.panel.id === panelId ? { ...item, quantity: Math.max(1, qty) } : item
    ))
  }

  function removeFromCart(panelId) {
    setCart(cart.filter(item => item.panel.id !== panelId))
  }

  function clearCart() {
    setCart([])
    setOrderNotes('')
  }

  async function handleSendOrder() {
    if (cart.length === 0) return

    const date = new Date().toLocaleDateString('en-IN')
    let message = `*From:* ${showroomName || 'Business'}\n`
    message += `*To:* ${lockedCreditorName}\n`
    message += `Date: ${date}\n\n`
    message += `*Order*\n`

    cart.forEach((item, index) => {
      message += `${index + 1}. ${item.panel.design_code} - Qty: ${item.quantity}\n`
    })

    message += `\n*Total Items: ${cart.length}*`
    message += `\n*Total Quantity: ${cart.reduce((sum, item) => sum + item.quantity, 0)}*`

    if (orderNotes.trim()) {
      message += `\n\n*Note:* ${orderNotes.trim()}`
    }

    const encoded = encodeURIComponent(message)
    window.open(`https://wa.me/?text=${encoded}`, '_blank')

    const result = await createCodeOrder({
      creditorId: lockedCreditorId,
      creditorName: lockedCreditorName,
      // Category is snapshotted alongside the codes so dashboard insights stay
      // correct even if the panel is later recategorised or deleted.
      items: cart.map(item => ({
        panel_no: item.panel.panel_no,
        design_code: item.panel.design_code,
        category_id: item.panel.category?.id || null,
        category_name: item.panel.category?.name || null,
        quantity: item.quantity
      }))
    })

    if (result?.error) {
      alert(`Order sent, but failed to save to history: ${result.error}`)
      return
    }

    clearCart()
  }

  const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0)

  const typed = search.trim().length > 0
  const searching = typed && search !== debouncedSearch
  const list = typed ? searchResults : panels.slice(0, SHOWN)
  const totals = {
    designs: `${cart.length} ${cart.length === 1 ? 'design' : 'designs'}`,
    panels: `${totalQuantity} ${totalQuantity === 1 ? 'panel' : 'panels'}`,
  }

  return (
    <div className={`${open ? 'max-md:fixed max-md:inset-0 max-md:z-40 flex' : 'hidden md:flex'} flex-col bg-neutral-50 dark:bg-[#131315] md:rounded-2xl md:border md:border-neutral-200 md:bg-white dark:md:border-neutral-800 dark:md:bg-neutral-900`}>
      <div className="max-md:flex-1 max-md:min-h-0 max-md:overflow-y-auto px-[max(1.25rem,calc(50%-260px))] max-md:px-[max(1rem,calc(50%-264px))] md:px-5 pt-[max(1.5rem,env(safe-area-inset-top))] max-md:pt-[calc(8px+env(safe-area-inset-top))] md:pt-0 pb-6 md:pb-4">
        <div className="md:hidden">
          <ScreenHeader back="/dashboard/code-to-code" title="Order panels" sub="One creditor for each order" />
        </div>

        <div className="flex flex-col gap-4">
          <label className="search md:hidden">
            <Search size={20} />
            <input
              type="search"
              placeholder="Search panels"
              aria-label="Search panels to add"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </label>

          {/* What is in the order */}
          <section className={`flex-col gap-2.5 md:gap-0 ${cart.length > 0 ? 'flex' : 'hidden md:flex'}`}>
            <div className="flex items-center justify-between gap-3 -my-2.5 md:my-0 md:min-h-[56px]">
              <h2 className="section-title min-w-0 break-words md:text-[17px] md:font-semibold md:text-neutral-950 dark:md:text-neutral-50">
                {creditor ? `Order to ${lockedCreditorName}` : 'Order'}
              </h2>
              {cart.length > 0 && (
                <button type="button" onClick={clearCart} className="link shrink-0 min-h-[44px]">Clear all</button>
              )}
            </div>
            {cart.length === 0 && <p className="muted pb-3">Add panels from the list. One creditor for each order.</p>}
            <div className={`list-card md:border-0 md:px-0 md:rounded-none ${cart.length === 0 ? 'hidden' : ''}`}>
              {cart.map(({ panel, quantity }) => (
                <div key={panel.id} className="row md:min-h-[78px]">
                  <span className="flex-1 min-w-0 flex flex-col gap-px md:hidden">
                    <span className="row-title">{panel.panel_no}</span>
                    <span className="row-sub break-words">{panel.design_code}</span>
                  </span>
                  <span className="flex-1 min-w-0 hidden md:flex flex-col">
                    <span className="row-title">{panel.design_code}</span>
                    <span className="row-sub break-words">Your panel {panel.panel_no}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQuantity(panel.id, quantity - 1)}
                      disabled={quantity <= 1}
                      aria-label={`One less of ${panel.panel_no}`}
                      className="btn-icon-plain"
                    >
                      <Minus size={18} />
                    </button>
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      aria-label={`Quantity of ${panel.panel_no}`}
                      value={quantity}
                      onChange={e => updateQuantity(panel.id, parseInt(e.target.value) || 1)}
                      className="field h-12 max-md:h-[44px] w-14 md:w-[72px] px-1 text-center text-[19px] max-md:text-[15px] tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => updateQuantity(panel.id, quantity + 1)}
                      aria-label={`One more of ${panel.panel_no}`}
                      className="btn-icon-plain"
                    >
                      <Plus size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(panel.id)}
                      aria-label={`Remove ${panel.panel_no} from the order`}
                      className="btn-icon-plain -mr-2"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Phone: panels to add */}
          <div className="md:hidden">
            {list.length === 0 ? (
              <p className="muted py-4 text-center">{searching ? 'Searching...' : 'No panels found'}</p>
            ) : (
              <div className="list-card">
                {list.map(panel => {
                  const isInCart = cart.some(item => item.panel.id === panel.id)
                  const isDifferentCreditor = lockedCreditorId && panel.creditor?.id !== lockedCreditorId
                  return (
                    <div key={panel.id} className="row min-h-[72px] max-md:min-h-[58px]">
                      <span className="flex-1 min-w-0 flex flex-col gap-px">
                        <span className="row-title">{panel.panel_no}</span>
                        <span className="row-sub break-words">{[panel.design_code, panel.creditor?.name].filter(Boolean).join(', ')}</span>
                        {isDifferentCreditor && <span className="status-warn text-[15px] max-md:text-[13px]">Different creditor</span>}
                      </span>
                      {isInCart ? (
                        <span className="row-sub shrink-0 font-semibold">In order</span>
                      ) : (
                        <button type="button" onClick={() => addPanel(panel)} aria-label={`Add ${panel.panel_no}`} className={`btn btn-soft h-11 w-[76px] px-0 shrink-0`}>
                          Add
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="order-notes" className="field-label">Notes (optional)</label>
            <textarea
              id="order-notes"
              value={orderNotes}
              onChange={e => setOrderNotes(e.target.value)}
              rows={2}
              placeholder="Urgent, needed by Friday"
              className="field resize-none"
            />
          </div>
        </div>
      </div>

      <div className="shrink-0 flex flex-col gap-3 max-md:flex-row max-md:items-center max-md:gap-4 px-[max(1.25rem,calc(50%-260px))] max-md:px-[max(1rem,calc(50%-264px))] md:px-5 pt-3 md:pt-0 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-5 max-md:bg-white max-md:dark:bg-neutral-900 max-md:border-t border-neutral-200 dark:border-neutral-800">
        <div className="bar-fact md:hidden">
          <span>{totals.designs}</span>
          <b>{totals.panels}</b>
        </div>
        <p className="hidden md:block muted tabular-nums">{totals.designs}, {totals.panels}</p>
        <button type="button" onClick={handleSendOrder} disabled={cart.length === 0} className="btn btn-primary btn-lg min-w-0 px-3 max-md:flex-1 md:w-full">
          <MessageSquare size={20} className="hidden md:block" />
          <span className="md:hidden">Send order on WhatsApp</span>
          <span className="hidden md:inline">Send on WhatsApp</span>
        </button>
      </div>
    </div>
  )
}
