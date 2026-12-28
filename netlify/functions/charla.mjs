import { entra, gasta, ia, json, MODELO } from '../lib/comun.mjs';
export default async req => {
  if (req.method !== 'POST') return json({ error: 'metodo' }, 405);
  const { hogar, mal } = await entra(req, ['titular', 'tablet']); if (mal) return mal;
  const c = await req.json().catch(() => null), t = Array.isArray(c?.turnos) ? c.turnos.slice(-20) : [];
  if (typeof c?.sistema !== 'string' || c.sistema.length > 30000 || !t.length || t.some(x => !['user', 'assistant'].includes(x.role) || typeof x.content !== 'string' || x.content.length > 8000) || t.at(-1).role !== 'user') return json({ error: 'peticion' }, 400);
  if (c.foto && (typeof c.foto !== 'string' || c.foto.length > 2e6)) return json({ error: 'foto' }, 413);
  if (!await gasta(hogar)) return json({ error: 'tope' }, 429);
  while (t[0].role === 'assistant') t.shift();
  if (c.foto) t[t.length - 1] = { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.foto } }, { type: 'text', text: t.at(-1).content }] };
  const s = ia().messages.stream({ model: MODELO, max_tokens: 500, system: c.sistema, messages: t }), e = new TextEncoder();
  return new Response(new ReadableStream({
    async start(k) { try { for await (const x of s) if (x.type === 'content_block_delta' && x.delta.type === 'text_delta') k.enqueue(e.encode(x.delta.text)); k.close(); } catch (err) { console.error('charla', err?.status, err?.message); k.error(err); } },
    cancel() { s.abort(); },
  }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
};
export const config = { path: '/api/charla' };
