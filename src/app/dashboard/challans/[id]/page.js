import { getChallan } from '@/app/actions/challans'
import { getTenant } from '@/lib/tenant'
import Link from 'next/link'
import { ArrowLeft, Printer, Edit } from 'lucide-react'
import ChallanPrint from './challan-print'
import { notFound } from 'next/navigation'
import './print-styles.css'

async function fetchImageAsDataUrl(url) {
  if (!url) return null
  try {
    const res = await fetch(url, { cache: 'force-cache' })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || 'image/png'
    const buffer = Buffer.from(await res.arrayBuffer())
    return `data:${contentType};base64,${buffer.toString('base64')}`
  } catch {
    return null
  }
}

export default async function ChallanViewPage({ params, searchParams }) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const fromUrl = resolvedSearchParams?.from || '/dashboard/challans'
  const backLabel = fromUrl.includes('/payments') ? 'Back to Payments' : 'Back to Challans'

  const [challan, tenant] = await Promise.all([
    getChallan(id),
    getTenant(),
  ])

  if (!challan) {
    notFound()
  }

  const logoDataUrl = await fetchImageAsDataUrl(tenant?.logo_url)

  return (
    <div>
      <div className="mb-8 print:hidden">
        <Link
          href={fromUrl}
          className="inline-flex items-center gap-2 text-neutral-600 hover:text-neutral-900 mb-4"
        >
          <ArrowLeft size={20} />
          {backLabel}
        </Link>

        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand">
              Challan #{challan.challan_number}
            </h1>
            <p className="text-neutral-600 mt-1">
              {challan.customer_name} • {new Date(challan.date).toLocaleDateString('en-IN')}
            </p>
          </div>

          <Link
            href={`/dashboard/challans/${id}/edit`}
            className="flex items-center gap-2 px-5 py-2.5 bg-neutral-100 hover:bg-neutral-200 rounded-xl font-medium transition-colors"
          >
            <Edit size={18} />
            Edit Challan
          </Link>
        </div>
      </div>

      <ChallanPrint challan={challan} tenant={tenant} logoDataUrl={logoDataUrl} />
    </div>
  )
}
