import Link from 'next/link'
import { redirect } from 'next/navigation'
import { logout } from '@/app/actions/auth'
import { isSuperAdmin } from '@/app/actions/admin'
import { Shield, LayoutDashboard, Building2, Users, LogOut } from 'lucide-react'

// Same lime palette as the rest of the marketing/login UI. Super-admins don't
// have a tenant, so we hard-code the brand vars instead of pulling from tenants.
const adminBrandStyle = {
  '--color-brand': '#DFFC7F',
  '--color-brand-dark': '#C1DE61',
  '--color-brand-light': '#FDFF9D',
  '--color-brand-contrast': '#131315',
}

export default async function AdminLayout({ children }) {
  const ok = await isSuperAdmin()
  if (!ok) redirect('/dashboard')

  return (
    <div className="min-h-screen bg-[#131315] text-[#FAFAFA]" style={adminBrandStyle}>
      <header className="sticky top-0 z-10 bg-[#131315]/80 backdrop-blur-md border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/admin" className="flex items-center gap-2 font-semibold">
              <Shield size={18} className="text-brand" />
              <span>Admin</span>
            </Link>
            <nav className="flex items-center gap-1">
              <Link
                href="/admin"
                className="px-3 py-1.5 rounded-lg text-sm text-[#C9C7C7] hover:bg-white/5 hover:text-white transition-colors"
              >
                <span className="inline-flex items-center gap-1.5"><LayoutDashboard size={14}/>Overview</span>
              </Link>
              <Link
                href="/admin/users"
                className="px-3 py-1.5 rounded-lg text-sm text-[#C9C7C7] hover:bg-white/5 hover:text-white transition-colors"
              >
                <span className="inline-flex items-center gap-1.5"><Users size={14}/>Users</span>
              </Link>
              <Link
                href="/admin/tenants"
                className="px-3 py-1.5 rounded-lg text-sm text-[#C9C7C7] hover:bg-white/5 hover:text-white transition-colors"
              >
                <span className="inline-flex items-center gap-1.5"><Building2 size={14}/>Tenants</span>
              </Link>
            </nav>
          </div>
          <form action={logout}>
            <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg hover:bg-white/5 text-[#C9C7C7] hover:text-white transition-colors">
              <LogOut size={14} />
              Logout
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  )
}
