// WGSL kerneli three r183 → JS: liczy w Node prawdziwy kod karty, bez GPU. Obsługuje to, co three generuje dla kerneli
// światła odbitego ringu (skalary i wektory, if / for / break / return, tekstury, bufory, tablice uniformów); nieznana
// konstrukcja rzuca wyjątek z miejscem w kodzie. Składowe wektorów są osobnymi zmiennymi, a wyniki działań na f32
// zaokrągla `Math.fround`, więc widać też błędy precyzji karty.
//   const biegnij = tlumacz(kod);  biegnij(instanceIndex, { uniformy, bufory, tekstury })
//   uniformy  { nazwa pola: liczba albo { x, y, z, w } }     bufory { nazwa: tablica } (storage i tablice uniformów)
//   tekstury  { nazwa: { load(x, y, poziom), sample(u, v, poziom), store([x, y, z], [r, g, b, a]) } }
//   srodowisko(renderer, kernel, lustra) — kod i dane prosto z renderera po `renderer.compute(kernel)`;
//   lustra: Map(tekstura three → obiekt jak w `tekstury`)
import { DataUtils } from 'three';
import { funkcjeWMiejscu, zmienneWMain } from './wgslZmienne.mjs';

const POLA = { x: 0, y: 1, z: 2, w: 3 }, NA_LICZBE = { f32: 'f', i32: 'i', u32: 'u', bool: 'b' };
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const BITY_F = new Float32Array(1), BITY_U = new Uint32Array(BITY_F.buffer), doPol = (x) => DataUtils.toHalfFloat(Math.min(65504, Math.max(-65504, x)));
const FUNKCJE = {
  bityU: (x) => { BITY_F[0] = x; return BITY_U[0]; }, bityF: (x) => { BITY_U[0] = x; return BITY_F[0]; },
  pack2x16float: (x, y) => (doPol(x) | doPol(y) << 16) >>> 0, unpack2x16float: (u) => [DataUtils.fromHalfFloat(u & 65535), DataUtils.fromHalfFloat(u >>> 16)],
  pack2x16unorm: (x, y) => { const k = (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535); return (k(x) | k(y) << 16) >>> 0; }, unpack2x16unorm: (u) => [(u & 65535) / 65535, (u >>> 16) / 65535],
  floor: Math.floor, ceil: Math.ceil, fract: (x) => x - Math.floor(x), sin: Math.sin, cos: Math.cos, sqrt: Math.sqrt, abs: Math.abs, sign: Math.sign,
  asin: Math.asin, acos: Math.acos, log: Math.log, exp: Math.exp, exp2: (x) => 2 ** x, pow: Math.pow, log2: Math.log2, atan2: Math.atan2, round: Math.round, min: Math.min, max: Math.max,
  tsl_mod_float: (x, y) => x - y * Math.floor(x / y),
  clamp: (x, a, b) => Math.min(Math.max(x, a), b), mix: (a, b, t) => a + (b - a) * t, step: (e, x) => x >= e ? 1 : 0, smoothstep
};
const TYP = (t) => { if (t === 'mat4x4<f32>') return { r: 'f', n: 16 }; const v = /^vec(\d)<(\w+)>$/.exec(t); return v ? { r: NA_LICZBE[v[2]], n: +v[1] } : { r: NA_LICZBE[t], n: 1 }; };
const PIERWSZENSTWO = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const LOGICZNE = new Set(['||', '&&', '==', '!=', '<', '>', '<=', '>=']);

