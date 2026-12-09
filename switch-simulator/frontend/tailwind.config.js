/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#060a14',
          900: '#0a101f',
          800: '#131d33',
        },
        cisco: {
          cyan: '#00bceb',
          teal: '#049fd9',
        },
      },
    },
  },
  plugins: [],
};
