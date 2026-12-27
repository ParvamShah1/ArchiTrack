// Kept out of theme-provider.js: that is a client file, so a layout would only
// get a reference to this text and wait for another script before showing.
// The key matches STORAGE_KEY there.
// Inline script that runs before React hydrates, so the dashboard renders
// with the correct theme on first paint (no light→dark flash).
export const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('architrack-theme');
    var dark = stored === 'dark' || (!stored && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`
