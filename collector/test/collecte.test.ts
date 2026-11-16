import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sourceSchema } from '@veille/shared';
import { envoyerIngestion } from '../src/api.ts';
import { analyserFlux, collecterSource, enParallele } from '../src/collecte.ts';
import { lireSources, lireSourcesTexte } from '../src/sources.ts';

const fixture = (nom: string) => readFileSync(new URL(`./fixtures/${nom}`, import.meta.url), 'utf8');
const maintenant = new Date('2026-11-14T12:00:00Z');
const source = (extra: Record<string, unknown> = {}) =>
  sourceSchema.parse({ id: 'exemple', nom: 'Exemple', url: 'https://exemple.fr/rss', site: 'https://exemple.fr/', ...extra });

describe('analyserFlux', () => {
  it('lit un flux RSS 2.0 : dédoublonne, ignore archives et titres vides, résout les liens relatifs', async () => {
    const articles = await analyserFlux(fixture('rss2.xml'), source(), maintenant);
    // Le premier lien publié (avec www et pistage) l'emporte : www gardé, pistage retiré.
    expect(articles.map((a) => a.url)).toEqual([
      'https://www.exemple.fr/afrique/article-1.html',
      'https://exemple.fr/longue-analyse',
      'https://exemple.fr/relatif/page',
    ]);
    const [premier] = articles;
    expect(premier?.resume).toBe('Les juntes sahéliennes confirment leur retrait.');
    expect(premier?.regions).toContain('afrique');
    expect(premier?.publieLe).toBe('2026-11-14T07:00:00.000Z');
  });

  it('lit un flux de recherche Google News : titre sans l’éditeur, pas d’extrait, classement sur le titre', async () => {
    const gn = source({ url: 'https://news.google.com/rss/search?q=site:chathamhouse.org+when:7d&hl=en-US&gl=US&ceid=US:en', site: 'https://www.chathamhouse.org/' });
    const articles = await analyserFlux(fixture('googlenews.xml'), gn, maintenant);
    expect(articles.map((a) => a.titre)).toEqual(['Will the US and Iran return to war?', 'Russia - Ukraine: the Black Sea front']);
    expect(articles.every((a) => a.resume === '')).toBe(true);
    expect(articles[0]?.url).toMatch(/^https:\/\/news\.google\.com\/rss\/articles\//);
    expect(articles[0]?.regions).toContain('moyen-orient');
  });

  it('ne stocke jamais le texte intégral', async () => {
    const [, long] = await analyserFlux(fixture('rss2.xml'), source(), maintenant);
    expect(long?.resume.length).toBeLessThanOrEqual(601);
    const payant = await analyserFlux(fixture('rss2.xml'), source({ payant: true }), maintenant);
    expect(payant[1]?.resume.length).toBeLessThanOrEqual(301);
    expect(payant[1]?.payant).toBe(true);
  });

  it('lit un flux Atom et décode les entités', async () => {
    const [a] = await analyserFlux(fixture('atom.xml'), source(), maintenant);
    expect(a?.titre).toBe('Washington & Pékin : la trêve commerciale vacille');
    expect(a?.regions).toEqual(expect.arrayContaining(['amerique-nord', 'asie-est']));
    expect(a?.themes).toContain('economie-sanctions');
  });

  it('lit un flux RDF (RSS 1.0)', async () => {
    const [a] = await analyserFlux(fixture('rdf.xml'), source(), maintenant);
    expect(a?.titre).toMatch(/Germany/);
    expect(a?.themes).toContain('conflits-defense');
  });
});

describe('collecterSource', () => {
  it('signale une erreur HTTP sans réessayer', async () => {
    let appels = 0;
    const faux: typeof fetch = async () => {
      appels++;
      return new Response('interdit', { status: 403 });
    };
    const r = await collecterSource(source(), faux, maintenant);
    expect(r.sante).toMatchObject({ ok: false, erreur: 'HTTP 403', nbArticles: 0 });
    expect(appels).toBe(1);
  });

  it('réessaie une fois sur erreur réseau', async () => {
    let appels = 0;
    const faux: typeof fetch = async () => {
      appels++;
      if (appels === 1) throw new TypeError('fetch failed');
      return new Response(fixture('atom.xml'));
    };
    const r = await collecterSource(source(), faux, maintenant);
    expect(r.sante.ok).toBe(true);
    expect(r.articles).toHaveLength(1);
  });

  it('signale un flux illisible', async () => {
    const faux: typeof fetch = async () => new Response('<html><body>Pas un flux</body></html>');
    const r = await collecterSource(source(), faux, maintenant);
    expect(r.sante.ok).toBe(false);
  });
});

describe('sources', () => {
  it('le fichier config/sources.yaml est valide', async () => {
    const sources = await lireSources();
    expect(sources.length).toBeGreaterThan(20);
  });
  it('refuse un identifiant en double', () => {
    const yaml = `sources:\n  - { id: a, nom: A, url: "https://a.fr/rss" }\n  - { id: a, nom: B, url: "https://b.fr/rss" }`;
    expect(() => lireSourcesTexte(yaml)).toThrow(/double/);
  });
});

describe('envoi', () => {
  it('découpe les articles en lots et n’envoie sources et santé qu’une fois', async () => {
    const corps: { sources: unknown[]; articles: unknown[] }[] = [];
    const faux: typeof fetch = async (_url, init) => {
      const c = JSON.parse(String(init?.body));
      corps.push(c);
      return Response.json({ inseres: c.articles.length });
    };
    const article = (await analyserFlux(fixture('atom.xml'), source(), maintenant))[0]!;
    const articles = Array.from({ length: 250 }, () => article);
    const r = await envoyerIngestion({ url: 'https://x', jeton: 't', fetch: faux }, { sources: [source()], sante: [], articles });
    expect(corps.map((c) => c.articles.length)).toEqual([100, 100, 50]);
    expect(corps.map((c) => c.sources.length)).toEqual([1, 0, 0]);
    expect(r.inseres).toBe(250);
  });
});

describe('enParallele', () => {
  it('garde l’ordre et limite la concurrence', async () => {
    let enVol = 0;
    let max = 0;
    const r = await enParallele([1, 2, 3, 4, 5], 2, async (n) => {
      enVol++;
      max = Math.max(max, enVol);
      await new Promise((ok) => setTimeout(ok, 5));
      enVol--;
      return n * 2;
    });
    expect(r).toEqual([2, 4, 6, 8, 10]);
    expect(max).toBe(2);
  });
});
