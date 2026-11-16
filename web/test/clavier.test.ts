import { describe, expect, it } from 'vitest';
import { titreLigne } from '../src/components/Sujet';
import { scoreFlou } from '../src/lib/clavier';

describe('recherche floue', () => {
  it('classe le début de mot avant le milieu, et le milieu avant les lettres éparses', () => {
    const debut = scoreFlou('brie', 'Briefing du jour');
    const milieu = scoreFlou('jour', 'Briefing du jour');
    const eparse = scoreFlou('bfj', 'Briefing du jour');
    expect(debut).toBeGreaterThan(milieu);
    expect(milieu).toBeGreaterThan(eparse);
    expect(eparse).toBeGreaterThan(0);
  });
  it('ignore accents et casse, rejette ce qui ne correspond pas', () => {
    expect(scoreFlou('asie de l est', 'Asie de l’Est')).toBe(100);
    expect(scoreFlou('moyen orient', 'Moyen-Orient')).toBe(100);
    expect(scoreFlou('moyen', 'Moyen-Orient')).toBe(100);
    expect(scoreFlou('theme', 'Thème sombre')).toBe(100);
    expect(scoreFlou('zzz', 'Fil')).toBe(0);
  });
});

describe('ligne du fil', () => {
  const base = {
    id: 'a', sourceId: 'rfi', sourceNom: 'RFI', url: 'https://rfi.fr/a', titre: 'Titre de l’article', resume: '',
    publieLe: '2026-11-14T08:00:00Z', regions: [], themes: [], payant: false, favori: false, sujetId: 's', apport: null, redondant: false,
  };
  it('affiche le titre du sujet quand Gemini en a rédigé un, sinon celui de l’article', () => {
    expect(titreLigne(base)).toBe('Titre de l’article');
    expect(titreLigne({ ...base, sujet: { id: 's', titre: 'Titre du sujet', nbArticles: 3, nbSources: 2, debut: '', dernierApport: null } })).toBe('Titre du sujet');
    expect(titreLigne({ ...base, sujet: { id: 's', titre: null, nbArticles: 3, nbSources: 2, debut: '', dernierApport: null } })).toBe('Titre de l’article');
  });
});
