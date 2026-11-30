# TrailPlan

Appli web, en cadeau pour mon frère (coureur de trail, montre GPS).
Il charge le GPX d'une course, ajoute les ravitos, entre son temps cible,
et obtient un plan de course clair (heures de passage) à imprimer ou garder sur son téléphone.

## Règles de travail
- Avance étape par étape. Une étape = une session.
- Avant d'écrire du code : propose un plan court et attends ma validation.
- Pose-moi une question avant tout choix important (librairie, structure, design).
- À la fin de chaque étape : tests verts, dis-moi comment tester, puis fais un commit clair.
- Explique simplement. Je suis à l'aise en code, va droit au but.
- Ne fais pas de `git push` et ne touche à rien en dehors du projet sans me demander.

## Contraintes
- Aucune clé API payante. Tous les calculs tournent dans le navigateur.
- Carte : tuiles gratuites (OpenStreetMap), attribution affichée.
- Mobile d'abord. Le plan doit tenir sur une page à l'impression.
- Interface en français.
- La logique de calcul (GPX, stats, temps) reste séparée de l'interface et testée.

## Design
- Source unique de vérité : `docs/design.md` (couleurs, polices, espacements, composants).
- Skill ui-ux-pro-max : pour créer ou modifier le système de design.
- Skill taste-skill : pour le rendu du code frontend (mise en page, typographie, détails).
- Aucune couleur ni police en dehors de `docs/design.md`.
- Lisible dehors, au soleil : fort contraste, gros chiffres.

## Fonctions du MVP
1. Import GPX par glisser-déposer. Gérer `<trk>` et `<rte>`, et les points sans altitude.
2. Statistiques : distance, D+, D-, altitude min/max.
   Lisser l'altitude (seuil d'hystérésis ~5 m ou moyenne glissante), car le D+ brut est surestimé.
3. Carte avec la trace, des repères tous les 5 km et les ravitos.
4. Profil d'altitude synchronisé avec la carte (survol du profil = point sur la carte).
5. Ravitos : import des waypoints `<wpt>` du GPX, ou ajout manuel (nom + km).
   Les placer sur le point le plus proche de la trace. Durée d'arrêt par ravito.
6. Modèle de temps :
   - L'utilisateur entre une vitesse en min/km qu'il pense tenir sur le plat.
   - Puis calcule le kilométrage totale de la course avec distance course + 100D+ = 1km en place ajouter 1km quand on atteint les 1000D+.
   - Donc le temps de course estimé est le temps calculer par la distance totale calculé précédemment avec la vitesse sur le place moins 0,10 min/km.
   - Découper la trace en segments de ~100 m et calculer la pente.
   - Coût de chaque segment avec la formule de Minetti :
     C(i) = 155.4i^5 − 30.4i^4 − 43.3i^3 + 46.3i^2 + 19.5i + 3.6
     (i = pente, bornée à ±45 %). Limiter le gain en descente raide (terrain technique).
   - Répartir le temps de course (temps cible − arrêts) en proportion du coût.
   - Option : facteur de fatigue réglable (ralentissement progressif).
7. Tableau du plan, par ravito : km, D+/D- depuis le précédent, temps du tronçon,
   temps cumulé, heure de passage, barrière horaire (optionnelle) et marge.
8. Export : page imprimable (CSS print, format bracelet ou A4) et CSV.

## Ordre des étapes
1. Architecture + plan (sans code)
2. Système de design (`docs/design.md`)
3. Squelette
4. Lecture GPX + stats + tests
5. Carte + profil
6. Ravitos
7. Modèle de temps
8. Tableau + export
9. Finitions design + déploiement

## Points d'attention
- Course en boucle ou en aller-retour : un ravito peut être près de deux passages.
  Placer chaque ravito après le précédent le long de la trace, ou utiliser le km donné.
- GPX sans altitude : ne pas inventer de D+. Afficher un message clair.
- Minetti : i est une fraction (0.10 = 10 %). Le coût est minimal vers -20 %
  (environ la moitié du plat), donc une descente 2× plus rapide que le plat.
  C'est irréaliste en terrain technique : prévoir un plancher de coût réglable
  et me proposer une valeur par défaut.
- Calculer la pente après le lissage de l'altitude.
- Tests : un GPX officiel d'une vraie course dans `tests/fixtures/`,
  avec son D+ officiel, pour vérifier le calcul.

## Questions ouvertes (à me poser à l'étape 1)
- Vitesse sur le plat ET temps cible : lequel décide le plan ?
  Piste : le temps cible fixe le plan, la vitesse sur le plat donne un temps estimé à comparer.
- Sauvegarde : rien, ou stockage local dans le navigateur ?
- Hébergement gratuit : GitHub Pages, Netlify ou Vercel ?
- Écart accepté entre le D+ calculé et le D+ officiel.

## Commandes
- `npm install` : installer
- `npm run dev` : lancer en local (http://localhost:5173)
- `npm test` : tests unitaires (Vitest) — `npm run test:watch` en continu
- `npm run check` : vérification des types (svelte-check)
- `npm run lint` : ESLint + Prettier + garde-fou tokens (aucune couleur hors `src/styles/tokens.css`)
- `npm run format` : formater le code
- `npm run build` : build statique dans `dist/` — `npm run preview` pour le servir
