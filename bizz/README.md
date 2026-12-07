# Bizz — app mobile

Mini réseau social de la vente (iOS + Android). Expo SDK 58, Expo Router, TypeScript strict, Supabase.
Le cadrage complet est dans `docs/` et la spec dans `SPEC.md`.

> Ce dossier est l'app complète : il se déplace tel quel dans son propre dépôt `bizz-app` (cf. `docs/00-decisions.md`, point D.10).

## Démarrer

```bash
npm install
cp .env.example .env     # puis renseigner l'URL et la clé publique du projet Supabase "Bizz"
npm run typecheck
npm run lint
npm test                 # tests unitaires (téléphone, pseudo, prix, hashtags)
npm run db:test          # applique les migrations sur un Postgres local (PostGIS) et lance les tests de fumée
npm run web              # prévisualisation dans le navigateur (outil de dev, le produit reste iOS + Android)
```

Tester sur téléphone avec **Expo Go** (le plus simple, aucun build) :

```bash
npm run go            # affiche un QR code : appareil photo sur iPhone, app Expo Go sur Android
npm run go:tunnel     # si le téléphone et l'ordinateur ne sont pas sur le même Wi-Fi
npm run go -- --clear # après une modification du fichier .env (sinon l'app garde les anciennes valeurs)
```

Tous les modules natifs utilisés jusqu'à l'étape 5 (dont `expo-location`) sont inclus dans Expo Go (SDK 58). Limites d'Expo Go : la connexion Apple et Google ne fonctionne pas (adresse de retour différente). Un build de développement deviendra nécessaire à l'étape 9 (achats in-app), et avant pour tester Apple, Google et les liens `bizz://` :

```bash
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile development --platform ios
npx expo start --dev-client
```

## Base Supabase

Projet **Bizz** (organisation Supabase de Seif, région `eu-west-3` Paris). Les migrations `0001` à `0006` y sont appliquées.

```bash
npx supabase link --project-ref <ref>                  # ref visible dans Project Settings > General
npx supabase db push                                   # applique les nouvelles migrations de supabase/migrations/
npx supabase gen types typescript --project-id <ref> > src/lib/database.types.ts
```

Les 34 875 communes sont chargées dans `cities` (101 départements). Pour recharger : coller `scripts/load-cities.sql` dans le SQL editor. `scripts/load-cities.ts` produit le même contenu en fichier SQL, pour une base locale.

Réglages d'authentification du projet (faits le 28/11 via l'API d'administration) :
- Hook *Customize Access Token* actif sur `public.auth_hook_add_claims`.
- Provider Phone actif, fournisseur Twilio avec des identifiants factices : seuls les numéros de test se connectent (`+33600000001` et `+33600000002`, code connu du propriétaire, jamais écrit ici, valides jusqu'au 30/06/2027).
- Site URL `bizz://`, redirections autorisées `bizz://**`.

Reste à faire dans le dashboard :
- Authentication > Sign In / Providers > Apple (Services ID + clé) et Google (client OAuth).
- `pg_cron` et `pg_net` sont activés par la migration 0016 (rien à faire à la main).
- Avant le lancement (étape 14) : vrais identifiants Twilio Verify, retrait des numéros de test, désactivation du provider Email.

### Données de démo

34 boutiques et 166 publications dans 12 villes sont chargées sur le projet (`supabase/seed/demo.sql`). Les comptes de démo ne peuvent pas se connecter. Les visuels sont surtout de vraies photos libres de droits (CC0, liste dans `scripts/demo/real-photos.json`), les autres des illustrations générées.

```bash
node scripts/demo/build-seed-sql.mjs                      # régénère supabase/seed/demo.sql depuis shops.json et archetypes.json
node scripts/demo/make-demo-images.mjs ./demo-images      # régénère les 84 visuels (Playwright + lucide-static)
```

Tout retirer avant le lancement : `delete from auth.users where email like 'demo%@bizz.test';` puis vider le dossier `demo/` du bucket `post-media`.

Créditer des publications à un compte, pour tester : `select private.grant_post_credits('<user id>', 3, 'admin', 'test');`

Des avis de démo entre comptes de démo donnent une note en étoiles à chaque boutique de démo : `supabase/seed/demo-reviews.sql` (rejouable, supprimé avec les comptes de démo).

Les boutiques de démo de Paris, Lyon et Marseille sont placées dans un arrondissement, et toutes ont un mode de remise (retrait, livraison, colis), des frais, un délai et des moyens de paiement variés : `supabase/seed/demo-places-delivery.sql` (rejouable, ne touche que les comptes de démo).

### Règles de sécurité des migrations

Supabase donne par défaut tous les droits sur les nouveaux objets de `public` aux rôles `anon` et `authenticated`. La migration `0006` retire ces droits par défaut. Depuis :
- `anon` n'a aucun droit (l'app a toujours une session) ;
- chaque table reçoit des `grant` explicites pour `authenticated`, au niveau colonne pour `profiles` ;
- chaque fonction est créée avec `set search_path = ''`, puis `grant execute` nominatif ;
- chaque migration qui crée des fonctions se termine par `revoke execute on all functions in schema public, private from public, anon` ;
- `npm run db:test` échoue si une table n'a pas RLS, si `anon` a un droit, ou si une fonction non listée est exécutable par `authenticated`.

