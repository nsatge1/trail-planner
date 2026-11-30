# TrailPlan — Système de design

**Source unique de vérité.** Aucune couleur, police, taille ou espacement en dehors de ce fichier.
Le code utilise uniquement les variables CSS `--tp-*` définies dans `src/styles/tokens.css`,
qui est la traduction exacte de ce document.

Principes :
1. **Lisible au soleil** : fond clair, texte quasi noir, contrastes AA minimum, AAA pour les chiffres.
2. **Les chiffres d'abord** : heures, km et D+ en grand, en chiffres tabulaires (alignés en colonne).
3. **Jamais la couleur seule** : un état (marge, alerte) a toujours aussi un signe, un mot ou une icône.
   Ça marche en impression noir et blanc et pour les daltoniens.
4. **Mobile d'abord**, cibles tactiles larges (≥ 48 px), utilisable avec des gants.

Architecture des tokens : **primitives** (valeurs brutes) → **sémantiques** (rôles) → **composants**.
Les composants n'utilisent que des tokens sémantiques ou de composant, jamais des primitives.

---

## 1. Couleurs

### 1.1 Primitives

| Token | Valeur | Usage prévu |
|---|---|---|
| `--tp-ink-900` | `#111111` | Texte principal, contours forts |
| `--tp-ink-700` | `#4A4A45` | Texte secondaire |
| `--tp-ink-500` | `#6B6B64` | Texte discret (libellés, unités) |
| `--tp-ink-400` | `#8A8A82` | Bordures de champs (non-texte) |
| `--tp-ink-200` | `#D4D3CC` | Séparateurs décoratifs |
| `--tp-paper-0` | `#FFFFFF` | Surfaces (cartes, champs) |
| `--tp-paper-50` | `#FAFAF7` | Fond de page |
| `--tp-paper-100` | `#F0EFEA` | Fond alterné (lignes de tableau, zones) |
| `--tp-orange-500` | `#FF6A13` | Orange balise : remplissages, trace |
| `--tp-orange-700` | `#B33A00` | Orange foncé : texte et traits orange |
| `--tp-orange-100` | `#FFE3CF` | Teinte orange : survol, zone de dépôt active, remplissage profil |
| `--tp-green-700` | `#0B6B2E` | Succès / marge confortable |
| `--tp-green-100` | `#E3F2E7` | Fond succès |
| `--tp-amber-800` | `#7A4000` | Attention / marge serrée |
| `--tp-amber-100` | `#FFF0D1` | Fond attention |
| `--tp-red-700` | `#B3121B` | Danger / barrière dépassée, erreurs |
| `--tp-red-100` | `#FDE2E2` | Fond danger |

### 1.2 Sémantiques

| Token | → Primitive | Rôle |
|---|---|---|
| `--tp-bg` | paper-50 | Fond de page |
| `--tp-surface` | paper-0 | Cartes, champs, panneaux |
| `--tp-surface-alt` | paper-100 | Lignes alternées, zones secondaires |
| `--tp-text` | ink-900 | Texte et chiffres principaux |
| `--tp-text-muted` | ink-700 | Texte secondaire |
| `--tp-text-subtle` | ink-500 | Libellés, unités |
| `--tp-border-strong` | ink-400 | Bordures de champs, contours interactifs |
| `--tp-border` | ink-200 | Séparateurs |
| `--tp-accent` | orange-500 | Fond des boutons principaux, trace, éléments actifs |
| `--tp-accent-text` | orange-700 | Texte ou trait orange sur fond clair (liens, valeurs mises en avant) |
| `--tp-accent-soft` | orange-100 | Survol, sélection, zone de dépôt active |
| `--tp-on-accent` | ink-900 | Texte posé sur `--tp-accent` (**noir, pas blanc**) |
| `--tp-ok` / `--tp-ok-soft` | green-700 / green-100 | Succès |
| `--tp-warn` / `--tp-warn-soft` | amber-800 / amber-100 | Attention |
| `--tp-danger` / `--tp-danger-soft` | red-700 / red-100 | Danger, erreur |
| `--tp-focus` | ink-900 | Anneau de focus clavier |

### 1.3 Contrastes vérifiés (WCAG 2.x)

