/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'luxury-black': '#1A1A1A',
        'luxury-black-light': '#2D2D2D',
        'luxury-gold': '#D4AF37',
        'luxury-gold-light': '#F4D03F',
        'luxury-gold-dark': '#B8860B',
        'luxury-white': '#FFFFFF',
        'luxury-gray': '#808080',
        'luxury-gray-light': '#A0A0A0',
      },
      fontFamily: {
        'pop': ['Arial Black', 'Impact', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
