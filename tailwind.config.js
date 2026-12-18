/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: 'var(--app-bg)',
        panel: 'var(--app-surface)',
        panelElevated: 'var(--app-surface-subtle)',
        accent: 'var(--app-primary-bg)',
        accentDim: 'var(--app-accent-tint)'
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace']
      },
      boxShadow: {
        hud: 'var(--app-shadow)',
        'hud-strong': 'var(--app-shadow-strong)'
      }
    }
  },
  plugins: []
}
