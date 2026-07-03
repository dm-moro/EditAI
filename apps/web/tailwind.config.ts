import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT:  '#6C63FF',
          dark:     '#5548E0',
          deeper:   '#3D35B0',
        },
        cyan: {
          tech:     '#06B6D4',
        },
        violet: {
          soft:     '#8B5CF6',
        },
        blue: {
          trust:    '#3B82F6',
        },
        navy: {
          950:      '#0A0F1E',
          900:      '#0D1424',
          800:      '#131D36',
          700:      '#1E2D50',
          600:      '#2D3A6E',
        },
        ink: {
          primary:  '#F1F5F9',
          secondary:'#94A3B8',
          muted:    '#475569',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      animation: {
        'float-slow':  'floatY 8s ease-in-out infinite',
        'float-mid':   'floatY 5s ease-in-out infinite',
        'shooting':    'shoot 3s linear infinite',
        'pulse-ring':  'pulseRing 3s ease-out infinite',
        'fade-up':     'fadeUp .6s ease forwards',
      },
      keyframes: {
        floatY: {
          '0%,100%': { transform: 'translateY(0px)'   },
          '50%':     { transform: 'translateY(-12px)'  },
        },
        shoot: {
          '0%':   { transform: 'translateX(0) translateY(0)', opacity: '1'  },
          '100%': { transform: 'translateX(200px) translateY(200px)', opacity: '0' },
        },
        pulseRing: {
          '0%':   { transform: 'scale(1)',   opacity: '0.4' },
          '100%': { transform: 'scale(2.2)', opacity: '0'   },
        },
        fadeUp: {
          '0%':   { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)'    },
        },
      },
      backgroundImage: {
        'noise-overlay': "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.03'/%3E%3C/svg%3E\")",
      },
    },
  },
  plugins: [],
}

export default config
