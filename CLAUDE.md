# TripIsland

App web installable (PWA) pour préparer et vivre un voyage à deux, synchronisée en direct entre deux iPhones. Répondre en français, simplement. Historique des versions : `README.md`.

## Commandes
- `npm ci` puis `npm run dev` : lancer l'app.
- `npm test` : tests (Vitest). Un seul fichier : `npx vitest run src/tests/now.test.ts`.
- `npm run build` : vérifie les types, puis construit `dist/`.

## Où est quoi
- `src/App.tsx` : connexion, île (le couple), ouverture d'un voyage. `src/screens/Trip.tsx` : charge un voyage et le partage aux onglets de `src/screens/tabs/`.
- `src/lib/` : les règles de l'app (calculs, hors ligne, dates, dépenses). Tests dans `src/tests/`.
- `supabase/functions/` : fonctions serveur (Deno). `supabase/migrations/` : changements de la base.

## Règles
- Ne rien casser : on ajoute, on ne change pas le fonctionnement de l'app sans demande d'Arnold.
- Jamais de push direct sur `main` : chaque push sur `main` met l'app en ligne sur les téléphones. Passer par une branche et une pull request ; Arnold teste et fusionne.
- `npm test` et `npm run build` doivent passer avant la pull request. Les lancer soi-même d'abord ; ils se relancent sur chaque pull request, mais un échec n'empêche pas la fusion.
- Nouvelle version : numéro dans `package.json` (affiché en bas de l'accueil) et section en haut du `README.md`.
- Dépôt public : aucune clé secrète, aucune donnée personnelle. Les clés Google et Claude restent dans les secrets Supabase. La clé `sb_publishable_…` est prévue pour être visible.
- Base : RLS sur chaque table. Données du voyage : réservées aux membres (`is_trip_member`). Données personnelles : réservées à leur propriétaire. Clés et envois : réservés au serveur. Migrations : ajouter seulement, car les téléphones pas encore à jour utilisent la même base.
- Réponses de l'IA : les vérifier et les limiter en taille avant de les écrire en base.
- Appels payants (Google Places, Claude) : jamais en boucle ni en double. Garder les protections en place (`geo_tried` ; dans `from-link`, 30 analyses par jour et un post déjà analysé n'est pas repayé). `ideas`, `crowd` et `places-search` n'ont pas de limite dans le code. Dire à Arnold si une fonction ajoute un coût.
- Interface, pour tout nouvel élément : textes en français, couleurs et polices de `:root` dans `src/styles.css`, icônes de `src/screens/Icon.tsx` (pas d'emoji), boutons d'au moins 44 px. Vérifier à 390 px de large.

## Pièges
- **Mise en ligne** : la fusion ne publie que l'app. Les migrations et les fonctions Supabase s'appliquent à part. Le dire dans la pull request, avec l'ordre à suivre.
- **Base incomplète dans le dépôt** : les migrations commencent à la v0.9. Les tables plus anciennes (`trips`, `activities`, `islands`…) et la fonction `is_trip_member` n'y sont pas : regarder la vraie base avant d'y toucher.
- **Supabase est la vraie base du couple**, même avec `npm run dev`. Ne pas y faire d'essais qui modifient ou suppriment.
- **Fonctions sans contrôle JWT** : `from-link` vérifie elle-même la session ou la clé du raccourci ; `push` n'accepte qu'un identifiant d'événement à usage unique. Les deux utilisent la clé de service, qui ignore RLS. Garder ce réglage au déploiement et leurs contrôles dans le code.
- **Types** : `npm run build` ne vérifie pas les `index.ts` des fonctions Supabase. Mettre la logique à tester dans un fichier à part, comme `push/missing.ts`.
- **Règles écrites en double**, à changer ensemble :
  - réservation : `src/lib/booking.ts` et `supabase/functions/push/missing.ts` (`needsBooking` dans `src/lib/now.ts` est plus large exprès) ;
  - goûts : `src/lib/logic.ts` et `supabase/functions/ideas/index.ts`.
- **Hors ligne** : on lit, on ne modifie pas. Un bouton qui modifie, ou qui ouvre l'écran pour modifier, est à désactiver avec `useOffline()`. Une nouvelle donnée du voyage s'ajoute aussi à `TripCopy` et `fetchTrip` (`src/lib/tripdata.ts`), et peut manquer dans une ancienne copie.
- **Réponse vide de la base** : sans session, RLS renvoie une liste vide sans erreur. Utiliser `authed()` avant de croire qu'il n'y a rien.
- **Temps réel** : une nouvelle table doit être ajoutée à `supabase_realtime` et écoutée dans `Trip.tsx`. Les suppressions ne peuvent pas être filtrées par voyage.
- **Dates** : « aujourd'hui » vient de `localDay()` ou `useToday()`, jamais de `toISOString()`, qui reste sur la veille au Japon jusqu'à 9 h. L'heure des photos passe par `src/lib/zone.ts`.
- **Adresses à manger** : `src/lib/food.ts` contient des horaires relevés en décembre 2026, à recontrôler avant le départ. N'ajouter qu'une maison dont la réputation a une source.
- **Photos** : passer par `src/lib/importer.ts` et `shrink()`, une photo ouverte à la fois. Un lien signé refait à chaque lecture fait retélécharger l'image : passer par `signPaths()`. Une photo a sa vignette (`miniPath`), à supprimer avec elle (`removeFiles`).
- **iPhone** : icône d'accueil en PNG, pas en SVG. Toute notification reçue doit être affichée, sinon iOS retire l'abonnement (`public/push-sw.js`).

## Cadrer la demande
Avant de coder, résumer la demande en 4 lignes. Arnold parle normalement, c'est Claude qui fait ce résumé.
- Ce qui se passe aujourd'hui.
- Ce qu'Arnold veut.
- Ce qu'il ne faut pas toucher.
- Comment on vérifie.

Si la demande est nouvelle ou floue, poser d'abord les questions utiles, en une seule fois. Pour un bug, trouver la cause et la reproduire avant de corriger.

## Garde-fous
- S'arrêter après 3 échecs sur la même vérification, et dire à Arnold ce qui bloque.
- Ne jamais affaiblir ni supprimer un test pour qu'il passe.
- Vérifier qu'un nouveau module existe vraiment et qu'il est fiable avant de l'ajouter.
- Lire le code d'une skill ou d'un outil inconnu avant de l'installer.
- Ce qu'Arnold n'a pas demandé lui revient comme une décision à prendre.
- Quand une erreur se produit, ajouter une ligne dans « Pièges » pour ne pas la refaire.
