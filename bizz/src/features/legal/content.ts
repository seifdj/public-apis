/**
 * CGU and politique de confidentialité, one source for the app screen (`app/legal/[doc].tsx`) and the public
 * web pages (`scripts/legal/build-pages.ts`). Written from what the app really does: change the text when
 * the app changes. No import on purpose: the Node script reads this file as it is.
 */

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export interface LegalDoc {
  title: string;
  updatedOn: string;
  sections: LegalSection[];
}

export interface LegalFacts {
  appName: string;
  plusName: string;
  publisherName: string | null;
  publisherStatus: string | null;
  publisherAddress: string | null;
  publisherRegistration: string | null;
  publicationDirector: string | null;
  contactEmail: string | null;
  mediator: string | null;
  minAgeToUse: number;
  minAgeToSell: number;
  eraseAfterDays: number;
  updatedOn: string;
}

const missing = (what: string) => `[à compléter : ${what}]`;

export function buildTerms(f: LegalFacts): LegalDoc {
  const app = f.appName;
  const contact = f.contactEmail ?? missing('adresse e-mail de contact');
  return {
    title: "Conditions générales d'utilisation",
    updatedOn: f.updatedOn,
    sections: [
      {
        title: 'Qui édite ' + app,
        paragraphs: [
          `${app} est édité par ${f.publisherName ?? missing("nom de l'éditeur")}${f.publisherStatus ? `, ${f.publisherStatus}` : ''}, ${f.publisherAddress ?? missing("adresse de l'éditeur")}${f.publisherRegistration ? `, ${f.publisherRegistration}` : ''}. Directeur de la publication : ${f.publicationDirector ?? missing('nom du directeur de la publication')}. Contact : ${contact}.`,
          `Les données et les fichiers de ${app} sont hébergés par Supabase, Inc. sur des serveurs Amazon Web Services situés à Paris (France).`,
        ],
      },
      {
        title: 'Ce que fait ' + app,
        paragraphs: [
          `${app} permet à des vendeurs et à des prestataires (particuliers ou professionnels) de présenter ce qu'ils proposent dans une boutique, et à chacun de trouver ces offres près de chez lui, de suivre des boutiques et d'écrire aux vendeurs.`,
          `La vente ou la prestation se conclut directement entre le vendeur et l'acheteur, en dehors de l'application. ${app} n'est pas partie au contrat, ne prend aucune commission sur les ventes et ne gère ni le paiement ni la livraison. Le vendeur est seul responsable de ce qu'il propose, de son prix, de sa livraison et de son service après-vente.`,
        ],
      },
      {
        title: 'Ton compte',
        paragraphs: [
          `Il faut avoir au moins ${f.minAgeToUse} ans pour utiliser ${app}, et au moins ${f.minAgeToSell} ans pour ouvrir une boutique.`,
          'Tu te connectes avec ton adresse e-mail et un mot de passe, avec ton compte Apple ou Google, ou avec ton numéro de mobile vérifié par un code reçu par SMS. Une personne ne peut avoir qu’un compte. Tu es responsable de ce qui est fait depuis ton compte : ne partage ni ton mot de passe ni tes codes.',
          'Ton pseudo, ton nom affiché, ta photo et ta ville sont visibles par les autres utilisateurs. Ton numéro de téléphone ne l’est jamais.',
          `Tu peux supprimer ton compte à tout moment depuis ton profil. Il est masqué tout de suite ; tu peux le réactiver en te reconnectant pendant ${f.eraseAfterDays} jours, ensuite il est effacé pour de bon.`,
        ],
      },
      {
        title: 'Boutiques et annonces',
        paragraphs: [
          'Une annonce doit décrire honnêtement une offre réelle et disponible : photos et vidéos prises par toi ou que tu as le droit d’utiliser, prix exact, ville où l’offre est disponible.',
          'Sont interdits : armes et munitions, animaux vivants (vente ou don), médicaments et produits de santé, tabac et produits de vapotage, alcool, drogues, contrefaçons, produits volés, contenus pour adultes, transport de personnes contre paiement, objets ou services illégaux, annonces trompeuses, ventes pyramidales et collectes d’argent.',
          'Chaque nouvelle annonce est vérifiée par l’équipe de modération avant d’être visible. Une annonce reste en ligne 7 jours après sa validation (les articles de la vitrine de ta boutique n’ont pas de limite), puis tu peux la publier de nouveau.',
          'Si tu vends à titre professionnel, tu dois l’indiquer à tes clients et respecter les règles de la vente aux consommateurs (information sur le prix, garanties légales, droit de rétractation quand il s’applique).',
          'Les revenus tirés de tes ventes ou de tes services peuvent être imposables et soumis à cotisations sociales. Les informations utiles sont sur impots.gouv.fr et urssaf.fr.',
        ],
      },
      {
        title: 'Produits et services encadrés',
        paragraphs: [
          'Certaines offres sont autorisées mais encadrées par la loi. Si tu en proposes, c’est à toi de respecter les règles ci-dessous. La modération peut te demander un justificatif et refuser ou masquer une annonce qui ne les respecte pas.',
          'Pâtisseries, plats faits maison, snacks et restaurants : déclare ton activité auprès de la direction départementale de la protection des populations (DDPP ou DDETSPP), respecte les règles d’hygiène et la chaîne du froid, et indique les allergènes de chaque produit. Une formation à l’hygiène alimentaire est obligatoire pour la vente de plats à emporter.',
          'Cosmétiques, même faits main (savons, crèmes, baumes, huiles…) : ils doivent respecter le règlement européen n°\u00a01223/2009, avec un rapport de sécurité signé par un évaluateur qualifié, une déclaration sur le portail européen CPNP et un étiquetage complet (ingrédients, numéro de lot, responsable).',
          'Jouets neufs, y compris faits main : ils doivent porter le marquage CE. Pour les articles de puériculture et les jouets d’occasion, vérifie qu’ils ne font pas l’objet d’un rappel sur rappel.conso.gouv.fr.',
          'Animaux : la vente et le don d’animaux sont interdits sur ' + app + '. La catégorie « Animaux » sert aux accessoires, à la nourriture et aux services (garde, promenade, toilettage, éducation).',
          'Métiers qui demandent une qualification (diplôme ou expérience) : coiffure, y compris à domicile, soins esthétiques, travaux du bâtiment, électricité, gaz et chauffage, réparation de véhicules, fabrication de pain et de pâtisseries. Si tu proposes ces services contre paiement, tu dois avoir cette qualification ou travailler sous le contrôle d’une personne qui l’a, et avoir les assurances obligatoires (garantie décennale pour les travaux de construction).',
          'Garde d’enfants : garder des enfants chez toi contre paiement demande l’agrément d’assistant maternel. Le baby-sitting au domicile des parents n’en demande pas.',
          'Transport et déménagement : transporter des marchandises pour d’autres à titre professionnel demande une inscription au registre des transporteurs.',
          'Billets de spectacle, de concert ou de match : les revendre de façon habituelle sans l’accord de l’organisateur est interdit.',
        ],
      },
      {
        title: 'Messages et avis',
        paragraphs: [
          'Les messages servent à échanger à propos d’une offre. Le harcèlement, les insultes, les arnaques, le démarchage et les liens trompeurs sont interdits.',
          'Tu ne peux laisser un avis sur une boutique qu’après avoir échangé avec elle. Un avis doit refléter ton expérience réelle. Un avis peut être signalé et retiré s’il ne respecte pas ces règles.',
        ],
      },
      {
        title: 'Classement des annonces et des boutiques',
        paragraphs: [
          'Le fil « Pour toi » montre les annonces les plus récentes en remontant un peu celles des catégories que tu suis, aimes ou enregistres, celles des boutiques que tu suis et celles qui sont proches de toi. Les onglets « Abonnements » et « Près de moi » sont classés par date.',
          'Le classement « Top » range les boutiques selon leur activité des 7 derniers jours : vues de leurs annonces, messages reçus et nouveaux abonnés.',
          'La rangée « À la une » de l’accueil reprend ce même classement autour de toi : elle montre les boutiques les plus actives de la semaine dans ton rayon, avec leurs dernières annonces. Les catégories affichées sur l’accueil sont celles qui comptent le plus d’annonces autour de toi.',
          `Aucune boutique ne paie aujourd’hui pour être mieux classée. Si une mise en avant payante est proposée un jour, l’annonce portera la mention « Sponsorisé ».`,
        ],
      },
      {
        title: `Options payantes (${f.plusName}, crédits de publication)`,
        paragraphs: [
          `Une annonce par jour est gratuite. Des options payantes (${f.plusName}, crédits de publication supplémentaires) pourront être proposées dans l’app. Elles sont achetées et remboursées par l’App Store ou Google Play, selon leurs conditions. Le prix, la durée et le contenu de chaque option sont affichés avant l’achat ; les crédits sont valables pendant la durée indiquée.`,
          `En cas de litige avec ${app} sur une option payante, tu peux recourir gratuitement au médiateur de la consommation : ${f.mediator ?? missing('médiateur de la consommation')}.`,
        ],
      },
      {
        title: 'Signaler un contenu, modération et contestation',
        paragraphs: [
          `Tout contenu (annonce, boutique, message, avis, lien) peut être signalé depuis l’app. Tu peux aussi signaler un contenu illicite à ${contact} en indiquant où il se trouve et pourquoi il est illicite.`,
          'L’équipe de modération peut refuser ou masquer une annonce, masquer une boutique, retirer un avis, avertir ou suspendre un compte. La personne concernée reçoit le motif de la décision et peut la contester depuis l’app ; la contestation est examinée par un administrateur, qui confirme ou annule la décision.',
          'Un compte qui enfreint gravement ou plusieurs fois ces règles peut être suspendu ou fermé.',
        ],
      },
      {
        title: 'Contenus et propriété',
        paragraphs: [
          `Tu restes propriétaire de ce que tu publies. Tu autorises ${app} à l’afficher dans l’application et sur ses pages de partage, gratuitement et pour la durée de ta publication, et à le redimensionner pour l’affichage.`,
          `Le nom ${app}, son logo et l’application sont protégés : ils ne peuvent pas être copiés sans accord.`,
        ],
      },
      {
        title: 'Responsabilité',
        paragraphs: [
          `${app} héberge les contenus des utilisateurs et agit dès qu’un contenu manifestement illicite lui est signalé. ${app} ne garantit pas la qualité, la conformité ni la disponibilité des offres, ni le bon déroulement des ventes entre utilisateurs.`,
          'Le service peut être interrompu pour maintenance ou en cas de panne. Nous faisons le nécessaire pour le rétablir au plus vite.',
        ],
      },
      {
        title: 'Changements et droit applicable',
        paragraphs: [
          'Ces conditions peuvent évoluer. En cas de changement important, tu en es informé dans l’app avant son entrée en vigueur.',
          'Ces conditions sont soumises au droit français. En cas de litige, une solution amiable est recherchée en priorité ; à défaut, les tribunaux français sont compétents.',
        ],
      },
    ],
  };
}

