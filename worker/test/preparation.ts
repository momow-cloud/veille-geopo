import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach } from 'vitest';

await applyD1Migrations(
  env.DB,
  (
    env as unknown as {
      TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
    }
  ).TEST_MIGRATIONS,
);

// Base vide avant chaque test : les tests ne dépendent pas les uns des autres.
const TABLES = [
  'favoris',
  'briefings_publics',
  'risques_pays',
  'avis',
  'hebdos',
  'jalons',
  'precedents',
  'meta',
  'sujets',
  'pieces_ia',
  'notes',
  'pieces',
  'dossiers',
  'briefings',
  'articles',
  'sante_sources',
  'sources',
  'tentatives_connexion',
  'abonnements',
  'envois_briefing',
];
beforeEach(async () => {
  await env.DB.batch([...TABLES.map((t) => env.DB.prepare(`DELETE FROM ${t}`)), env.DB.prepare("DELETE FROM comptes WHERE id <> 'admin'")]);
});
