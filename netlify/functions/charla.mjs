import { entra, gasta, ia, json, MODELO } from '../lib/comun.mjs';
export default async req => {
  if (req.method === 'GET') return new Response(null, { status: 204 }); // Despierta el servidor antes de la primera frase
  const ini = Date.now();
  if (req.method !== 'POST') return json({ error: 'metodo' }, 405);
  const [{ hogar, mal }, c] = await Promise.all([entra(req, ['titular', 'tablet']), req.json().catch(() => null)]); if (mal) return mal;
  const t = Array.isArray(c?.turnos) ? c.turnos.slice(-20) : [];
  if (typeof c?.sistema !== 'string' || c.sistema.length > 30000 || !t.length || t.some(x => !['user', 'assistant'].includes(x.role) || typeof x.content !== 'string' || x.content.length > 8000) || t.at(-1).role !== 'user') return json({ error: 'peticion' }, 400);
  if (c.foto && (typeof c.foto !== 'string' || c.foto.length > 2e6)) return json({ error: 'foto' }, 413);
  if (!await gasta(hogar)) return json({ error: 'tope' }, 429);
  while (t[0].role === 'assistant') t.shift();
  if (c.foto) t[t.length - 1] = { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.foto } }, { type: 'text', text: t.at(-1).content }] };
  const dentro = Date.now() - ini; let primera = 0;
  const s = ia().messages.stream({ model: MODELO, max_tokens: 500, system: c.sistema, messages: t }), e = new TextEncoder();
  return new Response(new ReadableStream({
    async start(k) { try { for await (const x of s) if (x.type === 'content_block_delta' && x.delta.type === 'text_delta') { primera ||= Date.now() - ini; k.enqueue(e.encode(x.delta.text)); } console.log('tiempos', JSON.stringify({ dentro, primera, total: Date.now() - ini, foto: !!c.foto })); k.close(); } catch (err) { console.error('charla', err?.status, err?.message); k.error(err); } },
    cancel() { s.abort(); },
  }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
};
export const config = { region: 'dub', path: '/api/charla' };
