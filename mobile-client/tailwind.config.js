/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0a0a0f', 900: '#0f0f14', 800: '#1a1a24', 700: '#2a2a38', 600: '#3a3a4c' },
        accent: { red: '#FF4D4D', orange: '#FF9F1C', yellow: '#FFD23F', green: '#3DDC84', cyan: '#00C2CB', blue: '#3A86FF', purple: '#9B5DE5' },
      },
      fontFamily: {
        display: ['"Bebas Neue"', '"Oswald"', 'system-ui', 'sans-serif'],
        sans: ['"Noto Sans SC"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
