'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateBusinessInfo } from '@/app/actions/tenant'
import { Building2, MapPin, Phone, FileText, Mail, Pencil, X } from 'lucide-react'

export default function BusinessInfoDisplay({ tenant }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [logoPreview, setLogoPreview] = useState(null)
  const [removeLogo, setRemoveLogo] = useState(false)

  if (!tenant) return null

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const result = await updateBusinessInfo(new FormData(e.target))
    setSaving(false)
    if (result?.error) setError(result.error)
    else {
      setEditing(false)
      setLogoPreview(null)
      setRemoveLogo(false)
      router.refresh()
    }
  }

  const inputClass = 'w-full px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand'

  function cancelEdit() {
    setEditing(false)
    setError(null)
    setLogoPreview(null)
    setRemoveLogo(false)
  }

  function handleLogoPick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setRemoveLogo(false)
    setLogoPreview(URL.createObjectURL(file))
  }

  if (editing) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold">Business Information</h2>
          <button
            onClick={cancelEdit}
            aria-label="Cancel"
            className="inline-flex items-center justify-center w-9 h-9 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="business_name" className="block text-sm font-medium mb-2">
                Business Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text" id="business_name" name="business_name" required
                defaultValue={tenant.business_name || tenant.name || ''}
                className={inputClass}
              />
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Printed at the top of challans, quotations and PDFs
              </p>
            </div>
            <div>
              <label htmlFor="tagline" className="block text-sm font-medium mb-2">
                Tagline <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input type="text" id="tagline" name="tagline" defaultValue={tenant.tagline || ''} className={inputClass} />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="block text-sm font-medium mb-2">
              Address <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <textarea id="address" name="address" rows={2} defaultValue={tenant.address || ''} className={`${inputClass} resize-none`} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="phone" className="block text-sm font-medium mb-2">
                Phone <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input type="text" id="phone" name="phone" defaultValue={tenant.phone || ''} className={inputClass} />
            </div>
            <div>
              <label htmlFor="email" className="block text-sm font-medium mb-2">
                Email <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
              </label>
              <input type="email" id="email" name="email" defaultValue={tenant.email || ''} className={inputClass} />
            </div>
          </div>

          <div>
            <label htmlFor="gstin" className="block text-sm font-medium mb-2">
              GSTIN <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input
              type="text" id="gstin" name="gstin" maxLength={15}
              defaultValue={tenant.gstin || ''}
              onChange={(e) => { e.target.value = e.target.value.toUpperCase() }}
              className={`${inputClass} font-mono uppercase`}
              placeholder="27AAAAA0000A1Z5"
            />
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Also decides your state for GST invoices (CGST+SGST vs IGST)
            </p>
          </div>

          {/* Logo */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Logo <span className="text-neutral-400 dark:text-neutral-500">(Optional)</span>
            </label>
            <input type="hidden" name="remove_logo" value={removeLogo ? 'true' : 'false'} />
            <div className="flex items-center gap-4">
              {(logoPreview || (tenant.logo_url && !removeLogo)) ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoPreview || tenant.logo_url}
                  alt="Logo"
                  className="w-16 h-16 rounded-lg object-contain bg-white border border-neutral-200 dark:border-neutral-700 p-1"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-400 text-xs">
                  None
                </div>
              )}
              <div className="text-sm space-y-1">
                <input
                  type="file" id="logo" name="logo" accept="image/*"
                  onChange={handleLogoPick}
                  className="block text-sm text-neutral-600 dark:text-neutral-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-neutral-300 dark:file:border-neutral-700 file:bg-white dark:file:bg-neutral-800 file:text-sm file:font-medium file:cursor-pointer"
                />
                {tenant.logo_url && !logoPreview && (
                  removeLogo ? (
                    <button type="button" onClick={() => setRemoveLogo(false)} className="text-brand font-medium hover:underline">
                      Undo remove
                    </button>
                  ) : (
                    <button type="button" onClick={() => setRemoveLogo(true)} className="text-red-600 dark:text-red-400 font-medium hover:underline">
                      Remove logo
                    </button>
                  )
                )}
                <p className="text-xs text-neutral-500 dark:text-neutral-400">PNG or JPG, up to 2 MB</p>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg">
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="submit" disabled={saving}
              className="flex-1 bg-brand text-brand-contrast py-3 rounded-xl font-medium hover:bg-brand-dark transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="px-6 py-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6">
      <div className="flex items-start justify-between gap-3 mb-4">
        <h2 className="text-xl font-bold">Business Information</h2>
        <button
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium text-sm transition-colors flex-shrink-0"
        >
          <Pencil size={15} />
          Edit
        </button>
      </div>

      {tenant.logo_url && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={tenant.logo_url}
          alt="Business logo"
          className="w-16 h-16 rounded-lg object-contain bg-white border border-neutral-200 dark:border-neutral-700 p-1 mb-4"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="flex items-start gap-3">
          <Building2 size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
          <div>
            <p className="font-medium">{tenant.business_name || tenant.name}</p>
            {tenant.tagline && <p className="text-neutral-500 dark:text-neutral-400 text-xs">{tenant.tagline}</p>}
          </div>
        </div>

        {tenant.address && (
          <div className="flex items-start gap-3">
            <MapPin size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>{tenant.address}</p>
          </div>
        )}

        {tenant.phone && (
          <div className="flex items-start gap-3">
            <Phone size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>{tenant.phone}</p>
          </div>
        )}

        {tenant.email && (
          <div className="flex items-start gap-3">
            <Mail size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>{tenant.email}</p>
          </div>
        )}

        {tenant.gstin && (
          <div className="flex items-start gap-3">
            <FileText size={16} className="text-neutral-400 dark:text-neutral-500 mt-0.5" />
            <p>GSTIN: {tenant.gstin}</p>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div
            className="w-4 h-4 rounded-full border border-neutral-300 dark:border-neutral-700"
            style={{ backgroundColor: tenant.brand_color || '#B01C1E' }}
          />
          <p>Brand Color: {tenant.brand_color || '#B01C1E'}</p>
        </div>
      </div>
    </div>
  )
}
