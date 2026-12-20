import { describe, expect, it } from 'vitest';
import { groupesChronologie } from '../src/lib/chronologie';
import { libelleDateJalon, libelleJour, joursDepuis } from '../src/lib/dates';
import { nomFichier, pieceEnMarkdown } from '../src/lib/exportMarkdown';
import { accrocheBriefing, rendreMarkdown } from '../src/lib/markdown';
import { parametres } from '../src/services/api';
import type { Article, Jalon, Piece } from '../src/services/types';

describe('citations compactées', () => {
  const l = (nom: string, n: number) => `[${nom}](https://s${n}.com/a)`;
  it('garde à leur place jusqu’à trois sources', () => {
    const html = rendreMarkdown(`- Fait ${l('A', 1)}${l('B', 2)}${l('C', 3)}. Suite.`);
    expect(html).not.toContain('cites-plus');
    expect(html.match(/<a /g)).toHaveLength(3);
    expect(html).toContain('</a>. Suite.');
  });
  it('montre deux sources et cache le reste derrière « +N », sans doublon visible', () => {
    const html = rendreMarkdown(`- Fait ${l('Libération', 1)}${l('Al Jazeera', 2)}${l('Al Jazeera', 3)}${l('NYT', 4)}${l('FT', 5)}. Suite.`);
    const [visible, cache] = html.split('<span class="cites-suite" hidden>');
    expect(visible!.match(/<a /g)).toHaveLength(2);
    expect(visible).toContain('>+3</button>');
    // L'autre article d'Al Jazeera passe à la fin de la suite, numéroté.
    expect(cache).toMatch(/>NYT<\/a> <a [^>]*>FT<\/a> <a href="https:\/\/s3\.com\/a"[^>]*>Al Jazeera 2<\/a><\/span>\. Suite\./);
  });
  it('ne touche pas les sources regroupées en fin de puce', () => {
    const html = rendreMarkdown(`- Fait ${l('A', 1)}${l('B', 2)}${l('C', 3)}${l('D', 4)}.`, { sourcesEnFin: true });
    expect(html).not.toContain('cites-plus');
  });
});

describe('rendreMarkdown', () => {
  it('sépare les liens accolés pour qu’ils passent à la ligne', () => {
    expect(rendreMarkdown('Fait [A](https://a.fr)[B](https://b.fr).')).toContain('</a> <a ');
  });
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

  it('regroupe les sources en fin de puce, sans doublon ni espace avant la ponctuation', () => {
    const html = rendreMarkdown('- **Front** : recul [A](https://a.fr/1). Riposte [A](https://a.fr/1)[B](https://b.fr/2).', { sourcesEnFin: true });
    expect(html).toBe(
      '<ul>\n<li><strong>Front</strong> : recul. Riposte. <span class="sources"><a href="https://a.fr/1" target="_blank" rel="noopener noreferrer">A</a> <a href="https://b.fr/2" target="_blank" rel="noopener noreferrer">B</a></span></li>\n</ul>',
    );
  });

  it('regroupe les sources sans laisser passer de HTML', () => {
    const html = rendreMarkdown('Fait [<b>x</b>](https://a.fr/"onmouseover=x).', { sourcesEnFin: true });
    expect(html).not.toContain('<b>');
    expect(html).not.toMatch(/href="[^"]*"onmouseover/);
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

describe('groupesChronologie', () => {
  const j = (date: string) => ({ id: date, date }) as Jalon;
  it('regroupe les douze derniers mois puis chaque année plus ancienne, du plus récent au plus ancien', () => {
    const g = groupesChronologie([j('2026-11-10'), j('2026'), j('2025-12'), j('2025-11'), j('2025-03-01'), j('2022-02-24'), j('2022')], '2026-11-16');
    expect(g.map((x) => [x.libelle, x.jalons.map((y) => y.date)])).toEqual([
      ['12 derniers mois', ['2026-11-10', '2026', '2025-12']],
      ['2025', ['2025-11', '2025-03-01']],
      ['2022', ['2022-02-24', '2022']],
    ]);
  });
});

describe('lecture d’un article', () => {
  it('garde le corps de l’article en blocs de texte, sans le menu ni les scripts', async () => {
    const { estLArticle, extraireTexte, nombreDeMots } = await import('../src/lib/lecture');
    const html = `<html><head><title>T</title></head><body>
      <nav><a href="/">Accueil</a><a href="/monde">Monde</a></nav>
      <article>
        <h1>Frappes sur Nikopol</h1>
        ${Array.from({ length: 8 }, (_, i) => `<p>Point ${i} : la Russie a frappé des cibles dans sept régions au cours de la nuit, dont une voie ferrée à Nikopol, selon Kyiv.</p>`).join('')}
        <h2>Ce que dit Moscou</h2>
        <blockquote><p>Des cibles militaires seulement.</p></blockquote>
        <ul><li>Premier point</li><li>Second point</li></ul>
        <script>alert(1)</script>
      </article></body></html>`;
    const lu = extraireTexte(html, 'https://exemple.org/a');
    const blocs = lu.blocs;
    expect(estLArticle('Frappes russes sur Nikopol et sept régions', lu)).toBe(true);
    expect(estLArticle('Le Sénat bloque le budget de la défense', lu)).toBe(false);
    expect(blocs.some((b) => b.type === 'intertitre' && b.texte === 'Ce que dit Moscou')).toBe(true);
    expect(blocs).toContainEqual({ type: 'citation', texte: 'Des cibles militaires seulement.' });
    expect(blocs.filter((b) => b.type === 'puce')).toHaveLength(2);
    expect(blocs.some((b) => b.texte.includes('alert') || b.texte.includes('Accueil'))).toBe(false);
    expect(nombreDeMots(blocs)).toBeGreaterThan(100);
  });
});
