/** @type {import('tailwindcss').Config} */
module.exports = {
  // dark: variants apply only when (a) outside of print AND (b) an ancestor has .dark.
  // This means hitting Cmd+P / window.print() automatically renders all dark utilities
  // as if dark mode were off, with no need to flash the live DOM. The dashboard stays dark
  // for the user; the printout / print preview is always light.
  darkMode: ['variant', '@media not print { .dark & }'],
  // Old design only (src/app/(classic), src/classic), plus the components both
  // designs share.
  content: [
    './src/app/*classic*/**/*.js',
    './src/classic/**/*.js',
    './src/components/*.js',
    './src/components/item-names/**/*.js',
    './src/app/components/*.js',
    './src/lib/**/*.js',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-geist-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-geist-mono)', 'monospace'],
      },
      colors: {
        brand: {
          DEFAULT: 'var(--color-brand, #B01C1E)',
          dark: 'var(--color-brand-dark, #8E1618)',
          light: 'var(--color-brand-light, #D42428)',
          contrast: 'var(--color-brand-contrast, #ffffff)',
        },
        'off-white': '#FAFAFA',
      },
    },
  },
  plugins: [],
}
