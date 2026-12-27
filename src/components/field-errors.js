'use client'

import { useEffect } from 'react'

const ICON = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M12 4l9 16H3zM12 10v4M12 17v.2"/></svg>'

function message(el) {
  if (el.validity.valueMissing) {
    const name = (el.labels?.[0]?.querySelector('.field-label') || el.labels?.[0])?.textContent
      ?.replace(/\(.*?\)|\*/g, '').trim() || el.getAttribute('aria-label')
    if (name && name.length < 40) {
      // "Customer name" → "customer name", but GSTIN stays GSTIN
      const word = /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name
      return `${el.tagName === 'SELECT' ? 'Pick' : 'Enter'} the ${word}`
    }
  }
  return el.validationMessage
}

// Where the message goes: after the box itself, or after the row or icon
// wrapper the box sits in
function anchorFor(el) {
  let at = el
  while (at.parentElement && !at.parentElement.matches('form, label, .card')) {
    const p = getComputedStyle(at.parentElement)
    const inRow = p.display.includes('flex') && !p.flexDirection.startsWith('column')
    if (!inRow && p.position !== 'relative') break
    at = at.parentElement
  }
  return at
}

function errorLine(text, className = '') {
  const p = document.createElement('p')
  p.className = `field-error ${className}`
  p.innerHTML = ICON
  p.append(text)
  return p
}

// A form saved with something missing shows it in red under the box (and by
// the save button on a phone) instead of the browser's own popup. Listens for
// the browser's own checks, so every form in the dashboard has it. Boxes in a
// table, and ones that aren't on screen, keep the browser's way.
export default function FieldErrors() {
  useEffect(() => {
    const shown = new Map() // field → its message elements
    let first = null

    function clear(el) {
      shown.get(el)?.forEach(n => n.remove())
      shown.delete(el)
      el.removeAttribute('aria-invalid')
    }

    function onInvalid(e) {
      const el = e.target
      const box = el.getBoundingClientRect()
      if (box.width < 20 || box.height < 20 || el.closest('td')) return
      e.preventDefault()
      clear(el)
      const text = message(el)
      const line = errorLine(text)
      line.setAttribute('role', 'alert')
      anchorFor(el).after(line)
      el.setAttribute('aria-invalid', 'true')
      const nodes = [line]
      if (!first) {
        first = el
        setTimeout(() => { first = null }, 0)
        const bar = el.form?.querySelector('.action-bar')
        if (bar) {
          bar.querySelectorAll('.field-error').forEach(n => n.remove())
          const copy = errorLine(text, '!mt-0 md:hidden')
          bar.prepend(copy)
          nodes.push(copy)
        }
        el.focus({ preventScroll: true })
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
      shown.set(el, nodes)
    }

    // Fixed, or gone from the page: take the message away
    const recheck = () => setTimeout(() => {
      for (const el of [...shown.keys()]) if (!el.isConnected || el.validity.valid) clear(el)
    }, 0)

    document.addEventListener('invalid', onInvalid, true)
    document.addEventListener('input', recheck)
    document.addEventListener('change', recheck)
    document.addEventListener('click', recheck)
    return () => {
      document.removeEventListener('invalid', onInvalid, true)
      document.removeEventListener('input', recheck)
      document.removeEventListener('change', recheck)
      document.removeEventListener('click', recheck)
      for (const el of [...shown.keys()]) clear(el)
    }
  }, [])
  return null
}
