// Une la pagina con Supabase, la IA (Netlify) y la voz. Expone la misma interfaz que usaba el prototipo.
(() => {
  const $ = i => document.getElementById(i), sb = supabase.createClient(CONFIG.url, CONFIG.clave); let hogar, papel, yo, consiente = false, abre; const dentro = new Promise(ok => abre = ok);
  const ok = async p => { const { data, error } = await p; if (error) throw error; return data; };
  const pase = async () => (await sb.auth.getSession()).data.session?.access_token;
  const api = async (ruta, o = {}) => fetch('/api/' + ruta, { ...o, headers: { authorization: 'Bearer ' + await pase(), 'x-hogar': hogar || '', ...(o.body ? { 'content-type': 'application/json' } : {}) } });
  const foto = r => ({ id: r?.id, exists: !!r, data: () => r?.datos });
  const db = {
    doc: ruta => { const [coleccion, id] = ruta.split('/'); return {
      get: async () => foto(await ok(sb.from('cia_datos').select('id,datos').match({ hogar, coleccion, id }).maybeSingle())),
      set: datos => ok(sb.from('cia_datos').upsert({ hogar, coleccion, id, datos })), delete: () => ok(sb.from('cia_datos').delete().match({ hogar, coleccion, id })) }; },
    collection: coleccion => ({ get: async () => ({ docs: (await ok(sb.from('cia_datos').select('id,datos').eq('hogar', hogar).eq('coleccion', coleccion).order('creado', { ascending: false }).limit(300))).reverse().map(foto) }) }),
  };
  const b64 = b => new Promise((bien, mal) => { const f = new FileReader(); f.onload = () => bien(f.result.split(',')[1]); f.onerror = mal; f.readAsDataURL(b); });
  const sample = async (t, o = {}) => {
    const lista = typeof t === 'string' ? [{ role: 'user', content: t }] : t, falla = (code) => Object.assign(new Error(code), { code });
    try {
      const r = await api('charla', { method: 'POST', signal: o.signal, body: JSON.stringify({ sistema: lista.length > 1 ? lista[0].content : 'Responde en castellano.', turnos: lista.length > 1 ? lista.slice(1) : lista, foto: o.images?.[0] ? await b64(o.images[0]) : undefined }) });
      if (!r.ok) throw falla(r.status === 429 ? 'rate_limited' : r.status === 401 || r.status === 403 ? 'not_granted' : 'upstream_error');
      const l = r.body.getReader(), d = new TextDecoder(); let text = '';
      for (;;) { const { value, done } = await l.read(); if (done) break; const delta = d.decode(value, { stream: true }); text += delta; o.onText?.({ text, delta }); }
      if (!text.trim()) throw falla('upstream_error'); return { text };
    } catch (e) { throw e.name === 'AbortError' ? falla('cancelled') : e.code ? e : falla('upstream_error'); }
  };
  sample.limits = async () => ({ images: true });
  const assets = {
    upload: async b => { const id = `${hogar}/${crypto.randomUUID()}.jpg`; await ok(sb.storage.from('cia-fotos').upload(id, b, { contentType: 'image/jpeg' })); return { id }; },
    url: async id => (await ok(sb.storage.from('cia-fotos').createSignedUrl(id, 3600))).signedUrl, delete: id => ok(sb.storage.from('cia-fotos').remove([id])),
  };
  const tts = { get lista() { return VozPajaro.estado !== 'error' && !document.documentElement.lang.startsWith('ca'); }, add: (t, o) => VozPajaro.add(t, { ritmo: o?.rate || .97 }), carga: () => VozPajaro.carga(), stop: async () => VozPajaro.para(), speak: async (t, o) => { if (VozPajaro.estado === 'error' || o?.language === 'ca') throw Object.assign(new Error('voz'), { code: 'sin_voz' }); await VozPajaro.di(t, { ritmo: o?.rate || .97 }); } };
  const todo = { db, sample, assets, tts, dictation: null };
  window.claude = { use: async n => { await dentro; return todo[n] || null; } };
  let calor = 0;
  window.puente = {
    /** Deja el servidor despierto mientras la persona empieza a hablar */
    despierta() { if (Date.now() - calor > 240000) { calor = Date.now(); fetch('/api/charla').catch(() => {}); } },
    sb, ok, api, dentro, get hogar() { return hogar; }, get papel() { return papel; }, get yo() { return yo; },
    leeBio: async () => { const x = await db.doc('ajustes/biografia').get(); return x.exists ? { ...x.data() } : {}; }, guardaBio: d => db.doc('ajustes/biografia').set(d), consentido: () => consiente, consiente: async quien => { await db.doc('ajustes/consentimiento').set({ quien, cuando: new Date().toISOString(), version: 1 }); consiente = true; },
    mensajes: (persona, pajaro) => ok(sb.from('cia_mensajes').insert([...(persona ? [{ hogar, quien: 'persona', texto: persona.slice(0, 4000) }] : []), { hogar, quien: 'pajaro', texto: pajaro.slice(0, 4000) }])).catch(() => {}),
  };
  const di = t => $('enEstado').textContent = t, abreEntrar = paso => { $('enF').hidden = paso !== 'cuenta'; $('hoF').hidden = paso !== 'hogar'; if (!$('entrar').open) $('entrar').showModal(); };
  // La invitacion va detras de la almohadilla: no llega al servidor ni a sus registros
  const inv = new URLSearchParams(location.hash.slice(1)).get('invita'); if (inv) { sessionStorage.setItem('invita', inv); history.replaceState(null, '', '/'); }
  async function pasa() {
    const s = (await sb.auth.getSession()).data.session; if (!s) { abreEntrar('cuenta'); if (sessionStorage.getItem('invita')) di('Te han invitado. Entra o crea tu cuenta para aceptar.'); return; }
    yo = s.user.id; const t = sessionStorage.getItem('invita');
    if (t) { sessionStorage.removeItem('invita'); const a = await sb.rpc('cia_acepta', { t }); if (a.error) { abreEntrar('hogar'); $('hoEstado').textContent = 'La invitación no vale: ya se usó o ha caducado. Pide otra.'; } else localStorage.setItem('hogar', a.data); }
    const { data: l, error } = await sb.rpc('cia_mis_hogares'); if (error) { abreEntrar('cuenta'); return di('La base de datos no responde o aún no está preparada.'); }
    const h = l.find(x => x.id === localStorage.getItem('hogar') && x.activo) || l.find(x => x.activo);
    if (!h) { abreEntrar('hogar'); if (l.length) { $('hoNuevo').hidden = true; $('hoEstado').textContent = `«${l[0].nombre}» está creado. Falta que el equipo de CompanIA lo active.`; } const ad = await sb.rpc('cia_es_admin'); if (ad.data) $('hoAdmin').hidden = false; return; }
    hogar = h.id; papel = h.papel; localStorage.setItem('hogar', hogar); window.puente.hogares = l; window.puente.nombreHogar = h.nombre;
    document.documentElement.dataset.papel = papel; try { if (papel !== 'lector') consiente = (await db.doc('ajustes/consentimiento').get()).exists; } catch {} $('entrar').close(); abre();
  }
  $('hoF').onsubmit = async e => { e.preventDefault(); const { error } = await sb.rpc('cia_crea_hogar', { p_nombre: $('hoNombre').value, p_yo: $('hoYo').value }); if (error) { $('hoEstado').textContent = 'No se ha podido crear.'; return; } pasa(); };
  $('entrar').addEventListener('cancel', e => e.preventDefault());
  $('enF').onsubmit = async e => { e.preventDefault(); di('Entrando…'); const { error } = await sb.auth.signInWithPassword({ email: $('enCorreo').value, password: $('enClave').value }); if (error) return di('El correo o la contraseña no son correctos.'); pasa(); };
  $('enNueva').onclick = async () => { if (!$('enF').reportValidity()) return; if ($('enClave').value.length < 10) return di('Para una cuenta nueva, la contraseña necesita 10 caracteres o más.'); di('Creando…'); const { data, error } = await sb.auth.signUp({ email: $('enCorreo').value, password: $('enClave').value }); if (error) return di(/already/i.test(error.message) ? 'Ese correo ya tiene cuenta. Escribe su contraseña y pulsa Entrar.' : 'No se ha podido crear la cuenta. Prueba con otra contraseña o inténtalo más tarde.'); if (!data.session) return di('Confirma el correo que te hemos enviado y vuelve a entrar.'); pasa(); };
  $('salir').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); try { localStorage.removeItem('cara'); localStorage.removeItem('auto'); localStorage.removeItem('hogar'); } catch {} location.reload(); };
  pasa();
})();
