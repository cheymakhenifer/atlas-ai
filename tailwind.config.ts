import type { Config } from 'tailwindcss';

/**
 * Les valeurs pointent vers les variables CSS définies dans `app/globals.css`.
 * Les tokens restent la source de vérité unique : modifier une couleur se fait
 * à un seul endroit, et le CSS existant de la maquette reste valable.
 */
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        sidebar: 'var(--sidebar)',
        card: 'var(--card)',
        border: 'var(--border)',
        text: {
          DEFAULT: 'var(--text)',
          soft: 'var(--text-soft)',
          faint: 'var(--text-faint)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          soft: 'var(--accent-soft)',
          line: 'var(--accent-line)',
        },
        green: { DEFAULT: 'var(--green)', soft: 'var(--green-soft)' },
        amber: { DEFAULT: 'var(--amber)', soft: 'var(--amber-soft)' },
        red: { DEFAULT: 'var(--red)', soft: 'var(--red-soft)' },
      },
      borderRadius: {
        card: 'var(--radius)',
      },
      boxShadow: {
        card: 'var(--shadow)',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Display',
          'Inter',
          'Segoe UI',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

export default config;
