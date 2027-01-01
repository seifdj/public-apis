# 00 — Décisions à valider avant de coder

Chaque point ci-dessous a un impact sur le coût, sur la validation des stores, ou sur le schéma. Je propose une réponse par défaut ; dis-moi ce que tu changes.

## A. Les trois questions ouvertes de la spec

| Sujet | Ma proposition | Impact si tu dis non |
|---|---|---|
| **Commentaires sous les publications** | **Non en V1.** La vente se fait en message privé, et les commentaires publics doublent la charge de modération (signalements, DSA). Je prévois la table `comments` dans le schéma, désactivée par un réglage `features.comments = false`. | Si oui : + 1 écran, + 1 onglet dans la file de modération, + filtrage par mots-clés. |
| **Compteur « X intéressés »** | **Oui, calculé, pas stocké** : nombre de conversations distinctes ouvertes sur la publication + enregistrements. Affiché seulement à partir de 3, pour ne pas montrer « 0 intéressé ». | Aucun impact schéma. |
| **Modérateurs par zone** | **Oui, mais en option** : un modérateur a une zone (`all`, `department`, `city`). Un modérateur « France entière » voit tout. Au lancement, tu nommeras sans doute un ou deux modérateurs en `all`, et la zone servira plus tard. Coût : une colonne et une condition RLS. | Si non : je laisse la colonne à `all` et je masque le champ dans l'admin. |

## B. Choix à impact coût

