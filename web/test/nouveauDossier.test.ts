import { describe, expect, it } from 'vitest';
import { BROUILLON_VIDE, brouillonEntame, composerEtat, dimensionsRemplies } from '../src/lib/nouveauDossier';

describe('création pas à pas d’un dossier', () => {
  it('assemble les réponses dans l’ordre de la grille, sans les dimensions vides', () => {
    const etat = composerEtat({ temps: 'Élection de mars.', acteurs: 'Kyiv veut des garanties.\nMoscou : neutralité.', droit: '   ' });
    expect(etat).toBe('## Acteurs\nKyiv veut des garanties.\nMoscou : neutralité.\n\n## Temporalités\nÉlection de mars.');
    expect(composerEtat({})).toBe('');
  });
  it('compte les dimensions remplies et repère un brouillon entamé', () => {
    expect(dimensionsRemplies({ acteurs: 'x', militaire: ' ' })).toBe(1);
    expect(brouillonEntame(BROUILLON_VIDE)).toBe(false);
    expect(brouillonEntame({ ...BROUILLON_VIDE, frontId: 'f-ukraine' })).toBe(false);
    expect(brouillonEntame({ ...BROUILLON_VIDE, reponses: { acteurs: 'x' } })).toBe(true);
  });
});
