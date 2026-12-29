import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts on purpose: Vitest ships its own Vite copy and
// the PWA/React/Tailwind plugins are not needed for the pure-logic tests.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
});
