import { AGENDA, entra, google, json } from '../lib/comun.mjs';
export default async req => {
  const { hogar, mal } = await entra(req); if (mal) return mal;
  const g = await google(hogar, AGENDA); if (!g) return json({ eventos: [] });
  const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '30', timeMin: new Date(Date.now() - 36e5).toISOString(), timeMax: new Date(Date.now() + 864e5).toISOString(), fields: 'items(id,summary,location,start,status)' });
  const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + q, { headers: { authorization: 'Bearer ' + g.pase } }); if (!r.ok) return json({ error: 'agenda_' + r.status }, 502);
  return json({ eventos: ((await r.json()).items || []).filter(e => e.start?.dateTime && e.status !== 'cancelled').map(e => ({ id: e.id, texto: String(e.summary || 'Cita').slice(0, 150) + (e.location ? ', en ' + e.location.slice(0, 80) : ''), inicio: e.start.dateTime })) });
};
export const config = { region: 'dub', path: '/api/agenda' };