| Sujet | Proposition | Coût estimé au lancement |
|---|---|---|
| **Vidéo** | **Mux**, qualité « Basic » | Encodage gratuit en Basic. Stockage 0,0024 $/min/mois en 720p (150 vidéos de 1 min = 0,36 $/mois). 100 000 min de lecture offertes par mois, puis 0,0008 $/min. Cloudflare Stream coûte au minimum 5 $/mois (1 000 min stockées) et 1 $ par 1 000 min lues sans franchise. **Mux est moins cher jusqu'à plusieurs milliers d'utilisateurs actifs.** À reconsidérer au-delà de 100 000 min lues par mois. |
| **SMS d'inscription** | **Décision du 28/11 : reporté à la publication (étape 14).** D'ici là, connexion par numéros de test Supabase uniquement (aucun SMS envoyé, aucun coût). Le provider Phone doit quand même être activé avec un fournisseur renseigné, des valeurs bidon suffisent tant qu'on n'utilise que les numéros de test. À la publication : Supabase Auth avec **Twilio Verify** (ou MessageBird), limite de 3 codes par numéro et par heure, captcha au-delà (hCaptcha, voir « Captcha avant l'envoi du code SMS », 2026-12-06). | 0 € jusqu'à la publication. Ensuite, avec Twilio Verify, environ 0,13 $ par code envoyé vers la France (0,05 $ par vérification réussie + environ 0,08 $ par SMS, tarif public vérifié le 2026-12-07). 1 000 inscriptions ≈ 130 $ (environ 120 €). À surveiller : les attaques par SMS (« SMS pumping »). |
| **Supabase** | Projet **Bizz** créé dans l'organisation existante, déjà en plan **Pro**, région Paris (`eu-west-3`). Sauvegardes quotidiennes et pas de mise en pause automatique. | Le plan Pro (25 $/mois) est déjà payé pour l'organisation. Chaque projet actif supplémentaire ajoute son compute (instance Micro, de l'ordre de 10 $/mois). À vérifier dans Billing. |
| **Expo / EAS** | **Expo SDK 58** (dernier stable en novembre 2026) sauf si SHD Suivi est sur un autre SDK que tu veux garder aligné. EAS Build plan gratuit : 30 builds/mois, files d'attente longues. | 0 $ au début. Plan Production à 99 $/mois seulement si les files d'attente gênent. |
| **Comptes développeur** | Apple Developer Program 99 $/an, Google Play 25 $ une fois. | À prévoir avant l'étape 2 (Sign in with Apple exige le compte Apple). |
| **RevenueCat** | Gratuit jusqu'à 2 500 $ de revenu mensuel. | 0 $. |
| **Nom de domaine** | Un domaine (ex. `getbizz.fr` ou `bizz.app`) est **obligatoire** pour les deep links universels (Apple App Site Association, Android App Links) et pour la redirection vers le store. | 10 à 30 €/an. Hébergement des deux fichiers de vérification sur Cloudflare Pages ou Supabase Edge Function. |
| **Push** | Expo Notifications, gratuit. | 0 $. |

## C. Points de validation des stores à anticiper

- **Sign in with Apple obligatoire** dès qu'on propose Google : prévu à l'étape 2.
- **Contenu généré par les utilisateurs (Apple 1.2)** : l'app doit avoir, dès la première soumission, le signalement, le blocage, des CGU acceptées à l'inscription, et un moyen pour l'équipe de retirer un contenu. Les étapes 10 et 14 couvrent ça, mais je placerai **signalement + blocage dès l'étape 4** (feed) pour pouvoir soumettre une bêta TestFlight propre.
- **Suppression du compte dans l'app** (Apple 5.1.1(v), Google) : étape 2 (bouton), effacement réel à l'étape 14.
- **Achats in-app** : les packs, Bizz+ et boosts passent par StoreKit / Play Billing via RevenueCat. Aucun lien vers un paiement externe. Les prix côté admin (`app_settings`) servent à l'affichage et aux quotas ; **le prix réel est celui déclaré dans App Store Connect et Play Console**. Changer un prix demande donc une modification dans les consoles, pas une republication de l'app.
- **Crédits valables 30 jours** : à écrire noir sur blanc dans la fiche produit et les CGU, sinon risque de rejet pour « consommable à expiration non signalée ».
- **Géolocalisation** : demandée seulement quand l'utilisateur ouvre « Près de moi », avec un texte d'explication (`NSLocationWhenInUseUsageDescription`).
- **Âge** : classification 17+ probable sur l'App Store à cause du contenu utilisateur non filtré. Je propose 12+ avec filtrage par mots-clés et modération ; Apple tranchera.
- **Contrefaçons** dans les catégories interdites : prévoir dans les CGU la responsabilité du vendeur (DSA, article 6).

## D. Décisions techniques prises (à contester si besoin)

1. **Rôle dans le JWT** : un *Custom Access Token Hook* Supabase copie `profiles.role` dans `app_metadata.role`. Les policies lisent `auth.jwt()`, pas une sous-requête, ce qui évite une lecture de `profiles` à chaque requête. Un changement de rôle prend effet au prochain rafraîchissement du token (une heure maximum, ou immédiatement avec `refreshSession()` côté app).
2. **Un `shop` par profil**, créé au moment où l'utilisateur devient prestataire. `profiles.role` passe de `client` à `seller`. Modérateur et admin sont des rôles **supplémentaires** : un modérateur peut aussi vendre. Je stocke donc `role` comme enum `client | seller` et deux booléens `is_moderator`, `is_admin`. C'est plus propre que quatre valeurs exclusives, et conforme à « un seul compte par personne ».
3. **Jour Paris** : toutes les fonctions de quota utilisent `(now() at time zone 'Europe/Paris')::date`. Pas de cron à minuit : la réinitialisation est implicite, la ligne de `daily_post_usage` du jour n'existe pas encore.
4. **Ordre de consommation** : publication gratuite du jour d'abord, puis quota Bizz+, puis crédits (les plus proches de l'expiration en premier).
5. **Images** : Supabase Storage, bucket `post-media` public en lecture, écriture limitée au propriétaire par policy. Redimensionnement côté app avec `expo-image-manipulator` (max 1 600 px, JPEG 80 %) avant envoi, pour la vitesse et le coût.
6. **Feed « Pour toi »** : en V1, un score simple en SQL (récence, proximité si position connue, catégories des boutiques suivies, boosts). Pas de machine learning.
7. **Recherche** : `tsvector` en français sur titre + description + hashtags, avec `pg_trgm` pour la tolérance aux fautes.
8. **Villes** : table `cities` chargée depuis le référentiel officiel des communes (code INSEE, nom, département, coordonnées). Le picker de ville cherche dedans. Évite les villes saisies à la main et rend « Près de moi » fiable.
9. **Nom de l'app** : `src/config/brand.ts` exporte `APP_NAME = 'Bizz'`, `APP_NAME_PLUS = 'Bizz+'`, les URL et le scheme. Aucun « Bizz » en dur ailleurs.
10. **Dépôt** : l'app Expo aura son propre dépôt (`bizz-app`) avec `supabase/` à la racine. Ce dépôt-ci n'est pas adapté.

## E. Ajustements validés en cours de route

- **28/11 — couleurs légèrement plus vives** : marine `#163E6F` → `#12498F`, orange `#EF8412` → `#FF8A0A`, orange texte `#D9700A` → `#D96500`, halos un peu plus présents. Danger et succès inchangés. Tout est dans `src/theme/theme.ts`.


## Identité visuelle « glass sport » (2026-11-28)

Décision du propriétaire, qui remplace le style Liquid Glass bleu marine et orange du cahier des charges (§6).

- Encre noire `#0A0A0A` sur fond blanc cassé `#F4F4F2`, une seule couleur vive : orange `#FF5A1F`. Six teintes douces pour les catégories et les avatars sans photo.
- Titres en Barlow Condensed 800 italique, en majuscules. Texte courant en Inter.
- « La coupe » : le coin haut droit coupé sur les boutons, pastilles, cartes, étiquettes et photos, comme une étiquette de prix. Composant `CutShape` (trois vues, sans clip-path, identique sur iOS, Android et web).
- Verre dépoli conservé pour la barre d'onglets. Les panneaux posés sur une photo sont en blanc translucide.
- Icônes : jeu dessiné pour Bizz (`src/ui/icons.tsx`, 55 icônes, trait de 2, angles vifs). `lucide-react-native` n'est plus importé par les écrans.
- Logo provisoire : le « double Z » (`BizzMark`, `BizzLogo`). Le propriétaire le retravaillera plus tard. L'icône de l'app et l'écran de démarrage ne sont pas encore refaits. Vérifier la disponibilité à l'INPI avant le lancement.
- Mouvement : pression élastique sur tout ce qui se touche (`PressableScale`), retour haptique, « pop » du cœur et du favori, apparition en fondu des panneaux et des résultats.
- Les jetons restent dans `src/theme/theme.ts`. Les noms de composants `GlassCard` et `PillButton` sont gardés pour ne pas toucher tous les écrans.

### Disposition allégée (2026-11-28, retour du propriétaire : « trop gros, trop chargé »)

- Feed : fil de cartes (boutique, photo, titre et prix, une rangée d'actions) à la place d'une publication plein écran par page. Onglets en texte souligné.
- Tailles réduites partout : titres, boutons, pastilles, champs, barre d'onglets, marges d'écran à 16.
- Les titres de publication et les noms de boutique sont en casse normale (variante `title`). Les capitales condensées restent pour les titres d'écran, les sections et les prix.
- Fiche publication : photo carrée bord à bord, puis titre, type et ville sur une ligne, prix à droite.
- Page boutique : avatar et compteurs sur une ligne, puis nom, ville, bio, liens en texte, deux boutons côte à côte.
- Accueil recherche : catégories sur une seule rangée à faire défiler.

### Fil plein écran façon reels et boutique personnalisable (2026-11-28, demande du propriétaire)

Remplace le fil de cartes essayé juste avant.

- Feed : une publication par écran, à faire défiler verticalement. La photo remplit l'écran ; une photo nettement plus large que l'écran est montrée entière sur son propre flou.
- Story : les photos d'une publication défilent seules toutes les 4,5 s, avec des barres de progression en haut. Tap à droite : photo suivante. Tap à gauche : précédente. Une seule photo : le tap ouvre la publication.
- Boutique, titre, hashtags, prix et « C'est dispo ? » sont écrits sur la photo, sur un fondu noir (`expo-linear-gradient`). Actions empilées à droite.
- Logo, onglets, pastille de lieu et drops du jour flottent au-dessus de la photo. Les stories s'arrêtent quand on quitte l'onglet ou qu'un menu est ouvert.
- Boutique personnalisable par le vendeur : photo de couverture (`shops.cover_url`), couleur parmi six (`shops.theme`), phrase d'accroche de 60 caractères (`shops.tagline`). Migration `0015`.
- Page boutique : couverture bord à bord avec l'accroche en grand, avatar à cheval, bouton Suivre et onglets à la couleur de la boutique, compteurs en tuiles, liens Instagram, Snapchat, TikTok et WhatsApp cliquables.

### Barre d'onglets collée en bas (2026-11-28, demande du propriétaire)

- La barre n'est plus flottante : elle touche le bas et les bords de l'écran et prend sa propre place sous les écrans. Rien n'est caché derrière.
- Verre dépoli clair sur les écrans clairs, noire sur le fil plein écran (`darkRoutes`).
- Onglet actif marqué par un trait orange accroché au bord supérieur de la barre.
- Bouton + : tuile orange à coin coupé posée sur une seconde tuile décalée (noire, ou blanche sur la barre noire), dans l'alignement des onglets.

### Story et liens (étape 8, 2026-11-28)

- Image de story créée dans l'app (`react-native-view-shot`), exportée en 1080 x 1920 : photo, logo, boutique, titre, prix, ticket blanc avec QR code. Partage par le menu du téléphone (`expo-sharing`) : l'utilisateur choisit Instagram, Snapchat ou TikTok. Pas d'envoi direct vers les stories Instagram, qui demande un identifiant d'app Meta.
- Liens : `src/lib/links.ts` fabrique les liens partagés, `src/lib/linkRoutes.ts` lit les liens reçus (testé). Formes acceptées : `bizz://post/<id>`, `bizz://shop/<pseudo>`, `https://<domaine>/p/<id>`, `/s/<pseudo>`, et la forme Expo Go.
- Un lien ouvert alors que le compte n'est pas chargé (app fermée, ou déconnecté) est mémorisé puis ouvert une fois connecté (`usePendingLink`). C'était la limite notée aux étapes précédentes.
- Liens `https` : le site statique est prêt dans `web-links/` mais rien n'est déployé ni acheté. Il manque le domaine, l'identifiant d'équipe Apple et l'empreinte du certificat Android. D'ici là, les liens partagés sont en `bizz://` (ou `exp://` dans Expo Go).
- Pas d'Edge Function de redirection : Supabase ne sert pas de HTML sur son domaine par défaut, une page statique suffit.

### Vitrine de la boutique (2026-11-28, demande du propriétaire)

Le vendeur peut ajouter des articles directement dans la vitrine de sa boutique, sans passer par une publication dans le fil.

- Un article de vitrine est une publication marquée `is_showcase` : mêmes photos, même page, mêmes j'aime, favoris, messages, signalements et statistiques. Rien n'est dupliqué.
- Il n'utilise pas le quota de publications et n'expire pas. Il reste jusqu'à ce que le vendeur le retire.
- Il n'apparaît que sur la page de la boutique : ni dans le fil, ni dans les nouveautés du jour, ni dans la recherche, ni dans les alertes. La publication reste donc le seul moyen d'être vu hors de sa boutique, et le quota garde son sens.
- La vitrine est limitée à 12 articles (`app_settings`, clé `showcase.max_items`), vérifié côté serveur. Chiffre choisi par défaut, à ajuster.
- Écran « Publier » : deux destinations, « Dans le fil » ou « En vitrine ». Quand le quota du jour est utilisé, la vitrine reste proposée.
- Page boutique : onglets Vitrine, Publications, Avis. Un visiteur ne voit l'onglet Vitrine que s'il contient des articles ; il s'ouvre alors en premier.
- Le compteur de la boutique compte tous les articles (vitrine et publications) et s'appelle « articles ».
- Pas encore fait : pousser un article de la vitrine dans le fil, ou garder en vitrine une publication qui expire.

### Deux mondes : mode recherche et mode vendeur (2026-11-28, demande du propriétaire)

- Le mode recherche et le mode vendeur ont chacun leur menu et leurs écrans. Rien ne se mélange.
- Mode recherche : Feed, Recherche, Favoris, Messages, Profil. Plus de bouton + dans cette barre : on n'y publie pas. L'onglet Favoris regroupe les articles enregistrés et les boutiques suivies, qui étaient rangés dans le profil.
- Mode vendeur : Espace, Publications, + Publier, Messages, Boutique.
- Passage d'un monde à l'autre réservé à qui a une boutique : bouton « Mode recherche » dans l'en-tête de l'Espace, carte « Passer en mode recherche » dans l'onglet Boutique, carte « Revenir en mode vendeur » dans le Profil du mode recherche. La carte annonce les messages non lus qui attendent de l'autre côté.
- Une personne sans boutique ne voit aucun élément vendeur, sauf la proposition « Ouvre ta boutique » dans son profil.
- Le mode choisi est enregistré sur le compte (`profiles.active_mode`) : l'app rouvre dans le même monde.
- Libellés : « Mode recherche » et « Mode vendeur » remplacent « Mode client » et « Mode prestataire ».

### Modération (étape 10, 2026-11-28)

- Journal `moderation_actions` : qui, quoi, quand, motif. Il est conservé même si le compte concerné ou le modérateur est supprimé (obligation DSA).
- Les droits sont vérifiés dans la table `profiles` au moment de l'appel, pas dans le jeton : un modérateur retiré perd ses pouvoirs tout de suite. Le jeton ne sert qu'aux lectures directes (RLS par zone).
- Quand le profil et le jeton ne disent plus la même chose (quelqu'un vient d'être nommé ou retiré), l'app rafraîchit la session toute seule (`useClaimsSync`). Pas besoin de se déconnecter.
- Décisions possibles : Ignorer, Masquer, Suspendre pour une publication ou un message ; Ignorer, Avertir, Suspendre pour une boutique. Le motif est obligatoire sauf pour Ignorer, et il est envoyé tel quel à la personne.
- Une décision ferme tous les signalements ouverts sur le même contenu. Une suspension ferme tout ce qui est ouvert sur la personne.
- Un message signalé peut venir du client : la décision vise l'auteur du message, pas la boutique de la conversation. La suspension porte donc sur le compte (et sur sa boutique s'il en a une).
- Compte suspendu : ne peut ni publier ni écrire, boutique et publications cachées. Durées proposées : 1, 7 ou 30 jours. La suspension se termine seule (tâche toutes les 10 minutes) et la personne est prévenue.
- Contestation : une fois par décision, par la personne concernée. Le modérateur la lit, seul un admin tranche (maintenir ou annuler). Une décision annulée est levée et la personne prévenue.
- La personne ne voit jamais qui a pris la décision (colonne `moderator_id` non lisible).
- Les personnes qui ont signalé sont prévenues de l'issue (DSA).
- Entrées automatiques dans la file : mot-clé « à vérifier » (signalement sans auteur) et publication masquée automatiquement au seuil de signalements. Ce masquage automatique est inscrit au journal, notifié et contestable ; si le modérateur ignore les signalements, la publication revient.
- Photo d'un message signalé : lisible par les modérateurs de la zone tant que le signalement est ouvert, pas au-delà.
- L'espace modérateur n'est pas un mode : on y entre depuis le profil (ligne « Espace modérateur ») et on en sort par « Retour à l'app ».
- En attendant l'étape 11 (admin), un modérateur ou un admin se nomme en base. Voir le README.
- Pas encore fait : retirer définitivement une publication (`remove_post`), modération des avis (étape 12), tri de la file par ancienneté ou gravité.

### Recherche au milieu et « Boutiques du moment » (2026-11-28, demande du propriétaire)

- Barre du mode recherche : Feed, Top, bouton Recherche au milieu (à la place du +), Messages, Profil. Ce choix remplace la barre décrite plus haut (Favoris au milieu).
- Le bouton du milieu est un onglet comme les autres, dessiné en relief au centre. Côté vendeur le même emplacement reste le + qui publie.
- Onglet Top : « Boutiques du moment », classement sur l'activité des 7 derniers jours (vues des articles + 3 x messages reçus + 5 x nouveaux abonnés), à égalité par abonnés puis par nombre d'articles. Deux portées : près de moi (même lieu et rayon que la recherche) ou partout. Le score n'est pas affiché, seulement le rang, les abonnés et les abonnés gagnés dans la semaine.
- Une boutique suspendue, sans article, ou d'un vendeur bloqué n'est pas classée. Sa propre boutique est classée, pour voir son rang.
- Favoris redevient un écran ouvert depuis le Profil.
- Données de démo : des abonnements entre boutiques de démonstration et une activité de la semaine ont été ajoutés pour que le classement soit lisible. Ils partiront avec les comptes de démo (étape 14).

### Admin (étape 11, 2026-11-28)

- L'espace admin s'ouvre depuis le profil (ligne « Espace admin »), comme l'espace modérateur. Trois onglets : Vue d'ensemble, Modération (l'équipe), Réglages.
- Le droit d'admin est lu dans `profiles` à chaque appel. Nommer un admin reste une opération en base (cadrage : « Admin : défini en base »). Un admin nomme et retire les modérateurs depuis l'app.
- Nommer un modérateur : chercher la personne par pseudo ou nom, choisir la zone (toute la France, un département, une ville). La personne est prévenue et voit l'espace modérateur au prochain lancement, sans se déconnecter ; côté serveur ses droits valent tout de suite.
- Vue d'ensemble : utilisateurs, vendeurs actifs (boutique active avec au moins un article en ligne), publications du jour, revenus du mois (vide jusqu'à l'étape 9), puis ce qui attend : signalements ouverts, contestations, comptes suspendus, publications masquées.
- Réglages : chaque valeur est contrôlée par un trigger (type, bornes) quel que soit le chemin, car les fonctions lisent ces valeurs en direct. Un quota modifié s'applique à l'appel suivant, sans mise à jour de l'app.
- Prix : seul le texte affiché se change ici. Le montant réellement payé se règle dans l'App Store et Google Play ; le nombre de crédits d'un pack et l'identifiant du produit ne sont pas modifiables depuis l'app.
- Catégories : ajouter, renommer, activer ou désactiver. Jamais de suppression, des articles y sont rangés. Une nouvelle catégorie reçoit l'icône par défaut.
- Mots-clés : « Bloquer » refuse la publication, « À vérifier » la laisse passer et l'envoie dans la file des modérateurs.
- Les contestations se tranchent dans l'Historique de l'espace modérateur (accessible depuis l'onglet Modération de l'admin).
- Pas encore fait : changer l'ordre des catégories et choisir leur icône depuis l'app (la fonction accepte l'ordre), filtrer le journal par modérateur.
- Correction au passage : sur le web, le contour d'un champ de saisie actif était rogné par l'anneau de focus du navigateur.

### Validation de chaque publication par un modérateur (2026-11-28, demande du propriétaire)

- Une nouvelle publication, ou un nouvel article de vitrine, n'est plus en ligne tout de suite : elle attend la validation d'un modérateur de sa zone. Seuls son auteur et les modérateurs la voient.
- Le modérateur valide, ou refuse avec un motif obligatoire. Le vendeur est prévenu dans les deux cas. Un refus est inscrit au journal et se conteste comme les autres décisions ; une contestation acceptée met la publication en ligne.
- La durée de vie d'une publication (7 jours depuis le 2026-12-05, 60 avant), sa place dans le fil et les alertes de recherche partent de la validation, pas de l'envoi.
- La publication est comptée dans le quota à l'envoi. Un refus ne la rend pas, mais le vendeur peut corriger et renvoyer la même publication sans rien dépenser.
- Modifier une publication en ligne : changer le prix, la ville ou le statut ne demande rien ; changer le titre, la description, les hashtags, le type, la catégorie ou les photos la renvoie en validation (elle n'est plus visible entre-temps). Sans cela, il suffirait de publier un contenu correct puis de le remplacer.
- Les publications d'un admin passent directement : un admin seul ne pourrait pas valider les siennes. Un modérateur ne valide pas ses propres publications.
- Les modérateurs de la zone reçoivent une notification « Publication à valider », une seule tant qu'elle n'est pas lue.
- Réglage `moderation.review_required`, activé. Il se coupe dans Espace admin, Réglages : les publications repassent alors en ligne tout de suite ; celles déjà en attente restent à valider.
- Conséquence à connaître : sans modérateur disponible, rien ne paraît. Les zones sans modérateur dépendent des admins, qui couvrent toute la France.
- États ajoutés à `visibility` : `pending_review` et `rejected`. Toutes les lectures existantes filtrent sur `visible` et les excluent donc d'elles-mêmes.

### Passage « glow up » (2026-11-28, demande du propriétaire)

L'identité ne change pas (encre, un orange, coin coupé, titres condensés). Ce passage ajoute de la lumière, de la profondeur et du mouvement.

- Lumière : une lueur orange sous le bouton principal de chaque écran (`shadows.glow`), une lumière chaude en haut des pages (`gradients.aura`), et une braise orange dans le coin des blocs noirs (`Ember` : carte de quota, carte de mode, en-tête du profil).
- Profondeur : les cartes blanches sont très légèrement soulevées (`shadows.card`). Les blocs de couleur restent à plat.
- Mouvement : les blocs d'un écran arrivent l'un après l'autre (`Appear`), l'icône d'un onglet rebondit quand on l'ouvre, des silhouettes animées remplacent le rond de chargement dans la recherche. Rien ne bouge si le téléphone demande moins d'animations.
- Recherche : phrase d'accroche, barre plus grande avec un bouton pour lancer, tendances en un geste, catégories en grandes tuiles de couleur.
- Profil : en-tête noir éclairé, trois tuiles chiffrées (favoris, abonnements, alertes).
- Page d'une publication : photo plein cadre sous la barre d'état avec les boutons posés dessus, prix en étiquette orange, hashtags en pastilles, bouton « C'est dispo ? » fixé en bas de l'écran.
- Espace vendeur : tuiles de chiffres en couleur.
- Tous ces réglages sont des jetons de `theme.ts` (`shadows`, `gradients`, `motion.appear`).

### Étape 12 : avis et parrainage (2026-11-28)

Avis

- Pour noter une boutique, il faut lui avoir écrit et qu'elle ait répondu. Un message envoyé sans réponse ne suffit pas : sinon n'importe qui note n'importe quelle boutique en un message.
- Un avis par personne et par boutique : une note de 1 à 5, un commentaire facultatif de 500 caractères au plus. Les mots interdits s'appliquent au commentaire.
- L'auteur modifie son avis pendant 7 jours, et le supprime quand il veut. Un avis masqué par la modération ne se modifie plus.
- La moyenne et le nombre d'avis de la boutique sont recalculés par un trigger à chaque changement ; un avis masqué ne compte plus. La moyenne s'affiche sur la page boutique, dans la recherche et dans le filtre « note ».
- La boutique reçoit une notification à chaque nouvel avis. Elle ne peut ni le supprimer ni y répondre ; elle peut le signaler.
- Un avis se signale comme le reste (menu trois points). Les modérateurs ont un onglet « Avis » dans la file : ignorer ou masquer, avec motif. L'auteur est prévenu et peut contester ; un admin tranche.
- On ne note pas sa propre boutique.

Parrainage

- Chaque compte a un code de 8 caractères. Seul le code d'un vendeur (un compte qui a une boutique) est accepté.
- Le code se saisit à l'inscription (champ facultatif) ou plus tard dans l'écran Parrainage, tant qu'on n'a encore rien publié. Un seul parrain par compte, pas son propre code.
- Le bonus tombe quand la première publication du filleul est en ligne, donc après validation par un modérateur : 3 publications pour chacun (réglage `quota.referral_bonus`, modifiable dans Espace admin). Un article de vitrine ne compte pas. Cela évite les comptes créés uniquement pour le bonus.
- Les deux reçoivent une notification. L'écran Parrainage montre le code, les boutons Partager et Copier, le nombre de vendeurs invités, ceux qui ont publié et les publications gagnées.
- Un code faux à l'inscription ne bloque pas la création du compte : un message le signale et le code se ressaisit depuis l'écran Parrainage.

File de modération : elle s'ouvre maintenant sur le premier onglet qui a du travail, au lieu de toujours s'ouvrir sur « À valider ».

### Nouvelle identité « épurée » (2026-11-29, décision du propriétaire)

Le propriétaire a retravaillé le design sur un canevas (six planches d'écrans, une planche de fondations, une planche d'icônes) et a choisi une identité plus sobre. Elle remplace « glass sport ».

- Base : fond blanc, encre `#111111`, gris neutres. La photo du vendeur apporte la couleur.
- Orange `#FF5A1F` réservé à l'action principale d'un écran (« C'est dispo ? », « Publier ») et au bouton central de la barre du bas. Citron `#D7FF3E` en petite touche : le prix surligné, l'avatar d'une boutique.
- Une seule police pour tout : Plus Jakarta Sans. Plus de capitales forcées ni d'italique.
- Formes : angles arrondis. Le coin coupé, la lueur sous les boutons, la lumière en haut des pages et les teintes pastel disparaissent.
- Icônes redessinées en traits ronds. Celles de la barre du bas portent un point, celui du logo « bizz. » : gris au repos, orange quand l'onglet est ouvert. L'accueil est le « b. » du logo (remplacé depuis par le symbole final, voir « Logo final »).
- Logo provisoire : « bizz. » écrit dans la police de l'app, le point en orange. L'icône de l'app et l'écran de démarrage (fichiers image) gardent l'ancien dessin jusqu'à l'étape 14. (Fait le 2026-12-06, voir « Préparation des stores ».)
- Mise en œuvre en plusieurs passes. Passe 1 (faite) : les jetons de `theme.ts`, les composants de base et la barre du bas, ce qui rhabille tous les écrans d'un coup. Les noms `CutShape`, `GlassCard`, `PillButton`, `Ember` sont gardés pour ne pas toucher chaque écran ; ils dessinent maintenant des blocs arrondis. Passes suivantes : accueil en grille avec option fil, boutique en profil, fiche de publication, recherche.
- Passe 2 (faite) : l'accueil n'est plus un écran plein par publication. Il montre les drops du jour, trois onglets (Pour toi, Abonnements, Près de moi), le lieu, puis les publications. Deux vues au choix : une grille à deux colonnes (par défaut) ou un fil où les publications se suivent (photo en grand, actions dessous, prix surligné et « C'est dispo ? »). Le choix est gardé d'une ouverture à l'autre. Les onglets de catégories dessinés sur le canevas ne sont pas repris ici : le fil du serveur ne sait pas filtrer par catégorie, et la recherche le fait déjà.
- Passe 3 (faite) : la boutique est présentée comme un profil. Le pseudo en haut, l'avatar cerclé de la couleur choisie par le vendeur avec les chiffres à côté (articles, abonnés, note), le nom, la ville, la bio, « Suivre » et « Message », les liens, puis les trois onglets et une grille serrée de trois colonnes d'un bord à l'autre. La couverture, quand le vendeur en a mis une, reste affichée en bandeau arrondi avec l'accroche dessus ; sans couverture, l'accroche passe au-dessus de la bio. Recherche : les tuiles de catégories à icônes deviennent de simples pastilles de texte.
- Passe 4 (faite) : fiche de publication. Prix surligné au citron, état « Dispo » à côté, tableau de détails (type, catégorie, lieu, date), carte de la boutique sur fond gris clair, et deux boutons fixés en bas : « Écrire » (message libre) et « C'est dispo ? ».

### Note en étoiles sur chaque boutique (2026-11-30, demande du propriétaire)

- Partout où une boutique apparaît, sa note s'affiche à côté de son nom : une étoile orange, la moyenne, et le nombre d'avis quand il y a la place. Accueil (grille et fil), résultats de recherche, annuaire, Top, fiche de publication, page boutique.
- Une boutique sans avis affiche une étoile vide et « Nouveau » : l'emplacement ne bouge pas, et on ne laisse pas croire à une mauvaise note.
- Le fil et la recherche ne renvoient pas la note : l'app la lit en une requête par liste (`useShopRatings`), plutôt que de modifier les grosses fonctions du serveur.
- Les boutiques de démo reçoivent des avis de démo (`supabase/seed/demo-reviews.sql`), pour que les étoiles se voient avant d'avoir de vrais avis. Ils partent avec les comptes de démo.

### Étape 13 : vidéo (2026-11-30)

- Une publication, c'est 1 à 10 photos **ou** une vidéo de 60 secondes au plus. Pas de mélange.
- La vidéo part directement du téléphone vers Mux ; les clés Mux restent sur le serveur. Qualité « basic » (encodage gratuit), lecture publique.
- La limite de 60 s est vérifiée trois fois : à la sélection, par le sélecteur du téléphone, et à l'arrivée chez Mux (une vidéo trop longue est refusée et supprimée pour ne pas coûter de stockage).
- Pendant le traitement, l'auteur voit « Vidéo en cours de traitement » ; la page se met à jour seule. Personne d'autre ne voit la publication : elle reste hors du fil et de la recherche, et un modérateur ne peut pas la valider avant que la vidéo soit prête.
- Lecture : dans la vue fil de l'accueil, la vidéo de la publication à l'écran se lance seule, son coupé, avec un bouton pour le son. Dans les grilles, on voit l'image de la vidéo avec une petite marque « lecture » et sa durée. Sur la fiche, lecteur avec les commandes du téléphone.
- Réglage `features.video`, coupé par défaut : il s'active dans Espace admin une fois le compte Mux branché (voir le README).
- Limite connue : dans la file « À valider » du modérateur, une publication vidéo n'a pas de vignette ; il ouvre la publication pour la regarder.

### Lieu plus fin et livraison (2026-12-04, demande du propriétaire)

- Une boutique se place sur une commune, jamais sur une adresse. Beaucoup de vendeurs travaillent de chez eux : l'app ne demande ni rue ni position exacte, et n'en montre pas.
- Paris, Lyon et Marseille sont trop grandes pour qu'une seule commune veuille dire quelque chose : leurs 45 arrondissements deviennent des lieux à part entière. En tapant « Lyon », on voit « Lyon · Toute la ville », puis « Lyon 1er » à « Lyon 9e ». « lyon 3 » ou « 69003 » trouvent directement l'arrondissement. Le vendeur comme le client peuvent choisir l'un ou l'autre.
- Les distances partent du centre du lieu choisi (l'arrondissement quand il y en a un). Ailleurs en France, la commune reste l'unité : l'État ne publie pas de découpage en quartiers pour les autres villes.
- Les arrondissements sont des lignes de `cities`, rattachées à leur commune (`parent_id`). Rien d'autre ne change dans le schéma. Un modérateur d'une commune couvre aussi ses arrondissements ; un modérateur d'un arrondissement ne couvre que le sien.
- Livraison, déclarée par la boutique et non par publication : retrait sur place, livraison ou déplacement jusqu'à 5, 10, 20, 30 ou 50 km, envoi par colis partout en France. Au moins un choix. Une précision libre de 80 caractères (« gratuit dès 30 € »). Bizz ne s'occupe ni du transport ni du paiement : c'est une information, la vente reste entre le vendeur et le client.
- Ce que le client voit : une étiquette « Livraison » sur les publications des boutiques qui livrent jusqu'à chez lui, « Envoi » quand elles peuvent seulement expédier ; le détail sur la page boutique et la ligne « Remise » de la fiche.
- « Près de moi » montre aussi ce qui peut être livré chez moi depuis plus loin. La recherche a un filtre « Livré chez moi » : uniquement ce qui peut m'arriver, quel que soit le rayon.
- Le calcul « livre chez moi » est fait par le serveur, avec le lieu du client (sa ville, la ville choisie ou sa position).
- Les boutiques déjà ouvertes gardent « Retrait sur place » tant que le vendeur ne change rien.

### Options pour faciliter la vie des gens (2026-12-04, demande du propriétaire)

- « Utiliser ma position » en tête du choix de ville : un appui, et l'app trouve la ville, ou l'arrondissement à Paris, Lyon et Marseille. Rien au-delà de 50 km (à l'étranger, l'app demande de taper la ville). La position sert à trouver le lieu, elle n'est pas enregistrée.
- Le vendeur peut dire ce que coûte la livraison (non précisé, gratuite, payante avec un prix et un seuil « gratuite dès »), son délai habituel (le jour même, sous 24 h, sous 48 h, dans la semaine, sur rendez-vous) et les moyens de paiement qu'il accepte (espèces, carte, virement, Wero, PayPal, Lydia). Tout est facultatif et se choisit en pastilles, sans rien taper sauf les montants.
- Le paiement reste hors de l'app : c'est une information entre le vendeur et le client.
- L'étiquette devient « Livraison gratuite » (surlignée au citron) quand la boutique livre gratuitement jusqu'au client.
- L'annuaire « Vendeurs près de toi » montre aussi les boutiques qui livrent jusqu'au client, avec la même étiquette.
- Résultats de recherche : « Livré chez moi » est une pastille directement dans la barre, un appui pour l'activer ou l'enlever.
- Questions toutes faites sur la fiche (« Tu livres chez moi ? », « C'est prêt quand ? », « Je paie comment ? ») : un appui envoie le message au vendeur et ouvre la conversation. Seules les questions auxquelles la boutique n'a pas déjà répondu sont proposées. Dans la conversation, elles sont marquées « Question sur », pas « Demande de dispo ».

### Activités de la boutique (2026-12-04, demande du propriétaire)

- À l'ouverture, le vendeur choisit ce que propose sa boutique : Objets, Services, Créations, Locations. Plusieurs choix possibles, au moins un. Le serveur refuse une ouverture sans activité (`INVALID_OFFER_TYPES`).
- Les boutiques déjà ouvertes reçoivent les activités de leurs publications, ou « Objets » si elles n'en ont aucune. Le vendeur change ses activités dans « Modifier la boutique ».
- Publier : le formulaire ne propose que les activités de la boutique, la première est choisie d'avance ; avec une seule activité, le choix du type disparaît. Pour publier autre chose, le vendeur ajoute l'activité à sa boutique.
- La page boutique affiche ses activités (« Services · Créations »). L'annuaire « Vendeurs près de toi » et ses résultats se filtrent par activité (Tout, Objets, Services, Créations, Locations).

### Lien vers la boutique en ligne, surveillé (2026-12-04, demande du propriétaire)

- Un vendeur peut afficher un lien vers sa boutique en ligne (son site, Etsy, Shopify, Vinted…). Un seul lien, facultatif, à l'ouverture ou dans « Modifier la boutique ».
- Le lien n'est jamais affiché tel que tapé. Le serveur le nettoie (https imposé, vrai nom de domaine, pas d'adresse IP, pas d'identifiant dans l'adresse, pas de raccourcisseur type bit.ly, pas de site bloqué) ou le refuse. Ensuite la fonction `link-check` l'ouvre en suivant les redirections, note où il mène vraiment, le titre de la page et l'âge du domaine (données publiques RDAP). Il n'apparaît qu'après ce contrôle, en général en moins d'une minute.
- Surveillance : chaque lien est rouvert tous les jours. S'il ne répond plus trois jours de suite, il est masqué et on réessaie toutes les 6 heures ; il revient seul quand le site répond. S'il se met à mener vers un autre site, ou si le domaine a moins de 30 jours, il est masqué et part chez les modérateurs. Le vendeur est prévenu à chaque changement et voit la raison sous son lien.
- Côté client : une ligne « Boutique en ligne · Vérifié » sur la page boutique. Avant de quitter l'app, un écran « Tu quittes Bizz » nomme le site, rappelle que l'achat se fait chez le vendeur et donne deux conseils (payer par un moyen qui protège, jamais par carte cadeau). Le bouton « Signaler ce lien » est sur cet écran.
- Signalements : un seul envoie le lien dans la file des modérateurs sans le masquer ; à partir de trois personnes il est masqué en attendant la décision.
- Modérateurs : onglet « Liens » dans la file, avec la raison, le site d'arrivée, le titre de la page, l'âge du domaine, les signalements. « Valider » affiche le lien et accepte son site d'arrivée ; « Bloquer » le masque avec un motif envoyé au vendeur, et refuse ce site pour toutes les boutiques (sauf les plateformes comme Etsy ou Shopify, où seul ce lien est bloqué). Un vendeur dont le lien est refusé attend 24 h avant d'en mettre un autre.
- Les visites venues de Bizz sont comptées (une par personne et par jour) et montrées au vendeur.
- Option payante, non activée : Google Web Risk, qui dit si une adresse est connue pour du hameçonnage ou des virus. Gratuit jusqu'à 100 000 vérifications par mois, puis payant ; il faut un compte Google Cloud avec carte bancaire. Il s'active en ajoutant la clé `WEB_RISK_API_KEY` dans les secrets Supabase, sans changer le code. Sans elle, les autres contrôles s'appliquent.
- App Store et Play Store : un lien vers un site où l'on achète des objets ou des services réels est permis. Les règles d'achat intégré ne visent que ce que Bizz vend lui-même (packs, boosts).

### Studio boutique : la moitié en gratuit, tout avec Bizz+ (2026-12-04, demande du propriétaire)

- « Ceux qui paient le plus » = Bizz+, le seul abonnement prévu par la spec (4,99 €/mois). Les packs et boosts ne changent rien au look.
- Un écran « Personnaliser la page » (depuis la page boutique ou « Modifier la boutique ») avec un aperçu en direct. Gratuit : photo de couverture et accroche, 6 couleurs, fond uni ou teinté, cadre rond, 1 article « À la une », 1 étiquette. Bizz+ : 12 couleurs de plus, deuxième couleur en dégradé, fonds à motifs (pois, rayures, vagues, confettis), cadres (arrondi, feuille, fleur, sticker), 4 polices pour le nom, 3 articles à la une, 3 étiquettes, bandeau défilant, zoom lent sur la couverture. Badge « Bizz+ » sur la page. La grande grille de 2 photos était Bizz+ ; gratuite depuis le 2026-12-05 (migration 0042).
- Un vendeur gratuit peut essayer les options Bizz+ dans l'aperçu (marquées d'une étoile). À l'enregistrement, l'app lui propose « Découvrir Bizz+ » ou « Enregistrer la version gratuite ». Le serveur refuse de toute façon une option Bizz+ sans Bizz+.
- Quand Bizz+ s'arrête, la page repasse en version gratuite mais les choix restent enregistrés : ils reviennent si Bizz+ revient.
- Les achats intégrés ne sont pas encore là (étape 9). En attendant, un admin peut offrir Bizz+ (30 jours ou 1 an) depuis la fiche de la personne dans l'onglet admin « Comptes » (7 jours, 30 jours ou 1 an). Rien n'est facturé.
- Polices : Bricolage Grotesque, DM Serif Display, Pacifico, Space Mono (Google Fonts, licence OFL, gratuites, embarquées dans l'app et chargées seulement quand une page les utilise).

### Gestion admin des comptes et annonces (2026-12-04, demande du propriétaire)

- L'espace admin a cinq onglets : Vue d'ensemble, Comptes, Annonces, Équipe, Réglages. « Offrir Bizz+ » quitte Équipe et rejoint la fiche de chaque compte.
- Comptes : recherche par pseudo, nom ou boutique ; filtres avec leur nombre (Tous, Vendeurs, Clients, Bizz+, Suspendus, Nouveaux sur 7 jours, Équipe). La fiche d'une personne montre son identité, sa boutique, ses chiffres (publications, crédits, messages sur 30 jours, signalements, sanctions), son Bizz+ et son historique.
- Actions depuis la fiche : offrir ou retirer Bizz+ ; offrir 1, 5 ou 10 publications ; envoyer un message (notification et push, signés « l'équipe Bizz », avec un bouton facultatif vers Personnaliser la page, Publier, Publier plus, Parrainage ou Recherche) ; avertir ; suspendre 1, 7 ou 30 jours et lever la suspension ; note interne visible des admins seulement. La personne est prévenue de tout sauf de la note.
- Avertir et suspendre passent par le journal de modération, donc la personne peut contester comme pour une décision de modérateur. Un admin ne peut pas sanctionner un autre admin. Les actions qui retirent quelque chose demandent une confirmation.
- Chaque action admin est écrite dans un journal (qui, quoi, quand), visible dans l'historique de la fiche. Une sanction n'y apparaît qu'une fois.
- Annonces : à tout le monde, aux vendeurs, aux clients, aux membres Bizz+, à un département ou à une ville. L'écran affiche le nombre de destinataires et un aperçu avant l'envoi, puis demande confirmation. Chaque destinataire reçoit une notification et un push. En option, une bannière en haut du fil et de l'espace vendeur pendant 3, 7 ou 14 jours, que chacun peut fermer ; un admin peut l'arrêter avant.
- Limite : 10 annonces par jour, pour éviter les envois en rafale par erreur. Les push passent par Expo, gratuit à ce volume.

### Vidéos supprimées chez Mux (2026-12-04, demande du propriétaire)

- Une vidéo que plus personne ne peut voir est supprimée chez Mux pour ne plus payer son stockage : publication supprimée par le vendeur, vidéo envoyée mais jamais publiée au bout de 24 h, compte effacé.
- Une publication refusée ou masquée par un modérateur garde sa vidéo : la décision peut être annulée après contestation. Une publication expirée garde la sienne 30 jours, puis la vidéo est supprimée (rien ne remet une publication expirée en ligne) ; son auteur voit alors « Vidéo supprimée » à la place.
- La suppression passe toutes les 15 minutes ; un échec est retenté plus tard, 10 fois au plus.

### Format story 9:16 partout (2026-12-05, demande du propriétaire)

- Toutes les photos et vidéos des publications sont cadrées en 9:16 vertical, le format des stories : fil (grille et vue fil), page publication, résultats de recherche, grille de la boutique, favoris, « À la une » du studio, file de modération, miniatures des listes et des conversations, vignettes du formulaire de publication. Un seul réglage : `media.aspect` dans `theme.ts`.
- Restent à part : avatars (ronds), photo de couverture de la boutique (bandeau 16:9 horizontal), photos envoyées dans les messages.
- Les fichiers envoyés ne sont pas recadrés : l'affichage remplit le cadre et coupe ce qui dépasse. Une photo prise à l'horizontale perd donc ses côtés ; le formulaire de publication conseille de prendre les photos et de filmer à la verticale.


### Design affiné, « glow up » (2026-12-05, demande du propriétaire)

- Même identité (encre sur blanc, un seul orange pour l'action principale, surlignage citron pour le prix, Plus Jakarta Sans, icônes au trait), poussée d'un cran ; tout passe par `theme.ts` et les composants de `src/ui`.
- Titres en extra-gras (800) avec un interlettrage serré ; prix en extra-gras à chiffres alignés.
- Boutons en pilule complète ; le noir et le rouge ont une ombre douce, l'orange une lueur de sa propre couleur. Puces de filtre en pilule.
- Coins plus grands et plus doux (photos 18, cartes 22 à 28) ; cartes blanches avec un filet très léger et une ombre douce au lieu d'un contour seul ; ombres en deux couches.
- Barre d'onglets sans trait du haut, ombre douce vers le haut ; l'onglet ouvert a une pastille douce derrière son icône ; le bouton central est un disque orange lumineux.
- Accueil : onglets en gros mots avec un trait orange court sous l'onglet ouvert ; vue fil avec la photo en carte arrondie ; bouton « Suivre » plein. Prix sur les photos en pilule citron.
- Page publication : dégradé sombre en haut de la photo sous les boutons ronds ; compteur de photos centré en bas (le prix occupe le coin droit) ; titre en extra-gras.
- Boutique : nom en titre extra-gras (sauf police choisie dans le studio) ; onglets en contrôle segmenté (pilule blanche sur fond doux, couleur de la boutique avec Bizz+). Remplacé le 2026-12-05 par des onglets soulignés (voir « Page boutique, maquette B2 »).

### Noter depuis la conversation (2026-12-05, demande du propriétaire)

- Dès le 2e message de l'échange (le client a écrit et la boutique a répondu), une carte apparaît dans la conversation, côté client, sous le dernier message : « Ton échange avec …, ça s'est passé comment ? » et cinq étoiles. Une étoile ouvre la feuille d'avis avec cette note, commentaire facultatif.
- C'est la même règle que le serveur vérifie déjà pour accepter un avis (`save_review`) : rien ne change côté base. Un avis par boutique, modifiable 7 jours.
- La carte disparaît une fois l'avis publié (« Merci, ta note est publiée »), ou pour de bon avec « Plus tard » ou la croix (mémorisé sur le téléphone). Le vendeur ne la voit jamais. L'onglet Avis de la boutique reste l'autre chemin.
- Rappel (demandé le 2026-12-05) : 1 h après la première réponse de la boutique, le client reçoit une notification « Note [boutique] ». Une seule fois par conversation, jamais si le client a déjà noté la boutique, si l'un a bloqué l'autre, si la boutique n'est plus active ou si la réponse date de plus de 7 jours. Un toucher ouvre la conversation avec la carte, même après « Plus tard ». Le délai se règle dans Admin → Réglages (0 à 7 jours, 60 min par défaut). Les conversations qui existaient déjà ne reçoivent pas de rappel (migration 0038).

### Ménage automatique chez Mux (2026-12-05, demande du propriétaire)

- Chaque nuit (pg_cron `bizz-mux-orphans`, 2 h 43 UTC), la fonction `mux-cleanup` lit la liste des vidéos chez Mux et supprime celles que l'app ne connaît pas : ni publication, ni envoi enregistré, ni déjà à la corbeille.
- Une vidéo de moins de 48 h n'est jamais touchée, pour ne pas couper un envoi en cours. Une vidéo connue de l'app n'est jamais touchée par ce ménage, quel que soit son état ; elle suit les règles d'avant (publication supprimée, expirée depuis 30 jours, envoi abandonné, compte effacé).
- Premier passage le 2026-12-05 : 3 vidéos chez Mux, 1 connue, 2 vidéos de test trop récentes, supprimées automatiquement une fois leurs 48 h passées.

### Une publication reste 7 jours au plus (2026-12-05, demande du propriétaire)

- Une publication validée reste en ligne 7 jours, puis expire (elle était en ligne 60 jours). Le réglage admin « Durée de vie d'une publication » accepte de 1 à 7 jours : la base refuse plus long, quel que soit l'écran.
- Les publications déjà en ligne gardent au plus 7 jours à partir du 2026-12-05 : aucune n'a disparu d'un coup. Les articles de vitrine n'expirent toujours pas.
- Une publication expirée garde sa vidéo 30 jours, comme avant.
- Les publications de démo sont renouvelées pour 7 jours chaque nuit (pg_cron `bizz-renew-demo-posts`, 3 h 17 UTC, migration 0040), pour que le fil reste rempli pendant les tests. Seuls les comptes de démo (`demo…@bizz.test`) sont concernés ; une fois supprimés avant le lancement, la tâche ne fait plus rien.

### Design, deuxième passe (2026-12-05)

- Conversation : bulles rondes (encre pour moi, gris doux pour l'autre, la bulle de l'autre était blanche sur blanc), coin côté expéditeur resserré ; champ de saisie en pilule douce, bouton d'envoi en disque orange.
- Tuiles de chiffres (profil, tableau de bord) d'un seul gris doux ; carte parrainage du même gris.
- États vides : bouton centré, icône dans un disque.
- Plus aucune majuscule forcée (titres de section « Compte », « Boutiques », filtres, rayon).
- En-têtes admin et modération : « Retour à l'app » sur la ligne du haut, le titre garde toute la largeur ; l'onglet « Vue d'ensemble » devient « Aperçu ».
- Boutique du vendeur : « Voir ma boutique » et « Modifier » en boutons de même poids.

### Page boutique, maquette B2 (2026-12-05, demande du propriétaire)

- Haut épuré : la couverture d'un bord à l'autre (photo, ou la couleur de la boutique avec deux disques clairs), avec seulement trois ronds blancs : retour, partager, menu « … » (visiteur). La page dessous reste blanche ; le motif Bizz+ ne se dessine plus que sur la couverture.
- Une feuille blanche aux coins arrondis monte sur la couverture, la photo de profil à cheval. À droite, un seul bouton : « Suivre » / « Abonné » pour le visiteur, « Modifier » et un rond « Personnaliser » pour le vendeur.
- Sous le nom (badges Fondateur et Bizz+ à côté) : une ligne note · ville · abonnés (les trois compteurs en colonnes disparaissent), le type d'offre, la bio, puis le site (pilule, une fois vérifié) et les réseaux en petits ronds avec leur icône (dessins au trait, pas les logos des marques).
- Remise, frais et délai, paiement : jusqu'à trois cartes grises côte à côte, la note du vendeur en dessous.
- Onglets soulignés : Vitrine, Publications, « Avis · n ». Le trait est encre, ou couleur de la boutique avec Bizz+. Des filtres par catégorie (« Tout · n » et les catégories) apparaissent quand l'onglet contient au moins deux catégories.
- Grille : deux grandes cartes avec titre et prix sous la photo, pour toutes les boutiques et par défaut (gratuit depuis la migration 0042). « 3 colonnes » reste au choix dans « Personnaliser », photos aux coins arrondis avec un espace. Une boutique qui avait déjà enregistré son look garde sa grille.
- Le visiteur garde en bas de l'écran « Une question sur un article ? » et le bouton « Écrire ».

### « Répond en … » sur la page boutique (2026-12-05, demande du propriétaire)

- Sous la note, la ville et les abonnés : « Répond en moins d’1 h », « Répond en quelques heures » (3 h au plus) ou « Répond en 1 jour », avec une petite horloge verte. Plus lent, ou pas encore connu : rien n'est affiché.
- Le calcul : sur les 30 derniers jours, chaque demande d'un client (son premier message, ou le premier après une réponse de la boutique) compte jusqu'à la réponse suivante de la boutique. On garde la valeur du milieu (médiane), pour qu'une réponse très lente ne fausse pas tout. Une demande restée sans réponse plus de 24 h compte comme 48 h. Il faut au moins 3 demandes pour afficher quelque chose.
- Recalculé chaque heure par la base (pg_cron `bizz-reply-times`, migration 0043) ; le vendeur ne peut pas le modifier.
- Aussi affiché pour le client dans l'en-tête d'une conversation (sous le nom de la boutique) et sur la page d'une publication (dans la carte de la boutique). Le vendeur ne le voit pas dans ses propres conversations.

### Audit de mise en page, points 1 à 6 (2026-12-06, demande du propriétaire)

- Les deux gros boutons d'entrée (« C'est parti » à l'accueil, « Publier » dans le formulaire) passent en orange, comme « C'est dispo ? » ; le noir reste pour les actions secondaires.
- Page d'une publication : la photo prend au plus les deux tiers de l'écran, pour que le titre et le prix soient visibles dès l'ouverture. Le prix n'est plus posé sur la photo (une seule fois, sous le titre). Remise, frais et délai : les mêmes cartes grises que sur la page boutique, au lieu de lignes dans le tableau.
- Les unités ne se retrouvent plus seules en début de ligne (« 20 km », « 48 h » restent collés).
- Accueil : la carte orange rétrécit sur les petits téléphones (iPhone SE) pour que tout le texte tienne au-dessus du bouton.
- Espace vendeur sans vues : une phrase « Tes vues apparaîtront ici… » au lieu d'un graphique vide ; un seul bouton « Publier » ; sur un petit écran, « Mode recherche » devient un rond avec une loupe.

### Audit de mise en page, points 7 à 14 (2026-12-06, demande du propriétaire)

- Top : les places 2 et 3 sont dans une carte bordée, comme la liste ; la couleur de la boutique devient un anneau autour de sa photo (plus de petit carré).
- Profil : « Favoris » n'est plus dans le menu (la tuile suffit) ; la tuile « Abonnements » s'appelle « Suivis » et ouvre directement les boutiques suivies.
- Publication : trois ronds sur la photo (cœur, enregistrer, « … ») ; « Partager en story » passe en tête du menu « … ».
- Formulaire de publication : les exemples commencent par « Ex. : » ; « Sur devis » a sa propre ligne sous le prix. La couleur des exemples reste le gris actuel, plus clair il serait difficile à lire en plein soleil.
- Personnaliser : la couleur principale est rangée en deux lignes titrées, « Gratuites » puis « Bizz+ », sans étoile sur chaque pastille. Les autres sections gardent leurs étoiles.
- États vides (Mes publications, Favoris, Mes alertes) : un seul modèle, icône dans un disque, titre, phrase et bouton, centré dans l'écran, sans carte.
- Thème : les tailles de texte hors `typography` passent par une échelle unique (`fontScale`, 12 tailles) et les couleurs écrites à la main deviennent des jetons de `theme.ts` (badges d'état, textes sur fond encre, voiles, bordures). Seule l'image « story » garde ses tailles proportionnelles à la largeur de l'image.

### Audit, points 15 et 16 : contenu avant les stores (2026-12-06, demande du propriétaire)

- La boutique « test » est masquée (statut `hidden`), pas supprimée : elle disparaît du fil, du Top et de la recherche, ses publications aussi ; son propriétaire la voit encore. Pour la remettre : `update public.shops set status = 'active' where slug = 'test';`.
- Les visuels de démo de 31 types d'articles sur 42 (gâteaux, cookies, ongles, sneakers, sacs, lunettes, bougies, bijoux, lampes, fauteuils, téléphones, casques, jouets, vélos, enceintes, sport…) sont remplacés par de vraies photos libres de droits (CC0, répertoire de photos de WordPress, sans mention obligatoire). La liste et les liens sources sont dans `scripts/demo/real-photos.json`. Les 11 autres types gardent leur dessin, faute de bonne photo libre : cils, soins visage, tresses, lissage, veste en jean, calligraphie, cadres, poussette, photographe, tente, cartons.
- Les fichiers gardent le même nom dans le stockage : aucune publication n'a changé. Pour revenir aux dessins, relancer `scripts/demo/make-demo-images.mjs` et renvoyer les images.
- Audit de fonctionnement (2026-12-06) : 6 photos qui ne collaient pas à leur annonce sont remplacées (sac en cuir, fauteuil, haltères, mignardises). Le fauteuil scandinave devient « tissu jaune moutarde, pieds en bois clair » et « Haltères réglables 20 kg » devient « Haltères 10 kg, la paire », pour coller aux photos (base, `archetypes.json` et `seed/demo.sql`).
- Même jour, à la demande du propriétaire : 5 autres photos remplacées pour « Console + 2 manettes » (la console avec ses deux manettes, au lieu d'un vieux joystick), « Montage de meubles » (une visseuse en mallette et un tournevis, au lieu de maillets et d'outils de gravure) et « Location sono » (une enceinte et un rack de sono avec micros, au lieu d'une petite enceinte Bluetooth). Aucun texte d'annonce ne change.

### Audit de fonctionnement, bugs 1 à 3 (2026-12-06, demande du propriétaire)

- Connexion Apple et Google : un bouton ne s'affiche que si la connexion correspondante est activée dans Supabase (lu dans `/auth/v1/settings`, public). Tant qu'aucune n'est activée, l'écran du numéro n'a ni bouton ni séparateur « ou ». Les activer dans Supabase suffit à faire apparaître les boutons, sans nouvelle version de l'app.
- Cartes Remise / Frais et délai / Paiement (page boutique et page d'une publication) : un texte n'est plus jamais coupé par « … ». Côte à côte quand tous les textes tiennent sur deux lignes, sinon une carte par ligne en pleine largeur.
- Espace modérateur : le badge de l'onglet File compte aussi les liens de site à vérifier, comme le titre « N à traiter ».

### Captcha avant l'envoi du code SMS (2026-12-06, point 5 de l'audit de fonctionnement)

- But : empêcher un robot de demander des milliers de codes vers des numéros surtaxés (« SMS pumping »), chaque SMS étant facturé par Twilio.
- **hCaptcha plutôt que Turnstile** (prévu le 28/11) : Turnstile vérifie le nom de domaine de la page et Bizz n'en a pas encore ; hCaptcha s'utilise dans une app mobile sans domaine. Les deux sont gratuits et pris en charge par Supabase. On pourra passer à Turnstile une fois le domaine choisi (point 10).
- Captcha invisible : la plupart des gens n'ont rien à faire, les autres voient un petit défi. Sur téléphone il tourne dans une WebView (`react-native-webview`, inclus dans Expo), sur le web hCaptcha s'affiche par-dessus la page. Il n'est demandé que pour recevoir un code de connexion (« Recevoir le code » et « Renvoyer le code ») : vérifier le code, Apple, Google et l'ajout d'un numéro à un compte déjà connecté n'en ont pas besoin (règles de Supabase Auth).
- Inactif tant que `EXPO_PUBLIC_HCAPTCHA_SITE_KEY` est vide : aucun changement pour l'instant. Pour l'activer, juste avant l'ouverture au public :
  1. créer un compte gratuit sur hcaptcha.com, ajouter un site, noter la clé de site (publique) et le secret ;
  2. Supabase, Authentication, Attack Protection : activer « Enable Captcha protection », choisir hCaptcha, coller le secret ;
  3. mettre la clé de site dans `EXPO_PUBLIC_HCAPTCHA_SITE_KEY` (fichier `.env` et variables EAS) et publier une nouvelle version de l'app. Faire les étapes 2 et 3 ensemble : une ancienne version de l'app sans captcha ne peut plus recevoir de code une fois le captcha activé dans Supabase.
- À faire aussi chez Twilio : n'autoriser l'envoi de SMS que vers la France (Messaging, Settings, Geo permissions). C'est la protection la plus efficace contre les numéros surtaxés étrangers.
- Tests automatiques : une fois le captcha activé dans Supabase, les scripts qui demandent un code (compte jetable 06 00 00 00 03) ne passent plus tels quels ; ils devront utiliser les clés de test d'hCaptcha sur un projet de test, ou injecter une session.

### Effacement des comptes et export des données (2026-12-06, étape 14)

- « Supprimer mon compte » masque tout de suite le profil et la boutique, comme avant. Pendant **30 jours**, se reconnecter permet de tout réactiver. Ensuite, une tâche quotidienne efface le compte pour de bon : compte de connexion, profil, boutique, publications, messages, conversations (pour les deux personnes), avis écrits, favoris, abonnements, alertes, crédits, notifications. Les vidéos partent chez Mux par la corbeille existante. Les journaux de modération et d'admin gardent la décision sans le lien vers la personne.
- Les photos (avatar, boutique, publications, photos des conversations) ne peuvent pas être supprimées depuis la base : elles passent par une corbeille (`storage_trash`), vidée toutes les 15 minutes par la fonction `storage-cleanup`.
- Le délai de 30 jours est écrit dans la fonction `private.erase_after_days()` et dans les textes de l'app (suppression, écran « Compte en cours de suppression », politique de confidentialité) : les changer ensemble.
- **Exporter mes données** (section Compte du profil) : un fichier JSON avec tout ce que l'app garde sur la personne (compte, profil, boutique, publications, conversations, messages envoyés, avis écrits, favoris, abonnements, blocages, alertes, signalements faits, décisions de modération, parrainage, Bizz+, crédits, notifications). Seuls ses propres messages y figurent, pas ceux de l'autre personne. Sur téléphone, le menu de partage s'ouvre (Fichiers, mail...) ; sur le web, le fichier se télécharge. La politique de confidentialité le promettait déjà.
- Migrations 0044 (effacement) et 0045 (export), appliquées sur le projet le 2026-12-06 avec l'accord du propriétaire. La fonction `storage-cleanup` est déployée et branchée (secret dans Edge Functions et dans Vault) ; chaîne vérifiée avec un faux fichier, retiré ensuite.

### Préparation des stores (2026-12-06, étape 14)

- Permissions iOS et Android limitées à ce que l'app utilise : position pendant l'utilisation et photos, avec des textes en français. Les textes par défaut en anglais (position « toujours », position précise temporaire, appareil photo, micro, Face ID, capteur de mouvement) sont retirés, et les permissions micro et appareil photo sont bloquées sur Android. Si l'app prend un jour des photos avec l'appareil, remettre `cameraPermission` dans `app.json`.
- Fiches App Store et Google Play, questionnaires de confidentialité et d'âge, notes pour les relecteurs : `docs/04-stores.md`.
- Icône de l'app (2026-12-06) : le « b. » du logo, blanc sur fond encre, point orange. Même dessin pour Android (icône adaptative, version monochrome pour les icônes à thème d'Android 13) et pour les notifications Android (blanc sur transparent). Écran de démarrage : « bizz. » sur fond blanc. Les images sont générées par `scripts/brand/render-icons.mjs` à partir du symbole de `src/ui/icons.tsx` : si le logo change, modifier le symbole et relancer le script. Version claire possible avec l'option `light` (retenue depuis, voir « Logo final »).


### Textes légaux : CGU, politique de confidentialité, pages publiques (2026-12-06, étape 14)

- Les textes complets des conditions d'utilisation, de la politique de confidentialité et de la page « Supprimer son compte » sont écrits une seule fois dans `src/features/legal/content.ts`. Les informations qui changent (éditeur, adresse, e-mail de contact, médiateur, âges, délai d'effacement, date de mise à jour) sont dans `src/config/legal.ts`.
- L'app affiche ces textes depuis le profil. `npm run legal:pages` génère les mêmes textes en pages web dans `web-links/public/` : `cgu.html`, `confidentialite.html`, `suppression-compte.html`. Ce sont les adresses à donner à Apple et Google une fois le site en ligne (`cleanUrls` permet aussi `/confidentialite` sans `.html`).
- Tant que le nom de l'éditeur, son adresse, le directeur de la publication ou l'e-mail de contact manquent, les textes affichent « [à compléter : ...] » et un bandeau « Version provisoire ». Remplir `src/config/legal.ts`, relancer `npm run legal:pages` : le bandeau disparaît.
- Les textes décrivent ce que fait le code aujourd'hui : modération avant publication, annonces visibles 7 jours puis en vitrine, contestation tranchée par un administrateur, classement du fil et du Top, position précise jamais gardée, effacement à 30 jours, export, sous-traitants (Supabase à Paris, Twilio, Mux, Expo, hCaptcha, Apple, Google). Si l'un de ces fonctionnements change, mettre le texte à jour.
- **À décider par toi** : âge minimum (proposé : 15 ans pour utiliser, 18 ans pour ouvrir une boutique ; ce n'est pas encore vérifié dans l'app) ; liste des produits interdits (j'ai ajouté alcool, drogues, objets volés, ventes pyramidales et collectes d'argent).
- **À faire relire par un juriste avant l'ouverture au public**, je ne peux pas trancher ces points :
  1. conservation des données d'identification : la loi (LCEN, décret 2021-1362) peut imposer aux hébergeurs de garder certaines données jusqu'à un an après la fermeture d'un compte, ce qui contredit l'effacement à 30 jours ;
  2. DAC7 : déclaration fiscale des vendeurs par les plateformes, à vérifier même sans paiement dans l'app ;
  3. médiateur de la consommation : obligatoire dès que Bizz+ ou les crédits sont vendus ;
  4. statut de l'éditeur (particulier ou société) et mentions qui en découlent.

### Recherche plus complète, façon petites annonces (2026-12-06)

- Pendant la frappe : la recherche partout, la même recherche dans les catégories où elle trouve des annonces (« gateau dans Food et pâtisserie · 7 annonces »), les catégories dont le nom correspond, et les recherches récentes qui commencent pareil.
- Recherches récentes (8 au plus) sur l'écran Recherche, gardées sur le téléphone seulement : un geste pour relancer, une croix pour en retirer une, « Tout effacer ».
- Résultats : le nombre total d'annonces, « Trier » en un geste (pertinence, plus récent, prix, distance), affichage en mosaïque ou en liste. La liste montre, comme sur les sites de petites annonces, la photo à gauche puis le titre, le prix, la catégorie, le lieu, la date (« Aujourd’hui, 14:32 », « Hier », « 28 nov. »), la boutique et sa note. Le choix mosaïque ou liste est gardé.
- Nouveau filtre « Publiées depuis » : moins de 24 h, moins de 3 jours. Chaque filtre actif a sa pastille pour le retirer, et « Effacer les filtres » les retire tous en gardant les mots cherchés.
- Pas fait, à décider : l'état des objets (neuf, très bon état...) et le type de vendeur (particulier ou professionnel). Ces informations n'existent pas encore sur les annonces : il faudrait d'abord les demander à la publication.

## Logo final (symbole)

- Le symbole fourni (`assets/brand/bizz-logo.svg`) remplace le « b. » provisoire : trait noir en haut, trait orange en bas, point orange. Il est dessiné dans `BizzMark` (`src/ui/icons.tsx`), recadré sur le dessin.
- Écran d'accueil : la carte derrière le symbole passe de l'orange au citron (`highlight`), sinon le trait orange disparaissait ; l'étiquette de prix passe en blanc et « 248 » remonte dans le coin pour ne pas cacher le point.
- Icône de l'app : le symbole sur fond blanc, dans ses couleurs (choix du 2026-12-06, remplace le « b. » blanc sur fond encre). Android : même dessin sur fond blanc, plus petit pour tenir dans le cercle ; version monochrome et icône de notification en une seule couleur. Généré par `scripts/brand/render-icons.mjs … light`, qui lit le symbole dans `src/ui/icons.tsx`.
- Onglet « Accueil » de la barre du bas : le symbole, plein. Au repos il est gris, point compris ; ouvert, il prend les couleurs du logo (trait du haut en encre, trait du bas et point en orange).
- En-têtes (accueil, inscription, profil, fil) : le symbole remplace le logo texte « bizz. » (`Wordmark`, un tiers plus haut que l'ancien texte). Le logo texte « bizz. » n'est plus utilisé nulle part (`BizzLogo` retiré).
- Écran de démarrage : le symbole sur fond blanc (`splash-icon.png`, 140 de large). Dès que l'app est prête, `LaunchSplash` (`src/features/shell/LaunchSplash.tsx`) reprend exactement la même image et l'anime en un peu plus d'une seconde : les deux traits s'écartent et reviennent, le point saute, puis le logo grossit pendant que l'écran s'efface sur l'app. Avec « Réduire les animations » activé, simple fondu. L'écran de démarrage natif ne peut pas être animé lui-même, d'où ce relais.
- Image « story » : le symbole en haut à gauche, dans ses couleurs, sur une petite tuile blanche aux coins arrondis, pour rester lisible sur n'importe quelle photo.

## Accueil de la recherche (maquette B, 2026-12-06)

- Choix du 2026-12-06 parmi trois maquettes : la « découverte, avant de taper », avec les catégories en premier.
- Ordre de l'écran : titre, barre de recherche, lieu et rayon ; puis les catégories ; les recherches récentes ; « Tendances près de toi » ; « Vendeurs près de toi ». Dès qu'on tape, les suggestions remplacent tout cela, comme avant.
- Catégories : tuiles en trois colonnes, une teinte douce par catégorie (`categoryTints` dans `theme.ts`, des versions pâles des couleurs de boutique, texte encre), l'icône sur un disque blanc et le nombre d'annonces autour du lieu. Six tuiles, puis « Voir les 14 catégories ». Une tuile ouvre les résultats de la catégorie limités au rayon, pour que le nombre affiché corresponde aux résultats.
- Recherches récentes : des pastilles grises avec une horloge et une croix pour en retirer une, et « Tout effacer ».
- Tendances : les cinq hashtags les plus actifs autour du lieu (`search_trends`), classés, sans nombre d'annonces (la recherche par mot trouve aussi les titres, le nombre n'aurait pas correspondu). Un appui lance la recherche du mot autour du lieu. La liste fixe « Sneakers, Gâteaux… » est retirée. Sans tendance, la section n'apparaît pas.

## Objets et prestations séparés dans la recherche (maquette D, 2026-12-06)

- Choix du 2026-12-06 : un sélecteur « Tout / Objets / Prestations » sous la barre de recherche, dans la Recherche seulement (pas l'accueil ni le Top).
- Objets = objets et créations (ce qu'on achète, gâteaux et fait-main compris) ; Prestations = services et locations (ce qu'on réserve).
- Le côté choisi s'applique à tout l'écran : catégories (seules celles qui ont des annonces de ce côté, avec leur nombre), tendances, vendeurs (pastilles de type limitées au côté) et résultats. Une petite phrase rappelle ce que contient le côté, et l'exemple de la barre de recherche change.
- Le choix est gardé tant que l'app reste ouverte. Dans les résultats, une pastille « Objets » ou « Prestations » avec une croix le retire, et la feuille « Filtres » a une section « Ce que tu cherches ».
- Limite connue : une alerte créée depuis des résultats filtrés sur un côté ne garde pas ce côté (elle garde le mot, la catégorie et le type précis s'il y en a un).

## Catégories et icônes refaites (2026-12-06)

- Demande du 2026-12-06 : partir de ce qui se vend vraiment en France. Sources lues le jour même : Leboncoin, Vinted, Etsy, Planity, Treatwell, Yoojo, AlloVoisins, StarOfService, Superprof, Back Market, ComeUp.
- 23 catégories, dans cet ordre : Pâtisserie et douceurs, Plats et traiteur, Coiffure et barbier, Beauté et ongles, Bien-être et massage, Mode et sneakers, Bijoux et accessoires, Créations fait-main, Maison déco et jardin, High-tech et jeux vidéo, Livres jeux et collection, Enfants et bébé, Animaux, Ménage et aide à domicile, Bricolage et travaux, Déménagement et transport, Cours et coaching, Photo vidéo et digital, Événements et mariage, Auto moto et vélo, Sport et loisirs, Locations, Autre.
- Chaque catégorie sert aux deux côtés de la recherche quand il y a des annonces : par exemple « Plats et traiteur » côté Objets (plats à emporter) et côté Prestations (traiteur à domicile).
- Icônes dessinées pour Bizz (`src/ui/categoryIcons.tsx`), des objets concrets et reconnaissables (cupcake, vernis, sèche-cheveux, basket, bague, pelote, plante…), même trait que le reste de l'app. Plus d'étincelles ni de symboles génériques, qui font « généré ». Le ballon remplace la kettlebell, qui ressemblait à un cadenas en petit.
- Sur une tuile, un mot trop long pour un tiers d'écran (« Déménagement ») fait passer le nom en 11 px au lieu d'être coupé.
- Règles françaises à garder en tête (à traiter dans les conditions et la modération) : vente de plats faits maison (déclaration à la DDPP et formation hygiène), cosmétiques même faits main (règlement européen 1223/2009), animaux (vente en ligne interdite aux particuliers depuis la loi du 30 novembre 2021 : la catégorie « Animaux » est pour les accessoires et les services comme la garde ou le toilettage), alcool (licence), tabac, armes et médicaments interdits.
- Conditions d'utilisation (2026-12-06) : section « Produits et services encadrés » ajoutée après « Boutiques et annonces » : plats faits maison, cosmétiques, jouets (marquage CE, rappels), animaux (vente et don interdits sur Bizz), métiers qualifiés (coiffure, esthétique, bâtiment, électricité et gaz, réparation auto, boulangerie-pâtisserie), garde d'enfants (agrément), transport de marchandises (registre), revente de billets. La liste des interdits ajoute « animaux vivants (vente ou don) » et « transport de personnes contre paiement ». L'alcool reste interdit sur Bizz, même avec licence. À relire par un juriste avant le lancement.
- Modération (2026-12-06) : motifs tout prêts « Produit ou service encadré » (plat fait maison, cosmétique, jouet, animal, métier qualifié, garde d'enfants, transport, billets) dans la fiche « Refuser cette publication » et dans les décisions « Masquer » et « Avertir » d'un signalement. Un appui remplit le motif, qui reste modifiable ; chaque motif renvoie à la section des conditions. Textes dans `fr.moderation.regulated`, composant `src/features/moderation/RegulatedReasons.tsx`.

## Accueil en rubriques (2026-12-06)

- Choix du 2026-12-06 parmi quatre maquettes (F à I) : l'option I, « mieux travaillée » et sans la rangée « Nouveautés près de toi ».
- De haut en bas : drops du jour (anneau orange et lime, nom de la boutique), « À la une », raccourcis de catégories, puis les onglets et le fil, inchangés.
- « À la une » : les 6 boutiques les plus actives de la semaine dans le rayon choisi, même classement que le Top (`home_featured`, migration 0051). Une grande carte par boutique, à faire défiler : ses 3 dernières photos, « N°1 cette semaine », sa catégorie, sa note, sa ville et la distance, ses abonnés, un bouton Suivre. Un lien ouvre le Top. La rangée disparaît s'il n'y a aucune boutique autour.
- Gratuit et automatique : aucune boutique ne paie pour être « À la une », donc pas de mention « Sponsorisé ». Les conditions d'utilisation le disent (section « Classement des annonces et des boutiques »).
- Raccourcis : les 8 catégories qui ont le plus d'annonces dans le rayon, puis « Tout voir » (accueil de la recherche). Un appui ouvre les résultats de la catégorie, limités au rayon.
- Logos des boutiques de démo (2026-12-07) : les 30 boutiques de démo ont un logo en photo de profil (nom de la boutique, ville, symbole du métier). Ce sont des dessins originaux faits par `scripts/demo/make-demo-logos.mjs`, aucune marque réelle n'est reprise (liste dans `scripts/demo/avatars.json`). Ils remplacent les recadrages de photos posés le même jour, mis à la corbeille. Les fichiers sont dans le dossier du compte technique « demo-assets », comme les photos des annonces de démo.
- Le profil « demo-assets » n'est plus marqué supprimé : depuis l'effacement automatique des comptes supprimés (30 jours, migration 0044), il aurait été effacé le 2026-12-28 avec toutes les photos de démo. Il reste sans mot de passe, sans identité et banni : personne ne peut s'y connecter.

## Connexion avec Apple et Google, sans SMS (2026-12-07)

- Décision : pas de SMS, même pour les testeurs. On se connecte avec Apple ou Google, gratuitement. Les SMS (Twilio) restent possibles plus tard, sans réécrire l'app.
- Écran de connexion : « Bienvenue sur Bizz », puis les boutons Apple (iPhone seulement) et Google. Tant qu'aucun des deux n'est activé dans Supabase, l'écran affiche « La connexion n'est pas encore ouverte ».
- Accès équipe : un appui long (près d'une seconde) sur le logo en haut à droite affiche le formulaire par numéro. Il sert aux comptes de l'équipe (seif, test) et aux numéros de test Supabase. Le fournisseur Phone reste activé dans Supabase pour ça ; un vrai numéro ne reçoit aucun SMS.
- Réglage `features.sms` (faux par défaut, migration 0052), dans les réglages de l'admin : tant qu'il est faux, publier ne demande plus de numéro vérifié (vérifié aussi côté serveur dans `create_post`) et « Vérifier mon numéro » n'apparaît plus dans le compte. Le passer à vrai remet le numéro obligatoire pour publier, une fois les SMS branchés.
- Ce que ça change : un vendeur n'est plus identifié par son numéro. La modération avant publication et le signalement restent les protections contre les faux vendeurs.
- Google dans Expo Go : sur le réseau local, l'adresse de retour d'Expo Go contient une adresse IP (`exp://192.168.x.x:8081/...`), que Supabase refuse toujours, même avec `exp://**` dans la liste ; il renvoie alors vers `bizz://`, qu'Expo Go ne sait pas ouvrir (« Safari ne peut pas ouvrir la page », ou une page Google qui charge sans fin). Sur iPhone, l'app utilise donc `exp://127.0.0.1:8081/--/auth/callback` dans Expo Go : Supabase accepte cette adresse locale, et la fenêtre de connexion d'iOS ne regarde que le début `exp://`. Sur Android dans Expo Go, lancer `npm run go:tunnel`. Les vraies versions de l'app (TestFlight, stores) utilisent `bizz://auth/callback` et ne sont pas concernées.
- Reste à faire par le propriétaire : activer Google (identifiants OAuth créés dans Google Cloud, gratuit) et Apple (compte Apple Developer) dans Supabase.

## Sous-catégories (2026-12-07)

- Demande : des sous-catégories utiles et parmi les plus recherchées, par exemple dans la mode « Baskets », « Survêtements », et homme ou femme. 128 sous-catégories au total, de 3 à 10 par catégorie, choisies d'après ce que proposent Leboncoin, Vinted, Planity et les sites de services entre particuliers, et rangées des plus recherchées aux moins recherchées. « Autre » n'en a pas (migration 0054).
- Homme et femme ne sont pas des sous-catégories : c'est un choix à part, « Pour : Femme, Homme, Mixte », proposé seulement pour la mode et les bijoux. Sinon il aurait fallu doubler chaque sous-catégorie (« Baskets homme », « Baskets femme »).
- Les deux choix sont facultatifs, pour ne pas ralentir la publication. Une annonce sans sous-catégorie reste trouvable par sa catégorie et par ses mots.
- À la publication, ils apparaissent sous la catégorie une fois celle-ci choisie (« Précise », « Pour »). Changer de catégorie les efface.
- Dans les résultats d'une catégorie, une rangée « Tout, Baskets, Chaussures… » puis « Femme, Homme » filtre les annonces. « Femme » montre aussi les annonces mixtes, « Homme » aussi.
- Sur la page d'une annonce, la ligne Catégorie devient « Mode et sneakers · Baskets · Mixte ».
- Les annonces de démo sont rangées dans leur sous-catégorie quand il y en a une évidente (`sub` et `aud` dans `scripts/demo/archetypes.json`).
- Une app installée avant cette version publie sans sous-catégorie et garde celle d'une annonce qu'elle modifie.

## Catégories Snack et Restaurants (2026-12-07)

- Deux catégories ajoutées juste après « Plats et traiteur » : « Snack et fast-food » (icône burger) et « Restaurants » (icône fourchette et couteau), migration 0053. Quatre boutiques de démo y publient (16 annonces, photos libres de droits CC0, logos dessinés pour Bizz) : Chez Nabil Snack (Vénissieux) et Le Wrap du Quartier (Villeurbanne) en snack, Le Petit Bouchon de Sam et Saveurs d'Assia (Lyon) en restaurant. Elles n'ont pas de compte Instagram renseigné, pour ne pas pointer vers un vrai compte.
- Les règles des « Produits et services encadrés » des conditions d'utilisation (hygiène alimentaire) s'appliquent à ces annonces comme aux plats faits maison.
- Une app déjà installée avant cette version affiche une boîte à la place des deux nouvelles icônes, jusqu'à sa mise à jour.

## Style « papier » (2026-12-31, décision du propriétaire)

Le propriétaire voulait un style plus agréable, « qui ne fait pas IA » et qui donne envie d'ouvrir l'app. Deux pistes ont été rendues sur la vraie app à côté du style en place ; il a choisi « papier chaud ».

- Ce qui faisait « généré » : une case de chaque pastel, un rond coloré derrière chaque icône de menu, des cartes blanches à ombre sur fond blanc.
- Page : un fond papier chaud, éclairci le même jour à la demande du propriétaire (`#FCFAF5`, au lieu de `#FAF6EE` jugé trop foncé). Les blocs blancs sont posés à plat dessus, sans ombre ni filet.
- Un seul sable (`#F6F0E6`, éclairci le même jour avec le fond de la page ; `#F1E9DC` au départ) remplace les pastels : cases de chiffres, initiales, écrans vides, tuiles de catégories. Les noms des teintes restent dans `theme.ts`, ils donnent tous le même sable.
- Icônes de menu au trait, sans rond de couleur (`ListRow` n'a plus d'option `tint`).
- Titres, prix et chiffres en Bricolage Grotesque (700 et 800) ; le texte reste en Plus Jakarta Sans.
- Inchangés : l'encre, l'orange de l'action principale, le citron du prix et de l'onglet ouvert, les réels, les couleurs choisies par un vendeur pour sa page.
- Le site d'équipe prend le même style à sa prochaine mise en ligne.

## Moteur de recherche (2027-01-01, migration 0071)

Demande du propriétaire : une recherche « bien technique mais bien travaillée ». Mesures avant : une faute de frappe perdait deux tiers des résultats (« gato » 4, « gateau » 13), des mots courants ne trouvaient rien (« manucure » 0), et chaque recherche relisait toutes les publications (2,5 s sur une base d'essai de 50 000).

- Le texte cherchable d'une publication est enregistré et indexé (`posts.search_doc`, `posts.search_text`), tenu à jour par des déclencheurs, y compris quand une boutique ou une catégorie change de nom.
- Fautes : `private.search_words` est le vocabulaire des mots réellement utilisés (appris à chaque publication, refait chaque heure). Un mot inconnu est rapproché du mot connu le plus proche. La correction élargit la recherche, elle ne remplace jamais le mot tapé.
- Synonymes : table `private.search_synonyms` (mots d'un même groupe, sans accent, au singulier). Pour en ajouter un : une ligne dans cette table, rien d'autre.
- Le dernier mot tapé compte aussi comme début de mot. Tous les mots sont exigés dans le texte enregistré.
- L'écran des résultats dit ce qui a été élargi (`search_corrected`).
- Choix assumé : « cake » ne trouve plus les boîtes de cookies rangées dans « Cookies et cupcakes » (l'ancien moteur cherchait le mot à l'intérieur d'un autre).
- Mesure après, même base d'essai : 0,03 à 0,14 s avec des mots, deux fois plus rapide sans mot.

## Algorithme de l'accueil (2027-01-01, migration 0072)

Demande du propriétaire : « ajouter un algorithme », choisi pour les réels de l'accueil. Avant : le plus récent d'abord avec trois avances fixes ; une boutique qui publie beaucoup remplissait le haut (jusqu'à cinq publications d'affilée), ce qui avait déjà été vu revenait à la même place, et rien ne distinguait ce qui plaît.

- Le classement suit six étapes (sources, enrichissement, filtres, score, sélection, effets), un découpage rendu public par xAI (github.com/xai-org/x-algorithm, Apache 2.0). Rien n'en est copié, et il n'y a pas de modèle appris : seulement les signaux que l'app enregistre déjà.
- Le score est une avance en heures ajoutée à la date de la publication : catégorie aimée, boutique suivie, boutique déjà aimée ou contactée, proximité, livraison possible, ce qui plaît (j'aime, enregistrements, messages par vue), note de la boutique, coup de pouce aux publications pas encore vues.
- Deux reculs : ce qui a déjà été vu dans les trois jours, et chaque publication de plus d'une même boutique.
- Chaque poids est un réglage `feed.*`, modifiable depuis le site d'équipe (Réglages, « Algorithme de l'accueil »), sans mise à jour de l'app. 0 coupe un critère.
- L'ordre d'une visite est figé à son début (`p_anchor`) : rien ne bouge sous le doigt pendant qu'on fait défiler.
- La date ne compte que sur les sept jours de vie d'une publication : les publications de démonstration, plus vieilles, se classent entre elles par les signaux seuls.
- « Abonnements » reste dans l'ordre des dates.
- Vitesse : les candidates (1 100 au plus) sont choisies avant le contrôle de sécurité par ligne. Sur une base d'essai de 34 000 publications en ligne : 2,8 s avant, 0,2 s après.
