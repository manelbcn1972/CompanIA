// Castellano de España a IPA, con la misma notacion que usa el modelo de voz
const U = ['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'];
const D = ['', '', '', 'treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'], C = ['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
export function numero(n) {
  n = Math.floor(n); if (n < 30) return U[n];
  if (n < 100) return D[n / 10 | 0] + (n % 10 ? ' y ' + U[n % 10] : ''); if (n === 100) return 'cien';
  if (n < 1000) return C[n / 100 | 0] + (n % 100 ? ' ' + numero(n % 100) : '');
  if (n < 1e6) { const m = n / 1000 | 0; return (m === 1 ? 'mil' : numero(m).replace(/uno$/, 'ún') + ' mil') + (n % 1000 ? ' ' + numero(n % 1000) : ''); }
  return String(n).split('').map(d => U[+d]).join(' ');
}
export const enLetras = t => t
  .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => `${+h === 1 ? 'una' : numero(+h)}${+m ? ' y ' + (+m === 30 ? 'media' : +m === 15 ? 'cuarto' : numero(+m)) : ''}`)
  .replace(/(\d+)[.](\d{3})\b/g, '$1$2').replace(/(\d+),(\d+)/g, (_, a, b) => numero(+a) + ' coma ' + numero(+b)).replace(/\d+/g, d => d.length > 6 ? [...d].map(x => U[+x]).join(' ') : numero(+d))
  .replace(/%/g, ' por ciento').replace(/€/g, ' euros').replace(/\bSra\.?\s/g, 'señora ').replace(/\bSr\.?\s/g, 'señor ').replace(/\bDra\.?\s/g, 'doctora ').replace(/\bDr\.?\s/g, 'doctor ');
const ATONAS = new Set('el la los las lo un de del al a en con por para sin y e o u que me te se nos os le les mi tu su mis tus sus si como pero'.split(' '));
const V = 'aeiouáéíóú', fuerte = 'aeoáéíóú', tilde = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
function acento(p) { // posicion de la vocal tonica
  const t = [...p].findIndex(c => 'áéíóú'.includes(c)); if (t >= 0) return t;
  const n = []; for (let i = 0; i < p.length; i++) if (V.includes(p[i]) || p[i] === 'ü') {
    if (p[i] === 'u' && 'gq'.includes(p[i - 1]) && 'eiéí'.includes(p[i + 1] || '-')) continue;
    const a = n.at(-1); if (a && a.fin === i - 1 && !(fuerte.includes(p[a.fin]) && fuerte.includes(p[i]))) { a.fin = i; if (fuerte.includes(p[i]) || !fuerte.includes(p[a.v])) a.v = i; } else n.push({ v: i, fin: i });
  } else if (p[i] === 'y' && i === p.length - 1 && n.length && n.at(-1).fin === i - 1) n.at(-1).fin = i;
  if (!n.length) return -1; return (n.length > 1 && /[aeiouns]$/.test(p) ? n.at(-2) : n.at(-1)).v;
}
export function palabra(p, previa = '') {
  const ac = ATONAS.has(p) ? -1 : acento(p); let s = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i], a = p[i - 1] || '', b = p[i + 1] || '', suave = i > 0 ? !/[mnñ]/.test(a) : /[aeiouáéíóúlrs]$/.test(previa);
    if (i === ac) s += 'ˈ';
    if (V.includes(c)) {
      const x = tilde[c] || c;
      if (x === 'u' && 'gq'.includes(a) && a && 'eiéí'.includes(b) && b) continue;
      if (i !== ac && c === 'i' && V.includes(b) && b) s += 'j'; else if (i !== ac && c === 'u' && V.includes(b) && b) s += 'w';
      else if (i !== ac && c === 'i' && V.includes(a) && a) s += 'ɪ'; else if (i !== ac && c === 'u' && V.includes(a) && a) s += 'ʊ'; else s += x; continue;
    }
    if (c === 'ü') s += 'w'; else if (c === 'b' || c === 'v') s += suave ? 'β' : 'b'; else if (c === 'd') s += suave && a !== 'l' ? 'ð' : 'd';
    else if (c === 'g') s += /[eiéí]/.test(b) ? 'x' : suave ? 'ɣ' : 'ɡ'; else if (c === 'j') s += 'x'; else if (c === 'ñ') s += 'ɲ'; else if (c === 'h') s += '';
    else if (c === 'c') { if (b === 'h') { s += 'tʃ'; i++; } else s += /[eiéí]/.test(b) ? 'θ' : 'k'; }
    else if (c === 'z') s += 'θ'; else if (c === 'q') s += 'k'; else if (c === 'x') s += i ? 'ks' : 's'; else if (c === 'w') s += 'w';
    else if (c === 'l' && b === 'l') { s += 'ʎ'; i++; } else if (c === 'y') s += p.length === 1 ? 'i' : V.includes(b) && b ? 'ʝ' : 'ɪ';
    else if (c === 'r') { if (b === 'r') { s += 'r'; i++; } else s += i === 0 || /[nls]/.test(a) ? 'r' : 'ɾ'; }
    else if (c === 'n' && /[gckqj]/.test(b) && !(b === 'c' && /[eih]/.test(p[i + 2] || ''))) s += 'ŋ';
    else if ('fklmnpst'.includes(c)) s += c;
  }
  return s;
}
export function fonetiza(t) {
  let previa = '', s = '';
  for (const x of enLetras(t).toLowerCase().normalize('NFC').match(/[a-záéíóúüñ]+|[.,;:!?…]+/g) || []) {
    if (/[.,;:!?…]/.test(x[0])) { s = s.trimEnd() + (x[0] === '…' ? '.' : x[0]) + ' '; previa = ''; } else { s += palabra(x, previa) + ' '; previa = x; }
  }
  return s.trim();
}
