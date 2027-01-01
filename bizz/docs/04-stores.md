# 04 — Publication sur les stores (étape 14)

Tout ce qu'il faut saisir dans App Store Connect et la Google Play Console, prêt à copier. Les longueurs respectent les limites des stores. Ce qui dépend d'une décision ou d'un compte payant est marqué **À décider** ou **Bloquant**.

## Bloquants avant la soumission

| Quoi | Pourquoi | Qui |
|---|---|---|
| Comptes Apple Developer (99 $/an) et Google Play (25 $ une fois) | Obligatoires pour publier. | Toi |
| Adresse web de la politique de confidentialité et de la suppression de compte | Apple et Google exigent une URL publique. Les pages sont prêtes dans `web-links/public/` (`confidentialite.html`, `cgu.html`, `suppression-compte.html`) : il reste à les mettre en ligne (le site `web-links` sur Vercel, gratuit). Elles restent marquées « Version provisoire » tant que l'identité de l'éditeur manque. | Toi pour l'hébergement |
| Adresse e-mail de contact | Demandée par les deux stores et dans la politique de confidentialité. `contact@getbizz.fr` n'existe pas tant que le domaine n'est pas acheté. | Toi |
| Identité de l'éditeur (nom, adresse) | Mentions obligatoires de la politique de confidentialité et des CGU, et fiche vendeur des stores. À écrire dans `src/config/legal.ts`. | Toi |
| Projet EAS (`eas init`) | Sans lui, pas de notifications push ni de build. Marche à suivre complète, jusqu'à TestFlight : `docs/07-testflight.md`. | Toi (gratuit) |
| Connexion Apple et Google activée dans Supabase | Sans SMS (décision du 2026-12-07), c'est la seule façon de s'inscrire. Google : identifiants OAuth à créer dans Google Cloud (gratuit). Apple : identifiant de l'app `fr.bizz.app`, demande le compte Apple Developer. | Toi |
| Achats intégrés | Tant qu'ils ne sont pas branchés, la fiche ne doit pas parler de Bizz+ ni de crédits payants (Apple refuse une fonction annoncée mais absente). | Étape 9 |

## Fiche App Store (français)

- **Nom** (30 car. max) : `Bizz : vends près de chez toi` (29)
- **Sous-titre** (30 car. max) : `Ta vitrine pour vendre local` (28)
- **Catégorie principale** : Shopping. **Secondaire** : Style de vie.
- **Mots-clés** (100 car. max, séparés par des virgules, sans espace) :
  `vente,acheter,vendre,local,boutique,artisan,créateur,services,location,occasion,quartier,ville,lyon` (99)
- **Texte promotionnel** (170 car. max, modifiable sans nouvelle version) :
  `Ouvre ta boutique en une minute, publie une annonce gratuite chaque jour et reçois les messages des clients de ta ville.` (120)
- **Description** :

```
Bizz, c'est la vitrine des vendeurs et des prestataires de ta ville.

Tu cherches ?
- Parcours les annonces près de chez toi : pâtisserie, ongles, coiffure, mode, créations fait-main, déco, high-tech, services, locations et bien plus.
- Filtre par ville, par distance, par prix ou par catégorie, et trouve ce qui est livré chez toi.
- Écris directement au vendeur depuis l'annonce, avec des questions toutes prêtes.
- Suis tes boutiques préférées et enregistre les annonces qui te plaisent.
- Crée une alerte : tu es prévenu dès qu'une annonce correspond à ta recherche.

Tu vends ?
- Ouvre ta boutique en une minute : nom, activité, ville, livraison, moyens de paiement acceptés.
- Publie une annonce gratuite chaque jour, avec photos ou vidéo.
- Personnalise ta page : couleur, mise en avant, liens vers tes réseaux.
- Partage tes annonces en story sur Instagram, Snapchat ou TikTok.
- Réponds aux demandes et suis tes vues depuis ton tableau de bord.

Confiance
- Avis seulement après un échange avec la boutique.
- Chaque annonce est vérifiée par l'équipe de modération avant d'être publiée.
- Signalement et blocage en deux gestes.

La vente se fait directement entre vous : Bizz ne prend aucune commission.
```

- **Mention Bizz+** : à ajouter à la description et aux captures une fois les achats intégrés branchés (étape 9).
- **URL d'assistance** et **URL de confidentialité** : **Bloquant**, voir plus haut.

## Fiche Google Play (français)

- **Nom** (30 car. max) : `Bizz : vends près de chez toi`
- **Description courte** (80 car. max) : `Achète et vends près de chez toi : boutiques, services et créateurs de ta ville.` (80)
- **Description complète** : la même que l'App Store.
- **Catégorie** : Shopping. **Tags** : Marketplace, Petites annonces, Shopping local.

## Captures d'écran

- iPhone : au moins une série en 6,9" (1320 × 2868) ou 6,7" (1290 × 2796). L'app est réservée à l'iPhone (`supportsTablet: false`), pas de captures iPad.
- Android : au moins 2 captures de téléphone (format 9:16 conseillé).
- Proposition de 6 écrans : fil d'accueil, page d'une annonce, page boutique, recherche « Près de moi », messages, tableau de bord vendeur. Avec les boutiques de démo, sur un vrai téléphone ou un simulateur.

## Confidentialité : questionnaire Apple (« App Privacy »)

Aucun suivi publicitaire (« Tracking » : **Non**), aucun SDK de statistiques ou de publicité. Toutes les données ci-dessous sont **liées à l'identité** et servent au **fonctionnement de l'app**.

