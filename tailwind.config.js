/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#0A0908',
          elevated: '#11100E',
          panel: '#181613',
          subtle: '#211E1A',
        },
        border: {
          subtle: '#24211D',
          DEFAULT: '#312D27',
          strong: '#464037',
        },
        ink: {
          primary: '#F5F2EB',
          secondary: '#A69F93',
          muted: '#706A60',
        },
        accent: {
          DEFAULT: '#D4FF33',
          hover: '#E2FF66',
          muted: 'rgba(212, 255, 51, 0.10)',
          border: 'rgba(212, 255, 51, 0.34)',
        },
        signal: {
          amber: '#FF9E2C',
          crimson: '#FF5A52',
        },
      },
      fontFamily: {
        display: [
          '"Space Grotesk Variable"',
          '"Space Grotesk"',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        sans: [
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono Variable"',
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
      keyframes: {
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.38' },
        },
        revealUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scanline: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(200%)' },
        },
      },
      animation: {
        'pulse-subtle': 'pulseSubtle 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'reveal-up': 'revealUp 0.42s cubic-bezier(0.16, 1, 0.3, 1) both',
        scanline: 'scanline 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite',
      },
    },
  },
  plugins: [],
};
