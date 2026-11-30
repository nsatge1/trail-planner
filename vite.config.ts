/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  // Chemins relatifs : fonctionne sur GitHub Pages quel que soit le nom du dépôt.
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'happy-dom',
  },
});
