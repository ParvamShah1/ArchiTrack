'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Palette, Check } from 'lucide-react'
import { updateBrandColor } from '@/app/actions/tenant'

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
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex items-center gap-3 mb-1">
        <Palette size={18} className="text-neutral-400" />
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">Brand Color</h2>
      </div>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-5">
        This color themes your in-app navigation, buttons, headings and challan accents.
      </p>

      {/* Preview */}
      <div className="flex items-center gap-4 mb-5">
        <div
          className="w-16 h-16 rounded-2xl border border-neutral-200 dark:border-neutral-700 shadow-inner"
          style={{ backgroundColor: isValid ? color : '#999' }}
        />
        <div className="flex-1">
          <button
            type="button"
            className="px-5 py-2.5 rounded-xl text-sm font-medium shadow-sm transition-transform active:scale-[0.98]"
            style={{ backgroundColor: isValid ? color : '#999', color: textColor === 'black' ? '#131315' : '#FAFAFA' }}
            disabled
          >
            Sample button
          </button>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">Live preview — save to apply.</p>
        </div>
      </div>

      {/* Color input row */}
      <div className="flex items-center gap-3 mb-4">
        <input
          type="color"
          value={isValid ? color : '#B01C1E'}
          onChange={(e) => setColor(e.target.value)}
          className="w-12 h-12 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 cursor-pointer"
          aria-label="Pick a color"
        />
        <input
          type="text"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="flex-1 px-4 py-3 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-xl uppercase focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
          placeholder="#DFFC7F"
          maxLength={7}
        />
      </div>

      {/* Presets */}
      <div className="mb-5">
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-2">Presets</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(preset => {
            const isSelected = preset.toLowerCase() === color.toLowerCase()
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setColor(preset)}
                className={`relative w-11 h-11 sm:w-9 sm:h-9 rounded-full border-2 transition-all ${
                  isSelected ? 'border-neutral-900 dark:border-white scale-110' : 'border-transparent hover:scale-105'
                }`}
                style={{ backgroundColor: preset }}
                aria-label={`Use ${preset}`}
                title={preset}
              >
                {isSelected && <Check size={14} className="absolute inset-0 m-auto text-white drop-shadow" />}
              </button>
            )
          })}
        </div>
      </div>

      {/* Button text color toggle */}
      <div className="mb-5">
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-2">Button text color</p>
        <div className="inline-flex p-1 bg-neutral-100 dark:bg-white/5 rounded-xl border border-neutral-200 dark:border-white/10">
          {[
            { key: 'white', label: 'White' },
            { key: 'black', label: 'Black' },
          ].map(opt => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setTextColor(opt.key)}
              className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                textColor === opt.key
                  ? 'shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
              style={textColor === opt.key
                ? { backgroundColor: isValid ? color : '#999', color: opt.key === 'black' ? '#131315' : '#FAFAFA' }
                : undefined}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">
          Choose the text color used on top of brand-colored buttons. Pick whichever has better contrast against your brand color.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300 px-4 py-3 rounded-xl text-sm mb-4">
          {error}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={!isDirty || !isValid || saving}
          className="px-5 py-2.5 bg-brand hover:bg-brand-dark text-brand-contrast rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving…' : 'Save brand color'}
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
            className="px-4 py-2.5 text-sm text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 transition-colors"
          >
            Reset
          </button>
        )}
        {saved && (
          <span className="inline-flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
            <Check size={16} />
            Saved
          </span>
        )}
      </div>
    </div>
  )
}
