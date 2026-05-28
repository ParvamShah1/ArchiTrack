'use client'

import { useState, useRef } from 'react'
import Link from 'next/link'
import { createTenantAndOnboard } from '@/app/actions/onboard'
import { Building2, MapPin, Phone, FileText, Palette, ImagePlus } from 'lucide-react'

const interStyle = { fontFamily: 'var(--font-inter), "Helvetica Neue", Helvetica, Arial, sans-serif' }
const headingStyle = { ...interStyle, letterSpacing: '-0.035em' }

const inputClass = 'w-full px-4 py-3 bg-[#131315] border border-white/10 text-[#FAFAFA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DFFC7F] focus:border-transparent placeholder-[#6B6B6B] transition-all'
const labelClass = 'block text-xs font-semibold mb-2 text-[#C9C7C7] uppercase tracking-wider'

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
    <div className="min-h-screen bg-[#131315] text-[#FAFAFA]" style={interStyle}>
      {/* Top bar */}
      <div className="px-4 sm:px-6 lg:px-10 py-4 sm:py-6 border-b border-white/5">
        <Link href="/" className="inline-flex items-center hover:opacity-80 transition-opacity">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/architrack-wordmark.png" alt="ArchiTrack" className="h-10 sm:h-12 w-auto" />
        </Link>
      </div>

      <div className="relative px-4 sm:px-6 py-12 overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -z-0 w-[700px] h-[500px] rounded-full blur-[160px] opacity-10" style={{ background: '#DFFC7F' }} />

        <div className="relative max-w-xl mx-auto">
          {/* Header */}
          <div className="text-center mb-10">
            <div
              className="w-16 h-16 mx-auto mb-5 rounded-2xl flex items-center justify-center overflow-hidden border border-white/10"
              style={{ backgroundColor: logoPreview ? '#FAFAFA' : '#1f1f23' }}
            >
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoPreview} alt="Logo preview" className="w-full h-full object-cover" />
              ) : (
                <Building2 size={28} className="text-[#DFFC7F]" />
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={headingStyle}>Set up your business</h1>
            <p className="text-[#C9C7C7] text-sm">Enter your details to get started</p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Logo Upload */}
              <div>
                <label className={labelClass}>
                  <ImagePlus size={12} className="inline mr-1.5 -mt-0.5" />
                  Business Logo
                </label>
                <div className="flex items-center gap-4">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-20 h-20 rounded-xl border-2 border-dashed border-white/15 flex items-center justify-center cursor-pointer hover:border-[#DFFC7F]/50 transition-colors overflow-hidden bg-[#131315]"
                  >
                    {logoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <ImagePlus size={22} className="text-[#6B6B6B]" />
                    )}
                  </div>
                  <div className="flex-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-sm font-semibold text-[#DFFC7F] hover:opacity-80 transition-opacity"
                    >
                      {logoPreview ? 'Change logo' : 'Upload logo'}
                    </button>
                    <p className="text-xs text-[#6B6B6B] mt-1">JPG, PNG under 2MB. Shows on navbar and challans.</p>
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
                <label className={labelClass}>
                  <Building2 size={12} className="inline mr-1.5 -mt-0.5" />
                  Business Name *
                </label>
                <input type="text" name="name" required className={inputClass} placeholder="e.g. Sharma Plywood" />
              </div>

              <div>
                <label className={labelClass}>Full Legal Name (for challans)</label>
                <input type="text" name="business_name" className={inputClass} placeholder="e.g. Sharma Ply & Laminates" />
                <p className="text-xs text-[#6B6B6B] mt-1.5">Leave blank to use business name above</p>
              </div>

              <div>
                <label className={labelClass}>Tagline</label>
                <input type="text" name="tagline" className={inputClass} placeholder="e.g. EXCLUSIVE SHOWROOM OF DESIGNER LAMINATES" />
              </div>

              <div>
                <label className={labelClass}>
                  <MapPin size={12} className="inline mr-1.5 -mt-0.5" />
                  Business Address
                </label>
                <textarea name="address" rows={2} className={`${inputClass} resize-none`} placeholder="Shop address..." />
              </div>

              <div>
                <label className={labelClass}>
                  <Phone size={12} className="inline mr-1.5 -mt-0.5" />
                  Phone Number
                </label>
                <input type="tel" name="phone" className={inputClass} placeholder="e.g. 9876543210" />
              </div>

              <div>
                <label className={labelClass}>
                  <FileText size={12} className="inline mr-1.5 -mt-0.5" />
                  GSTIN
                </label>
                <input type="text" name="gstin" className={`${inputClass} uppercase`} placeholder="e.g. 27AABCU9603R1ZM" />
              </div>

              <div>
                <label className={labelClass}>
                  <Palette size={12} className="inline mr-1.5 -mt-0.5" />
                  Brand Color
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    name="brand_color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="w-12 h-12 rounded-xl border border-white/10 bg-[#131315] cursor-pointer"
                  />
                  <input
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className={`${inputClass} uppercase`}
                    placeholder="#DFFC7F"
                  />
                </div>
                <p className="text-xs text-[#6B6B6B] mt-1.5">This is the color tenants see <em>inside</em> the app — ArchiTrack&apos;s outer theme stays lime.</p>
              </div>

              <input type="hidden" name="email" value="" />

              {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-300 px-4 py-3 rounded-xl text-sm">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#DFFC7F] hover:bg-[#cdee69] text-[#131315] py-3 rounded-full font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Setting up...' : 'Create business'}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-[#6B6B6B] mt-6">
            You can customize product types and measurements later in Settings.
          </p>
        </div>
      </div>
    </div>
  )
}
