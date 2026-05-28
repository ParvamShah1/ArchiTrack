'use client'

import { Building2, MapPin, Phone, FileText } from 'lucide-react'

export default function BusinessInfoDisplay({ tenant }) {
  if (!tenant) return null

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <h2 className="text-xl font-bold mb-4">Business Information</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="flex items-start gap-3">
          <Building2 size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
          <div>
            <p className="font-medium">{tenant.business_name || tenant.name}</p>
            {tenant.tagline && <p className="text-neutral-500 dark:text-neutral-400 text-xs">{tenant.tagline}</p>}
          </div>
        </div>

        {tenant.address && (
          <div className="flex items-start gap-3">
            <MapPin size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>{tenant.address}</p>
          </div>
        )}

        {tenant.phone && (
          <div className="flex items-start gap-3">
            <Phone size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>{tenant.phone}</p>
          </div>
        )}

        {tenant.gstin && (
          <div className="flex items-start gap-3">
            <FileText size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>GSTIN: {tenant.gstin}</p>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div
            className="w-4 h-4 rounded-full border border-neutral-300 dark:border-neutral-700"
            style={{ backgroundColor: tenant.brand_color || '#B01C1E' }}
          />
          <p>Brand Color: {tenant.brand_color || '#B01C1E'}</p>
        </div>
      </div>
    </div>
  )
}
