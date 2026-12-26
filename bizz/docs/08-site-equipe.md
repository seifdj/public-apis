# Le site d'équipe (admin et modération)

Le site est la version web de l'app, construite avec `EXPO_PUBLIC_SITE=staff`. Il est relié à la même base
que l'app : ce qu'un admin ou un modérateur y fait vaut partout, tout de suite.

## Ce qu'il fait

- Sa page d'accueil est « Espace équipe » (`/equipe`) : connexion par adresse e-mail et mot de passe.
- Une fois connecté, on voit les espaces auxquels le compte a droit : « Administration » pour un admin,
  « Modération » pour un admin ou un modérateur. Un compte sans droit lit « Ce compte n'a pas d'accès équipe ».
- Sur un écran d'ordinateur, l'app tient dans une colonne centrée (plus large pour les écrans d'équipe).
- Les droits sont vérifiés par le serveur à chaque action : connaître l'adresse d'une page ne donne rien.

## Le construire

```bash
EXPO_PUBLIC_SITE=staff npx expo export --platform web
```

Le résultat est dans `dist/`. `vercel.json` contient déjà cette commande. L'hébergeur doit connaître
`EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_ANON_KEY` (les mêmes que dans `.env`).

## Ce qu'il faut régler une fois

1. Dans Supabase, Authentication, URL Configuration : ajouter l'adresse du site aux « Redirect URLs », pour que
   les liens des e-mails (confirmation, mot de passe oublié) s'ouvrent sur le site.
2. Avoir un compte avec une adresse e-mail et un mot de passe pour chaque membre de l'équipe : un compte créé
   avec Apple ou Google ne peut pas se connecter au site.
3. Donner les droits : un admin nomme les modérateurs depuis « Équipe » ; le droit admin se donne dans la base.
