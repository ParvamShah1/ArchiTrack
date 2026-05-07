'use client'

import { useState, useRef } from 'react'
import { createTenantAndOnboard } from '@/app/actions/onboard'
import { Building2, MapPin, Phone, FileText, Palette, ImagePlus } from 'lucide-react'

export default function OnboardPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [brandColor, setBrandColor] = useState('#B01C1E')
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
    reader.onload = (e) => setLogoPreview(e.target.result)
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
    <div className="min-h-screen bg-neutral-50 py-12 px-4">
      <div className="max-w-xl mx-auto">
        <div className="text-center mb-8">
          <div
            className="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center overflow-hidden border-2"
            style={{ backgroundColor: logoPreview ? 'white' : brandColor, borderColor: brandColor }}
          >
            {logoPreview ? (
              <img src={logoPreview} alt="Logo preview" className="w-full h-full object-cover" />
            ) : (
              <Building2 size={28} className="text-white" />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight mb-2">Set Up Your Business</h1>
          <p className="text-neutral-600 text-sm">Enter your business details to get started</p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Logo Upload */}
            <div>
              <label className="block text-sm font-medium mb-2">
                <ImagePlus size={14} className="inline mr-1.5 -mt-0.5" />
                Business Logo
              </label>
              <div className="flex items-center gap-4">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-20 h-20 rounded-xl border-2 border-dashed border-neutral-300 flex items-center justify-center cursor-pointer hover:border-brand transition-colors overflow-hidden bg-neutral-50"
                >
                  {logoPreview ? (
                    <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
                  ) : (
                    <ImagePlus size={24} className="text-neutral-400" />
                  )}
                </div>
                <div className="flex-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-sm font-medium text-brand hover:text-brand-dark transition-colors"
                  >
                    {logoPreview ? 'Change logo' : 'Upload logo'}
                  </button>
                  <p className="text-xs text-neutral-500 mt-1">JPG, PNG under 2MB. Shows on navbar and challans.</p>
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

            {/* Business Name */}
            <div>
              <label className="block text-sm font-medium mb-2">
                <Building2 size={14} className="inline mr-1.5 -mt-0.5" />
                Business Name *
              </label>
              <input
                type="text"
                name="name"
                required
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="e.g. Sharma Plywood"
              />
            </div>

            {/* Full Legal Name */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Full Legal Name (for challans)
              </label>
              <input
                type="text"
                name="business_name"
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="e.g. Sharma Ply & Laminates"
              />
              <p className="text-xs text-neutral-500 mt-1">Leave blank to use business name above</p>
            </div>

            {/* Tagline */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Tagline
              </label>
              <input
                type="text"
                name="tagline"
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="e.g. EXCLUSIVE SHOWROOM OF DESIGNER LAMINATES"
              />
            </div>

            {/* Address */}
            <div>
              <label className="block text-sm font-medium mb-2">
                <MapPin size={14} className="inline mr-1.5 -mt-0.5" />
                Business Address
              </label>
              <textarea
                name="address"
                rows={2}
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all resize-none"
                placeholder="Shop address..."
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-sm font-medium mb-2">
                <Phone size={14} className="inline mr-1.5 -mt-0.5" />
                Phone Number
              </label>
              <input
                type="tel"
                name="phone"
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                placeholder="e.g. 9876543210"
              />
            </div>

            {/* GSTIN */}
            <div>
              <label className="block text-sm font-medium mb-2">
                <FileText size={14} className="inline mr-1.5 -mt-0.5" />
                GSTIN
              </label>
              <input
                type="text"
                name="gstin"
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all uppercase"
                placeholder="e.g. 27AABCU9603R1ZM"
              />
            </div>

            {/* Brand Color */}
            <div>
              <label className="block text-sm font-medium mb-2">
                <Palette size={14} className="inline mr-1.5 -mt-0.5" />
                Brand Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  name="brand_color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="w-12 h-12 rounded-xl border border-neutral-200 cursor-pointer"
                />
                <input
                  type="text"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="flex-1 px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all uppercase"
                  placeholder="#B01C1E"
                />
              </div>
            </div>

            <input type="hidden" name="email" value="" />

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full text-white py-3 rounded-xl font-medium hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ backgroundColor: brandColor }}
            >
              {loading ? 'Setting up...' : 'Create Business'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-neutral-500 mt-6">
          You can customize product types and measurements later in Settings
        </p>
      </div>
    </div>
  )
}
