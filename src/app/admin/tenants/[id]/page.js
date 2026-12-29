import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { getTenantAdmin } from '@/app/actions/admin'
import MembersManager from './members-manager'
import ModulesManager from './modules-manager'
import ActivationToggle from './activation-toggle'
import FeaturesManager from './features-manager'
import WholesaleFeaturesManager from './wholesale-features-manager'

export default async function AdminTenantDetailPage({ params }) {
  const { id } = await params
  const result = await getTenantAdmin(id)
  if (result.error) notFound()
  const { tenant, members, modules } = result

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/admin/tenants"
          className="inline-flex items-center gap-2 text-sm text-[#C9C7C7] hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={16} />
          Back to Tenants
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              {tenant.name}
              {tenant.is_active === false && (
                <span className="ml-3 align-middle text-xs px-2.5 py-1 rounded-full font-medium bg-red-500/15 text-red-400">
                  Inactive
                </span>
              )}
            </h1>
            <p className="text-[#C9C7C7] mt-1">
              {tenant.business_name || '—'}
              {tenant.gstin ? <span className="ml-3 font-mono text-sm">GSTIN: {tenant.gstin}</span> : null}
            </p>
          </div>
          <div className="text-xs text-[#6B6B6B]">
            Tenant ID: <span className="font-mono">{tenant.id}</span>
          </div>
        </div>
      </div>

      <ActivationToggle
        tenantId={tenant.id}
        tenantName={tenant.name}
        initialActive={tenant.is_active !== false}
      />

      <FeaturesManager
        tenantId={tenant.id}
        initialDisabled={tenant.disabled_features || []}
      />

      <WholesaleFeaturesManager
        tenantId={tenant.id}
        initialEnabled={tenant.enabled_features || []}
      />

      <ModulesManager tenantId={tenant.id} initialModules={modules} />

      <MembersManager tenantId={tenant.id} initialMembers={members} />
    </div>
  )
}
