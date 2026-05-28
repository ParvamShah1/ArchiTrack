'use client'

import { createInventoryItem } from '@/app/actions/inventory'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function AddInventoryForm({ productTypes, productConfigs, allCompanies }) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [productType, setProductType] = useState(productTypes[0]?.name || '')
  const router = useRouter()

  // Get config for selected product type
  const config = productConfigs.find(c => c.product_type === productType)
  const measurements = config?.measurements || []
  const thicknesses = config?.thicknesses || []
  const grades = config?.grades || []
  const companies = allCompanies.filter(c => c.product_type === productType)

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await createInventoryItem(formData)

    if (result.error) {
      alert('Error adding inventory: ' + result.error)
      setIsSubmitting(false)
    } else {
      e.target.reset()
      setIsSubmitting(false)
      setProductType(productTypes[0]?.name || '')
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Product Type */}
        <div>
          <label htmlFor="product_type" className="block text-sm font-medium mb-2">
            Product Type <span className="text-red-500">*</span>
          </label>
          <select
            id="product_type"
            name="product_type"
            value={productType}
            onChange={(e) => setProductType(e.target.value)}
            required
            className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {productTypes.map((type) => (
              <option key={type.id} value={type.name}>{type.name}</option>
            ))}
          </select>
        </div>

        {/* Company */}
        <div>
          <label htmlFor="company_id" className="block text-sm font-medium mb-2">
            Company <span className="text-red-500">*</span>
          </label>
          <select
            id="company_id"
            name="company_id"
            required
            className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="">Select company</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>{company.name}</option>
            ))}
          </select>
        </div>

        {/* Grade (if configured) */}
        {grades.length > 0 && (
          <div>
            <label htmlFor="grade" className="block text-sm font-medium mb-2">
              Grade <span className="text-red-500">*</span>
            </label>
            <select
              id="grade"
              name="grade"
              required
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
            >
              <option value="">Select grade</option>
              {grades.map((grade) => (
                <option key={grade} value={grade}>{grade}</option>
              ))}
            </select>
          </div>
        )}

        {/* Measurement (if configured) */}
        {measurements.length > 0 && (
          <div>
            <label htmlFor="measurement" className="block text-sm font-medium mb-2">
              Measurement <span className="text-red-500">*</span>
            </label>
            <select
              id="measurement"
              name="measurement"
              required
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
            >
              <option value="">Select measurement</option>
              {measurements.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        )}

        {/* Thickness */}
        <div>
          <label htmlFor="thickness" className="block text-sm font-medium mb-2">
            Thickness <span className="text-red-500">*</span>
          </label>
          <select
            id="thickness"
            name="thickness"
            required
            className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="">Select thickness</option>
            {thicknesses.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        {/* Quantity */}
        <div>
          <label htmlFor="quantity" className="block text-sm font-medium mb-2">
            Quantity <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            id="quantity"
            name="quantity"
            required
            min="0"
            className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
            placeholder="0"
          />
        </div>
      </div>

      <div>
        <label htmlFor="notes" className="block text-sm font-medium mb-2">
          Notes <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
          placeholder="Additional notes"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
      >
        {isSubmitting ? 'Adding...' : 'Add to Inventory'}
      </button>
    </form>
  )
}
