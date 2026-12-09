/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#060a14',
          900: '#0a101f',
          850: '#0f172a',
          800: '#131d33',
          700: '#1c2944',
        },
        charcoal: {
          900: '#11161f',
          800: '#171e2a',
          700: '#202938',
          600: '#2d3748',
        },
        cisco: {
          cyan: '#00bceb',
          teal: '#049fd9',
          green: '#10b981',
          amber: '#f59e0b',
          red: '#ef4444',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
