'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, ChevronDown, Search, Trash2, X, Check } from 'lucide-react'
import Modal from '@/components/modal'
import { createAdminTask, updateAdminTask, deleteAdminTask } from '@/app/actions/admin-tasks'

// Shown top to bottom in this order: what's being worked on first.
const GROUPS = [
  { key: 'in_progress', label: 'In Progress' },
  { key: 'todo', label: 'Todo' },
  { key: 'done', label: 'Done' },
]
const LABEL = Object.fromEntries(GROUPS.map((g) => [g.key, g.label]))
// In the dialog the choices read left to right in the order work moves.
const PICKER_ORDER = ['todo', 'in_progress', 'done']

const PANEL =
  'bg-[#1B1B1E] border border-white/10 rounded-xl w-full max-w-xl max-h-[90dvh] overflow-y-auto shadow-2xl text-[#FAFAFA]'

function StatusIcon({ status, size = 16 }) {
  if (status === 'done') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="#DFFC7F" />
        <path d="M4.8 8.2l2.1 2.1 4.3-4.6" fill="none" stroke="#131315" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (status === 'in_progress') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="#F2C94C" strokeWidth="1.5" />
        <path d="M8 4.2a3.8 3.8 0 0 1 0 7.6z" fill="#F2C94C" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="#8B8B90" strokeWidth="1.5" />
    </svg>
  )
}

function taskCode(task) {
  return task.number ? `TSK-${task.number}` : 'TSK'
}

function shortDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

