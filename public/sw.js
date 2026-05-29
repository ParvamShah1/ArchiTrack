// Minimal service worker — satisfies Chrome's PWA install criteria.
// Required to unlock the "Install app" option in the browser menu.
// Intentionally minimal: no precaching, no offline support. Add those later
// (e.g. via next-pwa) once the basic install flow is verified working.

self.addEventListener('install', (event) => {
  // Activate this SW immediately, don't wait for old tabs to close
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  // Take control of any open pages on activation
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  // No-op fetch handler. Chrome requires a fetch listener to exist for the
  // install criteria check; we let the browser handle requests normally.
})