| Texte / élément | Sur | Ratio | Niveau |
|---|---|---|---|
| text `#111111` | bg `#FAFAF7` | 18,1 | AAA |
| text-muted `#4A4A45` | bg | 8,5 | AAA |
| text-subtle `#6B6B64` | bg / surface | 5,1 / 5,4 | AA |
| on-accent `#111111` | accent `#FF6A13` | 6,6 | AA (gros texte AAA) |
| accent-text `#B33A00` | bg / surface | 5,7 / 6,0 | AA |
| accent-text | accent-soft `#FFE3CF` | 4,9 | AA |
| text | accent-soft | 15,4 | AAA |
| ok `#0B6B2E` | ok-soft | 5,7 | AA |
| warn `#7A4000` | warn-soft | 7,3 | AAA |
| danger `#B3121B` | danger-soft / bg | 5,7 / 6,7 | AA |
| border-strong `#8A8A82` | bg | 3,3 | ≥ 3 (non-texte) |

Interdit : texte orange vif (`--tp-accent`) sur fond clair (2,7, illisible), et texte blanc sur l'orange vif.
`--tp-border` (1,4) est purement décoratif : jamais comme seul contour d'un élément interactif.

---

## 2. Typographie

### 2.1 Familles

| Token | Police | Usage |
|---|---|---|
| `--tp-font-display` | **Barlow Condensed** (600, 700), repli `"Arial Narrow", sans-serif` | Chiffres (heures, km, D+), titres, en-têtes de tableau |
| `--tp-font-text` | **Inter** (400, 600), repli `system-ui, sans-serif` | Texte courant, libellés, champs, boutons |

- Polices **auto-hébergées** dans le build (pas de Google Fonts : fonctionne hors ligne, aucun traceur).
- Tous les chiffres : `font-variant-numeric: tabular-nums;` (colonnes alignées, pas de « saut » quand une valeur change).
- Séparateur décimal français (`23,4 km`), espace fine insécable pour les milliers (`1 240 m`), heures au format `10:42` ou `6 h 06` pour une durée.

### 2.2 Échelle

Le texte courant est volontairement grand (17 px) pour la lecture dehors. Rien sous 14 px à l'écran.

| Token | Mobile | ≥ 1080 px | Interligne | Police / graisse | Usage |
|---|---|---|---|---|---|
| `--tp-fs-hero` | 48 px | 64 px | 1,0 | display 700 | Chiffre-clé (temps total) |
| `--tp-fs-stat` | 32 px | 40 px | 1,05 | display 700 | Valeurs des cartes de stats, heures dans le plan |
| `--tp-fs-h1` | 28 px | 32 px | 1,15 | display 700 | Titre de page |
| `--tp-fs-h2` | 22 px | 24 px | 1,2 | display 600 | Titre de section |
| `--tp-fs-body` | 17 px | 17 px | 1,5 | text 400 | Texte courant, champs |
| `--tp-fs-label` | 15 px | 15 px | 1,3 | text 600 | Libellés, boutons, en-têtes de colonnes |
| `--tp-fs-small` | 14 px | 14 px | 1,4 | text 400 | Unités, aide, attribution carte |

Libellés de stats : `--tp-fs-label`, MAJUSCULES, interlettrage `0.04em`, couleur `--tp-text-subtle`.

---

## 3. Espacements, formes, profondeur

### 3.1 Espacements (base 4 px)

| `--tp-space-1` | `-2` | `-3` | `-4` | `-5` | `-6` | `-7` | `-8` |
|---|---|---|---|---|---|---|---|
| 4 px | 8 px | 12 px | 16 px | 24 px | 32 px | 48 px | 64 px |

- Marge intérieure de page : `--tp-space-4` (mobile), `--tp-space-6` (≥ 720 px).
- Espace entre sections : `--tp-space-7`.
- Espace dans une carte : `--tp-space-4`.

### 3.2 Rayons

| `--tp-radius-sm` | `--tp-radius-md` | `--tp-radius-lg` | `--tp-radius-pill` |
|---|---|---|---|
| 4 px (badges) | 8 px (champs, boutons) | 12 px (cartes, panneaux) | 999 px (puces) |

### 3.3 Bordures et profondeur

- Les surfaces se distinguent par des **bordures**, pas par des ombres (les ombres disparaissent au soleil).
- `--tp-border-w`: 1 px (séparateurs), `--tp-border-w-strong`: 2 px (champs, boutons secondaires, focus).
- Une seule ombre, pour les éléments flottants (info-bulle du profil, popup de carte) :
  `--tp-shadow-float: 0 2px 8px rgb(17 17 17 / 0.18)`.

### 3.4 Interaction

- Cible tactile minimale : `--tp-touch: 48px` (hauteur des boutons, champs, lignes cliquables).
- Focus clavier : `outline: 3px solid var(--tp-focus); outline-offset: 2px;` sur tout élément interactif.
- Transitions : `--tp-duration: 150ms`, `--tp-ease: ease-out`, uniquement sur couleur, fond et bordure.
  Supprimées si `prefers-reduced-motion: reduce`.