export function tlumacz(wgsl) {
  wgsl = zmienneWMain(funkcjeWMiejscu(wgsl));
  const main = wgsl.slice(wgsl.indexOf('fn main')), cialo = main.slice(main.indexOf('// flow')).replace(/\/\/.*$/gm, '');
  const zmienne = {}, bufory = {}, petle = new Set();
  for (const m of main.matchAll(/var (\w+) : ([\w<>]+);/g)) zmienne[m[1]] = TYP(m[2]);
  for (const m of wgsl.matchAll(/struct (\w+)Struct \{\s*value : array<\s*([\w<>]+)/g)) bufory[m[1]] = TYP(m[2].replace(/^atomic<(\w+)>+$/, '$1'));
  const pola = {}, grupy = new Set();   // zwykłe uniformy: struktura na grupę (`object`, `render`), nazwy pól bez powtórzeń
  for (const g of wgsl.matchAll(/var<uniform> (\w+) : (\w+);/g)) {
    if (bufory[g[1]]) continue;
    grupy.add(g[1]);
    for (const m of wgsl.slice(wgsl.indexOf(`struct ${g[2]} {`)).split('}')[0].matchAll(/(\w+) : ([\w<>]+)/g)) pola[m[1]] = TYP(m[2]);
  }

  const zn = [...cialo.matchAll(/\s*(\d+\.?\d*(?:e[-+]?\d+)?u?|[A-Za-z_]\w*(?:<\w+>)?|&&|\|\||<=|>=|==|!=|<<|>>|\+\+|[-+*/%<>=!(){}[\].,;:&|^])/gy)].map((m) => m[1]);
  let p = 0, tmp = 0;
  const blad = (co) => { throw new Error(`${co}: ${zn.slice(Math.max(0, p - 8), p).join(' ')} >>> ${zn.slice(p, p + 8).join(' ')}`); };
  const jest = (t) => zn[p] === t && (p++, true), oczekuj = (t) => { if (!jest(t)) blad(`oczekiwano „${t}”`); };
  // Wyrażenie = { r: rodzaj liczby, s: [kod składowych] }. Wartości używane wielokrotnie idą do stałych przed instrukcją.
  let przed = [];
  const prosta = (k) => /^-?[\w.]+$/.test(k);
  const stala = (e) => ({ r: e.r, s: e.s.map((k) => { if (prosta(k)) return k; const n = '_t' + tmp++; przed.push(`const ${n} = ${k};`); return n; }) });
  const licz = (r, k) => r === 'f' ? `Math.fround(${k})` : k, skl = (e, i) => e.s[e.s.length === 1 ? 0 : i];

  function wyrazenie(l = 0) {
    if (l === PIERWSZENSTWO.length) return jednoargumentowe();
    let a = wyrazenie(l + 1);
    while (PIERWSZENSTWO[l].includes(zn[p])) {
      const o = zn[p++];
      if (a.mat) {   // macierz uniformu razy wektor, kolumny jak w `Matrix4.elements`
        const v = stala(wyrazenie(l + 1)), M = a.mat;
        if (o !== '*' || v.s.length !== 4) blad('macierz mnoży tylko wektor vec4');
        a = { r: 'f', s: [0, 1, 2, 3].map((i) => licz('f', v.s.map((k, j) => `${M}.elements[${4 * j + i}] * ${k}`).join(' + '))) };
        continue;
      }
      const x = stala(a), y = stala(wyrazenie(l + 1)), n = Math.max(x.s.length, y.s.length);
      const js = o === '==' ? '===' : o === '!=' ? '!==' : o;
      a = { r: LOGICZNE.has(o) ? 'b' : x.r, s: Array.from({ length: n }, (_, i) => {
        const u = x.r === 'u' && !LOGICZNE.has(o);   // u32 zawija się przy 2^32, przesunięcie jest bez znaku
        if ((o === '<<' || o === '>>') && x.s.length !== y.s.length) blad('WGSL nie przesuwa wektora o liczbę');      // karta odrzuca cały shader
        if (u && o === '*') return `(Math.imul(${skl(x, i)}, ${skl(y, i)}) >>> 0)`;
        const k = `(${skl(x, i)} ${u && o === '>>' ? '>>>' : js} ${skl(y, i)})`;
        if (u && '^&|<<'.includes(o)) return `(${k} >>> 0)`;
        return LOGICZNE.has(o) ? k : o === '/' && x.r !== 'f' ? `Math.trunc${k}` : licz(x.r, k);
      }) };
    }
    return a;
  }
  function jednoargumentowe() {
    if (jest('-')) { const e = stala(jednoargumentowe()); return { r: e.r, s: e.s.map((k) => `(-${k})`) }; }
    if (jest('!')) { const e = jednoargumentowe(); return { r: 'b', s: e.s.map((k) => `(!${k})`) }; }
    let e = podstawowe();
    while (jest('.')) { const pole = zn[p++]; e = { r: e.r, s: [...pole].map((c) => e.s[POLA[c]]) }; }
    return e;
  }
  const argumenty = () => { const a = []; while (zn[p] !== ')') { a.push(wyrazenie()); jest(','); } oczekuj(')'); return a; };
  const wektor = (k) => { const n = '_t' + tmp++; przed.push(`const ${n} = ${k};`); return { r: 'f', s: [0, 1, 2, 3].map((i) => `${n}[${i}]`) }; };
  function podstawowe() {
    const t = zn[p++];
    if (t === '(') { const e = wyrazenie(); oczekuj(')'); return e; }
    if (/^\d/.test(t)) return t.endsWith('u') ? { r: 'u', s: [t.slice(0, -1)] } : { r: /[.e]/.test(t) ? 'f' : 'i', s: [/[.e]/.test(t) ? String(Math.fround(+t)) : t] };
    if (t === 'true' || t === 'false') return { r: 'b', s: [t] };
    if (zn[p] !== '(') {
      if (zmienne[t]) return { r: zmienne[t].r, s: zmienne[t].n === 1 ? [t] : Array.from({ length: zmienne[t].n }, (_, i) => `${t}_${i}`) };
      if (t === 'workgroupId') return { r: 'u', s: ['wgr', '0', '0'] };
      if (t === 'invocationLocalIndex') return { r: 'u', s: ['wgr1'] };
      if (t === 'instanceIndex' || petle.has(t)) return { r: t === 'instanceIndex' ? 'u' : petle[t], s: [t] };
      if (grupy.has(t)) { oczekuj('.'); const n = zn[p++], f = pola[n]; if (f.n === 16) return { r: 'f', s: [], mat: `O.uniformy.${n}` }; return { r: f.r, s: f.n === 1 ? [`O.uniformy.${n}`] : [...'xyzw'].slice(0, f.n).map((c) => `O.uniformy.${n}.${c}`) }; }
      if (bufory[t]) {
        oczekuj('.'); oczekuj('value'); oczekuj('[');
        const i = stala(wyrazenie()); oczekuj(']');
        const b = bufory[t];
        return { r: b.r, s: Array.from({ length: b.n }, (_, k) => b.n === 1 ? `B_${t}[${i.s[0]}]` : `B_${t}[${b.n} * ${i.s[0]} + ${k}]`) };
      }
      return { r: 'tekstura', s: [t] };
    }
    oczekuj('(');
    if (t === 'atomicLoad') { oczekuj('&'); const e = podstawowe(); oczekuj(')'); return e; }
    if (t === 'atomicAdd') { oczekuj('&'); const c = podstawowe(); oczekuj(','); const e = wyrazenie().s[0]; oczekuj(')'); return { ...c, s: [`((${c.s[0]} = (${c.s[0]} + ${e}) >>> 0) - ${e} >>> 0)`] }; }      // wartość sprzed dodania
    const a = argumenty(), v = /^vec(\d)<(\w+)>$/.exec(t);
    if (t === 'f32') return { r: 'f', s: [licz('f', a[0].s[0])] };
    if (t === 'i32' || t === 'u32') return { r: t[0], s: [`Math.trunc(${a[0].s[0]})`] };
    if (v) {
      const r = NA_LICZBE[v[2]], s = a.map((e) => a.length === 1 && e.s.length === 1 ? stala(e) : e).flatMap((e) => e.s.map((k) => r !== 'f' && e.r === 'f' ? `Math.trunc(${k})` : k));
      return { r, s: s.length === 1 ? Array(+v[1]).fill(s[0]) : s };
    }
    const S = a.map(stala), suma = (x, y) => S[x].s.map((k, i) => `${k} * ${S[y].s[i]}`).join(' + ');
    switch (t) {
      case 'dot': return { r: 'f', s: [licz('f', suma(0, 1))] };
      case 'length': return { r: 'f', s: [licz('f', `Math.sqrt(${suma(0, 0)})`)] };
      case 'normalize': return { r: 'f', s: S[0].s.map((k) => licz('f', `${k} / Math.sqrt(${suma(0, 0)})`)) };
      case 'cross': { const [x, y] = [S[0].s, S[1].s]; return { r: 'f', s: [[1, 2], [2, 0], [0, 1]].map(([i, j]) => licz('f', `${x[i]} * ${y[j]} - ${x[j]} * ${y[i]}`)) }; }
      case 'all': return { r: 'b', s: [`(${S[0].s.join(' && ')})`] };
      // te same bity jako liczba innego rodzaju i pary połówek w jednym u32
      case 'bitcast<u32>': return { r: 'u', s: S[0].s.map((k) => `F.bityU(${k})`) };
      case 'bitcast<f32>': return { r: 'f', s: S[0].s.map((k) => `F.bityF(${k})`) };
      case 'pack2x16float': case 'pack2x16unorm': return { r: 'u', s: [`F.${t}(${S[0].s.join(', ')})`] };
      case 'unpack2x16float': case 'unpack2x16unorm': { const n = '_t' + tmp++; przed.push(`const ${n} = F.${t}(${S[0].s[0]});`); return { r: 'f', s: [`${n}[0]`, `${n}[1]`] }; }
      case 'textureLoad': return wektor(`X_${S[0].s[0]}.load(${S[1].s.join(', ')}, ${S[2]?.s[0] ?? 0})`);      // tekstura storage nie ma poziomu
      case 'textureSampleLevel': return wektor(`X_${S[0].s[0]}.sample(${S[2].s.join(', ')}, ${S[3].s[0]})`);
      case 'textureStore': if (S.length === 4) return { r: 'nic', s: [`X_${S[0].s[0]}.store([${S[1].s.join(', ')}, ${S[2].s[0]}], [${S[3].s.join(', ')}])`] };      // tablica tekstur: warstwa jako trzecia współrzędna
        return { r: 'nic', s: [`X_${S[0].s[0]}.store([${S[1].s.join(', ')}], [${S[2].s.join(', ')}])`] };
      default:
    }
    if (!FUNKCJE[t]) blad('nieznana funkcja ' + t);
    const n = Math.max(...S.map((e) => e.s.length));
    return { r: S[0].r, s: Array.from({ length: n }, (_, i) => licz(S[0].r, `F.${t}(${S.map((e) => skl(e, i)).join(', ')})`)) };
  }
  // `przed` należy do instrukcji: blok wewnątrz `if` ma własne stałe.
  const zStalymi = (f) => { const zapas = przed; przed = []; const k = f(), s = przed.join(' '); przed = zapas; return s ? `${s} ${k}` : k; };
  function instrukcja() {
    if (jest('{')) { let s = '{'; while (!jest('}')) s += instrukcja(); return s + '}'; }
    if (jest(';')) return '';
    if (jest('return')) { oczekuj(';'); return 'return;'; }
    if (jest('let')) { const n = zn[p++]; oczekuj('='); return zStalymi(() => { const e = wyrazenie(); oczekuj(';'); zmienne[n] = { r: e.r, n: e.s.length }; return e.s.map((k, i) => `${e.s.length === 1 ? n : `${n}_${i}`} = ${k};`).join(' '); }); }
    if (jest('var')) { zmienne[zn[p]] = TYP(zn[p + 2]); zn.splice(p + 1, 2); return instrukcja(); }      // `var n : T = wyrażenie;`
    if (jest('break')) { oczekuj(';'); return 'break;'; }
    if (jest('if')) return `{ ${zStalymi(() => { oczekuj('('); const w = wyrazenie().s[0]; oczekuj(')'); return `if (${w})`; })} ${instrukcja()}${jest('else') ? ' else ' + instrukcja() : ''} }\n`;
    if (jest('for')) {
      oczekuj('('); oczekuj('var'); const n = zn[p++]; oczekuj(':'); petle.add(n); petle[n] = NA_LICZBE[zn[p++]]; oczekuj('=');
      const a = wyrazenie().s[0]; oczekuj(';'); const w = wyrazenie().s[0]; oczekuj(';'); oczekuj(n); oczekuj('++'); oczekuj(')');
      // Granica pętli policzona raz, przed nią: kod three jej w środku nie zmienia. Zależna od licznika nie przejdzie, bo go tam jeszcze nie ma.
      const stale = przed.join(' '); przed = [];
      return `{ ${stale} for (let ${n} = ${a}; ${w}; ${n}++) ${instrukcja()} }`;
    }
    return `{ ${zStalymi(() => {
      if (zn[p] === 'textureStore') { const e = wyrazenie(); oczekuj(';'); return e.s[0] + ';'; }
      if (/^atomic(Add|Store|Min)$/.test(zn[p])) { const o = zn[p++]; oczekuj('('); oczekuj('&'); const c = podstawowe().s[0]; oczekuj(','); const e = wyrazenie().s[0]; oczekuj(')'); oczekuj(';'); return o === 'atomicMin' ? `${c} = Math.min(${c}, ${e});` : `${c} ${o === 'atomicAdd' ? '+=' : '='} ${e};`; }
      if (bufory[zn[p]] && zn[p + 1] === '.') {   // zapis do bufora storage
        const c = wyrazenie(); oczekuj('='); const e = wyrazenie(); oczekuj(';');
        return c.s.map((k, i) => `${k} = ${skl(e, i)};`).join(' ');
      }
      const n = zn[p++], pole = jest('.') ? zn[p++] : null;
      if (!zmienne[n]) blad('nieznana zmienna ' + n);
      oczekuj('='); const e = wyrazenie(); oczekuj(';');
      const cele = pole ? [...pole].map((c) => `${n}_${POLA[c]}`) : zmienne[n].n === 1 ? [n] : Array.from({ length: zmienne[n].n }, (_, i) => `${n}_${i}`);
      if (cele.length === 1) return `${cele[0]} = ${e.s[0]};`;
      const s = stala({ r: e.r, s: e.s.map((k) => prosta(k) && !/^-?[\d.]/.test(k) ? `(${k})` : k) }).s;   // składowe mogą czytać zmienną, którą zapisujemy
      return cele.map((c, i) => `${c} = ${s[i]};`).join(' ');
    })} }\n`;
  }
  let kod = '';
  while (p < zn.length && zn[p] !== '}') kod += instrukcja();
  const uzyte = new Set([...kod.matchAll(/\bX_(\w+)\./g)].map((m) => m[1]));
  const naglowek = [
    ...Object.entries(zmienne).flatMap(([n, t]) => (t.n === 1 ? [n] : Array.from({ length: t.n }, (_, i) => `${n}_${i}`)).map((x) => `let ${x} = ${t.r === 'b' ? 'false' : '0'};`)),
    ...Object.keys(bufory).map((n) => `const B_${n} = O.bufory.${n};`), ...[...uzyte].map((n) => `const X_${n} = O.tekstury.${n};`)
  ].join('\n');
  const f = new Function('instanceIndex', 'O', 'F', 'wgr', 'wgr1', naglowek + '\n' + kod);
  return (i, srodowisko, grupa = 0, wGrupie = 0) => f(i, srodowisko, FUNKCJE, grupa, wGrupie);
}

/** Kod i dane kernela z renderera (na atrapie karty też): wołać po `renderer.compute(kernel)`, które przelicza uniformy. */
export function srodowisko(renderer, kernel, lustra) {
  const stan = renderer._nodes.getForCompute(kernel), O = { uniformy: {}, bufory: {}, tekstury: {} };
  for (const g of stan.bindings) for (const b of g.bindings) {
    if (b.uniforms) for (const x of b.uniforms) Object.defineProperty(O.uniformy, x.name, { get: () => x.getValue(), enumerable: true });
    else if (b.isSampledTexture) { const l = lustra.get(b.texture); if (!l) throw new Error('Brak lustra tekstury ' + b.texture.name); O.tekstury[b.name] = l; }
    else if (b.isStorageBuffer || b.isUniformBuffer) { const n = b.nodeUniform.name; Object.defineProperty(O.bufory, n, { get: () => b.nodeUniform.value.array ?? b.nodeUniform.value, enumerable: true }); }
  }
  return { kod: stan.computeShader, O };
}
