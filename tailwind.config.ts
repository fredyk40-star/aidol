import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './features/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        base: {
          DEFAULT: '#0B0B0F',
          raised: '#101017',
          sunken: '#08080B',
        },
        surface: {
          DEFAULT: '#16161F',
          hover: '#1C1C27',
          strong: '#22222E',
        },
        line: {
          DEFAULT: '#2A2A38',
          strong: '#383848',
        },
        content: {
          DEFAULT: '#ECECF1',
          muted: '#A0A0B2',
          faint: '#6E6E80',
        },
        violet: {
          50: '#F3EEFF',
          100: '#E8DEFF',
          200: '#D2BFFF',
          300: '#B79BFF',
          400: '#A07BFF',
          500: '#8B5CF6',
          600: '#7A45EA',
          700: '#6631C9',
          800: '#4F249B',
          900: '#3A1B72',
        },
        success: '#34D399',
        warning: '#FBBF24',
        danger: '#F87171',
        info: '#60A5FA',
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 18px 40px -24px rgba(0,0,0,0.9)',
        glow: '0 0 0 1px rgba(16,185,129,0.35), 0 12px 32px -12px rgba(16,185,129,0.45)',
      },
      spacing: {
        'safe-b': 'env(safe-area-inset-bottom)',
        'safe-t': 'env(safe-area-inset-top)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out both',
        shimmer: 'shimmer 1.4s infinite',
      },
    },
  },
  plugins: [],
};

export default config;
