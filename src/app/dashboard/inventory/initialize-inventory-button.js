'use client'

import { initializeInventory } from '@/app/actions/inventory-generator'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function InitializeInventoryButton() {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  async function handleInitialize() {
    if (!confirm('Create a stock item for every company, size and thickness?')) {
      return
    }

    setIsLoading(true)
    
    try {
      const result = await initializeInventory()

      if (result.error) {
        alert('Could not create the stock items.\n\n' + result.error)
      } else {
        alert(`Created ${result.totalCreated} stock items.`)
        router.refresh()
      }
    } catch (error) {
      alert('Could not create the stock items.\n\n' + error.message)
      console.error('Initialization error:', error)
    }
    
    setIsLoading(false)
  }

  return (
    <button
      onClick={handleInitialize}
      disabled={isLoading}
      className="btn btn-primary btn-sm"
    >
      <RefreshCw size={18} className={isLoading ? 'animate-spin' : ''} />
      {isLoading ? 'Creating…' : 'Create stock items'}
    </button>
  )
}
