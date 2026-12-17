import { getQuotation } from '@/app/actions/quotations'
import { getTenant } from '@/lib/tenant'
import { getPermissions } from '@/lib/permission-guard'
import { isFeatureEnabled, isWalkinEnabled } from '@/lib/features'
import Link from 'next/link'
import { ArrowLeft, Edit } from 'lucide-react'
import { notFound } from 'next/navigation'
import QuotationPrint from './quotation-print'
import ConvertQuotationButton from './convert-quotation-button'
import './print-styles.css'

export default async function QuotationViewPage({ params }) {
  const { id } = await params
  const [quotation, tenant, perms] = await Promise.all([
    getQuotation(id),
    getTenant(),
    getPermissions(),
  ])

  if (!quotation) notFound()

  // Converting needs the Challans section, which the super admin can switch off
  const challansOn = isFeatureEnabled(tenant, 'challans')

  return (
    <div>
      <div className="mb-8 print:hidden">
        <Link
          href="/dashboard/quotations"
          className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-4"
        >
          <ArrowLeft size={20} />
          Back to Quotations
        </Link>

        <div className="flex justify-between items-start gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand">
              Quotation #{quotation.quotation_number}
            </h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1">
              {quotation.customer_name} • {new Date(quotation.date).toLocaleDateString('en-IN')}
            </p>
            {challansOn && quotation.converted_to_challan_id && (
              <Link
                href={`/dashboard/challans/${quotation.converted_to_challan_id}`}
                className="inline-block mt-2 text-sm text-green-700 dark:text-green-300 hover:underline"
              >
                ✓ Converted to challan — view it →
              </Link>
            )}
          </div>

          <div className="flex gap-2 items-center">
            {challansOn && perms['challans.create'] && (
              <ConvertQuotationButton
                quotationId={id}
                alreadyConverted={!!quotation.converted_to_challan_id}
                walkinEnabled={isWalkinEnabled(tenant)}
              />
            )}
            {perms['quotations.edit'] && (
            <Link
              href={`/dashboard/quotations/${id}/edit`}
              className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-xl font-medium transition-colors"
            >
              <Edit size={18} />
              Edit
            </Link>
            )}
          </div>
        </div>
      </div>

      <QuotationPrint quotation={quotation} tenant={tenant} />
    </div>
  )
}
