import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { fichierSourcesSchema, type Source } from '@veille/shared';

export const CHEMIN_SOURCES = fileURLToPath(new URL('../../config/sources.yaml', import.meta.url));

export function lireSourcesTexte(texte: string): Source[] {
  const resultat = fichierSourcesSchema.safeParse(parse(texte));
  if (!resultat.success) {
    const details = resultat.error.issues.map((i) => `  - ${i.path.join('.')} : ${i.message}`).join('\n');
    throw new Error(`config/sources.yaml invalide :\n${details}`);
  }
  const ids = new Set<string>();
  for (const s of resultat.data.sources) {
    if (ids.has(s.id)) throw new Error(`config/sources.yaml : identifiant en double « ${s.id} »`);
    ids.add(s.id);
  }
  return resultat.data.sources;
}

export async function lireSources(chemin = CHEMIN_SOURCES): Promise<Source[]> {
  return lireSourcesTexte(await readFile(chemin, 'utf8'));
}