## Structure

```
src/app/            écrans (Expo Router) : (onboarding), profile-setup, open-shop, (client), (seller), legal, (gallery) en dev
src/features/       auth (session, OTP, Apple, Google), account (profil, boutique, ville, avatar), posts (formulaire, quota, tuiles), social (feed, likes, favoris, abonnements, signalement, blocage), feed (carte, drops), shell
src/config/brand.ts nom de l'app, scheme, domaine
src/theme/          theme.ts (tokens), fonts.ts
src/ui/             composants verre : GlassCard, PillButton, GlassTabBar, Chip, Avatar, PriceTag, StatusBadge, Skeleton, EmptyState, Screen, Text
src/i18n/fr.ts      toutes les chaînes FR
src/lib/            supabase.ts, env.ts, queryClient.ts, errors.ts, phone.ts, username.ts, price.ts, hashtags.ts, media.ts, database.types.ts
src/store/          Zustand (ui, onboarding)
supabase/           config.toml, migrations/, seed.sql, functions/ (à venir)
scripts/            test-migrations.sh, load-cities.sql, load-cities.ts, demo/ (données de démo)
docs/               cadrage (décisions, schéma, écrans, étapes)
```

## Notifications push

Dans Expo Go et sur le web, il n'y a pas de push : les messages et les alertes arrivent en temps réel dans l'app (pastilles sur l'onglet Messages, écran Notifications). Pour recevoir une notification téléphone verrouillé, il faut un build installé :

```bash
npx eas-cli login
npx eas-cli init          # crée le projet Expo et écrit extra.eas.projectId dans app.json
npx eas-cli build --profile development --platform android
```

Android : gratuit. iOS : compte Apple Developer payant (99 $ par an), nécessaire pour le build sur iPhone et pour la clé de push. L'app demande la permission après la connexion et enregistre le téléphone (`register_device_token`). L'envoi part de la base (`private.send_push`, via `pg_net`) vers le service de push d'Expo : pas de serveur à héberger.

## Vidéo (Mux)

Une publication contient 1 à 10 photos, ou une vidéo de 60 secondes au plus. Le fichier ne passe pas par Supabase : l'app demande un lien d'envoi à la fonction `mux-upload`, envoie la vidéo directement à Mux, et Mux prévient la fonction `mux-webhook` quand elle est prête.

Mise en route (une fois) :

1. Créer un compte sur mux.com (une carte bancaire est demandée ; l'encodage « basic » est gratuit, le stockage et la lecture sont facturés à l'usage, voir `docs/00-decisions.md`).
2. Dans Mux, Settings > Access Tokens : créer un jeton avec les droits Mux Video en lecture et écriture. Noter le Token ID et le Token Secret.
3. Dans Supabase, Edge Functions > Secrets : ajouter `MUX_TOKEN_ID` et `MUX_TOKEN_SECRET`.
4. Dans Mux, Settings > Webhooks : créer un webhook vers `https://<ref-du-projet>.supabase.co/functions/v1/mux-webhook`. Copier son « signing secret » dans le secret Supabase `MUX_WEBHOOK_SECRET`.
5. Dans l'app, Espace admin > Réglages > Fonctionnalités : activer « Publication de vidéos ».

Tant que l'étape 5 n'est pas faite, le formulaire ne propose que des photos. Si elle est faite sans les clés, l'envoi répond « La vidéo n'est pas encore activée sur ce serveur ».

Redéployer une fonction après modification :

```bash
supabase functions deploy mux-upload
supabase functions deploy mux-webhook --no-verify-jwt
```

Vidéos supprimées chez Mux : quand le vendeur supprime une publication, 30 jours après l'expiration d'une publication, quand une vidéo envoyée n'a servi à aucune publication au bout de 24 h, ou quand un compte est effacé, la vidéo part dans `video_trash`. Toutes les 15 minutes, pg_cron réveille la fonction `mux-cleanup`, qui supprime ces fichiers chez Mux (le stockage n'est plus payé). Une publication refusée ou masquée par la modération garde sa vidéo, car la décision peut être annulée. Chaque nuit, la même fonction supprime aussi chez Mux les vidéos que l'app ne connaît pas, si elles ont plus de 48 h (migration 0041). Déjà branché sur le projet actuel. Pour un nouveau projet :

