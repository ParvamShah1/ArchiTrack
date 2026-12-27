'use client'

import { useState, useRef } from 'react'
import { createTenantAndOnboard } from '@/app/actions/onboard'
import AuthShell, { authField, authButton } from '@/app/(main)/login/auth-shell'

export default function OnboardPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [brandColor, setBrandColor] = useState('#DFFC7F')
  const [logoPreview, setLogoPreview] = useState(null)
  const fileInputRef = useRef(null)

  function handleLogoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setError('Logo must be under 2MB')
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => setLogoPreview(ev.target.result)
    reader.readAsDataURL(file)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const formData = new FormData(e.target)
    const result = await createTenantAndOnboard(formData)
    if (result?.error) {
      setError(result.error)
      setLoading(false)
    }
  }

  return (
    <AuthShell title="Set up your business" sub="You can change product types and sizes later in Settings.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Logo upload */}
        <div>
          <span className="field-label">Business logo</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={logoPreview ? 'Change logo' : 'Upload logo'}
              className="w-[72px] h-[72px] shrink-0 rounded-[14px] border border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 grid place-items-center overflow-hidden text-[15px] muted"
            >
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                'None'
              )}
            </button>
            <div className="flex-1 min-w-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-secondary btn-sm h-11"
              >
                {logoPreview ? 'Change logo' : 'Upload logo'}
              </button>
              <p className="text-sm muted mt-1.5">JPG or PNG under 2MB. Shows in the app and on challans.</p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            name="logo"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleLogoChange}
            className="hidden"
          />
        </div>

        <div>
          <label htmlFor="ob_name" className="field-label">Business name</label>
          <input id="ob_name" type="text" name="name" required className={authField} placeholder="e.g. Sharma Plywood" />
        </div>

        <div>
          <label htmlFor="ob_business_name" className="field-label">Full legal name, for challans (optional)</label>
          <input id="ob_business_name" type="text" name="business_name" className={authField} placeholder="e.g. Sharma Ply & Laminates" />
          <p className="text-sm muted mt-1.5">Leave blank to use the business name above</p>
        </div>

        <div>
          <label htmlFor="ob_tagline" className="field-label">Tagline (optional)</label>
          <input id="ob_tagline" type="text" name="tagline" className={authField} placeholder="e.g. Designer laminates showroom" />
        </div>

        <div>
          <label htmlFor="ob_address" className="field-label">Address (optional)</label>
          <textarea id="ob_address" name="address" rows={2} className={`${authField} resize-none`} placeholder="Shop address" />
        </div>

        <div>
          <label htmlFor="ob_phone" className="field-label">Phone (optional)</label>
          <input id="ob_phone" type="tel" name="phone" className={authField} placeholder="e.g. 9876543210" />
        </div>

        <div>
          <label htmlFor="ob_gstin" className="field-label">GSTIN (optional)</label>
          <input id="ob_gstin" type="text" name="gstin" className={`${authField} uppercase`} placeholder="e.g. 27AABCU9603R1ZM" />
        </div>

        <div>
          <label htmlFor="ob_brand" className="field-label">Brand colour</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              name="brand_color"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              aria-label="Pick a colour"
              className="w-[54px] h-[54px] shrink-0 rounded-[14px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 cursor-pointer"
            />
            <input
              id="ob_brand"
              type="text"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              className={`${authField} flex-1 min-w-0 uppercase`}
              placeholder="#DFFC7F"
            />
          </div>
          <p className="text-sm muted mt-1.5">Used on your buttons inside the app and on printed documents.</p>
        </div>

        <input type="hidden" name="email" value="" />

        {error && <p role="alert" className="status-bad">{error}</p>}

        <button type="submit" disabled={loading} className={authButton}>
          {loading ? 'Setting up…' : 'Create business'}
        </button>
      </form>
    </AuthShell>
  )
}
