'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {Check} from 'lucide-react'
import { updateBrandColor } from '@/app/actions/tenant'
import SettingsRow from './settings-row'

const PRESETS = [
  '#DFFC7F', // lime (default)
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

  return (
    <SettingsRow
      title="Brand colour"
      hint="Used on your buttons and printed documents."
    >
      <div className="card p-4 md:p-6 flex flex-col gap-5">
        {/* Preview */}
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800"
            style={{ backgroundColor: isValid ? color : '#999' }}
          />
          <div className="flex-1 min-w-0">
            <button
              type="button"
              className="btn"
              style={{ backgroundColor: isValid ? color : '#999', color: textColor === 'black' ? '#131315' : '#FAFAFA' }}
              disabled
            >
              Sample button
            </button>
            <p className="text-[15px] muted mt-1.5">Preview. Save to apply.</p>
          </div>
        </div>

        {/* Colour input row */}
        <div>
          <label htmlFor="brand_hex" className="field-label">Colour code</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={isValid ? color : '#B01C1E'}
              onChange={(e) => setColor(e.target.value)}
              className="w-[54px] h-[54px] shrink-0 rounded-[14px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 cursor-pointer"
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

        {/* Presets */}
        <div>
          <p className="field-label">Ready colours</p>
          <div className="flex flex-wrap gap-2.5">
            {PRESETS.map(preset => {
              const isSelected = preset.toLowerCase() === color.toLowerCase()
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  aria-pressed={isSelected}
                  className={`relative w-11 h-11 rounded-full border border-neutral-200 dark:border-neutral-800 transition-shadow ${
                    isSelected ? 'ring-2 ring-offset-2 ring-neutral-950 dark:ring-neutral-50 ring-offset-white dark:ring-offset-neutral-900' : ''
                  }`}
                  style={{ backgroundColor: preset }}
                  aria-label={`Use ${preset}`}
                  title={preset}
                >
                  {isSelected && <Check size={18} className="absolute inset-0 m-auto text-white mix-blend-difference" />}
                </button>
              )
            })}
          </div>
        </div>

        {/* Button text colour */}
        <div>
          <p id="brand_text_label" className="field-label">Button text</p>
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
          <p className="text-[15px] muted mt-2">
            The text colour on top of your brand colour. Pick the one that is easier to read.
          </p>
        </div>

        {error && <p role="alert" className="status-bad">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || !isValid || saving}
            className="btn btn-primary w-full md:w-auto"
          >
            {saving ? 'Saving…' : 'Save colour'}
          </button>
          {isDirty && !saving && (
            <button
              type="button"
              onClick={() => {
                setColor(initialColor || '#DFFC7F')
                setTextColor(initialTextNorm)
                setError('')
                setSaved(false)
              }}
              className="btn btn-ghost w-full md:w-auto"
            >
              Reset
            </button>
          )}
          {saved && <span role="status" className="status-ok">Saved</span>}
        </div>
      </div>
    </SettingsRow>
  )
}
