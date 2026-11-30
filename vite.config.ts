/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  // Chemins relatifs : fonctionne sur GitHub Pages quel que soit le nom du dépôt.
  base: './',
  // Tests : version navigateur de Svelte (sinon `mount` n'existe pas côté Node).
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'jsdom',
    setupFiles: ['tests/setup/dom.ts'],
  },
});
