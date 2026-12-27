'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createProductType, deleteProductType } from '@/app/actions/product-types'
import SettingsRow from './settings-row'
import ProductConfigEditor from './product-config-editor'
import { useSettingsView, SubScreen, SAVE_BAR, SAVE_BUTTON, SOFT_DANGER, PAIR_BUTTON } from './settings-view'

// Settings → Inventory: pick a product type, then its sizes, thicknesses and
// grades. "Add" (beside the heading) opens the new product type form.
export default function ProductTypesEditor({ productTypes, configs = [], setupOn = false }) {
  const router = useRouter()
  const { close } = useSettingsView()
  // Types, plus any saved sizes whose type is no longer in the list
  const names = [...new Set([...productTypes.map(t => t.name), ...configs.map(c => c.product_type)])]
  const [picked, setPicked] = useState(null)
  const [name, setName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const active = names.includes(picked) ? picked : names[0]
  const type = productTypes.find(t => t.name === active)

  async function handleAdd(e) {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.target)
    const result = await createProductType(formData)
    setIsSubmitting(false)

    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      setPicked(name.trim())
      setName('')
      close()
      router.refresh()
    }
  }

  async function handleDelete(type) {
    if (!confirm(`Delete "${type.name}"? This will permanently delete all companies, inventory items, and configuration for this product type.`)) return

    const result = await deleteProductType(type.id)
    if (result.error) {
      alert('Error: ' + result.error)
    } else {
      router.refresh()
    }
  }

  return (
    <>
      <SettingsRow>
        {names.length === 0 && <p className="muted">No product types yet.</p>}
        {names.length > 0 && (
          <div className="tabs" role="group" aria-label="Product type">
            {names.map(n => (
              <button key={n} type="button" className="tab" aria-pressed={n === active} onClick={() => setPicked(n)}>{n}</button>
            ))}
          </div>
        )}

        {/* All stay mounted, so a value just added is still there after switching */}
        {configs.map(config => (
          <div key={config.id} className={config.product_type === active ? '' : 'hidden'}>
            <ProductConfigEditor config={config} />
          </div>
        ))}

        {type && (
          <>
            <div className="grid grid-cols-2 gap-2.5 md:flex">
              <Link href={`/dashboard/inventory/${type.slug}/companies`} className={`${PAIR_BUTTON} md:px-[22px]`}>Companies</Link>
              {setupOn && <Link href="/dashboard/inventory/setup" className={`${PAIR_BUTTON} md:px-[22px]`}>Set up items</Link>}
            </div>
            <button type="button" onClick={() => handleDelete(type)} className={SOFT_DANGER}>Delete {type.name}</button>
          </>
        )}
      </SettingsRow>

      <SubScreen name="add" title="Add product type">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <div>
            <label htmlFor="product_type_name" className="field-label">Product type</label>
            <input
              id="product_type_name" type="text" name="name" required placeholder="Laminate"
              value={name} onChange={(e) => setName(e.target.value)} className="field" autoFocus
            />
          </div>
          <div className={SAVE_BAR}>
            <button type="submit" disabled={isSubmitting || !name.trim()} className={SAVE_BUTTON}>
              {isSubmitting ? 'Adding…' : 'Add'}
            </button>
          </div>
        </form>
      </SubScreen>
    </>
  )
}
