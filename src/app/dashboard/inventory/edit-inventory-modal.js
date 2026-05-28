'use client'

import { updateInventoryItem } from '@/app/actions/inventory'
import { getCompanies } from '@/app/actions/companies'
import { getProductConfig } from '@/app/actions/product-config'
import { X } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'

export default function EditInventoryModal({ item, onClose }) {
  useEscapeKey(onClose)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [companies, setCompanies] = useState([])
  const [config, setConfig] = useState({ measurements: [], thicknesses: [], grades: [] })
  const router = useRouter()

  useEffect(() => {
    async function loadData() {
      const [companiesData, configData] = await Promise.all([
        getCompanies(item.product_type),
        getProductConfig(item.product_type)
      ])
      setCompanies(companiesData)
      if (configData) setConfig(configData)
    }
    loadData()
  }, [item.product_type])

  const measurements = config.measurements || []
  const thicknesses = config.thicknesses || []
  const grades = config.grades || []

  async function handleSubmit(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await updateInventoryItem(item.id, formData)

    if (result.error) {
      alert('Error updating inventory: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.refresh()
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-bold text-brand">Edit Inventory Item</h3>
          <button onClick={onClose} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="hidden" name="product_type" value={item.product_type} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Product Type (Read-only) */}
            <div>
              <label className="block text-sm font-medium mb-2">Product Type</label>
              <div className="px-4 py-3 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl text-neutral-700 dark:text-neutral-300">
                {item.product_type}
              </div>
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
                defaultValue={item.company_id}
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
                  defaultValue={item.grade}
                  className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select grade</option>
                  {grades.map((g) => (
                    <option key={g} value={g}>{g}</option>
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
                  defaultValue={item.measurement}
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
                defaultValue={item.thickness}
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
                defaultValue={item.quantity}
                className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium mb-2">Notes</label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              defaultValue={item.notes || ''}
              className="w-full px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand resize-none"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Updating...' : 'Update Item'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
