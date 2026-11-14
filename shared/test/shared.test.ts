import { describe, expect, it } from 'vitest';
import {
  appelerGemini,
  classer,
  extrait,
  idArticle,
  normaliserUrl,
  promptBriefing,
  retirerSection,
  requeteFts,
  resoudreReferences,
  texteBrut,
} from '../src/index.ts';

describe('normaliserUrl', () => {
  it('retire le pistage, le fragment, le www et le slash final', () => {
    expect(
      normaliserUrl('http://www.Lemonde.fr/international/article/x.html/?utm_source=rss&xtor=RSS-3208#foo'),
    ).toBe('https://lemonde.fr/international/article/x.html');
  });
  it('garde les paramètres utiles et les trie', () => {
    expect(normaliserUrl('https://ex.org/a?id=3&b=1&utm_medium=x')).toBe('https://ex.org/a?b=1&id=3');
  });
});

describe('idArticle', () => {
  it('donne le même identifiant pour deux variantes de la même URL', async () => {
    const a = await idArticle('https://www.ex.org/a?utm_source=x');
    const b = await idArticle('http://ex.org/a/');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('extrait', () => {
  it('nettoie le HTML et les entités', () => {
    expect(texteBrut('<p>L&rsquo;Iran &amp; l&#8217;AIEA</p><script>x()</script>')).toBe('L’Iran & l’AIEA');
  });
  it('tronque plus court pour une source payante', () => {
    const long = 'mot '.repeat(400);
    expect(extrait(long, true).length).toBeLessThanOrEqual(301);
    expect(extrait(long, false).length).toBeLessThanOrEqual(601);
    expect(extrait(long, true).endsWith('…')).toBe(true);
  });
});

describe('classer', () => {
  it('reconnaît régions et thèmes en français et en anglais', () => {
    const c = classer('Frappes de drones russes sur Kyiv, l’OTAN réunie à Bruxelles');
    expect(c.regions).toEqual(expect.arrayContaining(['russie-eurasie', 'europe']));
    expect(c.themes).toEqual(expect.arrayContaining(['conflits-defense']));
    const d = classer('IAEA says Iran expanded uranium enrichment at Fordow');
    expect(d.regions).toContain('moyen-orient');
    expect(d.themes).toEqual(expect.arrayContaining(['nucleaire', 'energie-ressources']));
  });
  it('ne confond pas « un » article et l’ONU, ni « eu » participe et l’UE', () => {
    const c = classer('Il a eu un entretien avec un ami');
    expect(c.regions).toEqual([]);
    expect(c.themes).not.toContain('droit-onu');
    expect(classer('Le Conseil de sécurité de l’ONU et l’UE').themes).toContain('droit-onu');
    expect(classer('Sommet UE-Chine').regions).toEqual(expect.arrayContaining(['europe', 'asie-est']));
  });
  it('n’attrape pas un mot qui commence pareil', () => {
    expect(classer('Les importantes réformes du Mali').themes).not.toContain('economie-sanctions');
    expect(classer('A malicious actor in Indiana').regions).toEqual([]);
  });
  it('ajoute les régions imposées par la source', () => {
    expect(classer('Analyse hebdomadaire', ['afrique']).regions).toEqual(['afrique']);
  });
});

describe('requeteFts', () => {
  it('transforme une saisie en requête sûre', () => {
    expect(requeteFts('mer Rouge')).toBe('"mer"* AND "Rouge"*');
    expect(requeteFts('"mer Rouge" -Houthis')).toBe('"mer Rouge" NOT "Houthis"*');
    expect(requeteFts('a " ) OR')).toBe('"OR"*');
    expect(requeteFts('  ')).toBeNull();
  });
});

describe('prompts', () => {
  const articles = [
    { id: '1', source: 'RFI', url: 'https://rfi.fr/1', titre: 'T1', resume: 'R1', publieLe: '2026-11-14T08:00:00Z' },
    { id: '2', source: 'BBC', url: 'https://bbc.co.uk/2', titre: 'T2', resume: '', publieLe: '2026-11-14T09:00:00Z' },
  ];
  it('numérote les articles et résout les références, en supprimant les inventées', () => {
    const p = promptBriefing({ date: '2026-11-14', articles, dossiers: [] });
    expect(p.message).toContain('[a1] (RFI');
    expect(resoudreReferences('Fait [a1][a2]. Autre [a1, a2]. Faux [a9].', p.refs)).toBe(
      'Fait [RFI](https://rfi.fr/1)[BBC](https://bbc.co.uk/2). Autre [RFI](https://rfi.fr/1) [BBC](https://bbc.co.uk/2). Faux.',
    );
  });
});

describe('briefing sans dossier', () => {
  const articles = [{ id: '1', source: 'RFI', url: 'https://rfi.fr/1', titre: 'T1', resume: '', publieLe: '2026-11-14T08:00:00Z' }];
  it('ne demande pas de section « Dossiers suivis » quand il n’y en a aucun', () => {
    const sans = promptBriefing({ date: '2026-11-14', articles, dossiers: [] });
    expect(sans.systeme).not.toContain('## Dossiers suivis');
    expect(sans.systeme).toContain('AUCUN dossier');
    expect(sans.message).not.toContain('Dossiers suivis');
    const avec = promptBriefing({ date: '2026-11-14', articles, dossiers: [{ id: 'd1', titre: 'Sahel', motsCles: ['sahel'], etat: 'Retrait français acté.' }] });
    expect(avec.systeme).toContain('## Dossiers suivis');
    expect(avec.message).toContain('### Sahel');
  });
  it('retire une section inventée, séparateur compris', () => {
    const texte = '## L\'essentiel\n* a\n\n---\n\n## Dossiers suivis\n### Inventé\n- x\n\n---\n\n## Signaux faibles\n* b';
    expect(retirerSection(texte, 'Dossiers suivis')).toBe('## L\'essentiel\n* a\n\n---\n\n## Signaux faibles\n* b');
    expect(retirerSection('## A\nx', 'Dossiers suivis')).toBe('## A\nx');
  });
});

describe('appelerGemini', () => {
  it('passe au modèle suivant en cas de quota épuisé', async () => {
    const appels: string[] = [];
    const faux: typeof fetch = async (url) => {
      appels.push(String(url));
      if (String(url).includes('modele-a')) return new Response('{"error":{"message":"quota"}}', { status: 429 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }));
    };
    const r = await appelerGemini({ cle: 'k', modeles: ['modele-a', 'modele-b'], systeme: 's', message: 'm', fetch: faux });
    expect(r).toEqual({ texte: 'ok', modele: 'modele-b' });
    expect(appels).toHaveLength(2);
  });
  it('s’arrête net sur une clé invalide', async () => {
    const faux: typeof fetch = async () => new Response('{}', { status: 403 });
    await expect(
      appelerGemini({ cle: 'k', modeles: ['a', 'b'], systeme: 's', message: 'm', fetch: faux }),
    ).rejects.toThrow(/a : HTTP 403/);
  });
});

describe('sigles anglais', () => {
  it('« US » en majuscules compte, « us » pronom non', () => {
    expect(classer('Migrant caravan heads to US from Mexico').regions).toContain('amerique-nord');
    expect(classer('Let us talk about it').regions).toEqual([]);
  });
});
