/** Tailwind собирается локально (без CDN), чтобы сайт и игра не зависели от внешней сети. */
module.exports = {
  content: ['./index.html', './game.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fff7ed', 100: '#ffedd5', 200: '#fed7aa', 300: '#fdba74', 400: '#fb923c',
          500: '#f97316', 600: '#ea580c', 700: '#c2410c', 800: '#9a3412', 900: '#7c2d12',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(28,25,23,.05), 0 8px 24px -12px rgba(28,25,23,.12)',
      },
    },
  },
  plugins: [],
};
