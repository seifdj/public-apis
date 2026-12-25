import type { Audience } from '@/lib/database.types';
import type { ShopKind } from '@/lib/shopKinds';

/**
 * « Recherche rapide » (2026-12-24): a search made by answering two or three questions with big buttons instead
 * of typing, for someone in a hurry (« on est en voiture, on cherche où manger »). Each quick search is a short
 * list of questions; every answer is a change of the ordinary search filters, so the results screen is the usual one.
 */
export type QuickKey = 'eat' | 'sneakers' | 'cake';
export const QUICK_KEYS: readonly QuickKey[] = ['eat', 'sneakers', 'cake'];

export type QuickQuestionId = 'kind' | 'detail' | 'audience' | 'budget' | 'how';

/** What the questions need to know about a category or a sub-category (a row of `categories`). */
export interface QuickCategory {
  id: number;
  slug: string;
  label: string;
  parent_id: number | null;
  sort_order: number;
}

/** The filters a quick search can set. */
export interface QuickPatch {
  categoryId: number | null;
  subcategoryId: number | null;
  audience: Audience | null;
  priceMaxCents: number | null;
  deliveryOnly: boolean;
  shopKind: ShopKind | null;
}

export interface QuickOption {
  /** Stable name of the answer: a category slug, or 'any', 'women', 'delivery', 'max-50'… */
  key: string;
  /** Category and sub-category answers carry their own name; the others are worded by the screen. */
  label?: string;
  /** « Moins de 50 € »: the amount, in euros. */
  euros?: number;
  patch: Partial<QuickPatch>;
}

export interface QuickQuestion {
  id: QuickQuestionId;
  options: QuickOption[];
  /** The answer in force: the one chosen, or the first when nothing (or something no longer offered) is chosen. */
  selected: string;
}

export type QuickAnswers = Partial<Record<QuickQuestionId, string>>;

interface QuickDefinition {
  /** Category slugs. Several: the first question asks which. */
  categories: readonly string[];
  /** A sub-category that is the whole point of the search (« Baskets »): no « lequel ? » question then. */
  subcategory?: string;
  audience?: boolean;
  /** « Moins de N € » choices. */
  budgets?: readonly number[];
  hows: readonly ('delivery' | 'store')[];
}

const DEFINITIONS: Record<QuickKey, QuickDefinition> = {
  eat: { categories: ['snack', 'restaurant', 'traiteur'], hows: ['delivery', 'store'] },
  sneakers: { categories: ['fashion'], subcategory: 'fashion-sneakers', audience: true, budgets: [50, 80, 120], hows: ['delivery'] },
  cake: { categories: ['food'], hows: ['delivery'] },
};

/** The categories a quick search looks in, by id (« Où manger ? » draws its dishes from them). */
export function quickCategoryIds(key: QuickKey, categories: readonly QuickCategory[]): number[] {
  return kindsOf(DEFINITIONS[key], categories).map((c) => c.id);
}

/** A question never offers more answers than fit in two rows of buttons. */
const MAX_DETAILS = 6;

const ANY: QuickOption = { key: 'any', patch: {} };

/** The categories of a quick search that still exist, in the order they are offered. */
function kindsOf(definition: QuickDefinition, categories: readonly QuickCategory[]): QuickCategory[] {
  return definition.categories.map((slug) => categories.find((c) => c.slug === slug)).filter((c): c is QuickCategory => !!c);
}

function question(id: QuickQuestionId, options: QuickOption[], answers: QuickAnswers): QuickQuestion {
  const chosen = answers[id];
  return { id, options, selected: options.some((o) => o.key === chosen) ? chosen! : options[0]!.key };
}

/**
 * The questions of a quick search, given the answers so far (the « lequel ? » question follows the kind chosen).
 * Categories are looked up by slug: one that was switched off is left out, and with none left there is no question.
 */
export function quickQuestions(key: QuickKey, categories: readonly QuickCategory[], subcategories: readonly QuickCategory[], answers: QuickAnswers): QuickQuestion[] {
  const definition = DEFINITIONS[key];
  const kinds = kindsOf(definition, categories);
  if (kinds.length === 0) return [];
  const questions: QuickQuestion[] = [];

  let category = kinds[0]!;
  if (kinds.length > 1) {
    const kind = question(
      'kind',
      kinds.map((c) => ({ key: c.slug, label: c.label, patch: { categoryId: c.id } })),
      answers,
    );
    questions.push(kind);
    category = kinds.find((c) => c.slug === kind.selected)!;
  }

  if (!definition.subcategory) {
    const details = subcategories
      .filter((s) => s.parent_id === category.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .slice(0, MAX_DETAILS);
    if (details.length > 0) questions.push(question('detail', [ANY, ...details.map((s) => ({ key: s.slug, label: s.label, patch: { subcategoryId: s.id } }))], answers));
  }
  if (definition.audience) {
    questions.push(question('audience', [ANY, { key: 'women', patch: { audience: 'women' } }, { key: 'men', patch: { audience: 'men' } }], answers));
  }
  if (definition.budgets) {
    questions.push(question('budget', [ANY, ...definition.budgets.map((euros) => ({ key: `max-${euros}`, euros, patch: { priceMaxCents: euros * 100 } }))], answers));
  }
  const hows: QuickOption[] = definition.hows.map((how) => (how === 'delivery' ? { key: 'delivery', patch: { deliveryOnly: true } } : { key: 'store', patch: { shopKind: 'store' } }));
  questions.push(question('how', [ANY, ...hows], answers));
  return questions;
}

/** The search filters the answers add up to. Null when the quick search has no category left to look in. */
export function quickPatch(key: QuickKey, categories: readonly QuickCategory[], subcategories: readonly QuickCategory[], answers: QuickAnswers): QuickPatch | null {
  const definition = DEFINITIONS[key];
  const questions = quickQuestions(key, categories, subcategories, answers);
  if (questions.length === 0) return null;
  const first = kindsOf(definition, categories)[0];
  const fixed = definition.subcategory ? subcategories.find((s) => s.slug === definition.subcategory) : undefined;
  const patch: QuickPatch = { categoryId: first?.id ?? null, subcategoryId: fixed?.id ?? null, audience: null, priceMaxCents: null, deliveryOnly: false, shopKind: null };
  for (const q of questions) Object.assign(patch, q.options.find((o) => o.key === q.selected)?.patch);
  return patch;
}

/** How many questions the card of a quick search announces. */
export function quickQuestionCount(key: QuickKey, categories: readonly QuickCategory[], subcategories: readonly QuickCategory[]): number {
  return quickQuestions(key, categories, subcategories, {}).length;
}
