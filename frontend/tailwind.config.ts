import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        navy: {
          50: '#F0F4FA',
          100: '#D9E4F5',
          200: '#B4C9EB',
          300: '#84A6DF',
          400: '#537FD0',
          500: '#2E5BB8',
          600: '#1D4294',
          700: '#153173',
          800: '#0E2356',
          900: '#09183B',
          950: '#050E24',
        },
        seaqil: {
          navy: '#0B1F3B',
          indigo: '#3730A3',
          blue: '#2563EB',
          sky: '#0EA5E9',
          surface: '#F8FAFC',
          border: '#E2E8F0',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(11, 31, 59, 0.04), 0 4px 16px rgba(11, 31, 59, 0.05)',
        card: '0 1px 3px rgba(11, 31, 59, 0.05), 0 10px 30px -12px rgba(11, 31, 59, 0.08)',
        elevated: '0 12px 36px -8px rgba(11, 31, 59, 0.14), 0 2px 6px rgba(11, 31, 59, 0.04)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s cubic-bezier(0.16, 1, 0.3, 1) both',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
