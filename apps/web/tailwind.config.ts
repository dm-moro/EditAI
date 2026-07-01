import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#f97316',  // orange-500 — cor primária do EditAI
          dark:    '#ea580c',
        },
      },
    },
  },
  plugins: [],
}

export default config