export function buildPrivacy(f: LegalFacts): LegalDoc {
  const app = f.appName;
  const contact = f.contactEmail ?? missing('adresse e-mail de contact');
  return {
    title: 'Politique de confidentialité',
    updatedOn: f.updatedOn,
    sections: [
      {
        title: 'Qui est responsable de tes données',
        paragraphs: [`${f.publisherName ?? missing("nom de l'éditeur")}, ${f.publisherAddress ?? missing("adresse de l'éditeur")}, éditeur de ${app}. Pour toute question sur tes données : ${contact}.`],
      },
      {
        title: 'Les données que nous gardons',
        paragraphs: [
          'Compte : adresse e-mail (la tienne, ou celle de ton compte Apple ou Google) ou numéro de téléphone ; dates de création et de dernière connexion. Si tu choisis un mot de passe, il est conservé sous une forme brouillée que personne ne peut relire, nous compris.',
          'Profil : pseudo, nom affiché, photo, ville, rôle (client ou vendeur), code de parrainage.',
          'Boutique : nom, présentation, photos, ville, liens vers tes réseaux et ton site, livraison, moyens de paiement acceptés, statistiques (vues, abonnés).',
          'Contenus : annonces (textes, prix, photos, vidéos), messages et photos envoyées en message, avis, signalements, alertes de recherche.',
          'Activité : annonces aimées ou enregistrées, boutiques suivies, comptes bloqués, annonces vues (pour les statistiques des vendeurs), notifications reçues.',
          'Recherches : les mots que tu cherches sont comptés sans lien avec ton compte, pour savoir ce qui manque sur l’app. Ce décompte est gardé 90 jours.',
          'Appareil : jeton de notification si tu acceptes les notifications.',
          'Modération : décisions qui te concernent et tes contestations.',
          `Ta position précise n’est utilisée que si tu touches « Utiliser ma position » ou « Près de moi », pour trouver ta ville ou les offres autour de toi. Elle n’est pas enregistrée : seule la ville que tu choisis l’est.`,
          `${app} n’utilise ni publicité, ni outil de mesure d’audience, ni suivi d’une app à l’autre.`,
        ],
      },
      {
        title: 'Pourquoi, et sur quelle base',
        paragraphs: [
          'Faire fonctionner le service que tu utilises (compte, boutique, annonces, messages, avis, notifications) : exécution des conditions d’utilisation.',
          'Vérifier les annonces, traiter les signalements, prévenir les abus et la fraude, protéger l’envoi des SMS par un captcha : intérêt légitime à assurer la sécurité et la confiance sur ' + app + '.',
          'Statistiques des vendeurs (vues, abonnés) : intérêt légitime à aider les vendeurs à suivre leur activité.',
          'Position et notifications : ton accord, donné dans les réglages du téléphone et retirable à tout moment.',
          'Répondre aux demandes des autorités : obligation légale.',
        ],
      },
      {
        title: 'Qui y a accès',
        paragraphs: [
          'Les autres utilisateurs voient ce qui est public : profil, boutique, annonces, avis. Tes messages ne sont visibles que par la personne avec qui tu échanges, et par l’équipe de modération si un message est signalé.',
          'Nos sous-traitants, uniquement pour le service qu’ils nous rendent : Supabase (hébergement des données et des fichiers, serveurs à Paris), Twilio (envoi des SMS de connexion), Mux (stockage et lecture des vidéos), Expo (envoi des notifications), hCaptcha (captcha, quand il est activé), Apple et Google (si tu te connectes avec eux).',
          'Certains de ces sous-traitants sont situés aux États-Unis. Ces transferts sont encadrés par les garanties prévues par le RGPD (clauses contractuelles types de la Commission européenne ou cadre de protection des données UE–États-Unis).',
          'Tes données ne sont jamais vendues ni louées.',
        ],
      },
      {
        title: 'Combien de temps',
        paragraphs: [
          `Tant que ton compte existe. Si tu le supprimes, tout est effacé ${f.eraseAfterDays} jours plus tard : compte, profil, boutique, annonces, messages, conversations, photos et vidéos. Les décisions de modération sont gardées sans lien avec toi.`,
          'Notifications : 90 jours après leur lecture, 180 jours au plus. Jeton de notification : supprimé après 120 jours sans utilisation de l’app.',
          'Vidéos : supprimées quand l’annonce est supprimée, et 30 jours après la fin d’une annonce.',
        ],
      },
      {
        title: 'Tes droits',
        paragraphs: [
          'Tu peux accéder à tes données, les corriger, les effacer, les récupérer, t’opposer à un traitement fondé sur l’intérêt légitime, en demander la limitation et donner des directives sur leur sort après ton décès.',
          'Dans l’app : « Exporter mes données » te donne un fichier avec tout ce que nous gardons sur toi, et « Supprimer mon compte » lance l’effacement. Tu modifies ton profil et ta boutique à tout moment.',
          `Pour toute autre demande : ${contact}. Nous répondons sous un mois.`,
          'Si tu estimes que tes droits ne sont pas respectés, tu peux saisir la CNIL (cnil.fr).',
        ],
      },
      {
        title: 'Sécurité',
        paragraphs: [
          'Les échanges entre l’app et nos serveurs sont chiffrés. L’accès aux données est limité par des règles qui ne laissent chacun voir que ce qui le concerne. Les photos envoyées en message ne sont pas publiques.',
        ],
      },
      {
        title: 'Changements',
        paragraphs: ['Cette politique peut évoluer avec l’app. En cas de changement important, tu en es informé dans l’app.'],
      },
    ],
  };
}

/** Short public page Google Play asks for: how to delete one's account, even without the app. */
export function buildDeletion(f: LegalFacts): LegalDoc {
  const app = f.appName;
  return {
    title: `Supprimer ton compte ${app}`,
    updatedOn: f.updatedOn,
    sections: [
      {
        title: 'Depuis l’app',
        paragraphs: [
          `Ouvre ${app}, va dans Profil, puis Compte, puis « Supprimer mon compte ». Ton compte est masqué tout de suite et effacé pour de bon ${f.eraseAfterDays} jours plus tard, sauf si tu te reconnectes entre-temps.`,
        ],
      },
      {
        title: 'Sans l’app',
        paragraphs: [
          `Écris à ${f.contactEmail ?? missing('adresse e-mail de contact')} depuis n’importe quelle adresse, en indiquant l’adresse e-mail de ton compte Apple ou Google, ou son numéro de téléphone. Nous te demanderons de confirmer que le compte est bien le tien, puis nous le supprimons.`,
        ],
      },
      {
        title: 'Ce qui est effacé',
        paragraphs: ['Compte, profil, boutique, annonces, messages, conversations, avis écrits, photos et vidéos. Les décisions de modération sont gardées sans lien avec toi.'],
      },
    ],
  };
}
