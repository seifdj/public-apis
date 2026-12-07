# Tâche pour Claude dans Chrome : activer la connexion Google et Apple de Bizz

Tu travailles dans mon Chrome, où je suis déjà connecté à Google Cloud Console et à Supabase. Fais les étapes dans l'ordre. Ne touche à rien d'autre que ce qui est décrit ici. Si une page ne ressemble pas à ce qui est décrit, ou si on te demande de payer, de supprimer quelque chose ou de soumettre une validation, arrête-toi et demande-moi.

Le code secret Google ne doit être écrit nulle part ailleurs que dans le champ Supabase prévu (pas dans le chat, pas dans un fichier).

## Étape 1 : créer l'identifiant Google

1. Ouvre https://console.cloud.google.com/auth/clients et vérifie que le projet sélectionné en haut est « Bizz ».
2. Si un client « Bizz » de type « Application Web » existe déjà, ouvre-le et passe au point 4 (s'il n'affiche plus le code secret, clique sur « Ajouter un code secret » et utilise le nouveau).
3. Sinon, clique sur « Créer un client » (ou ouvre https://console.cloud.google.com/auth/clients/create) :
   - Type d'application : **Application Web**
   - Nom : `Bizz`
4. Vérifie que ces deux valeurs sont bien présentes (ajoute-les si besoin) :
   - **Origines JavaScript autorisées** : `https://bizz-web-six.vercel.app`
   - **URI de redirection autorisés** : `https://nvjehtohlwigrwoujlhf.supabase.co/auth/v1/callback`
5. Clique sur « Créer » (ou « Enregistrer »). Garde l'onglet ouvert : il affiche l'**ID client** et le **Code secret**.

## Étape 2 : activer Google dans Supabase

1. Ouvre dans un nouvel onglet https://supabase.com/dashboard/project/nvjehtohlwigrwoujlhf/auth/providers
2. Ouvre le fournisseur **Google**.
3. Active « Enable Sign in with Google ».
4. Colle l'ID client dans « Client IDs » et le code secret dans « Client Secret (for OAuth) ». Ne change aucune autre option.
5. Clique sur « Save » et vérifie que Google apparaît comme activé.

## Étape 3 : activer Apple dans Supabase

1. Sur la même page, ouvre le fournisseur **Apple**.
2. Active « Enable Sign in with Apple ».
3. Dans « Client IDs », écris exactement : `fr.bizz.app,host.exp.Exponent`
4. Laisse « Secret Key » vide. Ne change aucune autre option.
5. Clique sur « Save » et vérifie qu'Apple apparaît comme activé.

## Étape 4 : adresses de retour

1. Ouvre https://supabase.com/dashboard/project/nvjehtohlwigrwoujlhf/auth/url-configuration
2. Ne modifie pas « Site URL ».
3. Dans « Redirect URLs », garde `bizz://**` et ajoute, avec « Add URL », ces deux adresses si elles n'y sont pas :
   - `exp://**`
   - `https://bizz-web-six.vercel.app/**`
4. Enregistre.

## Pour finir

Dis-moi ce qui a été fait à chaque étape, et ce qui n'a pas pu l'être. N'écris pas le code secret dans ton compte rendu.
