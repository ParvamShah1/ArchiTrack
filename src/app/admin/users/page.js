import Link from 'next/link'
import { UserPlus } from 'lucide-react'
import { listAuthUsers } from '@/app/actions/admin'
import UsersList from './users-list'

export default async function AdminUsersPage() {
  const result = await listAuthUsers()
  const users = result.data || []

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Users</h1>
          <p className="text-[#C9C7C7] mt-1">
            All auth users. &ldquo;Not onboarded&rdquo; users haven&apos;t finished setup yet &mdash; they&apos;ll land on <span className="font-mono text-brand">/onboard</span> when they log in.
          </p>
        </div>
        <Link
          href="/admin/users/new"
          className="inline-flex items-center gap-2 bg-brand hover:bg-brand-dark text-brand-contrast px-4 py-2 rounded-full font-medium transition-colors"
        >
          <UserPlus size={18} />
          Invite User
        </Link>
      </div>

      <UsersList users={users} />
    </div>
  )
}
