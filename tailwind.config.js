/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Deep space neutrals with a faint violet cast
        canvas: {
          DEFAULT: '#07060B',
          elevated: '#0E0B16',
          panel: '#151121',
          subtle: '#1C172B',
        },
        border: {
          subtle: '#1A1625',
          DEFAULT: '#262036',
          strong: '#3B3253',
        },
        ink: {
          primary: '#F4F2FA',
          secondary: '#A9A3BC',
          muted: '#6F6884',
        },
        // Lavender accent: used for text highlights, focus and "live" states
        accent: {
          DEFAULT: '#B9A4FF',
          hover: '#D2C4FF',
          muted: 'rgba(167, 139, 250, 0.12)',
          border: 'rgba(167, 139, 250, 0.38)',
        },
        // Saturated brand violet: used for fills, glows and primary actions
        brand: {
          200: '#DDD3FF',
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#8B5CF6',
          600: '#7C3AED',
          700: '#6D28D9',
          800: '#4C1D95',
          900: '#2A1260',
        },
        signal: {
          amber: '#E5A8F7', // demo / simulated: soft orchid
          crimson: '#FF5FCB', // errors: fuchsia
          mint: '#8CB8FF', // confirmed / on-chain: periwinkle
        },
      },
      fontFamily: {
        display: ['"Geist Variable"', 'Geist', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: [
          '"Geist Variable"',
          'Geist',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: ['"Geist Mono Variable"', '"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(167,139,250,0.25), 0 10px 40px -10px rgba(124,58,237,0.55)',
        'glow-lg': '0 0 0 1px rgba(196,181,253,0.25), 0 30px 90px -20px rgba(124,58,237,0.65)',
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 20px 50px -24px rgba(0,0,0,0.8)',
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
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        'pulse-subtle': 'pulseSubtle 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'reveal-up': 'revealUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
        scanline: 'scanline 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
