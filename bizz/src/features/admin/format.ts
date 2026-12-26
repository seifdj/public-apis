/** Dates of the admin screens, in French: "4 déc. 2026", "4 décembre 2026 à 14:05". */
export const shortDate = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
export const longDate = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
export const dateTime = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
/** Is this date still to come? */
export const isFuture = (iso: string | null | undefined) => !!iso && new Date(iso).getTime() > Date.now();
