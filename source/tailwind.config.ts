import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0F2942',
          blue: '#0277BD',
          cerulean: '#0070C9',
          'blue-soft': '#EBF5FF',
          teal: '#00A88F',
          'mint-soft': '#E6F7F4',
        },
        surface: {
          canvas: '#F4F8FB',
          card: '#FFFFFF',
          subtle: '#F8FBFE',
        },
        border: {
          subtle: '#E2ECF5',
        },
        muted: '#5E738A',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        script: ['"Caveat"', 'cursive'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        card: '0 4px 20px rgba(15, 41, 66, 0.05)',
        'card-hover': '0 10px 30px rgba(15, 41, 66, 0.08)',
        nav: '0 2px 12px rgba(15, 41, 66, 0.04)',
        cta: '0 6px 18px rgba(0, 112, 201, 0.22)',
      },
      borderRadius: {
        card: '18px',
        hero: '24px',
      },
    },
  },
  plugins: [],
} satisfies Config;
