/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FFF8EC',
        paper: '#FFFDF7',
        pine: { DEFAULT: '#17483B', dark: '#0F362C', light: '#1F5C4B' },
        ribbon: { DEFAULT: '#AA3541', dark: '#8C2A35' },
        gold: { DEFAULT: '#C89B54', light: '#E6CFA3' },
      },
      fontFamily: {
        serif: ['"Noto Serif KR"', 'serif'],
        sans: ['"Pretendard Variable"', 'Pretendard', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
