/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// Couleurs de docs/design.md (surface, fond) pour la barre du navigateur et l'écran de lancement.
const SURFACE = '#FFFFFF';
const BACKGROUND = '#FAFAF7';

export default defineConfig({
  plugins: [
    svelte(),
    // Hors ligne : tous les fichiers de l'appli sont mis en cache à la première visite.
    // Les tuiles de carte ne le sont pas (règles d'usage d'OpenStreetMap) : carte vide sans réseau.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'TrailPlan — plan de course trail',
        short_name: 'TrailPlan',
        description: "Plan de course trail : heures de passage aux ravitos à partir d'un GPX.",
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: SURFACE,
        background_color: BACKGROUND,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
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
