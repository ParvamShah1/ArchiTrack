/** @type {import('tailwindcss').Config} */
module.exports = {
  // dark: variants apply only when (a) outside of print AND (b) an ancestor has .dark.
  // This means hitting Cmd+P / window.print() automatically renders all dark utilities
  // as if dark mode were off, with no need to flash the live DOM. The dashboard stays dark
  // for the user; the printout / print preview is always light.
  darkMode: ['variant', '@media not print { .dark & }'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    // The old design has its own config: tailwind.classic.config.js
    '!./src/app/*classic*/**',
  ],
  theme: {
    extend: {
      borderRadius: { '2xl': '20px' },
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
        // The design's greys, on Tailwind's neutral scale so every page picks
        // them up: 50 page, 100 divider, 200 border, 600 muted text, 900 ink /
        // dark card, 800 dark border, 400 dark muted text.
        neutral: {
          50: '#FCFCFA', 100: '#EDEDE7', 200: '#E3E3DB', 300: '#CFCFC6', 400: '#A9A9B0',
          500: '#77777E', 600: '#5C5C63', 700: '#3A3A40', 800: '#303036', 900: '#1D1D20', 950: '#131315',
        },
      },
    },
  },
  plugins: [],
}
