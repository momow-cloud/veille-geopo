import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FRONTS } from '@veille/shared/catalogue';
import { ZONES } from '@veille/shared/geo';
import { describe, expect, it } from 'vitest';
import { melanger } from '../src/lib/couleurs';

describe('carte', () => {
  it('chaque pays d’un théâtre existe dans le fond Natural Earth servi par l’app', () => {
    const fond = JSON.parse(readFileSync(join(import.meta.dirname, '../public/pays-110m.geojson'), 'utf8')) as { features: { properties: { code: string } }[] };
    const codes = new Set(fond.features.map((f) => f.properties.code));
    expect(codes.size).toBeGreaterThan(150);
    expect(ZONES.flatMap((z) => z.pays).filter((c) => !codes.has(c))).toEqual([]);
    expect(FRONTS.every((f) => ZONES.some((z) => z.id === f.id))).toBe(true);
  });

  it('mélange deux couleurs des jetons', () => {
    expect(melanger('#000000', '#ffffff', 0)).toBe('#000000');
    expect(melanger('#000', '#fff', 1)).toBe('#ffffff');
    expect(melanger('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(melanger('rgb(0 0 0)', '#8c2f23', 0.5)).toBe('#8c2f23'); // illisible : on garde la cible
  });
});
