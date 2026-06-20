/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,html}",
  ],
  darkMode: 'class', // Allow UI styling based on class="dark"
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c084fc', // purple accent
          400: '#a855f7',
          500: '#8b5cf6', // main brand primary
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
          900: '#4c1d95',
          950: '#0c0a0f', // rich deep background dark
        },
        slate: {
          900: '#0f172a',
          950: '#070a13', // extreme glass background
        },
        cyber: {
          cyan: '#06b6d4',
          emerald: '#10b981',
          rose: '#f43f5e',
          amber: '#f59e0b',
        }
      },
      fontFamily: {
        sans: ['Inter', 'Outfit', 'sans-serif'],
        mono: ['Fira Code', 'JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        'glass-sm': '0 2px 8px 0 rgba(31, 38, 135, 0.08)',
        'glass': '0 8px 32px 0 rgba(31, 38, 135, 0.12)',
        'glass-lg': '0 12px 48px 0 rgba(31, 38, 135, 0.20)',
        'cyber-glow': '0 0 15px rgba(139, 92, 246, 0.3)',
      },
      backdropBlur: {
        'glass': '8px',
        'glass-lg': '16px',
      }
    },
  },
  plugins: [],
}
