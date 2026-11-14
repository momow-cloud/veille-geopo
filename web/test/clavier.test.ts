import { describe, expect, it } from 'vitest';
import { motsPorteurs } from '../src/components/FilTerminal';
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

describe('articles proches', () => {
  it('retient les deux mots les plus porteurs du titre, noms propres d’abord', () => {
    expect(motsPorteurs('Russie-Afrique : une stratégie d’influence entravée par les retombées de la guerre en Ukraine')).toBe(
      'Russie-Afrique Ukraine',
    );
    expect(motsPorteurs('Il a dit oui')).toBe('');
  });
});
