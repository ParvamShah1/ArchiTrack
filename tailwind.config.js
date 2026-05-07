/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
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
        },
        'off-white': '#FAFAFA',
      },
    },
  },
  plugins: [],
}
