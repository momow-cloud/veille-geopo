import { describe, expect, it, vi } from 'vitest';
import { envoyerIngestion } from '../src/api.ts';

const donnees = { sources: [], sante: [], articles: [] };

describe('envoyerIngestion', () => {
  it('refait l’envoi après une coupure réseau', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed', { cause: new Error('read ECONNRESET') }))
      .mockResolvedValueOnce(new Response('{"inseres":3}'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await envoyerIngestion({ url: 'https://x', jeton: 'j', fetch }, donnees, [0, 0]);
    expect(r.inseres).toBe(3);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('refait l’envoi après un 5xx, abandonne après les essais prévus', async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response('panne', { status: 503 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(envoyerIngestion({ url: 'https://x', jeton: 'j', fetch }, donnees, [0, 0])).rejects.toThrow('HTTP 503');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('ne refait pas un envoi refusé (4xx)', async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response('non', { status: 401 }));
    await expect(envoyerIngestion({ url: 'https://x', jeton: 'j', fetch }, donnees, [0, 0])).rejects.toThrow('HTTP 401');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
