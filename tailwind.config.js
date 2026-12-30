/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Primary brand: deep purple (replaces navy everywhere)
        brand: {
          50:  '#f5f0fb',
          100: '#ede4f8',
          200: '#d8c8f1',
          300: '#bc9fe6',
          400: '#9d6fd6',
          500: '#8450c4',
          600: '#7650A8', // main CTA colour from welcome page
          700: '#5e3d8a',
          800: '#4a3070',
          900: '#39275a',
          950: '#281640', // sidebar background from welcome page
        },
        // Keep navy as alias pointing to brand for legacy classes
        navy: {
          50:  '#f5f0fb',
          100: '#ede4f8',
          200: '#d8c8f1',
          300: '#bc9fe6',
          400: '#9d6fd6',
          500: '#8450c4',
          600: '#7650A8',
          700: '#5e3d8a',
          800: '#4a3070',
          900: '#39275a',
          950: '#281640',
        },
        // Accent: soft lavender/pink (the DCA6E4 highlights from welcome page)
        accent: {
          50:  '#fdf4ff',
          100: '#fae8ff',
          200: '#f4d0ff',
          300: '#eba8f8',
          400: '#DCA6E4', // exact highlight from welcome page
          500: '#c46fd6',
          600: '#a44fba',
          700: '#8a3d9e',
          800: '#713282',
          900: '#5c2b6b',
        },
        teal: {
          50: '#effcf9',
          100: '#c9f7ee',
          200: '#93eee0',
          300: '#5bddd0',
          400: '#34c4b8',
          500: '#1ba9a0',
          600: '#138a83',
          700: '#136c69',
          800: '#145656',
          900: '#154849',
        },
      },
      fontFamily: {
        sans: ['DM Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(40, 22, 64, 0.06)',
        'card-hover': '0 4px 12px -2px rgba(40, 22, 64, 0.10)',
      },
    },
  },
  plugins: [],
};
