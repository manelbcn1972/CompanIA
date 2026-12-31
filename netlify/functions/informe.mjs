import { entra, gasta, informe, json } from '../lib/comun.mjs';
export default async req => {
  if (req.method !== 'POST') return json({ error: 'metodo' }, 405);
  const { hogar, mal } = await entra(req, ['titular', 'familiar']); if (mal) return mal; if (!await gasta(hogar)) return json({ error: 'tope' }, 429);
  try { return json(await informe(hogar, { enviar: (await req.json().catch(() => ({}))).enviar === true })); } catch (e) { console.error('informe', e?.message); return json({ error: 'fallo' }, 500); }
};
export const config = { region: 'dub', path: '/api/informe' };
