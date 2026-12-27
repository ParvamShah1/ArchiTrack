'use client'

import { useState } from 'react'

/** Product type chips for the add company form; fills the form's product_type and slug. */
export default function ProductTypeField({ productTypes, initialSlug }) {
  const [slug, setSlug] = useState(initialSlug)
  const type = productTypes.find(t => t.slug === slug)
  return (
    <div>
      <input type="hidden" name="product_type" value={type.name} />
      <input type="hidden" name="slug" value={type.slug} />
      <p className="section-title mb-2.5">Product type</p>
      <div className="chips">
        {productTypes.map(t => (
          <button key={t.slug} type="button" onClick={() => setSlug(t.slug)} aria-pressed={t.slug === slug} className="chip">{t.name}</button>
        ))}
      </div>
    </div>
  )
}
