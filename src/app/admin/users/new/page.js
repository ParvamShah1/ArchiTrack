import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import NewUserForm from './new-user-form'

export default function NewUserPage() {
  return (
    <div>
      <div className="mb-6">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-2 text-sm text-[#C9C7C7] hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft size={16} />
          Back to Users
        </Link>
        <h1 className="text-3xl font-bold tracking-tight text-white">Invite User</h1>
        <p className="text-[#C9C7C7] mt-1 max-w-xl">
          Send someone an invite so they can set up their account from their own device. After choosing a password, the app routes them to <span className="font-mono text-brand">/onboard</span> to set up their business — that&apos;s where their tenant gets created and they become its owner.
        </p>
      </div>

      <NewUserForm />
    </div>
  )
}
