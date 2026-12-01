/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        'glass-white': 'var(--bg-glass-subtle)',
        'glass-black': 'var(--bg-input)',
        'glass-border': 'var(--border-glass)',
        surface: {
          base: 'rgb(var(--bg-base-rgb) / <alpha-value>)',
          card: 'rgb(var(--bg-card-rgb) / <alpha-value>)',
          muted: 'rgb(var(--bg-muted-rgb) / <alpha-value>)',
          pill: 'rgb(var(--bg-pill-rgb) / <alpha-value>)',
          header: 'rgb(var(--bg-header-rgb) / <alpha-value>)',
        },
        ink: {
          primary: 'rgb(var(--text-primary-rgb) / <alpha-value>)',
          secondary: 'rgb(var(--text-secondary-rgb) / <alpha-value>)',
          muted: 'rgb(var(--text-muted-rgb) / <alpha-value>)',
        },
        brand: {
          primary: 'rgb(var(--brand-primary-rgb) / <alpha-value>)',
          secondary: 'rgb(var(--brand-secondary-rgb) / <alpha-value>)',
          accent: 'rgb(var(--brand-accent-rgb) / <alpha-value>)',
        },
      },
      backgroundImage: {
        'liquid-gradient': 'linear-gradient(135deg, rgb(var(--brand-primary-rgb)) 0%, rgb(var(--brand-secondary-rgb)) 55%, rgb(var(--brand-accent-rgb)) 100%)',
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
};
