/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        white: 'var(--surface)',
        gray: {
          50: 'var(--header)', 100: 'var(--line)', 200: 'var(--line)', 300: 'var(--control-line)',
          400: 'var(--muted)', 500: 'var(--muted)', 600: 'var(--muted)',
          700: 'var(--ink)', 800: 'var(--ink)', 900: 'var(--ink)'
        },
        slate: { 50: 'var(--header)', 200: 'var(--line)', 300: 'var(--control-line)', 400: 'var(--control-line)', 700: 'var(--ink)' },
        blue: {
          50: 'var(--selected)', 100: 'var(--line)', 200: 'var(--line)', 400: 'var(--accent)',
          500: 'var(--accent)', 600: 'var(--accent)', 700: 'var(--focus)', 900: 'var(--ink)'
        },
        purple: { 50: 'var(--header)', 100: 'var(--line)', 200: 'var(--line)', 500: 'var(--accent)' },
        rose: { 50: 'var(--danger-surface)', 100: 'var(--line)', 200: 'var(--line)', 400: 'var(--critical)', 600: 'var(--critical)', 700: 'var(--critical)', 800: 'var(--critical)', 900: 'var(--ink)' },
        red: { 50: 'var(--danger-surface)', 400: 'var(--critical)', 500: 'var(--critical)', 600: 'var(--critical)', 700: 'var(--critical)' },
        amber: { 50: 'var(--warning-surface)', 800: 'var(--warning)' },
        green: { 50: 'var(--success-surface)', 700: 'var(--stable)' },
        emerald: { 50: 'var(--success-surface)', 200: 'var(--line)', 700: 'var(--stable)' }
      }
    }
  },
  plugins: []
};
