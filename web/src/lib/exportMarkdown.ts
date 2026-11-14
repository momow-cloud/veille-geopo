import type { Article, Note, Piece } from '@/services/types';

/** Export neutre d'une pièce, collable partout (blog, Substack, LinkedIn…). */
export function pieceEnMarkdown(piece: Piece, articles: Article[], notes: Note[], options = { notes: false }): string {
  const parties: string[] = [`# ${piece.titre}`];
  if (piece.brouillon.trim()) parties.push(piece.brouillon.trim());
  else if (piece.these.trim()) parties.push(`> ${piece.these.trim()}`);
  if (options.notes && notes.length) {
    parties.push('## Notes', notes.map((n) => `- ${n.texte.replace(/\n+/g, ' ')}`).join('\n'));
  }
  if (articles.length) {
    const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    parties.push(
      '## Sources',
      articles.map((a) => `- ${a.sourceNom}, « ${a.titre} », ${date(a.publieLe)}. ${a.url}`).join('\n'),
    );
  }
  return `${parties.join('\n\n')}\n`;
}

export function nomFichier(titre: string): string {
  const base = titre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${base || 'analyse'}.md`;
}

export function telecharger(nom: string, contenu: string, type = 'text/markdown;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const lien = Object.assign(document.createElement('a'), { href: url, download: nom });
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
