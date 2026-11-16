import { describe, expect, it } from 'vitest';
import { appliquerReponse, planifier, planifierTri, sujetsLies, verdictsTri, type ArticleContexteSujet } from '../src/sujets.ts';

const h = (heures: number) => new Date(Date.UTC(2026, 10, 14, heures)).toISOString();
const art = (id: string, sourceId: string, titre: string, heures: number, extra: Partial<ArticleContexteSujet> = {}): ArticleContexteSujet => ({
  id,
  sourceId,
  source: sourceId.toUpperCase(),
  titre,
  resume: '',
  publieLe: h(heures),
  sujetId: null,
  apport: null,
  apportLe: null,
  ...extra,
});

describe('planifier', () => {
  it('crée le sujet, garde le fondateur comme connu et demande les suivants', () => {
    const plan = planifier({
      articles: [
        art('a', 'bbc', 'Hungary seizes $20m cash buried in forests in corruption probe', 1),
        art('b', 'guardian', 'Hungary corruption probe: $20m cash found buried in forests', 2),
        art('c', 'dw', 'Microsoft outage hits Outlook and Teams worldwide', 2),
      ],
      sujets: [],
    });
    expect(plan.entrant.sujets).toEqual([{ id: 'a', titre: null }]);
    expect(plan.entrant.attributions).toContainEqual({ articleId: 'b', sujetId: 'a' });
    expect(plan.entrant.attributions).toContainEqual({ articleId: 'c', sujetId: 'c' });
    expect(plan.aEvaluer).toHaveLength(1);
    expect(plan.aEvaluer[0]?.connus.map((a) => a.id)).toEqual(['a']);
    expect(plan.aEvaluer[0]?.nouveaux.map((a) => a.id)).toEqual(['b']);
  });

  it('ne redemande pas un article déjà évalué', () => {
    const plan = planifier({
      articles: [
        art('a', 'bbc', 'Titre A', 1, { sujetId: 'a' }),
        art('b', 'ft', 'Titre B', 2, { sujetId: 'a', apportLe: h(3), apport: null }),
      ],
      sujets: [{ id: 'a', titre: 'Sujet A' }],
    });
    expect(plan.aEvaluer).toEqual([]);
    expect(plan.autres).toEqual([{ id: 'a', titre: 'Sujet A' }]);
    expect(plan.entrant.sujets).toEqual([]);
  });
});

describe('appliquerReponse', () => {
  it('pose titres et apports, refuse les fusions en chaîne', () => {
    const plan = { entrant: { sujets: [{ id: 's1', titre: null }], attributions: [], fusions: [], apports: [], liens: [], tri: [] }, aEvaluer: [], autres: [] };
    const entrant = appliquerReponse(plan, {
      titres: new Map([['s1', 'Titre court']]),
      apports: new Map([['x', 'Fait nouveau'], ['y', null]]),
      fusions: new Map([['s1', 's2'], ['s2', 's3']]),
      horsSujet: new Set(['z']),
    });
    expect(entrant.attributions).toContainEqual({ articleId: 'z', sujetId: 'z' });
    expect(entrant.apports).toEqual([{ articleId: 'x', apport: 'Fait nouveau' }, { articleId: 'y', apport: null }]);
    expect(entrant.fusions).toEqual([{ de: 's2', vers: 's3' }]);
    expect(entrant.sujets).toEqual([{ id: 's1', titre: 'Titre court' }]);
  });

  it('reporte les liens d’un sujet absorbé sur celui qui l’absorbe', () => {
    const liens = [
      { id: 's1', lies: ['s2', 's4'] },
      { id: 's2', lies: ['s1'] },
      { id: 's4', lies: ['s2', 's3'] },
    ];
    const plan = { entrant: { sujets: [], attributions: [], fusions: [], apports: [], liens, tri: [] }, aEvaluer: [], autres: [] };
    const entrant = appliquerReponse(plan, { titres: new Map(), apports: new Map(), fusions: new Map([['s2', 's3']]), horsSujet: new Set() });
    expect(entrant.liens).toEqual([
      { id: 's1', lies: ['s3', 's4'] },
      { id: 's4', lies: ['s3'] },
    ]);
  });
});