| Type de donnée Apple | Ce que c'est dans Bizz | Finalité |
|---|---|---|
| Coordonnées : numéro de téléphone | Connexion par SMS | Fonctionnement de l'app |
| Coordonnées : adresse e-mail | Seulement avec la connexion Apple ou Google | Fonctionnement de l'app |
| Coordonnées : nom | Nom affiché du profil et de la boutique | Fonctionnement de l'app |
| Localisation approximative | Ville du profil, de la boutique et des alertes | Fonctionnement de l'app |
| Contenu utilisateur : photos ou vidéos | Photos et vidéos des annonces, avatar, photos envoyées en message | Fonctionnement de l'app |
| Contenu utilisateur : autre | Messages, avis, textes des annonces, signalements | Fonctionnement de l'app |
| Identifiants : identifiant utilisateur | Identifiant du compte | Fonctionnement de l'app |
| Identifiants : identifiant de l'appareil | Jeton de notification push | Fonctionnement de l'app |
| Données d'utilisation : interactions avec le produit | Vues, j'aime, favoris (statistiques des vendeurs) | Fonctionnement de l'app, statistiques |
| Achats : historique d'achats | Seulement quand les achats intégrés seront branchés | Fonctionnement de l'app |

- La position précise (« Près de moi », « Utiliser ma position ») est envoyée pour la recherche du moment et n'est pas gardée : elle n'est **pas** « collectée » au sens d'Apple.
- Pas de données de santé, financières, de contacts, d'historique de navigation ni de diagnostic.

## Confidentialité : section « Sécurité des données » de Google Play

- Données collectées : les mêmes que ci-dessus (numéro de téléphone, e-mail, nom, position approximative, photos et vidéos, messages, autre contenu, identifiants, interactions dans l'app).
- Données partagées avec des tiers : **aucune**. Supabase (hébergement), Mux (vidéos), Twilio (envoi des SMS), Expo (notifications) et hCaptcha (captcha) sont des sous-traitants : Google ne compte pas cela comme un partage.
- Chiffrement en transit : **Oui**.
- Suppression des données à la demande : **Oui**, dans l'app (« Supprimer mon compte », effacement définitif 30 jours plus tard). Google demande aussi une **adresse web** où demander la suppression sans l'app : c'est `suppression-compte.html` (**Bloquant** : à mettre en ligne avec la politique de confidentialité).
- Export des données : « Exporter mes données » dans l'app.

## Classification par âge

- Réponses Apple (questionnaire 2025) : pas de violence, de contenu sexuel, de grossièretés, de jeux d'argent, de concours ni de contenu médical. **Contenu créé par les utilisateurs : Oui. Messagerie entre utilisateurs : Oui.** Navigateur web intégré : Non (les liens de boutique s'ouvrent dans le navigateur du téléphone). Publicité : Non. Le classement proposé par Apple sera probablement 13+ ; à confirmer à la saisie.
- Google (questionnaire IARC) : catégorie « Réseaux sociaux, communication ou contenu créé par les utilisateurs ». Les utilisateurs peuvent échanger : Oui. Partage de la position avec d'autres utilisateurs : Non (seule la ville est visible). Achats numériques : Oui une fois l'étape 9 faite.
- **À décider : âge minimum pour utiliser Bizz**, à écrire dans les CGU. 15 ans est l'âge du consentement numérique en France ; Leboncoin et Vinted demandent 18 ans pour vendre. Ma proposition : 18 ans pour ouvrir une boutique, 15 ans pour chercher et écrire.

## Compte de test pour la revue Apple et Google

Les relecteurs peuvent se connecter avec Apple ou Google. Pour leur donner un compte déjà rempli, on garde le formulaire par numéro, caché derrière un appui long sur le logo. Garder dans Supabase **un seul** numéro de test réservé à la revue (par exemple 06 00 00 00 09, code fixe), relié à un compte vendeur avec une boutique de démo et une conversation. Texte à coller dans « Notes for review » (en anglais, comme le lisent les relecteurs) :

```
You can sign in with Apple or Google. To use the prepared demo account instead: on the sign-in screen, long press the logo at the top right (about one second) to show the phone number form, then sign in with +33 6 00 00 00 09 and the code shown in the "Sign-in information" fields: no SMS is sent to this test number.
The account owns a demo shop, so both modes can be tested: "Je cherche" (browse, search, message a shop) and "Je propose" (shop, publish, dashboard).
Account deletion: Profil > Compte > Supprimer mon compte. Data export: Profil > Compte > Exporter mes données.
Users can report and block any shop or post from the "..." menu, and report a message with a long press. Every new post is reviewed by a moderator before it is shown.
```

## Déjà réglé dans le code

- Textes de permission iOS en français et limités à ce que l'app utilise : position pendant l'utilisation, photos. Pas de position « toujours », d'appareil photo, de micro, de Face ID ni de capteur de mouvement : ces textes, en anglais par défaut, ont été retirés (`app.json`). Sur Android, les permissions micro et appareil photo sont bloquées.
- Suppression du compte dans l'app (exigence Apple 5.1.1(v)) et effacement réel après 30 jours.
- Export des données personnelles.
- Signalement, blocage et modération des contenus (exigence Apple 1.2 pour le contenu créé par les utilisateurs).
- Pas de chiffrement non standard : `ITSAppUsesNonExemptEncryption` = false.
