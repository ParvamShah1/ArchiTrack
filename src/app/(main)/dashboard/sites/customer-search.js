'use client'

import { searchCustomers } from '@/app/actions/sites'
import { Search } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useDebounce } from '@/lib/hooks/use-debounce'

export default function CustomerSearch({ onSelectCustomer }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isSearching, setIsSearching] = useState(false)
  const [showResults, setShowResults] = useState(false)
  const [isCustomerSelected, setIsCustomerSelected] = useState(false)
  const debouncedQuery = useDebounce(query, 300)

  useEffect(() => {
    async function search() {
      if (debouncedQuery.length < 2 || isCustomerSelected) {
        setResults([])
        return
      }

      setIsSearching(true)
      const customers = await searchCustomers(debouncedQuery)
      setResults(customers)
      setIsSearching(false)
      setShowResults(true)
    }

    search()
  }, [debouncedQuery, isCustomerSelected])

  function handleSelect(customer) {
    onSelectCustomer(customer)
    setQuery(customer.name)
    setResults([])
    setShowResults(false)
    setIsCustomerSelected(true)
  }

  function handleInputChange(e) {
    setQuery(e.target.value)
    setIsCustomerSelected(false)
  }

  return (
    <div className="relative">
      <label className="search">
        <Search size={20} />
        <input
          type="search"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (results.length > 0 && query.length >= 2 && !isCustomerSelected) {
              setShowResults(true)
            }
          }}
          placeholder="Search customers"
          aria-label="Search customers by name, phone or email"
        />
      </label>

      {/* Search results */}
      {showResults && results.length > 0 && !isCustomerSelected && (
        <div className="absolute z-10 w-full mt-2 card px-4 shadow-lg max-h-80 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
          {results.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => handleSelect(customer)}
              className="w-full min-h-[56px] max-md:min-h-[52px] py-2.5 -mx-1 px-1 rounded-lg text-left hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
            >
              <p className="row-title">{customer.name}</p>
              <p className="row-sub break-words">{[customer.phone, customer.email].filter(Boolean).join(', ')}</p>
            </button>
          ))}
        </div>
      )}

      {/* No results */}
      {showResults && query.length >= 2 && results.length === 0 && !isSearching && !isCustomerSelected && (
        <div className="absolute z-10 w-full mt-2 card shadow-lg p-4">
          <p className="muted">No customers found</p>
        </div>
      )}
    </div>
  )
}
