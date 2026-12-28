// TSL → JS dla podglądu gondoli bez karty (`scripts/gondola-podglad.mjs`): te same grafy `gaz.js` i `material.js`, przetłumaczone na
// zwykły kod JS. Węzeł to lista wyrażeń (po jednym na składową); `toVar`, `If`, `Loop` dopisują instrukcje. Tylko to, czego gondola używa.
import { registerHooks } from 'node:module';

const SR = Symbol('sr');
let kod = null, nr = 0;
export const srodowisko = [];                       // obiekty uniformów i tekstur, do których sięga kod: E[i]
const skladowe = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 }, emit = (s) => { if (!kod) throw new Error('instrukcja poza Fn'); kod.push(s); };
const W = (v) => (v && v[SR] ? v : typeof v === 'number' ? wezel([Object.is(v, -0) ? '0' : v < 0 ? `(${v})` : String(v)]) : typeof v === 'boolean' ? wezel([String(v)]) : blad(v));
const blad = (v) => { throw new Error(`TSL→JS: nieznany węzeł ${String(v)}`); };
const wspolnie = (A, f) => { const a = A.map(W), n = Math.max(...a.map((v) => v.c.length)), w = wezel(Array.from({ length: n }, (_, i) => f(...a.map((v) => v.c[v.c.length === 1 ? 0 : i])))); return kod && w.c.some((c) => c.length > 220) ? zmienna(w) : w; };
const zmienna = (v) => { const w = W(v), id = `v${nr++}`; w.c.forEach((c, i) => emit(`let ${id}_${i}=${c};`)); return wezel(w.c.map((_, i) => `${id}_${i}`)); };
const raz = (v) => { const w = W(v); return kod && w.c.some((c) => c.length > 40) ? zmienna(w) : w; };
const op = (z) => (a, b) => wspolnie([a, b], (x, y) => `(${x}${z}${y})`), fn = (n) => (...a) => wspolnie(a, (...x) => `${n}(${x.join(',')})`);
const M = {
  add: (a, ...b) => b.reduce(op('+'), W(a)), sub: (a, ...b) => b.reduce(op('-'), W(a)), mul: (a, ...b) => b.reduce(op('*'), W(a)), div: op('/'),
  negate: (a) => wspolnie([a], (x) => `(-${x})`), oneMinus: (a) => wspolnie([a], (x) => `(1-${x})`),
  max: (a, ...b) => b.reduce((x, y) => fn('Math.max')(x, y), W(a)), min: (a, ...b) => b.reduce((x, y) => fn('Math.min')(x, y), W(a)), pow: fn('POW'), pow2: (a) => { const v = raz(a); return M.mul(v, v); },
  clamp: (a, x = 0, y = 1) => fn('CL')(a, x, y), saturate: (a) => fn('CL')(a, 0, 1),
  abs: fn('Math.abs'), sin: fn('Math.sin'), cos: fn('Math.cos'), exp: fn('Math.exp'), sqrt: fn('SQ'), floor: fn('Math.floor'), fract: fn('FR'),
  lessThan: op('<'), greaterThan: op('>'), and: op('&&'), or: op('||'), select: (c, a, b) => wspolnie([c, a, b], (x, y, z) => `(${x}?${y}:${z})`),
  toInt: (a) => wspolnie([a], (x) => `(${x}|0)`), level: (a) => a, setGroup: (a) => a, setName: (a) => a, toStack: (a) => a, toVar: (a) => zmienna(a),
  assign: (a, b) => { const w = W(b); if (a.pisz) a.pisz(w); else { const t = w.c.length > 1 ? zmienna(w) : w; a.c.forEach((c, i) => emit(`${c}=${t.c[t.c.length === 1 ? 0 : i]};`)); } return a; },
  addAssign: (a, b) => M.assign(a, M.add(a, b)), mulAssign: (a, b) => M.assign(a, M.mul(a, b))
};
function wezel(c, extra = {}) {
  const o = { c, [SR]: true, ...extra };
  return new Proxy(o, { get(t, k) {
    if (k in t) return t[k];
    if (typeof k === 'string') { if (M[k]) return (...a) => M[k](p(t), ...a); if (/^[xyzwrgba]{1,4}$/.test(k)) return wezel([...k].map((s) => t.c[skladowe[s]] ?? blad(k))); }
    return undefined;
  }, set(t, k, v) { t[k] = v; return true; } });
}
const p = (t) => wezel(t.c, t);
const wejscie = (n, ile) => wezel(Array.from({ length: ile }, (_, i) => `I.${n}${i}`), { pisz() {} });
const ILE = { float: 1, vec2: 2, vec3: 3, vec4: 4, int: 1 };
export const T = {
  szum3: (q) => { const v = W(q); return zmienna(wezel([`SZ(${v.c.join(',')})`])); },
  Fn: (f) => (...a) => { if (kod) return f(a); kod = []; const w = f([{}]); const wynik = { [SR]: true, program: kod, wyjscie: w, c: w?.c }; kod = null; return wynik; },
  If: (c, f) => { emit(`if(${W(c).c[0]}){`); f(); emit('}'); const dalej = { Else: (g) => { emit('else{'); g(); emit('}'); return dalej; }, ElseIf: (d, g) => { emit(`else if(${W(d).c[0]}){`); g(); emit('}'); return dalej; } }; return dalej; },
  Loop: (n, f) => { const i = `i${nr++}`; emit(`for(let ${i}=0;${i}<${n};${i}++){`); f({ i: wezel([i]) }); emit('}'); }, Break: () => emit('break;'),
  attribute: (n, t) => wejscie(n, ILE[t]), varyingProperty: (t, n) => wejscie(n, ILE[t]), uv: () => wejscie('uv', 2), fwidth: (a) => wspolnie([a], () => 'I.fw0'),
  uniform: (v) => { const i = srodowisko.push(v !== null && typeof v === 'object' ? { value: v } : { value: v }) - 1, o = srodowisko[i], K = v?.isVector4 ? 'xyzw' : v?.isVector3 ? 'xyz' : v?.isVector2 ? 'xy' : v?.isColor ? 'rgb' : null;
    const w = wezel(K ? [...K].map((k) => `E[${i}].value.${k}`) : [`E[${i}].value`]); return new Proxy(w, { get: (t, k) => (k === 'value' ? o.value : t[k]), set: (t, k, x) => { if (k === 'value') o.value = x; return true; } }); },
  uniformArray: (a, t) => { const i = srodowisko.push(a) - 1, K = t === 'color' ? 'rgb' : 'xyzw', w = { array: a, setName: () => w, setGroup: () => w, element: (n) => { const q = raz(M.toInt(n)); return wezel([...K].map((k) => `E[${i}][${q.c[0]}].${k}`)); } }; return w; },
  texture3D: (tex, uvw) => { const i = srodowisko.push(tex.image) - 1, q = W(uvw), id = `t${nr++}`; emit(`const ${id}=S3(E[${i}],${q.c.join(',')});let ${id}_0=${id}[0],${id}_1=${id}[1];`); return wezel([`${id}_0`, `${id}_1`]); },
  float: (v) => W(v), int: (v) => M.toInt(v), vec2: (...a) => zloz(a, 2), vec3: (...a) => zloz(a, 3), vec4: (...a) => zloz(a, 4),
  mix: (a, b, t) => wspolnie([a, b, raz(t)], (x, y, z) => `(${x}+(${y}-${x})*${z})`), step: (e, x) => wspolnie([e, x], (a, b) => `(${b}<${a}?0:1)`), smoothstep: (a, b, x) => wspolnie([a, b, x], (q, w, e) => `SS(${q},${w},${e})`),
  dot: (a, b) => { const x = raz(a), y = raz(b); return wezel([`(${x.c.map((c, i) => `${c}*${y.c[i]}`).join('+')})`]); }, length: (a) => { const x = raz(a); return wezel([`Math.sqrt(${x.c.map((c) => `${c}*${c}`).join('+')})`]); },
  atan: (a, b) => (b === undefined ? fn('Math.atan')(a) : fn('Math.atan2')(a, b)), viewZToPerspectiveDepth: (z) => { emit(`I.wej=-(${W(z).c[0]});`); return W(0); },
  positionGeometry: wejscie('pg', 3), normalGeometry: wejscie('ng', 3), normalLocal: wejscie('nl', 3), positionView: wejscie('pv', 3), cameraNear: wezel(['0.5']), cameraFar: wezel(['1e5']), screenCoordinate: wejscie('sc', 2),
  modelViewMatrix: wezel(['1', '1', '1', '1'], { mul: (v) => W(v) }), depth: wezel(['I.gl'], { pisz(w) { emit(`I.gl=${w.c[0]};`); } })
};
const zloz = (a, n) => { const c = a.flatMap((v) => W(v).c); return wezel(c.length === 1 ? Array(n).fill(c[0]) : c.slice(0, n)); };
for (const k of ['max', 'min', 'abs', 'sin', 'cos', 'exp', 'sqrt', 'floor', 'fract', 'clamp', 'pow']) T[k] = M[k];
/** Próbka tekstury 3D z powtarzaniem i filtrem liniowym (R, G). */
function S3(im, x, y, z) {
  const n = im.width, D = im.liczby, f = (v) => { v = (v - Math.floor(v)) * n - 0.5; return v < 0 ? v + n : v; }, X = f(x), Y = f(y), Z = f(z), x0 = X | 0, y0 = Y | 0, z0 = Z | 0, a = X - x0, b = Y - y0, c = Z - z0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n, z1 = (z0 + 1) % n;
  const o = (i, j, k) => ((k * n + j) * n + i) * 2, w = [0, 0];
  for (let m = 0; m < 2; m++) {
    const p0 = D[o(x0, y0, z0) + m] * (1 - a) + D[o(x1, y0, z0) + m] * a, p1 = D[o(x0, y1, z0) + m] * (1 - a) + D[o(x1, y1, z0) + m] * a, p2 = D[o(x0, y0, z1) + m] * (1 - a) + D[o(x1, y0, z1) + m] * a, p3 = D[o(x0, y1, z1) + m] * (1 - a) + D[o(x1, y1, z1) + m] * a;
    w[m] = (p0 * (1 - b) + p1 * b) * (1 - c) + (p2 * (1 - b) + p3 * b) * c;
  }
  return w;
}
const CL = (v, a, b) => (v < a ? a : v > b ? b : v), FR = (v) => v - Math.floor(v), SS = (a, b, x) => { const t = CL((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, SQ = (v) => Math.sqrt(v > 0 ? v : 0), POW = (a, b) => Math.pow(a > 0 ? a : 0, b);
const h13 = (x, y, z) => { x = FR(x * 0.1031); y = FR(y * 0.1031); z = FR(z * 0.1031); const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32); return FR((x + d + y + d) * (z + d)); };
function SZ(x, y, z) {      // `szum3` z materiałów okrętów
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (v) => v * v * (3 - 2 * v), a = f(x - i), b = f(y - j), c = f(z - k), L = (p, q, t) => p + (q - p) * t;
  return L(L(L(h13(i, j, k), h13(i + 1, j, k), a), L(h13(i, j + 1, k), h13(i + 1, j + 1, k), a), b), L(L(h13(i, j, k + 1), h13(i + 1, j, k + 1), a), L(h13(i, j + 1, k + 1), h13(i + 1, j + 1, k + 1), a), b), c) * 2 - 1;
}
/** Funkcja JS (I — wejścia, E — środowisko) z programu `Fn` albo zbioru węzłów { nazwa: węzeł }. */
export function skompiluj(wezly) {
  const linie = [], wyn = [];
  for (const [n, w] of Object.entries(wezly)) { if (w.program) linie.push(...w.program); wyn.push(`${n}:[${(w.wyjscie || w).c.join(',')}]`); }
  return new Function('E', 'S3', 'CL', 'FR', 'SS', 'SQ', 'POW', 'SZ', `return (I)=>{${linie.join('\n')}\nreturn {${wyn.join(',')}};}`)(srodowisko, S3, CL, FR, SS, SQ, POW, SZ);
}
/** Węzły zbudowane poza `Fn` (materiał): `raz` i tekstury potrzebują miejsca na instrukcje. */
export function wProgramie(f) { kod = []; const w = f(), program = kod; kod = null; return { program, w }; }

/** Moduły `gondola/gaz.js` i `gondola/material.js` wczytane PO tym wywołaniu dostają tłumacza zamiast `three/tsl`. */
export async function podmienTSL() {
  globalThis.__gondolaTSL = T;
  const wirtualny = (kod) => ({ url: `data:text/javascript,${encodeURIComponent(kod)}`, shortCircuit: true });
  registerHooks({ resolve(co, ktx, dalej) {
    if (/\/gondola\/(gaz|gazSzeroki|gazLamel|gazSkrzydla|material)\.js/.test(ktx.parentURL || '')) {
      if (co === 'three/tsl') return wirtualny(`export const {${Object.keys(T).join(',')}} = globalThis.__gondolaTSL;`);
      if (co.endsWith('/noise.js')) return wirtualny('export const fxNoise = { noise3D: () => ({ image: globalThis.__gondolaSzum }) };');
      if (co.endsWith('/ziarno.js')) return wirtualny('const T = globalThis.__gondolaTSL; export const ziarnoPiksela = () => T.float(52.9829189).mul(T.dot(T.floor(T.screenCoordinate), T.vec2(0.06711056, 0.00583715)).fract()).fract();');
      if (co.endsWith('/piksel.js')) return wirtualny('export const pikselNaOdleglosc = () => globalThis.__gondolaTSL.float(0.00042);');
      if (co.endsWith('/atmosfera.js')) return wirtualny('export const widokWAtmosferze = (m) => m;');
      if (co.endsWith('/swiatloKadluba.js')) return wirtualny('export const zastosujSwiatloKadluba = (m) => m;');
      if (co.endsWith('/shipMaterials3D.tsl.js')) return wirtualny('export const szum3 = globalThis.__gondolaTSL.szum3;');
    }
    return dalej(co, ktx);
  } });
  const { bakeNoise3D } = await import('../src/3d/fx/noise.js'), a = bakeNoise3D(), l = new Float32Array(a.length / 2);
  for (let i = 0; i < l.length / 2; i++) { l[i * 2] = a[i * 4]; l[i * 2 + 1] = a[i * 4 + 1]; }
  globalThis.__gondolaSzum = { width: 64, liczby: l };
}
