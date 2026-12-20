import { Readability } from '@mozilla/readability';

/** Un paragraphe du texte lu. Que du texte : rien du HTML du site n'est injecté dans la page. */
export interface Bloc {
  type: 'p' | 'intertitre' | 'citation' | 'puce';
  texte: string;
}

const BLOCS = 'p, h1, h2, h3, h4, h5, h6, blockquote, li, pre, figcaption';

/** Extrait le corps de l'article (Readability, comme le mode lecture de Firefox), en blocs de texte. */
export function extraireTexte(html: string, url: string): { titre: string; blocs: Bloc[] } {
  // DOMParser donne un document inerte : ni script exécuté, ni image chargée.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const base = doc.createElement('base');
  base.href = url;
  doc.head.append(base);
  const lu = new Readability(doc, { charThreshold: 300 }).parse();
  if (!lu?.content) return { titre: '', blocs: [] };
  const corps = new DOMParser().parseFromString(lu.content, 'text/html').body;
  const blocs: Bloc[] = [];
  for (const el of corps.querySelectorAll(BLOCS)) {
    // Un bloc dans un autre (p dans blockquote, p dans li) : le parent porte déjà son texte.
    if (el.parentElement?.closest(BLOCS)) continue;
    const texte = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!texte || texte === blocs.at(-1)?.texte) continue;
    const balise = el.tagName.toLowerCase();
    const type: Bloc['type'] = /^h\d$/.test(balise) ? 'intertitre' : balise === 'blockquote' ? 'citation' : balise === 'li' ? 'puce' : 'p';
    blocs.push({ type, texte });
  }
  if (blocs.length === 0 && lu.textContent?.trim()) {
    for (const morceau of lu.textContent.split(/\n\s*\n/)) {
      const texte = morceau.replace(/\s+/g, ' ').trim();
      if (texte) blocs.push({ type: 'p', texte });
    }
  }
  return { titre: lu.title ?? '', blocs };
}

const motsPleins = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((m) => m.length >= 4),
  );

/**
 * La page lue est-elle bien l'article ? Certains sites renvoient les robots vers leur page d'accueil :
 * on exige qu'au moins un tiers des mots pleins du titre du flux se retrouvent dans le titre ou le début du texte.
 */
export function estLArticle(titreFlux: string, lu: { titre: string; blocs: Bloc[] }): boolean {
  const attendus = motsPleins(titreFlux);
  if (attendus.size === 0) return lu.blocs.length > 0;
  const trouves = motsPleins(`${lu.titre} ${lu.blocs.slice(0, 6).map((b) => b.texte).join(' ')}`);
  let communs = 0;
  for (const m of attendus) if (trouves.has(m)) communs++;
  return communs / attendus.size >= 1 / 3;
}

export function nombreDeMots(blocs: Bloc[]): number {
  return blocs.reduce((n, b) => n + b.texte.split(' ').length, 0);
}