---

## 4. Mise en page responsive

| Point de rupture | Largeur | Disposition |
|---|---|---|
| Mobile (défaut) | < 720 px | Une colonne : import → stats → carte → profil → ravitos → allure → plan |
| Tablette | ≥ 720 px | Une colonne plus large, stats sur 3–4 colonnes, formulaires sur 2 colonnes |
| Ordinateur | ≥ 1080 px | Deux colonnes : à gauche carte + profil (collants au défilement), à droite stats, ravitos, allure, plan |

- Largeur maximale du contenu : `--tp-content-max: 1280px`.
- Hauteur de carte : 300 px (mobile), 420 px (ordinateur). Hauteur du profil : 160 px / 200 px.
- Jamais de défilement horizontal de la page. Le tableau du plan, s'il est trop large sur mobile,
  passe en **lignes empilées** (une carte par ravito), pas en défilement latéral.

---

## 5. Composants

### 5.1 Bouton

| Variante | Fond | Texte | Bordure | Survol / appui |
|---|---|---|---|---|
| Principal | `--tp-accent` | `--tp-on-accent` | aucune | fond assombri via `filter: brightness(0.92)` / `0.85` |
| Secondaire | `--tp-surface` | `--tp-text` | 2 px `--tp-text` | fond `--tp-accent-soft` |
| Discret | transparent | `--tp-accent-text` | aucune | fond `--tp-accent-soft` |
| Danger | `--tp-surface` | `--tp-danger` | 2 px `--tp-danger` | fond `--tp-danger-soft` |
| Désactivé | `--tp-surface-alt` | `--tp-text-subtle` | aucune | curseur `not-allowed` |

Hauteur `--tp-touch`, rayon `--tp-radius-md`, padding horizontal `--tp-space-5`, police `--tp-fs-label`.
Un seul bouton principal visible par section.

### 5.2 Champ de saisie

- Libellé **au-dessus** (`--tp-fs-label`, `--tp-text`), jamais seulement un placeholder.
- Champ : fond `--tp-surface`, bordure 2 px `--tp-border-strong`, rayon `--tp-radius-md`,
  hauteur `--tp-touch`, texte `--tp-fs-body`.
- Unité en suffixe dans le champ (`min/km`, `km`, `min`) en `--tp-text-subtle`.
- Focus : bordure `--tp-text` + anneau de focus.
- Erreur : bordure `--tp-danger` + message sous le champ en `--tp-danger`, `--tp-fs-small`, préfixé d'une icône.
- Aide : sous le champ, `--tp-fs-small`, `--tp-text-muted`.
- Clavier mobile adapté : `inputmode="decimal"` pour km, `inputmode="numeric"` pour les minutes.

### 5.3 Zone de dépôt GPX

- Bordure 2 px **pointillée** `--tp-border-strong`, rayon `--tp-radius-lg`, fond `--tp-surface`, hauteur min 160 px.
- Contenu centré : icône, « Glisse ton fichier GPX ici », bouton secondaire « Choisir un fichier ».
- Fichier en cours de glissement : bordure `--tp-accent-text` pleine, fond `--tp-accent-soft`.
- Après chargement : se réduit en une barre (nom du fichier + bouton discret « Changer »).

### 5.4 Carte de statistique

- Fond `--tp-surface`, bordure 1 px `--tp-border`, rayon `--tp-radius-lg`, padding `--tp-space-4`.
- Libellé (MAJUSCULES, `--tp-text-subtle`) au-dessus, valeur en `--tp-fs-stat` display 700, unité accolée en `--tp-fs-label` `--tp-text-subtle`.
- Grille : 2 colonnes (mobile), 4 colonnes (≥ 720 px). Ordre : Distance, D+, D-, Alt. min/max.
- Valeur indisponible (GPX sans altitude) : « — » + message d'alerte d'information sous la grille.

### 5.5 Message (alerte en ligne)

| Type | Fond | Bordure gauche 4 px | Icône |
|---|---|---|---|
| Info | `--tp-surface-alt` | `--tp-text` | i |
| Attention | `--tp-warn-soft` | `--tp-warn` | ! |
| Erreur | `--tp-danger-soft` | `--tp-danger` | × |
| Succès | `--tp-ok-soft` | `--tp-ok` | ✓ |

Texte `--tp-text`, `--tp-fs-body`, rayon `--tp-radius-md`. Pas d'alerte qui disparaît toute seule.

### 5.6 Badge de marge (barrière horaire)

Marge = barrière − heure de passage prévue.

