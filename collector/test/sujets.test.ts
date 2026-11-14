import { describe, expect, it } from 'vitest';
import { appliquerReponse, planifier, type ArticleContexteSujet } from '../src/sujets.ts';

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
    const plan = { entrant: { sujets: [{ id: 's1', titre: null }], attributions: [], fusions: [], apports: [] }, aEvaluer: [], autres: [] };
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
});