describe('sujetsLies', () => {
  it('relie par les noms propres, pas par le vocabulaire de dépêche', () => {
    const multiples = [
      { id: 'n1', titres: ['Jensen Huang quitte Nvidia', 'Nvidia : Jensen Huang démissionne'] },
      { id: 'n2', titres: ['Nvidia scandal: Huang blamed in Washington', 'Huang affair hits Nvidia chips'] },
      { id: 'g', titres: ['Gaza : six killed, dozens injured', 'Gaza strike: six killed'] },
      { id: 'u', titres: ['Ukraine: seven killed, 80 injured in Zaporizhzhia', 'Zaporizhzhia attack: seven killed'] },
    ];
    // Assez d'articles seuls pour que la limite de rareté (1 %) reste basse.
    const seuls = Array.from({ length: 200 }, (_, i) => art(`s${i}`, 'src', `Dépêche ${i} sur autre chose`, 1));
    const liens = new Map(sujetsLies(seuls, new Map(), multiples).map((l) => [l.id, l.lies]));
    expect(liens.get('n1')).toEqual(['n2']);
    expect(liens.get('g')).toEqual([]);
    expect(liens.get('u')).toEqual([]);
  });
});

describe('tri', () => {
  it('garde d’office revues et think tanks, fait juger les médias non triés', () => {
    const articles = [
      art('m1', 'bbc', 'Média récent', 5, { sourceType: 'media', horsChamp: null }),
      art('m2', 'bbc', 'Média ancien', 1, { sourceType: 'media', horsChamp: null }),
      art('m3', 'bbc', 'Déjà trié', 2, { sourceType: 'media', horsChamp: 0 }),
      art('r1', 'iris', 'Note d’IRIS', 3, { sourceType: 'think-tank', horsChamp: null }),
    ];
    const plan = planifierTri(articles, 1);
    expect(plan.gardesDOffice).toEqual([{ articleId: 'r1', horsChamp: false }]);
    expect(plan.aJuger.map((a) => a.id)).toEqual(['m1']);
    expect(verdictsTri(plan, new Set(['m1']))).toEqual([
      { articleId: 'r1', horsChamp: false },
      { articleId: 'm1', horsChamp: true },
    ]);
    // Réponse illisible : seuls les gardés d'office sont enregistrés, m1 sera rejugé.
    expect(verdictsTri(plan, null)).toEqual([{ articleId: 'r1', horsChamp: false }]);
  });
});

