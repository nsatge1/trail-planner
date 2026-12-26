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
| Tests | Vitest (+ jsdom pour `DOMParser` ; happy-dom ne lit pas les CDATA) |
| Qualité | ESLint + Prettier |
| Export | CSS `@media print` (A4) + CSV maison |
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
  elevation/     moyenne glissante 200 m + hystérésis 5 m, D+/D-, min/max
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
5. Facteur de fatigue optionnel : coût × (1 + f × d / D), linéaire avec la distance.
   f = allure plus lente de f à l'arrivée, à pente égale. **0 % par défaut** (désactivé), réglable de 0 à 20 %.
6. Temps du segment = temps de course × coût(segment) × longueur / Σ.

Détails (`src/core/time/`) :

- Bornes des tronçons tous les 100 m (le dernier plus court) ; altitude lissée interpolée aux bornes.
  Sans altitude : pente 0 partout, temps proportionnel à la distance.
- La Thérèse à 6:00/km : 2 h 34, ravito (km 14,68) à 1 h 38 de course environ.
- Heure de départ : **08:00 par défaut**.
- Saisie d'allure : `6:00`, `6'00`, `6` ; deux chiffres après la virgule = secondes (`5,30` = 5:30/km),
  un seul = décimales (`5,5` = 5:30/km). Temps cible : `4:30`, `4h30`, `4h`, `4`.
- Barrières : première occurrence de l'heure ≥ heure de départ et ≥ barrière précédente
  (avant le départ → lendemain ; courses sur plusieurs jours : les jours s'enchaînent).
  Marge = barrière − heure d'arrivée au ravito. Badge : ✓ ≥ 30 min, ! < 30 min, × négative.
- Réglages sauvegardés (`trailplan:pace`). Charger un autre GPX efface le temps cible (garde allure, départ, réglages).

## Plan, impression, export (étape 8)

- Lignes : départ, ravitos, arrivée (`src/core/plan/table.ts`). D+/D- par tronçon : tranche de l'altitude lissée
  puis hystérésis 5 m (même méthode que le total ; la somme peut différer de quelques mètres).
  Tronçon = temps de course depuis le départ du point précédent (hors arrêts) ; cumul = arrêts compris.
- Écran : tableau si le conteneur fait ≥ 720 px (requête de conteneur), cartes sinon.
- Impression : `print.css`, A4 sur une page (bouton « Imprimer A4 » ou Cmd+P). Format bracelet retiré après l'étape 8.
  A4 : en-tête (nom, date, départ, distance, D+, temps, arrivée), profil SVG 45 mm, tableau ; resserré au-delà de 24 lignes.
- CSV : `;`, virgule décimale, CRLF, BOM UTF-8 (Excel / Numbers en français). Fichier `plan-<nom>.csv`.
- Nom (pré-rempli : nom du GPX, sinon du fichier) et date de la course sauvegardés (`trailplan:race`), remis à zéro par un nouveau GPX.

## Statistiques

- Lissage de l'altitude : moyenne glissante sur **200 m de distance**, puis hystérésis sur les extrêmes, seuil **5 m**.
  Calé sur La Thérèse (22,12 km, 387 m D+/D- officiels) : 399 / 395 m calculés (+3,1 % / +2,1 %).
  Seule, l'hystérésis 5 m donne 428 m (+10,6 %). L'altitude lissée sert aussi aux pentes (étape 7).
- Min / max : altitudes brutes du GPX.
- Tolérance de test : D+ calculé à **±5 %** du D+ officiel.
- GPX sans altitude : pas de D+ inventé, message clair, le modèle de temps se rabat sur la distance seule.

## Ravitos

- Import automatique des `<wpt>` à l'ouverture du GPX (supprimables), ou ajout manuel (nom + km).
- Placement d'un `<wpt>` : on cherche les **passages** de la trace à moins de 300 m, puis on prend le meilleur
  passage **après le ravito précédent** (à 25 m près, le plus tôt). Gère boucles et allers-retours.
  La Thérèse : le ravito tombe au km 14,68 (la trace passe aussi à < 300 m aux km 8,5 et 10,6).
  Waypoint à plus de 300 m de la trace : placé au plus proche et signalé.
- Arrêt par défaut : 2 min, 5 min si la course dépasse 50 km. Modifiable par ravito.
- Barrière : heure d'horloge `HH:MM` (lendemain si avant l'heure de départ, géré à l'étape 7).
- Sauvegarde locale (localStorage) : trace compactée (`trailplan:track`, ~25 octets/point) et ravitos
  (`trailplan:aids`), rechargées à l'ouverture. Charger un autre GPX remplace la course.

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

## Déploiement et hors-ligne (étape 9)

- GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`) : tests, types, lint, build, puis publication.
  Prérequis : Settings → Pages → Source « GitHub Actions ». URL : https://nsatge1.github.io/trail-planner/
