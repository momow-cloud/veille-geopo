/** Fonctions pures sur le texte et les URL. Aucune dépendance, aucun I/O. */

/** Minuscules sans accents. Conserve la longueur pour les caractères précomposés. */
export function replierAccents(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, ' ')
    .toLowerCase();
}

const PARAMS_PISTAGE = /^(utm_|xtor|at_|ns_|fbclid|gclid|mc_|ref$|ref_|cmpid|ito|src$|origin$|amp$)/i;

/**
 * URL à garder et à afficher : sans pistage ni fragment, en https, mais avec son hôte (www) et
 * son slash final tels que le site les publie. archive.ph ne retrouve une page que par son
 * adresse exacte.
 */
export function nettoyerUrl(brute: string): string {
  const url = new URL(brute.trim());
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  url.protocol = 'https:';
  for (const cle of [...url.searchParams.keys()]) {
    if (PARAMS_PISTAGE.test(cle)) url.searchParams.delete(cle);
  }
  return url.toString();
}

/** URL canonique, pour l'identifiant : en plus, sans www ni slash final, paramètres triés. */
export function normaliserUrl(brute: string): string {
  const url = new URL(nettoyerUrl(brute));
  url.hostname = url.hostname.replace(/^www\./, '');
  url.searchParams.sort();
  let texte = url.toString();
  if (texte.endsWith('/') && url.pathname !== '/') texte = texte.slice(0, -1);
  return texte;
}

/** Identifiant stable d'un article : 16 caractères hexadécimaux du SHA-256 de l'URL canonique. */
export async function idArticle(url: string): Promise<string> {
  const octets = new TextEncoder().encode(normaliserUrl(url));
  const empreinte = await crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(empreinte)]
    .slice(0, 8)
    .map((o) => o.toString(16).padStart(2, '0'))
    .join('');
}

const ENTITES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘',
  rdquo: '”', ldquo: '“', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»',
  eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ecirc: 'ê',
};

/** Retire les balises HTML et décode les entités courantes. */
export function texteBrut(html: string): string {
  return html
    .replace(/<(script|style|figure|figcaption)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (tout, nom: string) => ENTITES[nom.toLowerCase()] ?? tout)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrait court et propre. On ne stocke jamais le texte intégral d'un article :
 * 600 caractères au plus, 300 pour une source payante.
 */
export function extrait(html: string, payant: boolean): string {
  const max = payant ? 300 : 600;
  const texte = texteBrut(html);
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max);
  const dernierEspace = coupe.lastIndexOf(' ');
  return `${coupe.slice(0, dernierEspace > max * 0.6 ? dernierEspace : max).trimEnd()}…`;
}

/**
 * Transforme une saisie libre en requête FTS5 sûre :
 * chaque mot devient un préfixe entre guillemets ; « - » devant un mot l'exclut.
 * Renvoie null si rien d'exploitable.
 */
export function requeteFts(saisie: string): string | null {
  const termes: string[] = [];
  const exclus: string[] = [];
  for (const brut of saisie.match(/-?"[^"]+"|-?[^\s"]+/g) ?? []) {
    const negatif = brut.startsWith('-');
    const phrase = brut.replace(/^-/, '').startsWith('"');
    const mot = brut.replace(/^-/, '').replace(/"/g, '').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim();
    if (mot.length < 2) continue;
    const terme = phrase ? `"${mot}"` : `"${mot}"*`;
    (negatif ? exclus : termes).push(terme);
  }
  if (termes.length === 0) return null;
  const base = termes.join(' AND ');
  return exclus.length ? `${base} NOT ${exclus.join(' NOT ')}` : base;
}

/** Date du jour au format AAAA-MM-JJ dans le fuseau de Paris. */
export function dateParis(date = new Date()): string {
  return new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
