/**
 * "Switch back to old UI" (see middleware.js). A plain <a>: the two designs
 * have separate root layouts, and a prefetch must not flip the switch.
 */
export default function OldUiLink({ className = 'link' }) {
  return <a href="/switch-ui?to=old" className={className}>Switch back to old UI</a>
}
