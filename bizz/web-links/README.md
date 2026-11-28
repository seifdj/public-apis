# Liens web de Bizz

Petit site statique qui sert aux liens partagés hors de l'app (`https://<domaine>/p/<id>`, `https://<domaine>/s/<pseudo>`).

- Si l'app est installée : le téléphone ouvre directement la publication ou la boutique (liens universels iOS, App Links Android).
- Sinon : la page propose d'ouvrir l'app ou d'aller sur le store.

Rien n'est déployé pour l'instant. Tant que le domaine n'existe pas, l'app partage des liens `bizz://...`.

## Ce qu'il faut pour l'activer

1. Un nom de domaine (une dizaine d'euros par an) et un hébergement statique (gratuit chez Vercel, Netlify ou Cloudflare Pages).
2. Remplacer dans `public/.well-known/apple-app-site-association` : `TEAMID` par l'identifiant d'équipe Apple (compte développeur).
3. Remplacer dans `public/.well-known/assetlinks.json` : l'empreinte SHA-256 du certificat de signature Android (donnée par `eas credentials`).
4. Remplacer les liens des stores dans `public/index.html` quand l'app est publiée.
5. Dans `app.json`, ajouter le domaine :
   - `ios.associatedDomains: ["applinks:<domaine>"]`
   - `android.intentFilters` avec `autoVerify: true` sur `https://<domaine>/p` et `/s`
6. Dans `.env` : `EXPO_PUBLIC_LINK_BASE=https://<domaine>`, puis refaire un build.

Les fichiers de `.well-known` doivent être servis en `application/json`, sans redirection (voir `vercel.json`).
