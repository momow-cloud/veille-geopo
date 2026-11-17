/**
 * Rendu Markdown minimal et sûr pour les briefings et les sorties de l'atelier.
 * Tout le texte est échappé AVANT la mise en forme : le modèle ne peut pas
 * injecter de HTML. Seuls les liens http(s) sont acceptés.
 *
 * Pris en charge : ## et ### titres, listes à puces et numérotées, paragraphes,
 * **gras**, *italique*, `code`, [liens](https://…).
 *
 * Option `sourcesEnFin` : les liens d'un paragraphe ou d'une puce (des citations de source) sont
 * retirés du texte et regroupés, sans doublon, à la fin de ce paragraphe ou de cette puce.
 */

export interface OptionsMarkdown {
  sourcesEnFin?: boolean;
}

const LIEN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function echapper(texte: string): string {
  return texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const lien = (texte: string, url: string) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${texte}</a>`;

/** Retire les liens du texte et les rend en une ligne de sources à la fin. */
function avecSourcesEnFin(texte: string): string {
  const vus = new Map<string, string>();
  const nu = texte
    .replace(/\s*\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t: string, url: string) => {
      if (!vus.has(url)) vus.set(url, t);
      return '';
    })
    .replace(/\s+([.,)])/g, '$1');
  const html = enLigne(nu);
  if (!vus.size) return html;
  const liens = [...vus].map(([url, t]) => lien(echapper(t), echapper(url)));
  return `${html} <span class="sources">${liens.join('')}</span>`;
}

function enLigne(texte: string): string {
  return echapper(texte)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(LIEN, (_, t: string, url: string) => lien(t, url))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
}

export function rendreMarkdown(source: string, options: OptionsMarkdown = {}): string {
  const ligneHtml = options.sourcesEnFin ? avecSourcesEnFin : enLigne;
  const lignes = source.replace(/\r\n?/g, '\n').split('\n');
  const html: string[] = [];
  let liste: 'ul' | 'ol' | null = null;
  let paragraphe: string[] = [];

  const fermerParagraphe = () => {
    if (paragraphe.length) html.push(`<p>${ligneHtml(paragraphe.join(' '))}</p>`);
    paragraphe = [];
  };
  const fermerListe = () => {
    if (liste) html.push(`</${liste}>`);
    liste = null;
  };

  for (const brute of lignes) {
    const ligne = brute.trimEnd();
    const titre = /^(#{1,4})\s+(.*)$/.exec(ligne);
    const puce = /^\s*[-*•]\s+(.*)$/.exec(ligne);
    const numero = /^\s*\d+[.)]\s+(.*)$/.exec(ligne);

    if (!ligne.trim()) {
      fermerParagraphe();
      fermerListe();
    } else if (titre) {
      fermerParagraphe();
      fermerListe();
      const niveau = Math.min(Math.max(titre[1]!.length, 2), 3);
      html.push(`<h${niveau}>${enLigne(titre[2]!)}</h${niveau}>`);
    } else if (puce || numero) {
      fermerParagraphe();
      const type = puce ? 'ul' : 'ol';
      if (liste !== type) {
        fermerListe();
        html.push(`<${type}>`);
        liste = type;
      }
      html.push(`<li>${ligneHtml((puce ?? numero)![1]!)}</li>`);
    } else if (liste && /^\s{2,}/.test(brute)) {
      // Suite d'un élément de liste sur la ligne suivante.
      const dernier = html.pop() ?? '<li></li>';
      html.push(dernier.replace(/<\/li>$/, ` ${enLigne(ligne.trim())}</li>`));
    } else {
      fermerListe();
      paragraphe.push(ligne.trim());
    }
  }
  fermerParagraphe();
  fermerListe();
  // Deux liens accolés ([A](…)[B](…)) n'offrent aucun point de coupure : sur téléphone, les
  // étiquettes de source débordaient de l'écran. Une espace entre elles permet le retour à la ligne.
  return html.join('\n').replace(/<\/a><a /g, '</a> <a ');
}

/** Première phrase utile d'un briefing en Markdown (sans titres ni balises). */
export function accrocheBriefing(contenu: string, max = 220): string {
  const ligne =
    contenu
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#') && !/^[-*_]{3,}$/.test(l)) ?? '';
  const texte = ligne
    .replace(/^[-*>]\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .trim();
  return texte.length > max ? `${texte.slice(0, max - 1).trimEnd()}…` : texte;
}
