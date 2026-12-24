# TrailPlan

Plan de course trail : charge le GPX de ta course, ajoute les ravitos, entre ton allure ou ton temps cible,
et obtiens tes heures de passage, à imprimer (A4 ou bracelet) ou à garder sur ton téléphone.

**→ https://nsatge1.github.io/trail-planner/**

- Tout tourne dans le navigateur : aucun compte, aucun serveur, aucun fichier envoyé.
- Fonctionne hors ligne une fois ouvert (sauf le fond de carte). Sur iPhone : Partager → « Sur l'écran d'accueil ».
- La course est gardée dans le navigateur d'une visite à l'autre.

## Fonctions

- Import GPX (`<trk>`, `<rte>`, points sans altitude), ravitos importés depuis les `<wpt>` ou ajoutés à la main.
- Distance, D+ / D- lissés (moyenne glissante 200 m + hystérésis 5 m), altitudes min / max.
- Carte OpenStreetMap / OpenTopoMap et profil d'altitude synchronisés.
- Plan : heure de passage, temps par tronçon, barrières horaires et marges.
- Export : impression A4 sur une page, bracelet de 40 mm, CSV (Excel / Numbers).
- Comparaison Betrail : chronos du top 10 des éditions précédentes et indice Betrail estimé pour ton chrono prévu.

## Modèle de temps

1. **Temps estimé** = (distance en km + D+ / 100) × (allure sur le plat − 0:06/km).
   Ex. 42 km, 2000 m D+, 6:00/km → 62 × 5:54 = 6 h 06.
2. **Temps du plan** = temps cible s'il est saisi, sinon temps estimé. Les arrêts aux ravitos en sont retirés.
3. Le temps de course est réparti sur des tronçons de 100 m selon le coût énergétique de leur pente
   (Minetti, 2002), avec un plancher en descente (75 % du plat par défaut) et une fatigue optionnelle.

Détails : [`docs/architecture.md`](docs/architecture.md). Design : [`docs/design.md`](docs/design.md).

## Développement

Node 22.

```sh
npm install
npm run dev       # http://localhost:5173 (ajoute -- --host pour tester sur téléphone)
npm test          # tests (Vitest)
npm run check     # types
npm run lint      # ESLint + Prettier + couleurs hors tokens
npm run build     # site statique dans dist/
```

Stack : Vite, Svelte 5, TypeScript, Leaflet, uPlot, vite-plugin-pwa.
Chaque push sur `main` est testé puis publié sur GitHub Pages (`.github/workflows/deploy.yml`).

Fond de carte © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright),
relief © [OpenTopoMap](https://opentopomap.org) (CC-BY-SA).
