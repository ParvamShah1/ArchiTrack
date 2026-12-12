'use client'

import { useEffect } from 'react'

// Scrolling the mouse wheel over a focused number box changes its value in the
// browser (e.g. a quantity of 20 silently becomes 19.998). Blurring the box on
// wheel stops that and lets the page scroll instead. Mounted once in the
// dashboard layout, so it covers every number box in the app.
export default function NoWheelNumberInputs() {
  useEffect(() => {
    function onWheel(e) {
      const el = document.activeElement
      if (el instanceof HTMLInputElement && el.type === 'number' && el === e.target) el.blur()
    }
    document.addEventListener('wheel', onWheel, { passive: true })
    return () => document.removeEventListener('wheel', onWheel)
  }, [])
  return null
}
