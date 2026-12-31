import { bd, informe } from '../lib/comun.mjs';
/** Envia los informes que tocan a esta hora y borra charlas y observaciones de mas de 90 dias */
export default async () => {
  const hora = new Date().toLocaleString('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).slice(0, 2);
  const { data = [] } = await bd().from('cia_datos').select('hogar,datos').eq('coleccion', 'ajustes').eq('id', 'casa').limit(500);
  const { data: vivos } = await bd().from('cia_hogares').select('id').eq('activo', true), activos = new Set((vivos || []).map(x => x.id));
  for (const { hogar, datos: c } of data || []) {
    if (!activos.has(hogar)) continue;
    if (c.observa !== 'si' || !['1', '2'].includes(c.cada) || String(c.horaInforme || '20').padStart(2, '0') !== hora) continue;
    const { data: u } = await bd().from('cia_informes').select('creado').eq('hogar', hogar).order('creado', { ascending: false }).limit(1).maybeSingle();
    if (u && Date.now() - Date.parse(u.creado) < (+c.cada * 24 - 3) * 36e5) continue;
    try { const r = await informe(hogar, { enviar: true }); if (r.error) console.warn('informe no enviado', r.error); } catch (e) { console.error('informe', e?.message); }
  }
  const viejo = new Date(Date.now() - 90 * 864e5).toISOString();
  await Promise.all([bd().from('cia_mensajes').delete().lt('creado', viejo), bd().from('cia_avisos').delete().lt('creado', viejo), bd().from('cia_informes').delete().lt('creado', viejo), bd().from('cia_datos').delete().eq('coleccion', 'observaciones').lt('creado', viejo)]);
};
export const config = { region: 'dub', schedule: '0 * * * *' };
