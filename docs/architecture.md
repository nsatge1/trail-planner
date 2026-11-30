# TrailPlan — Architecture

Décisions validées à l'étape 1 (2026-11-30).

## Cible

- Application web statique, **responsive** : utilisable sur téléphone (priorité, mobile d'abord) et sur ordinateur (mise en page élargie : carte + profil + tableau côte à côte).
- Tout tourne dans le navigateur. Aucune clé API, aucun serveur.
- Interface en français.

## Stack

| Besoin | Choix |
|---|---|
| Build / dev | Vite + TypeScript |
| UI | Svelte 5 |
| Lecture GPX | `DOMParser` natif (pas de librairie) |
| Calculs géo | Haversine maison |
| Carte | Leaflet + tuiles OpenStreetMap (attribution affichée) |
| Profil d'altitude | uPlot |
| Tests | Vitest (+ happy-dom pour `DOMParser`) |
| Qualité | ESLint + Prettier |
| Export | CSS `@media print` (A4 / bracelet) + CSV maison |
| Sauvegarde | Stockage local du navigateur (dernière course) |
| Hébergement | GitHub Pages (build via GitHub Action) |

Dépendances runtime : Svelte, Leaflet, uPlot. Rien d'autre.

## Structure

```
docs/            architecture.md, design.md (source unique du design)
src/core/        logique pure TS, sans UI, testée
  types.ts       TrackPoint, Track, AidStation, PlanRow, PacingParams…
  gpx/           parse <trk>/<rte>/<wpt>, ele absente → null
  geo/           haversine, distance cumulée, ré-échantillonnage ~100 m, point le plus proche
  elevation/     lissage par hystérésis (5 m par défaut), D+/D-, min/max
  aid/           placement des ravitos le long de la trace
  pacing/        km-effort, Minetti + plancher, fatigue, répartition du temps
  plan/          lignes du plan (tronçons, cumuls, heures, marges)
  export/        CSV
  format/        allures, durées, distances
src/ui/          composants Svelte
src/state/       état de l'appli + sauvegarde locale
src/styles/      tokens.css (issu de design.md), print.css
tests/fixtures/  la_therese.gpx (GPX officiel + D+ officiel) + petits GPX de cas limites
tests/core/      tests unitaires
```

Règle : `src/core` n'importe jamais `src/ui` ni `src/state`.

## Modèle de temps

### Qui fixe le plan

- **Temps cible saisi** → il fixe le plan. Le temps estimé (ci-dessous) est affiché à titre de comparaison.
- **Pas de temps cible** → le temps estimé fixe le plan.

### Temps estimé (à partir de l'allure sur le plat)

- km-effort = distance (km) + D+ (m) / 100 → 100 m de D+ = 1 km-effort.
- Allure de calcul = allure sur le plat − 0,10 min/km (ajustement empirique).
  Attention : en minutes **décimales**. 6:00/km = 6,00 → 5,90 min/km = 5:54/km.
- Temps estimé = km-effort × allure de calcul.
- Exemple de référence (test) : 42 km, 2000 D+, 6:00/km → (42 + 20) × 5,90 = 365,8 min ≈ **6 h 06**.

### Répartition le long de la trace

1. Temps de course = temps qui fixe le plan − somme des arrêts aux ravitos.
2. Trace découpée en segments de ~100 m. Pente i calculée **après lissage** de l'altitude, bornée à ±45 %.
3. Coût Minetti : C(i) = 155.4i⁵ − 30.4i⁴ − 43.3i³ + 46.3i² + 19.5i + 3.6.
4. Plancher de coût : C ≥ k × C(0), avec **k = 0,75 par défaut** (descente au plus ~1,33× plus rapide que le plat). Réglable de 0,5 à 1,0.
5. Facteur de fatigue optionnel (ralentissement progressif avec la distance).
6. Temps du segment = temps de course × coût(segment) / Σ coûts.

## Statistiques

- Lissage de l'altitude par hystérésis, seuil 5 m.
- Tolérance de test : D+ calculé à **±5 %** du D+ officiel.
- GPX sans altitude : pas de D+ inventé, message clair, le modèle de temps se rabat sur la distance seule.

## Ravitos

- Import des `<wpt>` ou ajout manuel (nom, km, durée d'arrêt, barrière horaire optionnelle).
- Placement : point le plus proche de la trace **en avançant depuis le ravito précédent** (gère les boucles et les allers-retours), ou le km saisi s'il est donné.

## Étapes

1. Architecture (ce document)
2. Système de design (`docs/design.md`)
3. Squelette (Vite, Svelte, Vitest, tokens, mise en page responsive vide)
4. Lecture GPX + stats + tests (fixture `la_therese.gpx`)
5. Carte + profil synchronisés
6. Ravitos
7. Modèle de temps
8. Tableau + export (impression A4 / bracelet, CSV)
9. Finitions design + déploiement GitHub Pages

## Après le MVP

- **Niveau Betrail** : estimer l'allure ou le temps à partir de l'indice Betrail du coureur et de ses résultats passés sur betrail.run. À étudier : il n'y a probablement pas d'API publique, donc la saisie manuelle de l'indice est la piste la plus probable (sans scraping, sans clé).
