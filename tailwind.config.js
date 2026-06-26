/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'glass-white': 'rgba(255, 255, 255, 0.1)',
        'glass-black': 'rgba(0, 0, 0, 0.2)',
        'glass-border': 'rgba(255, 255, 255, 0.2)',
        brand: {
          primary: '#6366f1',
          secondary: '#a855f7',
          accent: '#ec4899',
        }
      },
      backgroundImage: {
        'liquid-gradient': 'linear-gradient(135deg, #6366f1 0%, #a855f7 50%, #ec4899 100%)',
      },
      backdropBlur: {
        xs: '2px',
      }
    },
  },
  plugins: [],
}
