import { describe, expect, it } from 'vitest';
import { libelleDateJalon, libelleJour, joursDepuis } from '../src/lib/dates';
import { nomFichier, pieceEnMarkdown } from '../src/lib/exportMarkdown';
import { accrocheBriefing, rendreMarkdown } from '../src/lib/markdown';
import { parametres } from '../src/services/api';
import type { Article, Piece } from '../src/services/types';

describe('rendreMarkdown', () => {
  it('met en forme titres, listes, gras et liens', () => {
    const html = rendreMarkdown('## L’essentiel\n- **Iran** : frappe [RFI](https://rfi.fr/a)\n- second\n\nParagraphe *nuancé*.');
    expect(html).toContain('<h2>L’essentiel</h2>');
    expect(html).toContain('<ul>\n<li><strong>Iran</strong> : frappe <a href="https://rfi.fr/a" target="_blank" rel="noopener noreferrer">RFI</a></li>');
    expect(html).toContain('<p>Paragraphe <em>nuancé</em>.</p>');
  });

  it('neutralise tout HTML et les liens non http', () => {
    const html = rendreMarkdown('<img src=x onerror=alert(1)> [piège](javascript:alert(1)) [ok](https://a.fr/"onmouseover=x)');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('&lt;img');
    expect(html).not.toMatch(/href="[^"]*"onmouseover/);
  });

  it('gère les listes numérotées et les continuations', () => {
    const html = rendreMarkdown('1. Un\n2. Deux\n   suite');
    expect(html).toBe('<ol>\n<li>Un</li>\n<li>Deux suite</li>\n</ol>');
  });
});

describe('export Markdown', () => {
  const piece: Piece = {
    id: 'p', titre: 'Le Sahel après la France', these: 'Thèse', statut: 'redaction', articleIds: ['a'],
    brouillon: '## Introduction\nTexte.', publieLe: null, lien: '', creeLe: '', majLe: '',
  };
  const article: Article = {
    id: 'a', sourceId: 'rfi', sourceNom: 'RFI', url: 'https://rfi.fr/a', titre: 'Titre', resume: '',
    publieLe: '2026-11-14T08:00:00Z', regions: [], themes: [], payant: false, favori: false,
    sujetId: null, apport: null, redondant: false,
  };
  it('produit le brouillon puis les sources', () => {
    const md = pieceEnMarkdown(piece, [article], []);
    expect(md).toBe('# Le Sahel après la France\n\n## Introduction\nTexte.\n\n## Sources\n\n- RFI, « Titre », 14 novembre 2026. https://rfi.fr/a\n');
  });
  it('donne un nom de fichier propre', () => {
    expect(nomFichier('Le Sahel : après la France ?')).toBe('le-sahel-apres-la-france.md');
  });
});

describe('divers', () => {
  it('libellés de jour relatifs', () => {
    const maintenant = new Date('2026-11-14T10:00:00Z');
    expect(libelleJour('2026-11-14T07:00:00Z', maintenant)).toBe('Aujourd’hui');
    expect(libelleJour('2026-11-13T20:00:00Z', maintenant)).toBe('Hier');
    expect(libelleJour('2026-11-11T12:00:00Z', maintenant)).toBe('Mercredi 11 novembre');
  });
  it('construit les paramètres du fil', () => {
    expect(parametres({ q: ' iran ', regions: ['moyen-orient', 'europe'], favoris: true }, 'x|y')).toBe(
      '?q=iran&regions=moyen-orient%2Ceurope&favoris=1&avant=x%7Cy',
    );
    expect(parametres({})).toBe('');
  });
});

describe('joursDepuis', () => {
  it('compte les jours entiers écoulés', () => {
    const t = Date.parse('2026-11-14T12:00:00Z');
    expect(joursDepuis('2026-11-14T02:00:00Z', t)).toBe(0);
    expect(joursDepuis('2026-11-13T11:00:00Z', t)).toBe(1);
    expect(joursDepuis('2026-11-09T12:00:00Z', t)).toBe(5);
    expect(joursDepuis('2026-11-15T12:00:00Z', t)).toBe(0);
  });
});

describe('accrocheBriefing', () => {
  it('prend la première ligne de texte, sans titres ni balises', () => {
    expect(accrocheBriefing('# Briefing\n\n---\n- **Ukraine** : le [plan](https://x.fr) avance.\nSuite')).toBe('Ukraine : le plan avance.');
  });
  it('coupe proprement les lignes trop longues', () => {
    const texte = accrocheBriefing('a '.repeat(200), 20);
    expect(texte.length).toBeLessThanOrEqual(20);
    expect(texte.endsWith('…')).toBe(true);
  });
});

describe('libelleDateJalon', () => {
  it('écrit la date à sa précision', () => {
    expect(libelleDateJalon('2018')).toBe('2018');
    expect(libelleDateJalon('2022-02')).toBe('février 2022');
    expect(libelleDateJalon('2022-02-24')).toBe('24 février 2022');
    expect(libelleDateJalon('2023-10-01')).toBe('1er octobre 2023');
  });
});
