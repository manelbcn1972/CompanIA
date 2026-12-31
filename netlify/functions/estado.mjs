import { bd, entra, json } from '../lib/comun.mjs';
/** Dice que servicios estan configurados. Nunca devuelve claves. */
export default async req => {
  const { mal } = await entra(req, ['titular']); if (mal) return mal; const hay = k => !!process.env[k];
  const { error } = await bd().from('cia_hogares').select('id').limit(1);
  return json({ base: !error, ia: hay('ANTHROPIC_API_KEY'), google: hay('GOOGLE_CLIENT_ID') && hay('GOOGLE_CLIENT_SECRET'), cifrado: (process.env.CIFRADO || '').length >= 32, horario: process.env.CONTEXT === 'production' || !process.env.CONTEXT ? 'Cada hora, si está desplegado' : 'Solo en producción' });
};
export const config = { region: 'dub', path: '/api/estado' };
