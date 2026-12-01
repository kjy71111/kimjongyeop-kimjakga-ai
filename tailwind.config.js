/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#17181c', soft: '#3d4048', mute: '#767b87', line: '#e7e3db' },
        paper: { DEFAULT: '#fbf9f5', card: '#ffffff', warm: '#f5f1ea' },
        crimson: { DEFAULT: '#d93a2f', deep: '#b22a21', soft: '#fdecea', tint: '#fff6f4' },
        navy: '#1d2a44',
        leaf: '#1f6b4a',
        gold: '#b8863b',
      },
      fontFamily: {
        sans: ['"Noto Sans KR"', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'system-ui', 'sans-serif'],
        serif: ['"Noto Serif KR"', '"Gowun Batang"', 'Apple SD Gothic Neo', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23,24,28,0.04), 0 8px 24px -16px rgba(23,24,28,0.18)',
        lift: '0 18px 48px -28px rgba(23,24,28,0.35)',
      },
      borderRadius: { xl2: '1.25rem' },
      keyframes: {
        rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
        shimmer: { '0%': { backgroundPosition: '-320px 0' }, '100%': { backgroundPosition: '320px 0' } },
      },
      animation: { rise: 'rise .35s ease-out both', shimmer: 'shimmer 1.2s linear infinite' },
    },
  },
  plugins: [],
}
