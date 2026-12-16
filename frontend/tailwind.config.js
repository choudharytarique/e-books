/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      colors: {
        obsidian: {
          950: '#050811',
          900: '#070B14',
          800: '#0D1425',
          700: '#141E36',
        },
        neon: {
          cyan: '#00F0FF',
          violet: '#7C3AED',
          emerald: '#10B981',
          amber: '#F59E0B',
        },
      },
      boxShadow: {
        'neon-cyan': '0 0 24px rgba(0, 240, 255, 0.25)',
        'neon-violet': '0 0 24px rgba(124, 58, 237, 0.28)',
      },
    },
  },
  plugins: [],
};
