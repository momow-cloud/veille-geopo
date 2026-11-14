export const maintenantIso = (): string => new Date().toISOString();

export const nouvelId = (): string => crypto.randomUUID();

/** ",europe,asie-est," ↔ ["europe", "asie-est"] */
export const versListe = (valeur: string): string[] => valeur.split(',').filter(Boolean);
export const depuisListe = (liste: readonly string[]): string => `,${liste.join(',')},`;

export function jsonListe(valeur: string | null | undefined): string[] {
  try {
    const v = JSON.parse(valeur ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
