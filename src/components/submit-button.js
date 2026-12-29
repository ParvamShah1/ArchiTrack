'use client'

import { useFormStatus } from 'react-dom'

/** Submit button for `<form action={...}>`: locked while the form is saving. */
export default function SubmitButton({ children, savingText = 'Saving...', className = '' }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className={`${className} disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {pending ? savingText : children}
    </button>
  )
}
