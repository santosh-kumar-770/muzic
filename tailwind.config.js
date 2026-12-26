/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        rail: '#0f0f10',
        canvas: '#141415',
        card: '#19191b',
        raised: '#232325',
        hairline: 'rgba(237, 237, 237, 0.08)',
        'hairline-strong': 'rgba(237, 237, 237, 0.14)',
        ink: '#ededed',
        'ink-secondary': '#a1a1a6',
        'ink-muted': '#85858b',
        amber: {
          signal: '#e8a246',
          dim: '#c78735',
          soft: 'rgba(232, 162, 70, 0.14)',
        },
        ok: '#4cc38a',
        bad: '#e5484d',
      },
      fontFamily: {
        sans: ['"Instrument Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      transitionTimingFunction: {
        craft: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
