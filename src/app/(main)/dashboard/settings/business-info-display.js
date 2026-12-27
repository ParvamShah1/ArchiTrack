'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateBusinessInfo } from '@/app/actions/tenant'
import { Camera } from 'lucide-react'
import { useSettingsView, SettingsHeader, SOFT_BUTTON, SAVE_BAR, SAVE_BUTTON, PAIR_BUTTON } from './settings-view'

export default function BusinessInfoDisplay({ tenant }) {
  const router = useRouter()
  const { view, open, back, close } = useSettingsView()
  const editing = view === 'edit'
  const formRef = useRef(null)
  const fileRef = useRef(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [logoPreview, setLogoPreview] = useState(null)
  const [removeLogo, setRemoveLogo] = useState(false)

  if (!tenant || (view && !editing)) return null

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSaved(false)
    const result = await updateBusinessInfo(new FormData(e.target))
    setSaving(false)
    if (result?.error) setError(result.error)
    else {
      // The form stays on screen on a computer: don't send the same logo again
      if (fileRef.current) fileRef.current.value = ''
      setLogoPreview(null)
      setRemoveLogo(false)
      setSaved(true)
      if (editing) close()
      router.refresh()
    }
  }

  function cancelEdit() {
    formRef.current?.reset()
    setError(null)
    setLogoPreview(null)
    setRemoveLogo(false)
    back()
  }

  // One file field, opened on the camera or on the saved photos
  function pickLogo(camera) {
    const input = fileRef.current
    if (!input) return
    if (camera) input.setAttribute('capture', 'environment')
    else input.removeAttribute('capture')
    input.click()
  }

  function handleLogoPick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setRemoveLogo(false)
    setLogoPreview(URL.createObjectURL(file))
  }

  const facts = [
    ['Name', tenant.business_name || tenant.name],
    ['Tagline', tenant.tagline],
    ['Address', tenant.address],
    ['Phone', tenant.phone],
    ['Email', tenant.email],
    ['GSTIN', tenant.gstin],
  ].filter(([, v]) => v)
  const logo = logoPreview || (tenant.logo_url && !removeLogo ? tenant.logo_url : null)

  return (
    <>
      {/* Phone: the details, with Edit opening the form as its own screen */}
      {!editing && (
        <section className="flex flex-col gap-4 md:hidden">
          <div className="flex flex-col gap-2.5">
            <h3 className="section-title">Printed on your documents</h3>
            <div className="list-card">
              {facts.map(([label, v]) => (
                <Fact key={label} label={label}><span className="whitespace-pre-line [overflow-wrap:anywhere]">{v}</span></Fact>
              ))}
              <Fact label="Logo">
                {tenant.logo_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={tenant.logo_url} alt="Business logo" className="w-11 h-11 rounded-xl object-contain bg-white border border-neutral-200 dark:border-neutral-800 p-1" />
                ) : 'None'}
              </Fact>
              <Fact label="Colour">
                <span className="inline-flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full border border-neutral-300 dark:border-neutral-700" style={{ backgroundColor: tenant.brand_color || '#B01C1E' }} />
                  {tenant.brand_color || '#B01C1E'}
                </span>
              </Fact>
            </div>
          </div>
          <button type="button" onClick={() => { setSaved(false); open('edit') }} className={SOFT_BUTTON}>Edit</button>
          {saved && <p role="status" className="status-ok">Saved</p>}
        </section>
      )}

      {/* The form: its own screen on a phone, always open on a computer */}
      <div data-closed={editing ? undefined : ''} className={editing ? 'flex flex-col gap-4' : 'hidden md:block'}>
        {editing && <SettingsHeader onBack={cancelEdit} title="Business information" />}
        <form ref={formRef} onSubmit={handleSubmit} onChange={() => setSaved(false)} className="flex flex-col gap-4 md:gap-[18px]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="business_name" className="field-label">Business name</label>
              <input
                type="text" id="business_name" name="business_name" required
                defaultValue={tenant.business_name || tenant.name || ''}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="tagline" className="field-label">Tagline (optional)</label>
              <input type="text" id="tagline" name="tagline" defaultValue={tenant.tagline || ''} className="field" />
            </div>
          </div>

          <div>
            <label htmlFor="address" className="field-label">Address (optional)</label>
            <textarea id="address" name="address" rows={3} defaultValue={tenant.address || ''} className="field resize-none" />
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
              className="field uppercase"
              placeholder="27AAAAA0000A1Z5"
            />
            <p className="row-sub mt-1.5">Also decides your state for GST invoices</p>
          </div>

          {/* Logo */}
          <div className="flex flex-col gap-2.5">
            <span className="muted">Logo (optional)</span>
            <input type="hidden" name="remove_logo" value={removeLogo ? 'true' : 'false'} />
            <input
              ref={fileRef} type="file" id="logo" name="logo" accept="image/*" aria-label="Logo"
              onChange={handleLogoPick} className="sr-only" tabIndex={-1}
            />
            {logo && (
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} alt="Logo" className="w-[72px] h-[72px] shrink-0 rounded-[14px] max-md:rounded-[12px] object-contain bg-white border border-neutral-200 dark:border-neutral-800 p-1" />
                {tenant.logo_url && !logoPreview && (
                  <button type="button" onClick={() => setRemoveLogo(true)} className="link status-bad min-h-[44px]">Remove logo</button>
                )}
              </div>
            )}
            {removeLogo && !logoPreview && (
              <button type="button" onClick={() => setRemoveLogo(false)} className="link min-h-[44px] self-start">Undo remove</button>
            )}
            <div className="grid grid-cols-2 gap-2.5 md:flex">
              <button type="button" onClick={() => pickLogo(true)} className={`${PAIR_BUTTON} md:hidden`}><Camera size={20} /> Camera</button>
              <button type="button" onClick={() => pickLogo(false)} className={`${PAIR_BUTTON} md:px-[22px]`}>
                <span className="md:hidden">Gallery</span><span className="hidden md:inline">Choose logo</span>
              </button>
            </div>
            <p className="row-sub">PNG or JPG, up to 2 MB</p>
          </div>

          {error && <p role="alert" className="status-bad">{error}</p>}
          {saved && <p role="status" className="status-ok">Saved</p>}

          <div className={SAVE_BAR}>
            <button type="submit" disabled={saving} className={SAVE_BUTTON}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </>
  )
}

function Fact({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-[48px] max-md:min-h-[44px] py-1.5">
      <span className="shrink-0 muted">{label}</span>
      <span className="font-semibold text-right leading-[1.35]">{children}</span>
    </div>
  )
}
