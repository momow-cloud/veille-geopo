import { describe, expect, it } from 'vitest';
import { calculerRythme, lundiDe } from '../src/lib/rythme';

describe('rythme de publication', () => {
  it('ramène un jour à son lundi', () => {
    expect(lundiDe('2026-11-16')).toBe('2026-11-16'); // lundi
    expect(lundiDe('2026-11-22')).toBe('2026-11-16'); // dimanche
    expect(lundiDe('2026-11-01')).toBe('2026-10-26');
  });

  it('sans publication', () => {
    const r = calculerRythme([], '2026-11-16');
    expect(r).toMatchObject({ derniere: null, joursDepuis: null, serie: 0, sur30j: 0, semaineFaite: false });
    expect(r.semaines).toHaveLength(12);
    expect(r.semaines.at(-1)).toEqual({ lundi: '2026-11-16', nb: 0 });
  });

  it('compte la série sans que la semaine en cours la casse', () => {
    // Mercredi 18/11 : rien encore cette semaine, mais les trois précédentes sont tenues.
    const r = calculerRythme(['2026-11-12', '2026-11-03', '2026-11-04', '2026-10-27', '2026-10-10', null], '2026-11-18');
    expect(r.serie).toBe(3);
    expect(r.semaineFaite).toBe(false);
    expect(r.derniere).toBe('2026-11-12');
    expect(r.joursDepuis).toBe(6);
    expect(r.sur30j).toBe(4);
    expect(r.semaines.at(-2)).toEqual({ lundi: '2026-11-09', nb: 1 });
    expect(r.semaines.at(-3)).toEqual({ lundi: '2026-11-02', nb: 2 });
  });

  it('inclut la semaine en cours quand elle est faite, et ignore les dates futures', () => {
    const r = calculerRythme(['2026-11-16', '2026-11-10', '2026-12-01'], '2026-11-16');
    expect(r).toMatchObject({ serie: 2, semaineFaite: true, joursDepuis: 0, derniere: '2026-11-16' });
  });
});
