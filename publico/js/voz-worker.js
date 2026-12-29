// Voz del pajaro: Kokoro (Apache 2.0) dentro del dispositivo. El texto no sale de la tablet para hacerse voz.
import { KokoroTTS } from '../vendor/kokoro.web.js';
import { fonetiza } from './fonetica.js';
let voz, cola = Promise.resolve();
async function carga() {
  const gpu = !!self.navigator.gpu && !!(await self.navigator.gpu.requestAdapter().catch(() => null));
  voz = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
    dtype: gpu ? 'fp32' : 'q8', device: gpu ? 'webgpu' : 'wasm',
    progress_callback: p => p.status === 'progress' && postMessage({ tipo: 'baja', hecho: p.loaded, total: p.total }),
  });
  await habla('Hola.', 1);
  // Si tarda mas de 5 veces lo que dura la frase, mejor la voz del dispositivo que hacer esperar
  const ini = performance.now(), r = await habla('¿Qué tal has dormido hoy?', .7), veces = (performance.now() - ini) / (r.audio.length / r.sampling_rate / 1.38 * 1000);
  if (veces > 5) return postMessage({ tipo: 'error', detalle: 'voz demasiado lenta en este equipo: x' + veces.toFixed(1) });
  postMessage({ tipo: 'lista', gpu });
}
async function habla(texto, speed) {
  const { input_ids } = voz.tokenizer(fonetiza(texto), { truncation: true });
  return voz.generate_from_ids(input_ids, { voice: 'ef_dora', speed });
}
onmessage = ({ data }) => {
  if (data.tipo === 'carga') carga().catch(e => postMessage({ tipo: 'error', detalle: String(e?.message || e) }));
  if (data.tipo === 'habla') cola = cola.then(async () => {
    const a = performance.now();
    try { const r = await habla(data.texto, data.speed); postMessage({ tipo: 'audio', id: data.id, audio: r.audio, sr: r.sampling_rate, ms: performance.now() - a }, [r.audio.buffer]); }
    catch (e) { postMessage({ tipo: 'audio', id: data.id, error: String(e?.message || e) }); }
  });
};
