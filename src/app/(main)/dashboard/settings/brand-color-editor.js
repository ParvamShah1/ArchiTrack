'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateBrandColor } from '@/app/actions/tenant'
import SettingsRow from './settings-row'
import { SOFT_BUTTON } from './settings-view'

const PRESETS = [
  '#DFFC7F', // lime (default)
  '#FFD84D', // yellow
  '#8FD3FF', // light blue
  '#FFB08A', // peach
  '#C9B6FF', // lilac
  '#8BE0B4', // mint
  '#B01C1E', // brand red
  '#0F766E', // teal
  '#1D4ED8', // indigo
  '#7C3AED', // violet
  '#DB2777', // pink
  '#EA580C', // orange
  '#0EA5E9', // sky
  '#FAFAFA', // off-white
]

const HEX_RE = /^#[0-9a-fA-F]{6}$/

export default function BrandColorEditor({ initialColor, initialTextColor }) {
  const router = useRouter()
  const [color, setColor] = useState(initialColor || '#DFFC7F')
  const [textColor, setTextColor] = useState(initialTextColor === 'black' ? 'black' : 'white')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const initialColorNorm = (initialColor || '#DFFC7F').toLowerCase()
  const initialTextNorm = initialTextColor === 'black' ? 'black' : 'white'
  const isDirty = color.toLowerCase() !== initialColorNorm || textColor !== initialTextNorm
  const isValid = HEX_RE.test(color)

  async function handleSave() {
    if (!isValid || saving) return
    setSaving(true)
    setError('')
    setSaved(false)
    const result = await updateBrandColor(color, textColor)
    setSaving(false)
    if (result?.error) {
      setError(result.error)
    } else {
      setSaved(true)
      router.refresh()
      setTimeout(() => setSaved(false), 2000)
    }
  }

  function handleReset() {
    setColor(initialColor || '#DFFC7F')
    setTextColor(initialTextNorm)
    setError('')
    setSaved(false)
  }

  return (
    <SettingsRow>
      {/* Preview, as a button looks */}
      <div
        aria-hidden="true"
        className="grid place-items-center h-14 max-md:h-[46px] rounded-xl text-[19px] max-md:text-[15px] font-semibold ring-1 ring-inset ring-black/5"
        style={{ backgroundColor: isValid ? color : '#999', color: textColor === 'black' ? '#131315' : '#FAFAFA' }}
      >
        Sample button
      </div>

      <div className="flex flex-wrap gap-2.5" role="group" aria-label="Ready colours">
        {PRESETS.map(preset => {
          const isSelected = preset.toLowerCase() === color.toLowerCase()
          return (
            <button
              key={preset}
              type="button"
              onClick={() => setColor(preset)}
              aria-pressed={isSelected}
              className={`w-12 h-12 max-md:h-[44px] max-md:w-[44px] rounded-full ${isSelected ? 'border-[3px] border-neutral-950 dark:border-neutral-50' : 'border border-[#CFCFD2] dark:border-neutral-700'}`}
              style={{ backgroundColor: preset }}
              aria-label={`Use ${preset}`}
              title={preset}
            />
          )
        })}
      </div>

      <div>
        <label htmlFor="brand_hex" className="field-label">Colour code</label>
        <div className="flex items-center gap-2.5">
          <input
            type="color"
            value={isValid ? color : '#B01C1E'}
            onChange={(e) => setColor(e.target.value)}
            className="w-[54px] h-[54px] max-md:h-[46px] max-md:w-[46px] p-1.5 shrink-0 rounded-[14px] max-md:rounded-[12px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 cursor-pointer"
            aria-label="Pick a colour"
          />
          <input
            id="brand_hex"
            type="text"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="field flex-1 min-w-0 uppercase"
            placeholder="#DFFC7F"
            maxLength={7}
          />
        </div>
      </div>

      <section className="flex flex-col gap-2.5">
        <h3 id="brand_text_label" className="section-title">Button text</h3>
        <div className="chips" role="radiogroup" aria-labelledby="brand_text_label">
          {[
            { key: 'black', label: 'Black' },
            { key: 'white', label: 'White' },
          ].map(opt => (
            <button
              key={opt.key}
              type="button"
              role="radio"
              aria-checked={textColor === opt.key}
              onClick={() => setTextColor(opt.key)}
              className={`chip ${textColor === opt.key ? 'chip-on' : ''}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {error && <p role="alert" className="status-bad">{error}</p>}
      {saved && <p role="status" className="status-ok">Saved</p>}

      <button type="button" onClick={handleSave} disabled={!isDirty || !isValid || saving} className="btn btn-primary w-full md:w-auto md:self-start h-14 max-md:h-[46px] text-[19px] max-md:text-[15px]">
        {saving ? 'Saving…' : 'Save colour'}
      </button>
      <button type="button" onClick={handleReset} disabled={!isDirty || saving} className={SOFT_BUTTON}>Reset</button>
    </SettingsRow>
  )
}
