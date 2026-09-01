'use client'

import { useState, useEffect, useRef } from 'react'
import { searchPanels, createCodeOrder } from '@/app/actions/code-to-code'
import { useDebounce } from '@/lib/hooks/use-debounce'
import { Search, Plus, Minus, Trash2, Send, ShoppingCart } from 'lucide-react'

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
    <div className="space-y-6">
      {/* Search */}
      <div ref={searchRef} className="relative">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
          <input
            type="text"
            placeholder="Search by panel no or design code..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onFocus={() => searchResults.length > 0 && setShowResults(true)}
            className="w-full pl-10 pr-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand text-lg"
          />
        </div>

        {showResults && searchResults.length > 0 && (
          <div className="absolute z-20 w-full mt-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-lg max-h-72 overflow-y-auto">
            {searchResults.map(panel => {
              const isInCart = cart.find(item => item.panel.id === panel.id)
              const isDifferentCreditor = lockedCreditorId && panel.creditor.id !== lockedCreditorId
              return (
                <button
                  key={panel.id}
                  onClick={() => addToCart(panel)}
                  disabled={isInCart}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-4 transition-colors ${
                    isInCart
                      ? 'bg-neutral-50 dark:bg-neutral-900 text-neutral-400 dark:text-neutral-500 cursor-not-allowed'
                      : isDifferentCreditor
                        ? 'hover:bg-amber-50'
                        : 'hover:bg-neutral-50 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">{panel.panel_no}</span>
                      <span className="text-neutral-400 dark:text-neutral-500">|</span>
                      <span className="text-neutral-700 dark:text-neutral-300">{panel.design_code}</span>
                    </div>
                    <div className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">{panel.creditor?.name}</div>
                  </div>
                  {isInCart ? (
                    <span className="text-xs text-neutral-400 dark:text-neutral-500 shrink-0">In cart</span>
                  ) : isDifferentCreditor ? (
                    <span className="text-xs text-amber-500 shrink-0">Different creditor</span>
                  ) : (
                    <Plus size={18} className="text-brand shrink-0" />
                  )}
                </button>
              )
            })}
          </div>
        )}

        {showResults && search.length >= 1 && searchResults.length === 0 && (
          <div className="absolute z-20 w-full mt-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-lg px-4 py-6 text-center text-neutral-500 dark:text-neutral-400">
            No panels found
          </div>
        )}
      </div>

      {/* Cart */}
      {cart.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
          {/* Cart header */}
          <div className="px-6 py-4 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ShoppingCart size={20} className="text-brand" />
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">Order Items</span>
              <span className="bg-brand text-brand-contrast text-xs px-2.5 py-1 rounded-full font-medium">
                {lockedCreditorName}
              </span>
            </div>
            <button
              onClick={clearCart}
              className="text-sm text-red-500 hover:text-red-700 transition-colors"
            >
              Clear All
            </button>
          </div>

          {/* Cart items */}
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {cart.map(item => (
              <div key={item.panel.id} className="px-4 sm:px-6 py-4 flex items-center gap-2 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{item.panel.design_code}</div>
                  <div className="text-sm text-neutral-500 dark:text-neutral-400">Panel: {item.panel.panel_no}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateQuantity(item.panel.id, item.quantity - 1)}
                    disabled={item.quantity <= 1}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Minus size={16} />
                  </button>
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={e => updateQuantity(item.panel.id, parseInt(e.target.value) || 1)}
                    className="w-12 sm:w-14 text-center py-2 border border-neutral-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <button
                    onClick={() => updateQuantity(item.panel.id, item.quantity + 1)}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <Plus size={16} />
                  </button>
                </div>
                <button
                  onClick={() => removeFromCart(item.panel.id)}
                  className="p-2.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          {/* Cart footer */}
          <div className="px-6 py-4 bg-neutral-50 dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm text-neutral-600 dark:text-neutral-400">
                <span className="font-medium">{cart.length}</span> items, <span className="font-medium">{totalQuantity}</span> total qty
              </div>
            </div>
            <div className="mb-4">
              <label htmlFor="order-notes" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                Notes <span className="text-neutral-400 dark:text-neutral-500">(Optional — included in the WhatsApp message)</span>
              </label>
              <textarea
                id="order-notes"
                value={orderNotes}
                onChange={e => setOrderNotes(e.target.value)}
                rows={2}
                placeholder="e.g., Urgent — needed by Friday, deliver to godown"
                className="w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
              />
            </div>
            <button
              onClick={handleSendOrder}
              className="w-full flex items-center justify-center gap-2 bg-green-600 text-white py-3 rounded-xl font-medium hover:bg-green-700 transition-colors"
            >
              <Send size={18} />
              Send Order via WhatsApp
            </button>
          </div>
        </div>
      )}

      {cart.length === 0 && (
        <div className="text-center py-12 text-neutral-400 dark:text-neutral-500">
          <ShoppingCart size={48} className="mx-auto mb-3 opacity-30" />
          <p>Search and add panels to start an order</p>
        </div>
      )}
    </div>
  )
}
