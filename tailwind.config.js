/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#080B12',
        panel: '#0F141F',
        panelElevated: '#131A28',
        accent: '#38BDF8',
        accentDim: 'rgba(56, 189, 248, 0.16)'
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace']
      },
      boxShadow: {
        hud: '0 0 0 1px rgba(56, 189, 248, 0.16), 0 18px 45px rgba(2, 6, 14, 0.72), 0 0 28px rgba(56, 189, 248, 0.08)',
        'hud-strong': '0 0 0 1px rgba(56, 189, 248, 0.34), 0 20px 55px rgba(2, 6, 14, 0.85), 0 0 36px rgba(56, 189, 248, 0.14)'
      }
    }
  },
  plugins: []
}
