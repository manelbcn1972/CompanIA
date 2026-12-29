// Se genera despacio y se reproduce mas rapido: sube el tono sin correr al hablar
(() => {
  let w, estado = 'nada', ctx, n = 0, turno = 0, fuente = null, fila = Promise.resolve(); const esperan = new Map(), avisa = new Set();
  const cambia = (e, x) => { estado = e; avisa.forEach(f => f(e, x)); };
  function carga() {
    if (w) return; cambia('bajando', 0);
    w = new Worker('js/voz-worker.js', { type: 'module' });
    w.onerror = () => cambia('error');
    w.onmessage = ({ data: d }) => {
      if (d.tipo === 'baja') cambia('bajando', d.total ? d.hecho / d.total : 0);
      if (d.tipo === 'lista') { try { localStorage.setItem('vozLista', '1'); } catch {} cambia('lista'); } if (d.tipo === 'error') { console.warn('voz', d.detalle); cambia('error'); }
      if (d.tipo === 'audio') { esperan.get(d.id)?.(d); esperan.delete(d.id); }
    };
    w.postMessage({ tipo: 'carga' });
  }
  /** Espera a que la voz elegida este lista; no la cambia por otra a escondidas */
  const espera = () => { carga(); return new Promise((ok, mal) => {
    const fin = () => { avisa.delete(mira); clearTimeout(t); }, no = () => { fin(); mal(Object.assign(new Error('voz'), { code: 'sin_voz' })); };
    const mira = e => { if (e === 'lista') { fin(); ok(); } else if (e === 'error') no(); }, t = setTimeout(no, 240000);
    avisa.add(mira); mira(estado);
  }); };
  const pide = (texto, speed) => new Promise(ok => { const id = ++n; esperan.set(id, ok); w.postMessage({ tipo: 'habla', id, texto, speed }); });
  const suena = (d, tono) => new Promise(ok => {
    if (d.error || !d.audio?.length) return ok();
    const b = ctx.createBuffer(1, d.audio.length, d.sr); b.copyToChannel(d.audio, 0);
    fuente = ctx.createBufferSource(); fuente.buffer = b; fuente.playbackRate.value = tono; fuente.connect(ctx.destination); fuente.onended = ok; fuente.start();
  });
  window.VozPajaro = {
    carga, get estado() { return estado; }, alCambiar: f => avisa.add(f),
    despierta() { ctx ||= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); },
    async di(texto, { tono = 1.38, ritmo = .97 } = {}) {
      const yo = ++turno; this.despierta(); await espera(); if (yo !== turno) return; if (ctx.state !== 'running') await new Promise(r => setTimeout(r, 250));
      if (ctx.state !== 'running') throw Object.assign(new Error('toque'), { code: 'no_gesture' });
      const frases = (texto.match(/[^.!?…]+[.!?…]*\s*/g) || [texto]).map(x => x.trim()).filter(Boolean).slice(0, 12), audios = frases.map(f => pide(f, ritmo / tono));
      for (const a of audios) { const d = await a; if (yo !== turno) return; await suena(d, tono); if (yo !== turno) return; }
    },
    /** Pone una frase a la cola: se genera ya y suena cuando acaba la anterior */
    add(texto, { tono = 1.38, ritmo = .97 } = {}) { this.despierta(); const yo = turno, d = espera().then(() => yo === turno ? pide(texto, ritmo / tono) : {}); d.catch(() => {}); const p = fila.then(async () => { const r = await d; if (yo === turno) await suena(r, tono); }); fila = p.catch(() => {}); return p; },
    para() { turno++; try { fuente?.stop(); } catch {} },
  };
})();
