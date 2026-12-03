/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#14213D', soft: '#26324A', mute: '#5B6476', line: '#E2DCCF' },
        paper: { DEFAULT: '#F6F3EC', card: '#FBF8F1', warm: '#EFEAE0' },
        navy: { DEFAULT: '#0E1830', soft: '#26324A', hover: '#1A2645' },
        gold: { DEFAULT: '#9A7742', line: '#C9A96E', deep: '#7C5F33', soft: '#F1E8D6', tint: '#F8F2E6' },
        point: '#9A3B2B',
        leaf: '#3F6B55',
      },
      fontFamily: {
        sans: ['"Noto Sans KR"', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'system-ui', 'sans-serif'],
        serif: ['"Noto Serif KR"', '"Gowun Batang"', 'Apple SD Gothic Neo', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(14,24,48,0.04), 0 10px 26px -18px rgba(14,24,48,0.22)',
        lift: '0 18px 48px -28px rgba(14,24,48,0.38)',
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
