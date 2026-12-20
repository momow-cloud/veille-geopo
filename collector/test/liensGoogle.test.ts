import { describe, expect, it } from 'vitest';
import { decoderLiensGoogle, decoderLienGoogle } from '../src/liensGoogle.ts';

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

  it('envoie les adresses décodées et s’arrête au premier refus de Google', async () => {
    const envoye: unknown[] = [];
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
    const n = await decoderLiensGoogle({ url: 'https://veille.test', jeton: 'j', fetch: faireFetch }, faireFetch, async () => {});
    expect(n).toBe(1);
    expect(envoye).toEqual([{ liens: [{ id: 'a', url: 'https://exemple.org/a' }] }]);
    expect(appelsGoogle).toBe(3); // a (page + décodage), b (refus) ; c n'est pas tenté
  });
});
