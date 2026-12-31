import { randomBytes } from 'node:crypto';
import { AGENDA, bd, cifra, CORREO, descifra, entra, firma, json, lee } from '../lib/comun.mjs';
const vuelta = req => new URL('/api/google', process.env.URL || req.url).href;
export default async req => {
  const u = new URL(req.url), a = u.searchParams;
  if (req.method === 'GET' && (a.has('code') || a.has('error'))) { // Vuelta de Google: el estado va firmado y atado a este navegador
    const fin = x => new Response(null, { status: 302, headers: { location: '/?google=' + x, 'set-cookie': 'cia_g=; Path=/api/google; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
    const e = lee(a.get('state')), n = /(?:^|; )cia_g=([\w-]+)/.exec(req.headers.get('cookie') || '')?.[1];
    if (a.has('error') || !e || !n || e.n !== n) return fin('no');
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: a.get('code'), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: vuelta(req), grant_type: 'authorization_code' }) });
    const t = await r.json().catch(() => ({})); if (!r.ok || !t.refresh_token || !t.id_token) return fin('no');
    const correo = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url')).email;
    const { error } = await bd().from('cia_google').upsert({ hogar: e.hogar, correo, testigo: cifra(t.refresh_token), alcances: t.scope }); return fin(error ? 'no' : 'si');
  }
  const { hogar, mal } = await entra(req, req.method === 'GET' ? ['titular', 'familiar'] : ['titular']); if (mal) return mal;
  if (req.method === 'POST') {
    if (!process.env.GOOGLE_CLIENT_ID) return json({ error: 'sin_configurar' }, 503);
    const n = randomBytes(18).toString('base64url'), pide = (await req.json().catch(() => ({}))).pide || [];
    const s = ['openid', 'email', ...(pide.includes('agenda') ? [AGENDA] : []), ...(pide.includes('correo') ? [CORREO] : [])];
    const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: vuelta(req), response_type: 'code', scope: s.join(' '), access_type: 'offline', prompt: 'consent', state: firma({ hogar, n, hasta: Date.now() + 6e5 }) });
    return json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q }, 200, { 'set-cookie': `cia_g=${n}; Path=/api/google; Max-Age=600; HttpOnly; Secure; SameSite=Lax` });
  }
  const { data: g } = await bd().from('cia_google').select('correo,alcances,testigo').eq('hogar', hogar).maybeSingle();
  if (req.method === 'DELETE') { if (g) { try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: descifra(g.testigo) }) }); } catch {} await bd().from('cia_google').delete().eq('hogar', hogar); } return json({ ok: true }); }
  return json(g ? { correo: g.correo, agenda: g.alcances.includes(AGENDA), gmail: g.alcances.includes(CORREO) } : { correo: null });
};
export const config = { region: 'dub', path: '/api/google' };
