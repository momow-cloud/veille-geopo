/** Génère les icônes PNG de la PWA à partir de public/icone.svg : npm run icones -w web */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const dossier = new URL('../public/', import.meta.url);
const svg = await readFile(new URL('icone.svg', dossier));
for (const taille of [180, 192, 512]) {
  await sharp(svg, { density: 300 }).resize(taille, taille).png().toFile(fileURLToPath(new URL(`icone-${taille}.png`, dossier)));
}
// Icône « maskable » : marge de sécurité de 10 % autour du motif, fond plein.
const interieur = await sharp(svg, { density: 300 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#8c2f23' } })
  .composite([{ input: interieur, gravity: 'center' }])
  .png()
  .toFile(fileURLToPath(new URL('icone-maskable-512.png', dossier)));
console.log('Icônes générées.');