1. `supabase functions deploy mux-cleanup --no-verify-jwt`
2. Choisir un secret au hasard (`openssl rand -hex 32`), l'ajouter dans Edge Functions > Secrets sous le nom `MUX_CLEANUP_SECRET`.
3. Dans SQL Editor :

```sql
select vault.create_secret('https://<ref-du-projet>.supabase.co/functions/v1/mux-cleanup', 'bizz_mux_cleanup_url');
select vault.create_secret('<le secret>', 'bizz_mux_cleanup_secret');
```

## Vérification des liens de boutique

La fonction `link-check` ouvre les liens de boutique et note ce qu'elle trouve. pg_cron la réveille chaque minute quand un lien est à vérifier. Elle est déjà déployée et branchée sur le projet actuel. Pour un nouveau projet :

1. Déployer la fonction :

```bash
supabase functions deploy link-check --no-verify-jwt
```

2. Choisir un secret au hasard (par exemple `openssl rand -hex 32`) et l'ajouter dans Supabase, Edge Functions > Secrets, sous le nom `LINK_CHECK_SECRET`.
3. Dans SQL Editor, ranger l'adresse de la fonction et le même secret dans Vault :

```sql
select vault.create_secret('https://<ref-du-projet>.supabase.co/functions/v1/link-check', 'bizz_link_check_url');
select vault.create_secret('<le secret>', 'bizz_link_check_secret');
```

Facultatif (payant au-delà de 100 000 vérifications par mois) : ajouter le secret `WEB_RISK_API_KEY` (Google Cloud, API Web Risk) pour que les sites connus pour du hameçonnage ou des virus soient bloqués tout de suite.

## Effacement des comptes supprimés

Un compte supprimé depuis l'app est effacé pour de bon 30 jours plus tard (migration 0044, tâche pg_cron quotidienne). Ses photos passent par une corbeille que la fonction `storage-cleanup` vide toutes les 15 minutes. Elle est déjà déployée et branchée sur le projet actuel. Pour un nouveau projet :

1. Déployer la fonction :

```bash
supabase functions deploy storage-cleanup --no-verify-jwt
```

2. Choisir un secret au hasard (par exemple `openssl rand -hex 32`) et l'ajouter dans Supabase, Edge Functions > Secrets, sous le nom `STORAGE_CLEANUP_SECRET`.
3. Dans SQL Editor, ranger l'adresse de la fonction et le même secret dans Vault :

```sql
select vault.create_secret('https://<ref-du-projet>.supabase.co/functions/v1/storage-cleanup', 'bizz_storage_cleanup_url');
select vault.create_secret('<le secret>', 'bizz_storage_cleanup_secret');
```

Sans ces deux valeurs, les comptes sont quand même effacés ; seules les photos attendent dans la corbeille.

## Nommer un admin ou un modérateur

Un admin se nomme en base, dans Supabase, SQL Editor :

```sql
update public.profiles set is_admin = true where username = 'ton_pseudo';
-- retirer le droit
update public.profiles set is_admin = false where username = 'son_pseudo';
```

Au prochain lancement de l'app, les lignes « Espace admin » et « Espace modérateur » apparaissent dans le profil (ou dans l'onglet Boutique en mode vendeur). Pas besoin de se déconnecter.

Les modérateurs se nomment ensuite depuis l'app : Espace admin, onglet Modération, « Nommer un modérateur ».

## Avancement

