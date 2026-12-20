/**
 * Les flux Google News donnent des liens news.google.com/rss/articles/… qui cachent l'adresse de
 * l'article. Après chaque collecte, on demande à Google l'adresse réelle des articles récents qui
 * n'en ont pas encore, et le Worker la met à la place (l'identifiant de l'article ne change pas).
 *
 * Fait ici, sur GitHub Actions, et non dans le Worker : Google répond 429 aux adresses de Cloudflare.
 */
import { appeler, type ConfigApi } from './api.ts';

const NAVIGATEUR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
/** Consentement Google déjà donné : sans lui, news.google.com renvoie vers consent.google.com depuis l'Europe. */
const CONSENTEMENT = 'SOCS=CAISHAgBEhJnd3NfMjAyNDA5MDQtMF9SQzIaAmZyIAEaBgiAjNK3Bg';
const PAR_COLLECTE = 40;
const PAUSE_MS = 1_500;

export async function decoderLienGoogle(url: string, faireFetch: typeof fetch = fetch): Promise<string | null> {
  const id = /news\.google\.com\/(?:rss\/)?articles\/([^?/#]+)/.exec(url)?.[1];
  if (!id) return null;
  const page = await faireFetch(`https://news.google.com/rss/articles/${id}?hl=en-US&gl=US&ceid=US:en`, {
    headers: { 'user-agent': NAVIGATEUR, cookie: CONSENTEMENT },
    signal: AbortSignal.timeout(15_000),
  });
  if (!page.ok) throw new Error(`page ${page.status}`);
  const html = await page.text();
  const signature = /data-n-a-sg="([^"]+)"/.exec(html)?.[1];
  const horodatage = /data-n-a-ts="([^"]+)"/.exec(html)?.[1];
  if (!signature || !horodatage) return null;
  const demande = JSON.stringify([
    'garturlreq',
    [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    id,
    Number(horodatage),
    signature,
  ]);
  const r = await faireFetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
    method: 'POST',
    headers: { 'user-agent': NAVIGATEUR, 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({ 'f.req': JSON.stringify([[['Fbv4je', demande, null, 'generic']]]) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`batchexecute ${r.status}`);
  const adresse = /garturlres\\",\\"(https?:[^"\\]+)/.exec(await r.text())?.[1];
  return adresse ?? null;
}

const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Décode les liens Google News en attente. Ne fait jamais échouer la collecte. */
export async function decoderLiensGoogle(config: ConfigApi, faireFetch: typeof fetch = fetch, pause = attendre): Promise<number> {
  const { liens } = await appeler<{ liens: { id: string; url: string }[] }>(config, `/api/ingest/liens-google?limite=${PAR_COLLECTE}`, {}, true);
  const decodes: { id: string; url: string }[] = [];
  for (const [i, l] of liens.entries()) {
    if (i > 0) await pause(PAUSE_MS);
    try {
      const url = await decoderLienGoogle(l.url, faireFetch);
      if (url) decodes.push({ id: l.id, url });
    } catch (e) {
      // 429 : Google freine, on reprendra à la prochaine collecte.
      console.log(`  Lien Google News non décodé (${(e as Error).message}), arrêt pour cette collecte.`);
      break;
    }
  }
  if (decodes.length) await appeler(config, '/api/ingest/liens-google', { method: 'POST', body: JSON.stringify({ liens: decodes }) });
  return decodes.length;
}
