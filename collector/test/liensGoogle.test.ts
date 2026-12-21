import { describe, expect, it } from 'vitest';
import { decoderLiensDuTexte, decoderLiensGoogle, decoderLienGoogle } from '../src/liensGoogle.ts';

const page = '<c-wiz data-n-a-sg="SIG" data-n-a-ts="1797800000"></c-wiz>';
const reponse = (url: string) => `)]}'\n\n[["wrb.fr","Fbv4je","[\\"garturlres\\",\\"${url}\\",1]",null]]`;

describe('liens Google News', () => {
  it('décode l’adresse de l’article', async () => {
    const faireFetch = (async (entree: string | URL | Request, init?: RequestInit) => {
      const url = String(entree);
      if (url.includes('/rss/articles/CBMiABC')) {
        expect(new Headers(init?.headers).get('cookie')).toContain('SOCS=');
        return new Response(page);
      }
      expect(String(init?.body)).toContain('SIG');
      expect(decodeURIComponent(String(init?.body))).toContain('CBMiABC');
      return new Response(reponse('https://www.reuters.com/vrai-article'));
    }) as typeof fetch;
    expect(await decoderLienGoogle('https://news.google.com/rss/articles/CBMiABC?oc=5', faireFetch)).toBe('https://www.reuters.com/vrai-article');
    expect(await decoderLienGoogle('https://rfi.fr/x', faireFetch)).toBeNull();
  });

  it('envoie les adresses décodées et s’arrête si Google refuse encore après une pause', async () => {
    const envoye: unknown[] = [];
    const pauses: number[] = [];
    let appelsGoogle = 0;
    const faireFetch = (async (entree: string | URL | Request, init?: RequestInit) => {
      const url = String(entree);
      if (url.startsWith('https://veille.test/api/ingest/liens-google')) {
        if (init?.method === 'POST') {
          envoye.push(JSON.parse(String(init.body)));
          return Response.json({ remplaces: 1 });
        }
        return Response.json({
          liens: [
            { id: 'a', url: 'https://news.google.com/rss/articles/A1' },
            { id: 'b', url: 'https://news.google.com/rss/articles/B2' },
            { id: 'c', url: 'https://news.google.com/rss/articles/C3' },
          ],
        });
      }
      appelsGoogle++;
      if (url.includes('/rss/articles/B2')) return new Response('trop', { status: 429 });
      if (url.includes('/rss/articles/')) return new Response(page);
      return new Response(reponse('https://exemple.org/a'));
    }) as typeof fetch;
    const n = await decoderLiensGoogle({ url: 'https://veille.test', jeton: 'j', fetch: faireFetch }, faireFetch, async (ms) => void pauses.push(ms));
    expect(n).toBe(1);
    expect(envoye).toEqual([{ liens: [{ id: 'a', url: 'https://exemple.org/a' }] }]);
    expect(appelsGoogle).toBe(4); // a (page + décodage), b (deux refus) ; c n'est pas tenté
    expect(pauses.filter((ms) => ms > 10_000)).toHaveLength(1);
  });

  it('reprend après un freinage passager et remplace les liens cités dans un texte', async () => {
    let refus = 1;
    const faireFetch = (async (entree: string | URL | Request, init?: RequestInit) => {
      if (init?.method !== 'POST') return refus-- > 0 ? new Response('trop', { status: 429 }) : new Response(page);
      return new Response(reponse('https://exemple.org/a(1)'));
    }) as typeof fetch;
    const lien = 'https://news.google.com/rss/articles/A1?oc=5';
    const texte = `Un fait [Reuters](${lien})[RFI](https://rfi.fr/x), encore [Reuters](${lien}).`;
    expect(await decoderLiensDuTexte(texte, faireFetch, async () => {})).toBe(
      'Un fait [Reuters](https://exemple.org/a%281%29)[RFI](https://rfi.fr/x), encore [Reuters](https://exemple.org/a%281%29).',
    );
  });

  it('laisse le texte tel quel quand Google refuse', async () => {
    const texte = 'Un fait [Reuters](https://news.google.com/rss/articles/A1?oc=5).';
    const refuse = (async () => new Response('trop', { status: 429 })) as typeof fetch;
    expect(await decoderLiensDuTexte(texte, refuse, async () => {})).toBe(texte);
  });
});