- Hors-ligne : `vite-plugin-pwa` (Workbox) met en cache l'appli (~470 Ko, polices latin seul) ; mise à jour
  automatique au chargement suivant. Les tuiles de carte ne sont pas mises en cache (règles d'usage OSM).
- Icônes : `public/icon.svg` (source), PNG 192/512 et `apple-touch-icon.png` générés avec `sips` (macOS) :
  `sips -s format png public/icon.svg --out public/icon-512.png -z 512 512`.
- « Nouvelle course » efface trace, ravitos et nom (allure et réglages gardés).

## Mises à jour du mode hors ligne

`src/main.ts` : en plus du chargement de page, l'appli cherche une nouvelle version quand elle revient au premier plan (`visibilitychange`) et toutes les heures. Une version trouvée s'installe et recharge la page (`autoUpdate`).

## Comparaison Betrail

API non officielle de betrail.run, appelée depuis le navigateur (CORS ouvert, sans compte, donc top 10 seulement) :

- `GET /api/runner/search?queryString=…` : courses (`close_events`, champ `trail_alias`) ;
- `GET /api/trail/{alias}` : éditions (`events`) et leurs distances (`races` : `id`, `distance`, `elevation`, `finishers`) ;
- `GET /api/race/{id}/results` : top 10 (`result_seconds`, `position`, `d4.performance` = indice affiché) et `count`.

- `src/core/betrail/model.ts` (pur, testé) : lecture défensive des réponses, distance la plus proche du GPX, 5 dernières éditions avec résultats, comparaison.
- **Indice estimé** : indice affiché par Betrail = `d4.performance` (sinon `performance`). Pas de formule simple : dans le top 10, interpolation entre les deux voisins (exact) ; au-delà, pente moyenne du top 10 prolongée depuis le 10e en a ÷ chrono + b (moins de 0,7 point d'écart jusqu'à la 28e place sur l'Ecotrail 35 km).
- **Chrono adapté** : si le km-effort d'une édition (distance + D+ ÷ 100, chiffres Betrail) diffère de plus de 3 % de celui du GPX, le chrono prévu est multiplié par leur rapport avant la comparaison (« Toi (adapté) »). Sous 3 %, c'est le même parcours (distances arrondies, D+ officiel ≠ D+ lissé).
- `src/core/betrail/api.ts` : les 3 appels (délai 10 s, messages en français). Seul endroit qui dépend de Betrail.
- `src/state/betrail.svelte.ts` : état, sauvegardé dans `trailplan:betrail` (chronos et indices seulement, jamais les noms) ; effacé par « Nouvelle course » ou un nouveau GPX.
- Écran seulement, pas imprimé. Fixtures anonymisées dans `tests/fixtures/betrail/`.

## Après le MVP

- **Relais Betrail (option C)** : si l'accès direct est bloqué un jour, un petit relais gratuit (Cloudflare Worker).
