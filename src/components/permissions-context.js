'use client'

import { createContext, useContext } from 'react'

// The signed-in member's access (lib/permissions.js), set once by the
// dashboard layout so client components can hide what the member may not do:
//   const can = useCan(); can('sites.create') && <AddSiteButton />
// Hiding is only for the screen — every action checks again on the server.
const PermissionsContext = createContext(null)

export function PermissionsProvider({ permissions, children }) {
  return <PermissionsContext.Provider value={permissions}>{children}</PermissionsContext.Provider>
}

export function useCan() {
  const permissions = useContext(PermissionsContext)
  // Outside the dashboard there is nothing to restrict against
  return (key) => (permissions ? !!permissions[key] : true)
}
