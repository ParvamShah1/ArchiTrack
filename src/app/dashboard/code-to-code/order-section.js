'use client'

import { useState, useEffect, useRef } from 'react'
import { searchPanels, createCodeOrder } from '@/app/actions/code-to-code'
import { useDebounce } from '@/lib/hooks/use-debounce'
import { Search, Plus, Minus, Trash2 } from 'lucide-react'

export default function OrderSection({ showroomName }) {
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [showResults, setShowResults] = useState(false)
  const [cart, setCart] = useState([])
  const [orderNotes, setOrderNotes] = useState('')
  const [lockedCreditorId, setLockedCreditorId] = useState(null)
  const [lockedCreditorName, setLockedCreditorName] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const searchRef = useRef(null)

  useEffect(() => {
    async function doSearch() {
      if (debouncedSearch.length < 1) {
        setSearchResults([])
        setShowResults(false)
        return
      }
      const results = await searchPanels(debouncedSearch)
      setSearchResults(results)
      setShowResults(true)
    }
    doSearch()
  }, [debouncedSearch])

  useEffect(() => {
    function handleClickOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowResults(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function addToCart(panel) {
    if (cart.length === 0) {
      setLockedCreditorId(panel.creditor.id)
      setLockedCreditorName(panel.creditor.name)
    } else if (panel.creditor.id !== lockedCreditorId) {
      alert(`All items must be from the same creditor (${lockedCreditorName}). This panel belongs to "${panel.creditor.name}".`)
      return
    }

    if (cart.find(item => item.panel.id === panel.id)) {
      alert('This panel is already in the cart.')
      return
    }

    setCart([...cart, { panel, quantity: 1 }])
    setSearch('')
    setSearchResults([])
    setShowResults(false)
  }

  function updateQuantity(panelId, qty) {
    setCart(cart.map(item =>
      item.panel.id === panelId ? { ...item, quantity: Math.max(1, qty) } : item
    ))
  }

  function removeFromCart(panelId) {
    const newCart = cart.filter(item => item.panel.id !== panelId)
    setCart(newCart)
    if (newCart.length === 0) {
      setLockedCreditorId(null)
      setLockedCreditorName('')
    }
  }

  function clearCart() {
    setCart([])
    setOrderNotes('')
    setLockedCreditorId(null)
    setLockedCreditorName('')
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

  return (
    <div className="flex flex-col gap-5 md:max-w-3xl">
      <div className="flex flex-col gap-2">
        <div ref={searchRef} className="relative">
          <label className="search">
            <Search size={20} />
            <input
              type="search"
              placeholder="Search panel number or design code"
              aria-label="Search panels to add"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowResults(true)}
            />
          </label>

          {showResults && searchResults.length > 0 && (
            <div className="absolute z-20 w-full mt-2 card px-4 shadow-lg max-h-80 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
              {searchResults.map(panel => {
                const isInCart = cart.find(item => item.panel.id === panel.id)
                const isDifferentCreditor = lockedCreditorId && panel.creditor.id !== lockedCreditorId
                return (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() => addToCart(panel)}
                    disabled={isInCart}
                    className="row w-full text-left disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="flex-1 min-w-0 flex flex-col gap-px">
                      <span className="row-title">{panel.panel_no}</span>
                      <span className="row-sub">
                        {panel.design_code}{panel.creditor?.name ? `, ${panel.creditor.name}` : ''}
                      </span>
                    </span>
                    {isInCart ? (
                      <span className="row-sub shrink-0">In order</span>
                    ) : isDifferentCreditor ? (
                      <span className="status-warn text-[15px] shrink-0">Different creditor</span>
                    ) : (
                      <span className="btn btn-primary btn-sm shrink-0">
                        <Plus size={18} />
                        Add
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {showResults && search.length >= 1 && searchResults.length === 0 && (
            <div className="absolute z-20 w-full mt-2 card shadow-lg px-4 py-6 text-center muted">
              No panels found
            </div>
          )}
        </div>
        <p className="page-sub">One creditor for each order</p>
      </div>

      {cart.length > 0 && (
        <>
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">Order to {lockedCreditorName}</h2>
              <button type="button" onClick={clearCart} className="link text-[15px] text-red-700 dark:text-red-400 min-h-[44px]">
                Clear all
              </button>
            </div>
            <div className="list-card">
              {cart.map(item => (
                <div key={item.panel.id} className="row flex-wrap">
                  <span className="flex-1 min-w-[8rem] flex flex-col gap-px">
                    <span className="row-title">{item.panel.panel_no}</span>
                    <span className="row-sub">{item.panel.design_code}</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.panel.id, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label={`One less of ${item.panel.panel_no}`}
                      className="btn-icon"
                    >
                      <Minus size={18} />
                    </button>
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      aria-label={`Quantity of ${item.panel.panel_no}`}
                      value={item.quantity}
                      onChange={e => updateQuantity(item.panel.id, parseInt(e.target.value) || 1)}
                      className="field field-sm w-16 text-center tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.panel.id, item.quantity + 1)}
                      aria-label={`One more of ${item.panel.panel_no}`}
                      className="btn-icon"
                    >
                      <Plus size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.panel.id)}
                      aria-label={`Remove ${item.panel.panel_no} from the order`}
                      className="btn-icon-plain text-red-700 dark:text-red-400"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div>
            <label htmlFor="order-notes" className="field-label">Notes (optional, goes in the WhatsApp message)</label>
            <textarea
              id="order-notes"
              value={orderNotes}
              onChange={e => setOrderNotes(e.target.value)}
              rows={2}
              placeholder="e.g. Needed by Friday, deliver to godown"
              className="field resize-none"
            />
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <p className="text-[17px] font-semibold tabular-nums">
              {cart.length} {cart.length === 1 ? 'design' : 'designs'}, {totalQuantity} {totalQuantity === 1 ? 'panel' : 'panels'}
            </p>
            <button type="button" onClick={handleSendOrder} className="btn btn-primary btn-lg w-full md:w-auto">
              Send order on WhatsApp
            </button>
          </div>
        </>
      )}

      {cart.length === 0 && (
        <p className="muted py-8 text-center">Search and add panels to start an order.</p>
      )}
    </div>
  )
}
