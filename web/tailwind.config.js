/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      colors: {
        canvas: '#0A0A0B',
        surface: '#121215',
        elevated: '#17171B',
        accent: {
          DEFAULT: '#6366F1',
          hover: '#818CF8'
        }
      },
      boxShadow: {
        surface: '0 1px 0 0 rgba(255, 255, 255, 0.04) inset, 0 18px 40px -20px rgba(0, 0, 0, 0.75)',
        accent: '0 0 0 1px rgba(99, 102, 241, 0.35), 0 12px 32px -12px rgba(99, 102, 241, 0.4)'
      },
      transitionTimingFunction: {
        saas: 'cubic-bezier(0.16, 1, 0.3, 1)'
      }
    }
  },
  plugins: []
}
