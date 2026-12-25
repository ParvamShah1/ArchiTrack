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
      alert('Could not add the stock: ' + result.error)
      setIsSubmitting(false)
    } else {
      e.target.reset()
      setIsSubmitting(false)
      setProductType(productTypes[0]?.name || '')
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label htmlFor="product_type" className="field-label">Product type</label>
          <select
            id="product_type"
            name="product_type"
            value={productType}
            onChange={(e) => setProductType(e.target.value)}
            required
            className="field"
          >
            {productTypes.map((type) => (
              <option key={type.id} value={type.name}>{type.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="company_id" className="field-label">Company</label>
          <select id="company_id" name="company_id" required className="field">
            <option value="">Choose company</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>{company.name}</option>
            ))}
          </select>
        </div>

        {grades.length > 0 && (
          <div>
            <label htmlFor="grade" className="field-label">Grade</label>
            <select id="grade" name="grade" required className="field">
              <option value="">Choose grade</option>
              {grades.map((grade) => (
                <option key={grade} value={grade}>{grade}</option>
              ))}
            </select>
          </div>
        )}

        {measurements.length > 0 && (
          <div>
            <label htmlFor="measurement" className="field-label">Size</label>
            <select id="measurement" name="measurement" required className="field">
              <option value="">Choose size</option>
              {measurements.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="thickness" className="field-label">Thickness</label>
          <select id="thickness" name="thickness" required className="field">
            <option value="">Choose thickness</option>
            {thicknesses.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="quantity" className="field-label">How many?</label>
          <input type="number" inputMode="numeric" id="quantity" name="quantity" required min="0" className="field tabular-nums" placeholder="0" />
        </div>
      </div>

      <div>
        <label htmlFor="notes" className="field-label">Notes (optional)</label>
        <textarea id="notes" name="notes" rows={2} className="field resize-none" />
      </div>

      <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg w-full md:w-auto md:self-end">
        {isSubmitting ? 'Adding…' : 'Add stock'}
      </button>
    </form>
  )
}
