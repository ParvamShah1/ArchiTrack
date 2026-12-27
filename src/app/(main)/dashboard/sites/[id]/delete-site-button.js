'use client'

import { deleteSite } from '@/app/actions/sites'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { softDangerBtn } from '../ui'

export default function DeleteSiteButton({ siteId, flatNumber, backHref = '/dashboard/sites' }) {
  const [isDeleting, setIsDeleting] = useState(false)
  const router = useRouter()

  async function handleDelete() {
    if (!confirm(`Are you sure you want to delete "${flatNumber}"? This will also delete all laminate entries.`)) {
      return
    }

    setIsDeleting(true)
    const result = await deleteSite(siteId)
    
    if (result.error) {
      alert('Error deleting site: ' + result.error)
      setIsDeleting(false)
    } else {
      router.push(backHref)
    }
  }

  return (
    <button type="button" onClick={handleDelete} disabled={isDeleting} className={`${softDangerBtn} w-full md:w-auto md:self-start`}>
      {isDeleting ? 'Deleting...' : 'Delete site'}
    </button>
  )
}
