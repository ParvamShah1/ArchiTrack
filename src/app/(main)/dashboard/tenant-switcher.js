'use client'

import { useState, useCallback } from 'react'
import { switchTenant } from '@/app/actions/tenant'
import { ChevronDown, Building2 } from 'lucide-react'
import { useEscapeKey } from '@/lib/hooks/use-escape-key'

export default function TenantSwitcher({ tenants, currentTenantId, dropUp = false, fullWidth = false }) {
  const [isOpen, setIsOpen] = useState(false)
  const handleClose = useCallback(() => setIsOpen(false), [])
  useEscapeKey(handleClose, isOpen)

  const currentTenant = tenants.find(t => t.tenant_id === currentTenantId)

  return (
    <div className={`relative ${fullWidth ? 'w-full' : ''}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`btn btn-secondary btn-sm h-11 px-4 ${fullWidth ? 'w-full' : ''}`}
      >
        <Building2 size={18} className="shrink-0" />
        <span className={`truncate ${fullWidth ? 'flex-1 text-left' : 'max-w-[120px]'}`}>
          {currentTenant?.tenants?.name || 'Choose a shop'}
        </span>
        <ChevronDown size={18} className={`shrink-0 ${dropUp ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className={`absolute right-0 ${dropUp ? 'bottom-full mb-2' : 'top-full mt-2'} ${fullWidth ? 'left-0 w-full' : 'w-64'} max-h-[50dvh] overflow-y-auto bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50 border border-neutral-200 dark:border-neutral-800 rounded-2xl max-md:rounded-[16px] shadow-lg z-50 px-4 divide-y divide-neutral-100 dark:divide-neutral-800`}>
            {tenants.map((membership) => (
              <button
                key={membership.tenant_id}
                onClick={async () => {
                  setIsOpen(false)
                  if (membership.tenant_id !== currentTenantId) {
                    await switchTenant(membership.tenant_id)
                  }
                }}
                aria-current={membership.tenant_id === currentTenantId ? 'true' : undefined}
                className="w-full text-left min-h-[56px] max-md:min-h-[52px] py-2.5 flex items-center justify-between gap-3 hover:opacity-80 transition-opacity"
              >
                <span className={`min-w-0 break-words text-[17px] max-md:text-[15px] ${membership.tenant_id === currentTenantId ? 'font-semibold' : ''}`}>{membership.tenants?.name}</span>
                <span className="shrink-0 text-[15px] max-md:text-[13px] text-neutral-600 dark:text-neutral-400 capitalize">{membership.tenant_id === currentTenantId ? `${membership.role} · open now` : membership.role}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
