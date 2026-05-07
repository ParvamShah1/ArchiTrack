import { getDashboardContext, logout } from '@/app/actions/auth'
import { redirect } from 'next/navigation'
import Navbar from './navbar'
import TenantSwitcher from './tenant-switcher'

// Simple hex color darkener/lightener
function adjustColor(hex, amount) {
  hex = hex.replace('#', '')
  const num = parseInt(hex, 16)
  let r = Math.min(255, Math.max(0, (num >> 16) + amount))
  let g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amount))
  let b = Math.min(255, Math.max(0, (num & 0x0000FF) + amount))
  return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`
}

export default async function DashboardLayout({ children }) {
  const ctx = await getDashboardContext()

  if (!ctx?.user) {
    redirect('/login')
  }

  const { user, role, tenant, userTenants } = ctx
  const tenantName = tenant?.name || 'SwatikPly'
  const brandColor = tenant?.brand_color || '#B01C1E'
  const brandDark = adjustColor(brandColor, -30)
  const brandLight = adjustColor(brandColor, 30)

  const brandStyle = {
    '--color-brand': brandColor,
    '--color-brand-dark': brandDark,
    '--color-brand-light': brandLight,
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col" style={brandStyle}>
      <header className="bg-white border-b border-neutral-200 print:hidden hidden md:block">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
            <div className="flex items-center gap-4">
              <div className="relative w-12 h-12 rounded-full border-2 border-brand overflow-hidden bg-white">
                <img src={tenant?.logo_url || '/logo.jpg'} alt="Logo" className="w-full h-full object-cover" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-black">{tenantName}</h1>
            <p className="text-xs text-neutral-600 mt-0.5">
              {user.email} • <span className="uppercase font-medium text-black">{role}</span>
            </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {userTenants.length > 1 && (
              <TenantSwitcher tenants={userTenants} currentTenantId={tenant?.id} />
            )}
            <form action={logout}>
              <button className="px-5 py-2 text-sm font-medium bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors">
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Responsive Navbar */}
      <Navbar tenantName={tenantName} logoUrl={tenant?.logo_url} />

      <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 print:p-0 print:max-w-none">
        {children}
      </main>
    </div>
  )
}
