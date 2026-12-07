# Mettre Bizz sur TestFlight

TestFlight installe la vraie app Bizz (plus Expo Go) sur les iPhone des testeurs. La première fois, il faut se connecter à ton compte Apple Developer, avec ton mot de passe et le code à 6 chiffres. C'est pour ça que cette étape se fait sur ton ordinateur. Les envois suivants pourront se faire sans toi.

**Coût** : 0 €. Le compte Apple Developer est déjà payé. Le compte Expo est gratuit, et son offre gratuite suffit pour quelques builds par mois (il y a parfois de l'attente avant que le build démarre).

**Durée** : environ 15 minutes de ton côté, puis 30 à 60 minutes d'attente (build, puis traitement par Apple).

**Ordinateur** : un Mac ou un PC Windows. Pas besoin de Xcode : le build se fait chez Expo.

## 1. Préparer l'ordinateur (une seule fois)

1. Crée un compte gratuit sur [expo.dev](https://expo.dev/signup).
2. Installe **Node.js** (version « LTS ») depuis [nodejs.org](https://nodejs.org).
3. Installe **Git** : sur Windows depuis [git-scm.com](https://git-scm.com/download/win) (garde les choix par défaut) ; sur Mac, il s'installe tout seul à la première commande `git` (accepte la fenêtre qui s'ouvre).
4. Ouvre un terminal : **Terminal** sur Mac (Spotlight, « Terminal »), **PowerShell** sur Windows (menu Démarrer, « PowerShell »).

## 2. Récupérer le projet

Colle ces commandes une par une dans le terminal (Entrée après chacune) :

```bash
git clone --branch claude/tender-knuth-66qavw https://github.com/seifdj/public-apis.git
```

```bash
cd public-apis/bizz
```

```bash
npm install
```

`npm install` prend quelques minutes. Les avertissements jaunes (« warn ») sont normaux.

## 3. Relier le projet à Expo

```bash
npx eas-cli@latest login
```

Entre l'e-mail (ou l'identifiant) et le mot de passe de ton compte Expo.

```bash
npx eas-cli@latest init
```

Réponds **Yes** (touche Entrée) pour créer le projet « bizz » sur ton compte Expo.

## 4. Construire et envoyer sur TestFlight

```bash
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

Les questions qui vont s'afficher, et quoi répondre :

| Question | Réponse |
|---|---|
| Do you want to log in to your Apple account? | **Yes** |
| Apple ID | ton identifiant Apple Developer, puis ton mot de passe et le code à 6 chiffres reçu sur ton iPhone |
| Select a Team (si tu en as plusieurs) | ton équipe Apple Developer |
| Generate a new Apple Distribution Certificate? | **Yes** |
| Generate a new Apple Provisioning Profile? | **Yes** |
| Would you like to set up Push Notifications for your project? | **Yes** (puis **Yes** pour créer la clé) |
| What would you like your iOS app name to be? (si demandé) | `Bizz : vends près de chez toi`. Si Apple refuse le nom (déjà pris), essaie `Bizz Lyon`, ou dis-le moi. |

Ensuite tu peux fermer le terminal : le build continue chez Expo. Tu suis l'avancement sur [expo.dev](https://expo.dev), projet « bizz », onglet Builds. Une fois le build fini, il est envoyé tout seul à Apple ; Apple le traite (10 à 30 minutes) et t'envoie un e-mail.

## 5. Inviter les testeurs

Dans [App Store Connect](https://appstoreconnect.apple.com), ouvre l'app, puis l'onglet **TestFlight**.

**Toi tout de suite (testeur interne, sans relecture Apple)**
1. Dans la colonne de gauche, **Internal Testing**, bouton **+**, crée un groupe « Équipe » et ajoute-toi.
2. Sur ton iPhone, installe l'app **TestFlight** depuis l'App Store, ouvre l'e-mail d'invitation et installe Bizz.

**Tes 10 testeurs (testeurs externes, relecture Apple d'environ un jour la première fois)**
1. Colonne de gauche, **External Testing**, bouton **+**, crée un groupe « Testeurs ».
2. Ajoute le build, puis remplis les informations demandées :
   - Description : `Bizz, la vitrine des vendeurs et prestataires de ta ville. Teste la recherche, les messages et la publication d'annonces.`
   - E-mail de retour : ton e-mail.
   - Notes pour la relecture (en anglais) : `Sign in with Apple or Google. Users can browse and message shops ("Je cherche") or open a shop and publish ("Je propose"). Every new post is reviewed by a moderator before it is shown.`
3. Envoie à la relecture. Une fois validé, active le **lien public** du groupe et partage-le à tes testeurs : ils installent TestFlight, ouvrent le lien et installent Bizz.

Si Apple demande une adresse de **politique de confidentialité**, dis-le moi : la page est prête, il faut juste la mettre en ligne.

## 6. Après

Envoie-moi le **Project ID** affiché sur la page du projet sur expo.dev (une suite de lettres et chiffres comme `1a2b3c4d-…`, ce n'est pas un secret). Je l'ajoute au projet pour que les notifications et les prochains envois marchent.

Pour les prochaines versions, je pourrai lancer les builds moi-même si tu me donnes accès à Expo (un jeton Expo, que tu entres dans un formulaire sécurisé, jamais dans le chat).

## Si ça bloque

- `npx` ou `npm` « n'est pas reconnu » : ferme et rouvre le terminal après avoir installé Node.js.
- « You don't have the required permissions » chez Apple : il faut être « Account Holder » ou « Admin » de l'équipe Apple Developer.
- « Authentication with Apple Developer Portal failed! The first argument must be of type string… Received undefined » : Apple refuse la connexion sans dire pourquoi. Dans l'ordre :
  1. Va sur [developer.apple.com/account](https://developer.apple.com/account) puis sur [appstoreconnect.apple.com](https://appstoreconnect.apple.com) (onglet « Accords, taxes et banques »), connecté avec le compte titulaire, et accepte les nouvelles conditions ou accords affichés. C'est la cause la plus fréquente.
  2. Tape ton vrai mot de passe Apple, pas un « mot de passe pour app » (de la forme `abcd-efgh-ijkl`).
  3. Relance sans le trousseau, qui a pu garder un ancien mot de passe. Sur Mac : `EXPO_NO_KEYCHAIN=1 npx eas-cli@latest build --platform ios --profile production --auto-submit`. Sur Windows (PowerShell) : d'abord `$env:EXPO_NO_KEYCHAIN=1`, puis la commande de l'étape 4.
  4. Si ton compte Apple est un compte professionnel géré par une entreprise (connexion via Microsoft ou Google), il ne marche pas ici : utilise un identifiant Apple personnel ajouté comme « Admin » de l'équipe.
- Le build échoue : copie-moi les dernières lignes rouges de la page du build sur expo.dev.
