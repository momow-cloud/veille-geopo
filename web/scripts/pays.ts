/**
 * Prépare le fond de carte du globe : web/public/pays-110m.geojson.
 *
 * Source : Natural Earth, Admin 0 – Countries, 1:110m (domaine public).
 *   curl -sSL -o ne.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
 *   node web/scripts/pays.ts ne.geojson
 *
 * On ne garde que le code ADM0_A3 (ISO 3166-1 alpha-3 dans presque tous les cas ; Natural Earth
 * met -99 dans ISO_A3 pour la France ou la Norvège, pas dans ADM0_A3), le nom français, et des
 * coordonnées arrondies au centième de degré (environ 1 km, bien assez à cette échelle).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Position = number[];
interface Entite {
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown };
}

const entree = process.argv[2];
if (!entree) {
  console.error('Usage : node web/scripts/pays.ts <ne_110m_admin_0_countries.geojson>');
  process.exit(1);
}

const arrondir = (c: unknown): unknown =>
  typeof (c as Position)[0] === 'number' ? (c as Position).map((x) => Math.round(x * 100) / 100) : (c as unknown[]).map(arrondir);

const source = JSON.parse(readFileSync(entree, 'utf8')) as { features: Entite[] };
const sortie = {
  type: 'FeatureCollection',
  features: source.features.map((f) => ({
    type: 'Feature',
    properties: { code: String(f.properties.ADM0_A3), nom: String(f.properties.NAME_FR ?? f.properties.NAME) },
    geometry: { type: f.geometry.type, coordinates: arrondir(f.geometry.coordinates) },
  })),
};

const cible = fileURLToPath(new URL('../public/pays-110m.geojson', import.meta.url));
writeFileSync(cible, JSON.stringify(sortie));
console.log(`${sortie.features.length} pays → ${cible}`);
