# TripIsland

Vos voyages à deux : un espace partagé, synchronisé en direct entre vos deux téléphones.

## Nouveautés de la version 0.30 — Le bon geste
- **Une carte dans Maintenant, selon l'étape en cours** : au sanctuaire, au temple, au ryokan, au bain ou devant des kushikatsu, elle dit le geste à connaître ici. Ailleurs, rien ne s'affiche.
- **« Voir les gestes »** : un geste par écran, dessiné et animé, quatre au plus.
- Au ryokan, la carte reste toute la soirée, même si l'arrivée est cochée.
- Le lieu est reconnu d'après le titre et l'étiquette de l'étape. Dans le doute, rien ne s'affiche : on ne frappe pas dans ses mains dans un temple.
- Textes et règles dans `src/lib/gesture.ts`. Fonctionne sans réseau. Aucun changement en base, aucun appel payant ajouté.

## Nouveautés de la version 0.29 — Une carte postale
- **Une de vos photos, votre mot, le tampon du lieu** : dans Maintenant, sous l'affiche, pendant et après le voyage.
- **Le recto** : choisissez une photo, la ville s'écrit dessus. Si la photo dépasse, on la cadre en glissant.
- **Le verso** : la carte se retourne. Le mot s'écrit à la main, plus petit s'il est long, avec le destinataire, un timbre fait de la photo et le tampon de l'activité faite à cet endroit (sinon, un tampon au nom de la ville).
- **Envoyer** : le recto et le verso partent dans une seule image, par le partage du téléphone.
- Tout est dessiné sur le téléphone : aucun changement en base, aucun appel payant. Les photos demandent du réseau.

## Nouveautés de la version 0.28 — Commander ici
- **« Commander ici »**, dans la fiche du plat (« Pourquoi ici ») : combien, sur place ou à emporter, et ce que vous ne voulez pas.
- **La phrase en japonais** s'affiche en grand, tournée vers le vendeur. En bas, de votre côté : comment la dire, et ce qu'elle veut dire. **« L'addition »** est juste à côté.
- Chaque maison a son plat et ses réglages, dans `src/lib/order.ts`. Un choix qui n'a pas de sens n'apparaît pas : pas d'œufs noirs à l'unité, pas de monja à emporter.
- Les phrases suivent des tournures courantes, mais n'ont pas encore été relues par une personne japonaise. Elles ne suffisent pas pour une allergie.
- Fonctionne sans réseau. Aucun changement en base, aucun appel payant ajouté.

## Nouveautés de la version 0.27 — Ici, on mange ça
- **Le plat à manger là où vous êtes** : à l'ouverture, pendant le voyage, l'app regarde où est le téléphone et propose la spécialité du quartier, chez une maison connue pour ça. Loin d'une adresse, elle propose celle de la ville.
- **« Pourquoi ici »** : le plat, la raison, les horaires et les autres spécialités de la ville. « On l'a goûté » l'ajoute au programme, avec son tampon, et passe au plat suivant.
- **Votre match, tout près** : une idée à laquelle vous avez dit oui tous les deux, pas encore faite et à pied d'ici.
- Rien n'est proposé un jour de fermeture ou trop tard pour arriver.
- 16 adresses vérifiées une par une, de Tokyo à Kobe, dans `src/lib/food.ts`. Les horaires datent de décembre 2026.
- La position reste sur le téléphone, et n'est lue que quand l'app est ouverte. Fonctionne sans réseau.
- Aucun changement en base, aucun appel payant ajouté.

## Nouveautés de la version 0.26 — L'accueil : un globe de nuit et des cartes
- **Un globe en grand** : 7 342 villes s'allument, les plus grandes scintillent. Un doigt le tourne, deux doigts l'agrandissent. Il est dessiné par l'app, donc visible sans réseau.
- **Une carte par voyage**, à faire glisser : le compte à rebours et la seule chose à savoir (« 3 choses à réserver »). Le globe tourne vers le voyage affiché.
- **Vos photos défilent sur le globe**, à l'endroit de la ville. Toucher ouvre les photos et les tampons de cette ville. Les villes voisines partagent la même vignette ; agrandir le globe les sépare.
- **L'avion** attend à la maison (centre de la France). Un appui : il met les gaz, décolle et file vers le prochain voyage, suivi par le globe. Un second appui le ramène. Il remplace le cordon.
- **Toujours en mode nuit** : le mode clair est retiré. Les billets restent sur fond clair, pour être lus par une machine.
- **Verre dépoli** sur les cartes, la recherche et la barre d'onglets.
- **Paramètres** reçoit Nos goûts, le résumé (pays, jours, photos) et la version.
- Un voyage dont la date de fin est passée devient un souvenir tout seul.
- Aucun changement en base, aucun appel payant ajouté. Villes et continents : Natural Earth, domaine public.