// Status icon that opens a small menu to move the task.
function StatusMenu({ task, onChange }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function onDown(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        aria-label={`Status: ${LABEL[task.status]}. Change status`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-11 w-9 items-center justify-center rounded-md hover:bg-white/10 sm:h-8 sm:w-8"
      >
        <StatusIcon status={task.status} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-20 mt-1 w-44 rounded-lg border border-white/10 bg-[#222226] p-1 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                if (g.key !== task.status) onChange(g.key)
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-[#E4E4E7] hover:bg-white/10"
            >
              <StatusIcon status={g.key} size={14} />
              <span className="flex-1">{g.label}</span>
              {g.key === task.status && <Check size={14} className="text-[#8B8B90]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function StatusPicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {PICKER_ORDER.map((key) => ({ key, label: LABEL[key] })).map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() => onChange(g.key)}
            aria-pressed={value === g.key}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors ${
              value === g.key
                ? 'border-white/25 bg-white/10 text-white'
                : 'border-white/10 text-[#A1A1AA] hover:bg-white/5 hover:text-white'
            }`}
          >
            <StatusIcon status={g.key} size={14} />
            {g.label}
        </button>
      ))}
    </div>
  )
}

// One dialog for both "new task" and "open task". It renders in a portal on
// <body>, outside the admin layout's brand variables, so its lime is written out.
function TaskDialog({ task, defaultStatus, onClose, onSave, onDelete, busy }) {
  const isNew = !task
  const [title, setTitle] = useState(task?.title || '')
  const [description, setDescription] = useState(task?.description || '')
  const [status, setStatus] = useState(task?.status || defaultStatus || 'todo')

  function submit(e) {
    e?.preventDefault()
    if (!title.trim() || busy) return
    onSave({ title, description, status })
  }

  return (
    <Modal onClose={onClose} panelClassName={PANEL}>
      <form
        onSubmit={submit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
        }}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <span className="text-sm text-[#8B8B90]">{isNew ? 'New task' : taskCode(task)}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#8B8B90] hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <input
            autoFocus={isNew}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            aria-label="Task title"
            maxLength={200}
            className="w-full bg-transparent text-lg font-medium text-white placeholder:text-[#5F5F66] focus:outline-none"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add details…"
            aria-label="Details"
            rows={5}
            className="w-full resize-y bg-transparent text-base text-[#D4D4D8] placeholder:text-[#5F5F66] focus:outline-none"
          />
          <StatusPicker value={status} onChange={setStatus} />
          {!isNew && (
            <p className="text-xs text-[#6B6B70]">
              Added {shortDate(task.created_at)}
              {task.created_by ? ` by ${task.created_by}` : ''}
              {task.completed_at ? ` · Done ${shortDate(task.completed_at)}` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
          {isNew ? (
            <span className="hidden text-xs text-[#6B6B70] sm:block">⌘ Enter to save</span>
          ) : (
            <button
              type="button"
              onClick={onDelete}
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-md px-2.5 text-sm text-[#F87171] hover:bg-red-500/10 disabled:opacity-50"
            >
              <Trash2 size={14} />
              Delete
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-md px-3 text-sm text-[#C9C7C7] hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || busy}
              className="h-10 rounded-md bg-[#DFFC7F] px-4 text-sm font-medium text-[#131315] hover:bg-[#C1DE61] disabled:opacity-50"
            >
              {busy ? 'Saving…' : isNew ? 'Create task' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

export default function TaskBoard({ initialTasks, loadError }) {
  const router = useRouter()
  const [tasks, setTasks] = useState(initialTasks)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState({})
  const [dialog, setDialog] = useState(null) // { task } | { status } | null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(loadError)
  const [dragId, setDragId] = useState(null)
  const [dropOn, setDropOn] = useState(null)

  // Press C anywhere on the page (outside a text field) to start a task.
  useEffect(() => {
    function onKey(e) {
      if (dialog || e.metaKey || e.ctrlKey || e.altKey) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault()
        setDialog({ status: 'todo' })
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dialog])

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    const visible = q
      ? tasks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            (t.description || '').toLowerCase().includes(q) ||
            taskCode(t).toLowerCase().includes(q)
        )
      : tasks
    const out = { todo: [], in_progress: [], done: [] }
    for (const t of visible) (out[t.status] || out.todo).push(t)
    out.done.sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))
    return out
  }, [tasks, query])

  async function moveTask(task, status) {
    if (task.status === status) return
    const before = tasks
    setError(null)
    setTasks((list) =>
      list.map((t) =>
        t.id === task.id
          ? { ...t, status, completed_at: status === 'done' ? new Date().toISOString() : null }
          : t
      )
    )
    const result = await updateAdminTask(task.id, { status })
    if (result.error) {
      setTasks(before)
      setError(`Couldn't move "${task.title}": ${result.error}`)
      return
    }
    setTasks((list) => list.map((t) => (t.id === task.id ? result.data : t)))
    router.refresh()
  }

  async function saveDialog(values) {
    setBusy(true)
    setError(null)
    const editing = dialog?.task
    const result = editing
      ? await updateAdminTask(editing.id, values)
      : await createAdminTask(values)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setTasks((list) =>
      editing ? list.map((t) => (t.id === editing.id ? result.data : t)) : [result.data, ...list]
    )
    setDialog(null)
    router.refresh()
  }

  async function deleteDialogTask() {
    const task = dialog?.task
    if (!task) return
    if (!confirm(`Delete "${task.title}"? This can't be undone.`)) return
    setBusy(true)
    setError(null)
    const result = await deleteAdminTask(task.id)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setTasks((list) => list.filter((t) => t.id !== task.id))
    setDialog(null)
    router.refresh()
  }

  const total = tasks.length
  const open = tasks.filter((t) => t.status !== 'done').length

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Tasks</h1>
          <p className="mt-0.5 text-sm text-[#8B8B90]">
            {total === 0 ? 'Nothing here yet' : `${open} open · ${total - open} done`}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-64 sm:flex-none">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6B6B70]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks"
              aria-label="Search tasks"
              className="h-10 w-full rounded-lg border border-white/10 bg-white/[0.03] pl-8 pr-3 text-base text-white placeholder:text-[#6B6B70] focus:border-white/25 focus:outline-none sm:text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => setDialog({ status: 'todo' })}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-sm font-medium text-brand-contrast hover:bg-brand-dark"
          >
            <Plus size={16} />
            New task
            <kbd className="ml-1 hidden rounded bg-black/15 px-1.5 text-[11px] font-semibold sm:inline">C</kbd>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss" className="shrink-0 text-red-200/70 hover:text-red-100">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-white/[0.02]">
        {GROUPS.map((group, index) => {
          const rows = grouped[group.key]
          const isCollapsed = !!collapsed[group.key]
          const isDropTarget = dropOn === group.key && dragId
          return (
            <section
              key={group.key}
              aria-label={group.label}
              onDragOver={(e) => {
                if (!dragId) return
                e.preventDefault()
                if (dropOn !== group.key) setDropOn(group.key)
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setDropOn(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                const task = tasks.find((t) => t.id === dragId)
                setDragId(null)
                setDropOn(null)
                if (task) moveTask(task, group.key)
              }}
              className={isDropTarget ? 'bg-brand/[0.06] ring-1 ring-inset ring-brand/40' : ''}
            >
              <div
                className={`flex items-center gap-1 bg-white/[0.04] pl-1.5 pr-2 ${
                  index === 0 ? 'rounded-t-xl' : 'border-t border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => ({ ...c, [group.key]: !c[group.key] }))}
                  aria-expanded={!isCollapsed}
                  className="flex h-11 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-white sm:h-10"
                >
                  <ChevronDown
                    size={14}
                    className={`text-[#6B6B70] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                  <StatusIcon status={group.key} size={14} />
                  {group.label}
                  <span className="font-normal text-[#6B6B70]">{rows.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDialog({ status: group.key })}
                  aria-label={`Add task to ${group.label}`}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-[#8B8B90] hover:bg-white/10 hover:text-white"
                >
                  <Plus size={15} />
                </button>
              </div>

              {!isCollapsed &&
                (rows.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setDialog({ status: group.key })}
                    className="block w-full border-t border-white/5 px-10 py-3 text-left text-sm text-[#5F5F66] hover:text-[#A1A1AA]"
                  >
                    {query.trim() ? 'No matching tasks' : `No tasks in ${group.label}. Add one`}
                  </button>
                ) : (
                  <ul>
                    {rows.map((task) => (
                      <li
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDragId(task.id)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', task.id)
                        }}
                        onDragEnd={() => {
                          setDragId(null)
                          setDropOn(null)
                        }}
                        className={`flex items-center gap-1 border-t border-white/5 pl-2 pr-3 hover:bg-white/[0.04] ${
                          dragId === task.id ? 'opacity-40' : ''
                        }`}
                      >
                        <StatusMenu task={task} onChange={(status) => moveTask(task, status)} />
                        <button
                          type="button"
                          onClick={() => setDialog({ task })}
                          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 text-left sm:min-h-10"
                        >
                          <span className="hidden w-16 shrink-0 font-mono text-xs text-[#6B6B70] sm:block">
                            {taskCode(task)}
                          </span>
                          <span
                            className={`min-w-0 flex-1 truncate text-sm ${
                              task.status === 'done' ? 'text-[#8B8B90]' : 'text-[#F4F4F5]'
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className="shrink-0 text-xs text-[#6B6B70]">
                            {shortDate(task.status === 'done' ? task.completed_at : task.created_at)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
            </section>
          )
        })}
      </div>

      {dialog && (
        <TaskDialog
          key={dialog.task?.id || `new-${dialog.status}`}
          task={dialog.task}
          defaultStatus={dialog.status}
          busy={busy}
          onClose={() => !busy && setDialog(null)}
          onSave={saveDialog}
          onDelete={deleteDialogTask}
        />
      )}
    </div>
  )
}
