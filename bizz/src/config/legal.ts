/**
 * Facts the legal texts depend on (CGU, politique de confidentialité, mentions légales).
 * Every `null` is shown as « [à compléter : ...] » and keeps the « Version provisoire » banner on.
 * No import: also read by `scripts/legal/build-pages.ts` (plain Node) to write the public web pages.
 */
export const LEGAL = {
  /** Publisher (éditeur): a person or a company. */
  publisherName: null as string | null,
  /** « entrepreneur individuel », « SAS au capital de ... », etc. */
  publisherStatus: null as string | null,
  publisherAddress: null as string | null,
  /** SIREN or RCS, when there is one. */
  publisherRegistration: null as string | null,
  /** Directeur de la publication: the person responsible for the content of the service. */
  publicationDirector: null as string | null,
  /** Contact for everything (support, personal data, illegal content). */
  contactEmail: null as string | null,
  /** Médiateur de la consommation (compulsory once paid features are sold to consumers). */
  mediator: null as string | null,
  /** Proposed on 2026-12-06, to be confirmed by the owner. */
  minAgeToUse: 15,
  minAgeToSell: 18,
  /** Must match `private.erase_after_days()` (migration 0044). */
  eraseAfterDays: 30,
  /** Date shown as « Dernière mise à jour ». */
  updatedOn: '25 décembre 2026',
} as const;

export const LEGAL_IS_DRAFT = [LEGAL.publisherName, LEGAL.publisherAddress, LEGAL.publicationDirector, LEGAL.contactEmail].some((v) => v === null);
