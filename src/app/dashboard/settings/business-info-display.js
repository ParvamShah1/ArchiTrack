'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateBusinessInfo } from '@/app/actions/tenant'
import SettingsRow from './settings-row'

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
      <SettingsRow
        title="Business information"
        hint="Name, address, phone, GSTIN and logo, as printed on your documents."
      >
        <form onSubmit={handleSubmit} className="card p-4 md:p-6 flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="business_name" className="field-label">Business name</label>
              <input
                type="text" id="business_name" name="business_name" required
                defaultValue={tenant.business_name || tenant.name || ''}
                className="field"
              />
              <p className="text-sm muted mt-1.5">
                Printed at the top of challans, quotations and PDFs
              </p>
            </div>
            <div>
              <label htmlFor="tagline" className="field-label">Tagline (optional)</label>
              <input type="text" id="tagline" name="tagline" defaultValue={tenant.tagline || ''} className="field" />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="field-label">Address (optional)</label>
            <textarea id="address" name="address" rows={2} defaultValue={tenant.address || ''} className="field resize-none" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="phone" className="field-label">Phone (optional)</label>
              <input type="text" id="phone" name="phone" defaultValue={tenant.phone || ''} className="field" />
            </div>
            <div>
              <label htmlFor="email" className="field-label">Email (optional)</label>
              <input type="email" id="email" name="email" defaultValue={tenant.email || ''} className="field" />
            </div>
          </div>

          <div>
            <label htmlFor="gstin" className="field-label">GSTIN (optional)</label>
            <input
              type="text" id="gstin" name="gstin" maxLength={15}
              defaultValue={tenant.gstin || ''}
              onChange={(e) => { e.target.value = e.target.value.toUpperCase() }}
              className="field font-mono uppercase"
              placeholder="27AAAAA0000A1Z5"
            />
            <p className="text-sm muted mt-1.5">
              Also decides your state for GST invoices (CGST+SGST vs IGST)
            </p>
          </div>

          {/* Logo */}
          <div>
            <label htmlFor="logo" className="field-label">Logo (optional)</label>
            <input type="hidden" name="remove_logo" value={removeLogo ? 'true' : 'false'} />
            <div className="flex items-center gap-4">
              {(logoPreview || (tenant.logo_url && !removeLogo)) ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoPreview || tenant.logo_url}
                  alt="Logo"
                  className="w-[72px] h-[72px] shrink-0 rounded-[14px] object-contain bg-white border border-neutral-200 dark:border-neutral-800 p-1"
                />
              ) : (
                <div className="w-[72px] h-[72px] shrink-0 rounded-[14px] border border-dashed border-neutral-300 dark:border-neutral-700 grid place-items-center text-[15px] muted">
                  None
                </div>
              )}
              <div className="min-w-0 flex flex-col items-start gap-1.5">
                <input
                  type="file" id="logo" name="logo" accept="image/*"
                  onChange={handleLogoPick}
                  className="block w-full text-[15px] text-neutral-600 dark:text-neutral-400 file:mr-3 file:h-11 file:px-4 file:rounded-full file:border file:border-solid file:border-neutral-200 dark:file:border-neutral-800 file:bg-white dark:file:bg-neutral-900 file:text-neutral-950 dark:file:text-neutral-50 file:text-[15px] file:font-semibold file:cursor-pointer"
                />
                {tenant.logo_url && !logoPreview && (
                  removeLogo ? (
                    <button type="button" onClick={() => setRemoveLogo(false)} className="link min-h-[44px]">
                      Undo remove
                    </button>
                  ) : (
                    <button type="button" onClick={() => setRemoveLogo(true)} className="link status-bad min-h-[44px]">
                      Remove logo
                    </button>
                  )
                )}
                <p className="text-sm muted">PNG or JPG, up to 2 MB</p>
              </div>
            </div>
          </div>

          {error && <p role="alert" className="status-bad">{error}</p>}

          <div className="flex flex-col-reverse md:flex-row md:justify-end gap-3 pt-1">
            <button type="button" onClick={cancelEdit} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </SettingsRow>
    )
  }

  const facts = [
    ['Name', tenant.business_name || tenant.name],
    ['Tagline', tenant.tagline],
    ['Address', tenant.address],
    ['Phone', tenant.phone],
    ['Email', tenant.email],
    ['GSTIN', tenant.gstin],
  ].filter(([, v]) => v)

  return (
    <SettingsRow
      title="Business information"
      hint="Name, address, phone, GSTIN and logo, as printed on your documents."
      action={
        <button onClick={() => setEditing(true)} className="btn btn-secondary">
          Edit
        </button>
      }
    >
      <div className="list-card">
        {facts.map(([label, v]) => (
          <div key={label} className="row items-start py-3.5 min-h-0">
            <span className="row-sub w-20 shrink-0 pt-px">{label}</span>
            <span className="row-title flex-1 min-w-0 whitespace-pre-line">{v}</span>
          </div>
        ))}
        <div className="row">
          <span className="row-sub w-20 shrink-0">Logo</span>
          {tenant.logo_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={tenant.logo_url}
              alt="Business logo"
              className="w-12 h-12 rounded-xl object-contain bg-white border border-neutral-200 dark:border-neutral-800 p-1"
            />
          ) : (
            <span className="row-title">None</span>
          )}
        </div>
        <div className="row">
          <span className="row-sub w-20 shrink-0">Colour</span>
          <span className="flex items-center gap-2.5 row-title">
            <span
              className="w-6 h-6 rounded-full border border-neutral-300 dark:border-neutral-700"
              style={{ backgroundColor: tenant.brand_color || '#B01C1E' }}
            />
            {tenant.brand_color || '#B01C1E'}
          </span>
        </div>
      </div>
    </SettingsRow>
  )
}