describe('jalons des grands dossiers', async () => {
  const { debutFenetre, planifierJalons, raisonDeSauterJalons } = await import('../src/jalons.ts');
  const vide = { dernierPassage: null, recents: {}, dejaJalonnes: [] };

  it("passe deux fois par jour et relit au plus 96 h", () => {
    const maintenant = new Date('2026-11-15T12:00:00Z');
    expect(raisonDeSauterJalons(null, maintenant)).toBeNull();
    expect(raisonDeSauterJalons('2026-11-15T02:00:00Z', maintenant)).toMatch(/10 h/);
    expect(raisonDeSauterJalons('2026-11-15T00:30:00Z', maintenant)).toBeNull();
    expect(raisonDeSauterJalons('2026-11-14T12:00:00Z', maintenant)).toBeNull();
    expect(debutFenetre('2026-11-14T12:00:00Z', maintenant)).toBe('2026-11-14T12:00:00Z');
    expect(debutFenetre('2026-11-01T00:00:00Z', maintenant)).toBe('2026-11-11T12:00:00.000Z');
  });

  it('range sous chaque grand dossier les sujets repris par deux sources, sans les déjà jalonnés', () => {
    const ctx = {
      articles: [
        art('a', 'rfi', 'Kyiv : accord de cessez-le-feu partiel', 1, { sujetId: 'a' }),
        art('b', 'bbc', 'Ukraine and Russia agree partial truce', 2, { sujetId: 'a', apport: 'Signé à Istanbul' }),
        art('c', 'rfi', 'Mali : la junte prolonge la transition', 1, { sujetId: 'c' }),
        art('d', 'rfi', 'Mali : manifestations à Bamako', 2, { sujetId: 'c' }),
        art('e', 'rfi', 'Drones iraniens livrés à la Russie pour l’Ukraine', 1, { sujetId: 'e' }),
        art('f', 'dw', 'Iranian drones for Russia', 2, { sujetId: 'e' }),
        art('g', 'dw', 'Vieux sujet ukrainien', -60, { sujetId: 'g' }),
        art('h', 'bbc', 'Old Ukraine story', -59, { sujetId: 'g' }),
      ],
      sujets: [{ id: 'a', titre: 'Trêve partielle en Ukraine' }],
    };
    const fronts = planifierJalons(ctx, { ...vide, dejaJalonnes: ['f-iran:e'] }, h(0));
    const ukraine = fronts.find((f) => f.id === 'f-ukraine');
    expect(ukraine?.sujets.map((s) => s.id).sort()).toEqual(['a', 'e']);
    expect(ukraine?.sujets.find((s) => s.id === 'a')).toMatchObject({ titre: 'Trêve partielle en Ukraine', nbSources: 2 });
    expect(ukraine?.sujets.find((s) => s.id === 'a')?.articles[1]?.apport).toBe('Signé à Istanbul');
    // Un seul source pour le Mali ; l'Iran déjà jalonné pour ce sujet.
    expect(fronts.map((f) => f.id)).not.toContain('f-sahel');
    expect(fronts.map((f) => f.id)).not.toContain('f-iran');
  });
});

describe('rattrapage des chronologies', async () => {
  const { lireTitres, moisEntre, REQUETES, urlRecherche } = await import('../src/rattrapage.ts');
  const { FRONTS } = await import('@veille/shared/catalogue');

  it('couvre chaque mois du trou et chaque grand dossier', () => {
    const mois = moisEntre('2024-11', '2025-02');
    expect(mois).toEqual(['2024-11', '2024-12', '2025-01', '2025-02']);
    expect(moisEntre()).toHaveLength(24);
    for (const f of FRONTS) expect(REQUETES[f.id], f.id).toBeDefined();
  });

  it('borne la recherche Google News au mois demandé', () => {
    const url = new URL(urlRecherche('Soudan guerre', '2025-12', 'fr'));
    expect(url.hostname).toBe('news.google.com');
    expect(url.searchParams.get('q')).toBe('Soudan guerre after:2025-12-01 before:2026-01-01');
    expect(url.searchParams.get('hl')).toBe('fr');
  });

  it('lit les titres du mois, sans doublon ni débordement', () => {
    const item = (titre: string, date: string, lien: string) =>
      `<item><title>${titre}</title><link>${lien}</link><pubDate>${date}</pubDate></item>`;
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>
      ${item('Kiev accepte la trêve - Le Monde', 'Wed, 12 Mar 2025 10:00:00 GMT', 'https://news.google.com/a')}
      ${item('Kiev accepte la trêve - Ouest-France', 'Wed, 12 Mar 2025 11:00:00 GMT', 'https://news.google.com/b')}
      ${item('Pourparlers à Djeddah - RFI', 'Tue, 11 Mar 2025 10:00:00 GMT', 'https://news.google.com/c')}
      ${item('Hors du mois - RFI', 'Tue, 01 Apr 2025 10:00:00 GMT', 'https://news.google.com/d')}
    </channel></rss>`;
    expect(lireTitres(xml, '2025-03')).toEqual([
      { date: '2025-03-11', source: 'RFI', titre: 'Pourparlers à Djeddah', lien: 'https://news.google.com/c' },
      { date: '2025-03-12', source: 'Le Monde', titre: 'Kiev accepte la trêve', lien: 'https://news.google.com/a' },
    ]);
  });
});
