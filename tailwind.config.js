/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // OSS design tokens
        bg: '#0f0f0f',
        surface: '#1a1a1a',
        border: '#2a2a2a',
        'text-primary': '#f0f0f0',
        'text-muted': '#6b6b6b',
        accent: '#3b82f6',
        'muted-stem': '#1e293b',
        'solo-highlight': '#2563eb',
        // stem colors
        'stem-drums': '#ef4444',    // red-500
        'stem-bass': '#f59e0b',     // amber-500
        'stem-other': '#22c55e',    // green-500
        'stem-vocals': '#3b82f6',   // blue-500
        'stem-guitar': '#a855f7',   // purple-500
        'stem-piano': '#ec4899',    // pink-500
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