## Nouveautés de la version 0.25 — Des photos par dizaines
- **Ajouter 30, 60 photos ou plus** : elles sont réduites une par une et envoyées trois par trois. L'écran reste allumé pendant l'envoi quand l'iPhone le permet, et l'app ne se met plus à jour au milieu.
- **Bilan honnête** : seules les photos vraiment enregistrées sont comptées. « Réessayer » renvoie celles qui ne sont pas parties. Choisir deux fois la même photo ne l'ajoute pas deux fois.
- **Plus légères** : 960 px au lieu de 1280, avec une vignette de 360 px pour les listes, le récit et le globe.
- **Polaroïds** : les photos sortent blanches puis se révèlent. En grand, on glisse de l'une à l'autre. Pour un voyage passé, l'album est en haut de Souvenirs.
- **Par ville** : chaque photo est rangée dans sa ville (lieu de la photo, puis programme du jour, puis voyage). La page d'une ville réunit ses photos et ses tampons ; elle s'ouvrira depuis le globe de l'accueil dans une prochaine version.
- Aucun changement en base, aucun appel payant ajouté.

## Nouveautés de la version 0.23 — Jours et Match plus simples
- **Jours** : une seule étape en grand (l'heure, le lieu, une phrase, « Y aller » et « Fait »), les autres sur une ligne. Aujourd'hui, elle suit l'heure.
- **Un seul signal par étape** : à réserver, puis forte affluence, puis billet, puis réservé.
- **« Tout savoir »** : une fiche garde tout le reste, toujours dans le même ordre (réservation, notes, lieu, trajet, pourquoi, affluence heure par heure, origine, modifier).
- **Pourquoi ce jour** : toucher la date. **Réservations** et **Pourquoi ce programme** : en bas, sous « Pour tout le voyage ».
- **À placer** : toucher un lieu ouvre tous les jours du voyage avec leur ville.
- **Match** : une carte, « Non » et « Oui ». Tes oui et la recherche d'idées s'ouvrent chacun dans une fiche. Le swipe ne change pas.
- « Y aller », le jour même, part de l'endroit où vous êtes.
- Aucun changement en base, aucun appel payant ajouté.

## Nouveautés de la version 0.22 — Les nouveautés préviennent
- **Tampon** : quand l'un coche une activité, l'autre reçoit une notification qui ouvre le carnet.
- **Dépense** : quand l'un en note une, l'autre reçoit le montant ; toucher ouvre le ticket du jour. Rien pour ce qu'on paie pour soi seul.
- **Arrivée dans une ville** (19 h, heure du pays) : « Vous voilà à Kyoto », avec ce qui n'est pas réservé, les jours encore libres et les idées en attente. Seulement pour un séjour d'au moins deux jours, donc rien pour une excursion.
- **Compte à rebours** : à 30, 7 et 1 jours du départ (9 h). Toucher ouvre la ligne.
- Pas de harcèlement : tampons et dépenses sont limités à une notification toutes les quatre heures, et le rappel de 18 h se tait les jours d'arrivée.
- Chaque type se coupe dans Paramètres.
- Base : `20261226_v0_22_notifications_nouveautes.sql` (ajouts seulement). Fonction : `push`, à déployer avant la migration.

## Nouveautés de la version 0.21 — La ligne du voyage
- **Vos villes en plan de métro**, dans Maintenant : un arrêt par étape, avec la date et le nombre de jours. Le train avance un peu chaque jour du voyage.
- À l'ouverture, le train parcourt toute la ligne puis revient à sa place. Toucher un arrêt ouvre son premier jour.
- Calculée depuis les villes de l'onglet Jours, même sans réseau. Aucun appel payant, rien ne change dans la base.

## Nouveautés de la version 0.20 — Mode sombre, tire le cordon
- **Un cordon pend sur l'accueil** : tire et lâche, la nuit s'étend depuis la boule et toute l'app devient sombre. Un appui marche aussi, comme l'interrupteur dans Paramètres.
- Chaque téléphone garde son choix, même hors ligne. La carte et le globe ont leurs couleurs de nuit.
- Les billets restent sur fond blanc, pour que les QR codes se scannent. Aucun appel payant, rien ne change dans la base.

## Nouveautés de la version 0.19 — Ticket de caisse
- **Dépenses, puis « Ticket »** à côté d'une journée : elle s'imprime ligne par ligne, avec le total, ce que chacun a payé et qui doit combien.
- Le ticket ne parle que de cette journée ; le solde du voyage reste en haut de l'écran Dépenses.
- Fonctionne sans réseau. Aucun appel payant, rien ne change dans la base.

## Nouveautés de la version 0.18 — Affiche du voyage
- **L'affiche du voyage** (Maintenant ou Souvenirs) : une image verticale avec votre vrai trajet, le nombre de jours, de villes et d'activités, prête pour une story. Quatre couleurs au choix.
- **Partager** ouvre le menu de l'iPhone (Instagram, Messages, Photos…). L'affiche ne montre que des noms de villes : ni adresse, ni logement, ni prénom.
- Dessinée sur le téléphone, même sans réseau. Aucun appel payant, rien ne change dans la base.

## Nouveautés de la version 0.17 — Tableau des départs
- **Le compte à rebours devient un panneau d'aéroport** : jours restants, destination, première étape, date et jours déjà remplis. Les volets tournent à l'ouverture de l'app ; toucher le panneau les relance.
- Sans animation si l'iPhone est réglé sur « Réduire les animations ». Rien ne change dans la base.

## Nouveautés de la version 0.16 — Vrai swipe et carnet de tampons
- **Match se swipe au doigt** : la carte suit le geste, penche, affiche OUI ou NON, puis s'envole. Un petit lancer suffit ; la relâcher au milieu ne vote pas. Les deux boutons restent.
- **« Annuler »** reprend le dernier non. Si un vote n'a pas pu être enregistré, la carte revient.
- **Notre carnet** (Maintenant ou Souvenirs) : « C'est fait » fait claquer un tampon à l'encre avec le lieu et la date, rangé par ville. Les activités déjà faites ont le leur, et le tampon est le même sur les deux téléphones.
- Lisible sans réseau, aucun appel payant, rien ne change dans la base.

## Nouveautés de la version 0.15.1 — Nouvelle icône
- **Icône « Avion et île »** : écran d'accueil, onglet du navigateur et notifications. Elle est maintenant aussi en PNG, car l'iPhone ne prend pas les icônes SVG pour l'écran d'accueil.
- Une app déjà installée peut garder l'ancienne icône : il faut alors la supprimer puis la remettre sur l'écran d'accueil, se reconnecter et réactiver les notifications.

## Nouveautés de la version 0.15 — Notifications et Paramètres
- **Paramètres** (accueil, en haut à droite, ou la cloche dans Nous) : activer les notifications du téléphone et choisir entre messages, matchs et rappels.
- **Rappels sur ce qui manque** : nuits sans logement, choses à réserver, jours vides, et la veille d'une ouverture de billets. À 18 h, une fois par semaine au plus, tous les trois jours le dernier mois, chaque jour la dernière semaine. Rien ne part s'il ne manque rien.
- **Une notification quand l'autre t'écrit ou quand vous avez un match**, même app fermée. La toucher ouvre la discussion, ou le jour de l'idée.
- **À activer une fois sur chaque téléphone** : dans Paramètres. Un bouton envoie un essai.
- **iPhone** : iOS 16.4 ou plus récent, app ouverte depuis l'écran d'accueil.
- **Pas de clé dans l'app** : la clé d'envoi est créée côté serveur, dans une table que l'app ne peut pas lire. Le texte est chiffré jusqu'au téléphone.
- Base : `20261225_v0_15_notifications.sql` puis `20261225_v0_15_rappels.sql` (vérification chaque heure avec pg_cron). Fonction : `push`, déployée sans contrôle JWT automatique (appelée par la base avec un identifiant à usage unique).

## Nouveautés de la version 0.14 — « Maintenant » et Plan B
- **« Maintenant » suit l'heure** : étape en cours, étape suivante et heure de départ conseillée (trajet estimé). Sans heure de fin dans le programme, une étape est supposée durer 3 h, une excursion 8 h.
- **Météo du lieu où vous êtes** : température et pluie des prochaines heures (Open-Meteo, gratuit, sans clé). Une alerte prévient si la pluie tombe pendant une étape en extérieur.
- **Bouton « Plan B »** : s'il pleut ou si vous êtes fatigués, l'app propose vos lieux et idées proches qui conviennent à l'heure. « On y va » l'ajoute à aujourd'hui, avec « Annuler ». Ce qui demande une réservation n'est jamais proposé.
- **Aucun appel payant pour proposer** : seule une idée choisie est ensuite cherchée une fois sur la carte, comme tout ajout. Rien ne change dans la base.

## Nouveautés de la version 0.13 — Récit du voyage
- **Raconter le voyage** (Maintenant ou Souvenirs) et **Récit** (Carte) : le globe, puis une étape par jour avec le trajet, les activités faites et vos photos posées à leur place, puis le bilan.
- Lecture automatique ou étape par étape. Tant que rien n'est fait, on voit le **parcours prévu**.
- L'heure des photos est celle **du lieu où elles ont été prises**, même si on les ajoute depuis la France.

## Nouveautés de la version 0.12 — Dépenses à deux
- **Dépenses**, dans **Maintenant** : montant en yens, qui a payé, et pour qui (nous deux, toi ou l'autre).
- **Qui doit quoi** : le solde est recalculé en direct sur les deux téléphones ; **Rembourser** le remet à zéro.
- Base : table `expenses`, lisible et modifiable seulement par les deux membres du voyage.
- **Sans réseau**, la liste et le solde restent lisibles ; ajouter ou modifier demande du réseau.

## Nouveautés de la version 0.11 — À réserver et billets
- **« À réserver »** (depuis Maintenant et Jours) : ce qu'il reste à réserver, ce qui ouvre bientôt avec la date des ventes, et ce qui est réservé, en direct chez vous deux.
- L'état se règle dans la fiche d'une activité. Tant qu'on n'y touche pas, il est déduit des notes (« Réservé sur… », « À réserver »).
- **Billets et QR codes** : une image ou un PDF joint à l'activité s'ouvre en plein écran depuis sa carte. Stockage privé, 10 Mo par fichier. Les images restent lisibles **sans réseau** une fois l'app ouverte avec du réseau ; un PDF demande du réseau.
- Base : `supabase/migrations/20261225_v0_11_reservations_billets.sql` (déjà appliquée).

## Nouveautés de la version 0.10 — Programme hors ligne
- **Le programme se lit sans réseau** : jours, activités, notes, adresses, idées et messages sont gardés sur chaque téléphone, même si la connexion Google a expiré entre-temps. Un bandeau indique de quand date la copie.
- **À faire avant de partir** : ouvrir l'app une fois avec du réseau. Les voyages à venir s'enregistrent tout seuls depuis l'accueil.
- **Sans réseau, on lit seulement** : les boutons qui modifient sont grisés, et tout se resynchronise au retour du réseau. La carte et les photos ont toujours besoin du réseau.
- **Date du téléphone** : « Aujourd'hui » suit l'heure locale. Avant, au Japon, l'app restait sur la veille jusqu'à 9 h du matin.

## Nouveautés de la version 0.9 — Lieux depuis un lien ou une capture
- **Rechercher** accepte un **lien X** ou une **capture d'écran** (Instagram, TikTok…) : l'IA repère les lieux, Google les vérifie, et vous validez chaque lieu d'un appui.
- Un lien Instagram seul est gardé en attente d'une capture : Instagram interdit la lecture automatique de ses pages.
- **« À placer » est classé par ville**, dans l'ordre du voyage, avec le lien du post d'origine.
- **Menu Partager de l'iPhone** : un raccourci personnel envoie un lien ou une capture sans ouvrir l'app (Rechercher → « Ajouter TripIsland au menu Partager »).
- **Coût maîtrisé** : 30 analyses par jour au maximum, et un post déjà analysé n'est pas repayé.
- Base : `supabase/migrations`. Fonction : `from-link`, déployée sans contrôle JWT automatique car elle vérifie elle-même la session ou la clé du raccourci.

## Nouveautés de la version 0.7 — À placer, affluence, goûts
- **Ajout depuis la recherche** : on choisit le jour en un geste (ou « À définir »), puis « Voir dans Jours » ouvre directement le bon endroit.
- **« À placer »** est désormais en premier dans les jours, en couleur, avec un rappel « N lieux à placer » ; sous chaque lieu sans jour, une rangée de jours pour le planifier d'un geste.
- **Affluence estimée** sur chaque activité et dans la recherche : niveau (calme → bondé), courbe heure par heure, meilleur moment et à éviter, selon le jour prévu. Estimation par l'IA (≈ 0,1 centime), pas une mesure en direct.
- **Goûts** : plus de 35 thèmes rangés par famille (Ghibli, anime, izakaya, jardins zen, teamLab, karaoké, friperies…) et une préférence **foule** (on l'évite, peu importe, on aime l'ambiance), prise en compte par les idées.

## Nouveautés de la version 0.6 — Recherche
- **Bouton « Rechercher »** à côté du logo (et loupe dans chaque voyage) : collez un nom vu sur TikTok ou décrivez le lieu, l'app trouve le vrai lieu (Google) et l'ajoute au voyage et au jour choisis, déjà placé sur la carte.
- Le texte collé est nettoyé (liens, hashtags, emojis). Pendant la recherche, un petit avion traverse l'écran.

## Nouveautés de la version 0.5 — Tout le voyage en 5 onglets
- **Barre d'onglets en bas** dans chaque voyage : **Maintenant** (compte à rebours, raccourcis, premier jour, ce qu'on a fait, photos), **Jours**, **Carte**, **Match**, **Nous**.
- **Activités plus claires** : deux vrais boutons **Itinéraire** (bonhomme qui marche, ouvre Google Maps depuis l'étape d'avant) et **C'est fait** (l'activité part dans « Ce qu'on a fait », avec la date).
- **Temps de trajet estimés** entre deux activités (à pied, métro/train ou train rapide, distance), total du jour et **station de départ conseillée**.
- **Carte du voyage** : lieux numérotés dans l'ordre du jour, trajet en pointillés, un jour ou tout le voyage. Les lieux sont placés automatiquement (une seule recherche par lieu).
- **Nous** : discussion à deux, et tout ce que chacun fait (ajouts, coups de cœur, activités faites). On voit en direct si l'autre est dans l'app et sur quel onglet, avec « Rejoindre ».
- **Idées** : le lieu (ville, quartier) bien visible en blanc, station de départ conseillée.
- **Ancien voyage** en un bouton sur l'accueil, puis ajout direct des photos (plus compressées : environ 200 Ko chacune).

## Nouveautés de la version 0.4 — Globe cosy et coups de cœur
- **Nouveau globe** : une vraie carte du monde en 3D, aux couleurs douces (terre crème, mer sauge). On le tourne et on zoome au doigt ; toucher l'étiquette d'un voyage l'ouvre. Carte gratuite, sans clé.
- **Tes coups de cœur** : dans Idées, la liste de tes ♥ avec l'état de l'autre (en attente, oui, non) et un bouton **Ajouter** pour mettre l'idée tout de suite dans son jour.
- Un match ou un ajout arrive **directement dans le bon jour** du programme.
- **Plus d'appels payants en double** : un seul appel à la fois, même si on tape deux fois.

## Nouveautés de la version 0.3 — Globe, souvenirs et filtres
- **Globe 3D sur l'accueil** : vrais continents en points, vos voyages en couleur, arcs depuis la France, rotation au doigt, toucher un voyage pour y aller.
- **Souvenirs** : ajoutez vos photos à un voyage ; leur lieu GPS et leur date s'affichent sur le globe (points jaunes).
- **Idées filtrées** : choisissez le type (restaurant, street food, randonnée, balade, sortie, bar, shopping…), la ville et le jour **avant** de lancer l'IA. Sans filtre, l'IA mélange tous les types. Une idée « matchée » arrive directement dans le bon jour.

## Nouveautés de la version 0.2 — Voyages et programme
- **Voyages modifiables** : ajouter, renommer, changer les dates et la couleur, supprimer, marquer comme souvenir.
- **Japon** : départ corrigé au **22 février 2027**.
- **Écran du voyage** : tous les jours du voyage, et pour chaque jour les **activités** à ajouter, modifier, déplacer, cocher comme faites ou supprimer. Bouton **Y aller** vers Google Maps.
- **Recherche de lieux réels** (Google) dans l'ajout d'activité.
- **Idées · Match** : l'IA propose 8 idées selon vos goûts, chacun swipe ; quand vous dites oui tous les deux, l'idée arrive dans **« À placer »**.
- Tout est **synchronisé en direct** entre vos deux téléphones.

**Sécurité** : les clés Google et Claude restent côté serveur (secrets Supabase), jamais dans l'app.

## Nouveautés de la version 0.1 — Votre île à deux
- **Connexion** avec Google (ou un lien par e-mail).
- **Créer votre île** et **inviter ta copine** avec un lien ou un code `ISLA-XXXX`. L'écran se met à jour tout seul quand elle rejoint.
- **Vos goûts** : chacun coche les siens ; les **goûts en commun** sont marqués en orange. Ses choix apparaissent **en direct**.
- **Vos voyages** : création du voyage **Japon (17 fév → 11 mars 2027)**, visible chez vous deux.
- **App installable** : sur iPhone, Safari → Partager → « Sur l'écran d'accueil ».

**Sécurité** : aucune clé secrète dans ce dépôt. Chaque donnée n'est lisible que par les deux membres de l'île (règles RLS Supabase).

## Développement
`npm ci` · `npm run dev` · `npm test` · `npm run build`
