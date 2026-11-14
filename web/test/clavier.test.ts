import { describe, expect, it } from 'vitest';
import { titreLigne } from '../src/components/Sujet';
import { correspond, nomTouche, scoreFlou } from '../src/lib/clavier';

describe('raccourcis', () => {
  const t0 = 1_000_000;
  it('reconnaît une touche simple hors séquence', () => {
    expect(correspond('j', 'j', null, t0)).toBe(true);
    expect(correspond('j', 'k', null, t0)).toBe(false);
  });

  it('reconnaît une séquence « g f » en moins d’une seconde, pas après', () => {
    expect(correspond('g f', 'f', { touche: 'g', le: t0 }, t0 + 400)).toBe(true);
    expect(correspond('g f', 'f', { touche: 'g', le: t0 }, t0 + 1500)).toBe(false);
    expect(correspond('g f', 'f', null, t0)).toBe(false);
  });

  it('une touche simple ne se déclenche pas quand elle termine une séquence', () => {
    // « g » puis « f » : c'est « aller au fil », pas « favori ».
    expect(correspond('f', 'f', { touche: 'g', le: t0 }, t0 + 300)).toBe(false);
    expect(correspond('f', 'f', { touche: 'g', le: t0 }, t0 + 2000)).toBe(true);
  });

  it('nomme les touches avec modificateur', () => {
    const mac = /Mac/.test(navigator.platform || navigator.userAgent);
    expect(nomTouche({ key: 'K', metaKey: mac, ctrlKey: !mac, altKey: false })).toBe('mod+k');
    expect(nomTouche({ key: 'ArrowDown', metaKey: false, ctrlKey: false, altKey: false })).toBe('arrowdown');
    expect(nomTouche({ key: '?', metaKey: false, ctrlKey: false, altKey: false })).toBe('?');
  });
});

describe('recherche floue de la palette', () => {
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
