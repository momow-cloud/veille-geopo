import { describe, expect, it } from 'vitest';
import { appliquerReponse, planifier, sujetsLies, type ArticleContexteSujet } from '../src/sujets.ts';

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
    const plan = { entrant: { sujets: [{ id: 's1', titre: null }], attributions: [], fusions: [], apports: [], liens: [] }, aEvaluer: [], autres: [] };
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
    const plan = { entrant: { sujets: [], attributions: [], fusions: [], apports: [], liens }, aEvaluer: [], autres: [] };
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
