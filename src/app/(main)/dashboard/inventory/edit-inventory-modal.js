'use client'

import { updateInventoryItem } from '@/app/actions/inventory'
import { getCompanies } from '@/app/actions/companies'
import { getProductConfig } from '@/app/actions/product-config'
import { X } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Modal from '@/components/modal'

export default function EditInventoryModal({ item, onClose }) {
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
      alert('Could not save the item: ' + result.error)
      setIsSubmitting(false)
    } else {
      router.refresh()
      onClose()
    }
  }

  return (
    <Modal onClose={onClose} panelClassName="bg-white dark:bg-neutral-900 rounded-2xl max-md:rounded-[16px] p-5 md:p-6 max-w-2xl w-full max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="text-xl max-md:text-[18px] max-md:leading-[1.35] font-semibold">Edit stock item</h3>
          <p className="muted text-[15px] max-md:text-[13px]">{item.product_type}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-icon-plain -mr-2 -mt-1">
          <X size={22} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <input type="hidden" name="product_type" value={item.product_type} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="company_id" className="field-label">Company</label>
            <select id="company_id" name="company_id" required defaultValue={item.company_id} className="field">
              <option value="">Choose company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>{company.name}</option>
              ))}
            </select>
          </div>

          {grades.length > 0 && (
            <div>
              <label htmlFor="grade" className="field-label">Grade</label>
              <select id="grade" name="grade" required defaultValue={item.grade} className="field">
                <option value="">Choose grade</option>
                {grades.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          )}

          {measurements.length > 0 && (
            <div>
              <label htmlFor="measurement" className="field-label">Size</label>
              <select id="measurement" name="measurement" required defaultValue={item.measurement} className="field">
                <option value="">Choose size</option>
                {measurements.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="thickness" className="field-label">Thickness</label>
            <select id="thickness" name="thickness" required defaultValue={item.thickness} className="field">
              <option value="">Choose thickness</option>
              {thicknesses.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="quantity" className="field-label">In stock</label>
            <input type="number" inputMode="numeric" id="quantity" name="quantity" required min="0" defaultValue={item.quantity} className="field tabular-nums" />
          </div>
        </div>

        <div>
          <label htmlFor="notes" className="field-label">Notes (optional)</label>
          <textarea id="notes" name="notes" rows={2} defaultValue={item.notes || ''} className="field resize-none" />
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <button type="button" onClick={onClose} className="btn btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={isSubmitting} className="btn btn-primary flex-1">
            {isSubmitting ? 'Saving…' : 'Save item'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
