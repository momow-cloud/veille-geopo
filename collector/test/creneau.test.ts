import { describe, expect, it } from 'vitest';
import { heureParis, raisonDeSauter } from '../src/creneau.ts';

describe('raisonDeSauter', () => {
  // 15/11/2026 : heure d'hiver, Paris = UTC + 1.
  const matin = new Date('2026-11-15T09:30:00Z');
  const nuit = new Date('2026-11-15T03:30:00Z');

  it('lit l’heure de Paris', () => {
    expect(heureParis(matin)).toBe(10);
    expect(heureParis(new Date('2026-11-14T23:30:00Z'))).toBe(0);
  });

  it('génère si le briefing du jour manque et qu’il est assez tard', () => {
    expect(raisonDeSauter('2026-11-14', matin)).toBeNull();
    expect(raisonDeSauter(null, matin)).toBeNull();
  });

  it('saute si le briefing du jour existe, ou avant 6 h à Paris', () => {
    expect(raisonDeSauter('2026-11-15', matin)).toMatch(/déjà fait/);
    expect(raisonDeSauter('2026-11-14', nuit)).toMatch(/trop tôt/);
    expect(raisonDeSauter(undefined, matin)).toMatch(/Worker/);
  });
});