| État | Condition (par défaut) | Fond / texte | Contenu |
|---|---|---|---|
| Confortable | marge ≥ 30 min | `--tp-ok-soft` / `--tp-ok` | `✓ +45 min` |
| Serrée | 0 ≤ marge < 30 min | `--tp-warn-soft` / `--tp-warn` | `! +12 min` |
| Dépassée | marge < 0 | `--tp-danger-soft` / `--tp-danger` | `× −8 min` |
| Pas de barrière | — | aucun | `—` en `--tp-text-subtle` |

Police display 700, `--tp-fs-label`, rayon `--tp-radius-sm`, padding `2px --tp-space-2`.

### 5.7 Tableau du plan

- En-têtes : display 600, `--tp-fs-label`, MAJUSCULES, `--tp-text-subtle`, bordure basse 2 px `--tp-text`.
- Lignes : hauteur min `--tp-touch`, séparateur 1 px `--tp-border`, une ligne sur deux en `--tp-surface-alt`.
- Colonnes : Ravito · Km · D+ / D- · Tronçon · Cumul · **Heure** · Barrière · Marge.
- L'**heure de passage** est la valeur la plus visible : `--tp-fs-stat`, display 700.
- Chiffres alignés à droite, tabulaires. Départ et arrivée en gras.
- Mobile (< 720 px) : une carte par ravito — nom + km en haut, heure en grand à droite,
  puis une ligne compacte « D+ / D- · tronçon · cumul » et le badge de marge.

### 5.8 Carte (Leaflet + OSM)

- Trace : trait `--tp-accent` 5 px, posé sur un **halo** `--tp-paper-0` 9 px (se détache sur tout fond de carte).
- Départ : rond plein `--tp-ok`, 16 px, contour blanc 3 px. Arrivée : drapeau à damier noir et blanc.
- Repères tous les 5 km : pastille `--tp-surface`, bordure 2 px `--tp-text`, texte display 700 14 px (« 5 », « 10 »…).
- Ravitos : marqueur `--tp-text` (fond noir) 28 px, icône blanche, nom en info-bulle.
- Point de survol (synchronisé avec le profil) : rond `--tp-accent` 14 px, contour `--tp-text` 3 px.
- Attribution OSM toujours visible, `--tp-fs-small`.
- Exception aux tokens : la couleur blanche des icônes et contours de marqueurs est `--tp-paper-0`.

### 5.9 Profil d'altitude (uPlot)

- Courbe : `--tp-accent-text` 2 px. Remplissage sous la courbe : `--tp-accent-soft`.
- Grille : `--tp-border` 1 px. Axes : `--tp-fs-small`, `--tp-text-subtle`, chiffres tabulaires.
- Axe X en km, axe Y en m. Ravitos : lignes verticales pointillées `--tp-text` + nom court en haut.
- Curseur : ligne verticale `--tp-text` 1 px, info-bulle flottante (`--tp-surface`, `--tp-shadow-float`) :
  km, altitude, pente du segment.

---

## 6. Impression

Deux formats, choisis au moment d'imprimer. Noir et blanc uniquement : aucun état ne dépend de la couleur.

### 6.1 A4 (page complète)

- Portrait, marges 12 mm, **une seule page** obligatoire.
- Masqués : carte, formulaires, boutons, navigation.
- En-tête : nom de la course, date, heure de départ, distance, D+, temps prévu.
- Profil d'altitude simplifié (trait noir, pas de remplissage) sur toute la largeur, hauteur 45 mm.
- Tableau du plan complet, texte 10 pt, heures 13 pt display 700, lignes alternées gris très clair (`--tp-paper-100`).
- Badges de marge en texte seul : `✓ +45`, `! +12`, `× −8`.

### 6.2 Bracelet (bande étroite)

- Bande de **40 mm** de large, imprimée sur A4 et découpée (traits de coupe pointillés).
- Plusieurs bandes côte à côte si la course a beaucoup de ravitos (une bande ≤ 250 mm de haut).
- Colonnes : **Km** · **Heure** · **Barrière** (vide si aucune). Nom du ravito abrégé à 10 caractères.
- Barlow Condensed partout, valeurs 12 pt 700, noms 9 pt (minimum absolu), lignes séparées par un filet 0,5 pt.

---

## 7. Langue et ton

- Tutoiement, phrases courtes, verbes d'action : « Glisse ton GPX », « Ajouter un ravito », « Imprimer le plan ».
- Messages d'erreur : ce qui s'est passé + quoi faire.
  Ex. : « Ce fichier n'a pas d'altitude. Le D+ ne peut pas être calculé : le plan sera basé sur la distance seule. »
