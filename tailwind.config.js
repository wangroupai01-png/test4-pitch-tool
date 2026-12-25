/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#6845E6', // Vivid Purple
          hover: '#5234cb',
        },
        secondary: {
          DEFAULT: '#18845f', // Fresh Green
          hover: '#249665',
        },
        accent: {
          DEFAULT: '#FF8906', // Bright Orange
          hover: '#E57A00',
        },
        dark: '#211f39',
        background: '#FFFFFE', // Pure white, but we will use a colorful grid
        surface: '#FFFFFE',
        'light-bg': '#F6F6FB', // Light Blue for page background
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        'neo': '0px 5px 18px -6px rgba(32, 27, 76, .15)', // Darker shadow color
        'neo-sm': '0px 2px 6px rgba(32, 27, 76, .08)',
        'neo-lg': '0px 10px 32px -10px rgba(32, 27, 76, .18)',
      },
      borderWidth: {
        '3': '3px',
      },
      animation: {
        'bounce-slow': 'bounce 3s infinite',
      }
    },
  },
  plugins: [],
}