| Étape | État |
|---|---|
| 1. Socle Expo + Supabase + design system | Fait (projet Supabase créé, migrations 0001-0006 appliquées) |
| 2. Accueil, choix du rôle, inscription, profil, ouverture de boutique | Fait (migrations 0007-0008). Phone actif en numéros de test ; Apple et Google restent à configurer |
| 3. Boutique et publications (photos) + quota | Fait (migrations 0009-0010, données de démo chargées) |
| 4. Feed + abonnements + likes + favoris + signalement et blocage | Fait (migration 0011) |
| 5. Recherche + annuaire + géolocalisation + alertes | Fait (migrations 0012-0014). Notifications d'alerte à l'étape 6 |
| 6. Messagerie + notifications + tâches planifiées | Fait (migrations 0016-0017). Temps réel vérifié. Push sur écran verrouillé : demande un build installé, voir plus bas |
| 7. Espace vendeur : statistiques et demandes à traiter | Fait (migration 0018) |
| Nouvelle identité « épurée » (hors roadmap) | Fait : thème, police, formes, icônes et barre du bas ; accueil en grille avec option fil (choix gardé) ; boutique en profil ; recherche sans tuiles ; fiche de publication. Voir `docs/00-decisions.md` |
| 13. Vidéo | Fait et branché (migration 0028, fonctions `mux-upload` et `mux-webhook`, compte Mux et trois clés en place le 2026-12-04). Chaîne réelle vérifiée : envoi depuis l'app, encodage, webhook, lecture ; vidéo de 65 s refusée et supprimée chez Mux ; vidéos des publications supprimées effacées chez Mux, et celles des publications expirées depuis 30 jours (migrations 0036-0037, fonction `mux-cleanup`) |
| Lieu fin et livraison | Fait (migration 0029) : arrondissements de Paris, Lyon et Marseille, modes de remise par boutique, étiquette « Livraison », filtre « Livré chez moi » |
| Options pour faciliter (hors roadmap) | Fait (migration 0030) : ville par la position, frais et délai de livraison, moyens de paiement, questions toutes faites, livraison dans l'annuaire |
| Activités de la boutique (hors roadmap) | Fait (migration 0031) : Objets, Services, Créations, Locations choisis à l'ouverture, formulaire de publication limité à ces activités, filtre dans l'annuaire |
| Lien de boutique en ligne (hors roadmap) | Fait (migration 0032, fonction `link-check`) : lien vérifié avant affichage puis chaque jour, écran « Tu quittes Bizz », signalement, onglet « Liens » des modérateurs |
| Studio boutique (hors roadmap) | Fait (migration 0033) : la moitié des options en gratuit, toutes avec Bizz+ ; Bizz+ offert par un admin en attendant les achats (étape 9) |
| Gestion admin (hors roadmap) | Fait (migrations 0034-0035) : onglet Comptes (recherche, filtres, fiche, Bizz+, publications offertes, messages, avertissement, suspension, notes, historique) et onglet Annonces (par groupe, ville ou département, avec bannière) |
| 12. Avis et parrainage | Fait (migrations 0026-0027). Avis après un échange où la boutique a répondu ; 3 publications offertes à chacun à la première publication en ligne du filleul |
| Validation de chaque publication par un modérateur avant la mise en ligne (hors roadmap) | Fait (migrations 0024-0025). Se coupe dans Espace admin, Réglages |
| 11. Admin : vue d'ensemble, équipe de modération, réglages, catégories, mots-clés | Fait (migrations 0022-0023) |
| 10. Modération : file par zone, décisions avec motif, suspension, contestation | Fait (migration 0020). Étape 9 (achats) reportée : elle demande les comptes développeur payants |
| 8. Story et liens | Fait côté app (image de story, QR code, liens `bizz://`, lien mémorisé à l'ouverture). Liens `https` : en attente du domaine, voir `web-links/README.md` |
| Refonte visuelle « glass sport » (hors roadmap) | Fait : nouvelles couleurs et typo, coin coupé, icônes et logo provisoire dessinés pour Bizz, animations. Voir `docs/00-decisions.md` |
| Fil plein écran façon reels, photos en story, boutique personnalisable (hors roadmap) | Fait (migration 0015) |
| Deux mondes : menu du mode recherche et menu du mode vendeur, bouton pour passer de l'un à l'autre (hors roadmap) | Fait |
| Mode recherche : bouton Recherche au milieu de la barre, onglet Top « Boutiques du moment » (hors roadmap) | Fait (migration 0021) |
| Vitrine : articles ajoutés à la boutique sans publication (hors roadmap) | Fait (migration 0019). Hors quota, 12 articles au plus, visibles sur la page boutique uniquement |
