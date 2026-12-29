// WGSL rysunków three r183 → JS: shader wierzchołków i pikseli liczony w Node, bez karty. Uzupełnia `wgslNaJs.mjs` (kernele): tutaj są
// wejścia z interpolacji, pochodne, próbkowanie z gradientem, macierze, `discard` i numery wierzchołka oraz egzemplarza.
//   const P = tlumaczRysunek(kod);   P.wejscia, P.wyjscia: [{ nazwa, n, wbudowane }]   P.pochodne — ile miejsc z pochodną (składowe razem)
//   P.f(we, O, wy, R) → false, gdy piksel odrzucony. `we`, `wy` — liczby jedna za drugą w kolejności `wejscia` / `wyjscia`.
//   P.struktury = { grupa: [nazwy pól po kolei] } — three dzieli grupę „render” między programy, więc wartości wiąże się po kolejności, nie po nazwie.
//   O = { uniformy: { nazwa: liczba | { x, y, z, w } | { elements } }, bufory: { nazwa: tablica }, tekstury: { nazwa: { load, grad, lod } } }
//   R = { v, dx, dy } — wartości pod pochodnymi i ich różnice; `P.poczatek(we, O, R)` liczy sam początek shadera, do ostatniej pochodnej.
// Tekstura wpisuje wynik w `O.g` (cztery liczby). Działania na f32 zaokrągla `Math.fround`, więc widać też precyzję karty.
import { funkcjeWMiejscu } from './wgslZmienne.mjs';

const POLA = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 }, NA_LICZBE = { f32: 'f', i32: 'i', u32: 'u', bool: 'b' };
const WBUDOWANE = {
  ZERA: new Float32Array(1024),      // tablica, której test nie podał (np. cienie statków)
  floor: Math.floor, ceil: Math.ceil, nasycone: (x) => Math.min(1, Math.max(0, x)), fract: (x) => x - Math.floor(x), sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, sign: Math.sign, asin: Math.asin, acos: Math.acos, atan: Math.atan, inverseSqrt: (x) => 1 / Math.sqrt(x),
  exp: Math.exp, exp2: (x) => 2 ** x, log: Math.log, pow: (a, b) => (a < 0 ? NaN : Math.pow(a, b)), log2: Math.log2, atan2: Math.atan2, round: Math.round, trunc: Math.trunc, min: Math.min, max: Math.max,
  clamp: (x, a, b) => Math.min(Math.max(x, a), b), mix: (a, b, t) => a + (b - a) * t, step: (e, x) => (x >= e ? 1 : 0), smoothstep: (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mod: (x, y) => x - y * Math.floor(x / y)
};
const TYP = (t) => { const v = /^vec(\d)<(\w+)>$/.exec(t), m = /^mat(\d)x(\d)<f32>$/.exec(t); return m ? { r: 'm', n: +m[1] * +m[2], w: +m[2], k: +m[1] } : v ? { r: NA_LICZBE[v[2]], n: +v[1] } : { r: NA_LICZBE[t], n: 1 }; };
const PIERWSZENSTWO = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']], LOGICZNE = new Set(['||', '&&', '==', '!=', '<', '>', '<=', '>=']);

/** `galezie` — zgadza się na pochodną w gałęzi (podgląd cudzych materiałów): sąsiedni piksel z innej gałęzi daje wtedy zero.
 *  `funkcje` — funkcje skalarne three spoza `main` (połysk GGX i podobne) napisane w JS: { nazwa: (…liczby) => liczba }. */
export function tlumaczRysunek(wgsl, { galezie = false, funkcje: wlasne = null } = {}) {
  const FUNKCJE = wlasne ? { ...WBUDOWANE, ...wlasne } : WBUDOWANE;
  wgsl = funkcjeWMiejscu(wgsl);
  const od = wgsl.lastIndexOf('fn main'), naglowek = wgsl.slice(od, wgsl.indexOf('{', od)), main = wgsl.slice(od), cialo = main.slice(main.indexOf('// flow')).replace(/\/\/.*$/gm, '');
  const zmienne = {}, bufory = {}, petle = {}, pola = {}, grupy = new Set(), wejscia = [], struktury = {};
  for (const m of main.matchAll(/var (\w+) : ([\w<>]+);/g)) zmienne[m[1]] = TYP(m[2]);
  for (const m of wgsl.matchAll(/^var<private> (\w+) : ([\w<>]+);/gm)) if (NA_LICZBE[m[2]] || /^(vec|mat)/.test(m[2])) zmienne[m[1]] = TYP(m[2]);
  let o = 0; for (const m of naglowek.matchAll(/@(location|builtin)\(\s*(\w+)\s*\)(?:\s*@interpolate\([^)]*\))?\s*(\w+)\s*:\s*([\w<>]+)/g)) { const t = TYP(m[4]); wejscia.push({ nazwa: m[3], n: t.n, r: t.r, od: o, wbudowane: m[1] === 'builtin' ? m[2] : null }); o += t.n; }
  const we = Object.fromEntries(wejscia.map((q) => [q.nazwa, q]));
  for (const m of wgsl.matchAll(/struct (\w+)Struct \{\s*value : array<\s*([\w<>]+)/g)) bufory[m[1]] = TYP(m[2]);
  for (const g of wgsl.matchAll(/var<uniform> (\w+) : (\w+);/g)) { if (bufory[g[1]]) continue; grupy.add(g[1]); struktury[g[1]] = []; for (const m of wgsl.slice(wgsl.indexOf(`struct ${g[2]} {`)).split('}')[0].matchAll(/(\w+) : ([\w<>]+)/g)) { pola[m[1]] = TYP(m[2]); struktury[g[1]].push(m[1]); } }
  const wyjscia = [], celWy = /output|varyings/.exec(main)?.[0], struktura = /struct (VaryingsStruct|OutputStruct) \{([^}]*)\}/.exec(wgsl); let ow = 0; const wy = {};
  for (const m of struktura[2].matchAll(/@(location|builtin)\(\s*(\w+)\s*\)(?:\s*@interpolate\([^)]*\))?\s*(\w+)\s*:\s*([\w<>]+)/g)) { const t = TYP(m[4]); wy[m[3]] = { nazwa: m[3], n: t.n, od: ow, wbudowane: m[1] === 'builtin' ? m[2] : null }; wyjscia.push(wy[m[3]]); ow += t.n; }

  const zn = [...cialo.matchAll(/\s*(\d+\.?\d*(?:e[-+]?\d+)?[uif]?|[A-Za-z_]\w*(?:<\w+>)?|&&|\|\||<=|>=|==|!=|<<|>>|\+\+|[-+*/%<>=!(){}[\].,;:&|^~])/gy)].map((m) => m[1]);
  let p = 0, tmp = 0, pochodne = 0, przed = [], glebokosc = 0, koniecPochodnych = -1;
  const blad = (co) => { throw new Error(`${co}: ${zn.slice(Math.max(0, p - 10), p).join(' ')} >>> ${zn.slice(p, p + 8).join(' ')}`); }, jest = (t) => zn[p] === t && (p++, true), oczekuj = (t) => { if (!jest(t)) blad(`oczekiwano „${t}”`); };
  const prosta = (k) => /^-?[\w.]+$/.test(k), stala = (e) => ({ ...e, s: e.s.map((k) => { if (prosta(k)) return k; const n = '_t' + tmp++; przed.push(`const ${n}=${k};`); return n; }) }), licz = (r, k) => (r === 'f' || r === 'm' ? `fr(${k})` : k), skl = (e, i) => e.s[e.s.length === 1 ? 0 : i];
  function wyrazenie(l = 0) {
    if (l === PIERWSZENSTWO.length) return jednoargumentowe();
    let a = wyrazenie(l + 1);
    while (PIERWSZENSTWO[l].includes(zn[p])) {
      const op = zn[p++], x = stala(a), y = stala(wyrazenie(l + 1));
      if (op === '*' && (x.r === 'm' || y.r === 'm') && x.s.length > 1 && y.s.length > 1) { a = mnozMacierz(x, y); continue; }
      const n = Math.max(x.s.length, y.s.length), js = op === '==' ? '===' : op === '!=' ? '!==' : op;
      a = { r: LOGICZNE.has(op) ? 'b' : x.r, w: x.w, k: x.k, s: Array.from({ length: n }, (_, i) => {
        if ((op === '<<' || op === '>>') && x.s.length !== y.s.length) blad('WGSL nie przesuwa wektora o liczbę');      // karta odrzuca cały shader
        const u = x.r === 'u' && !LOGICZNE.has(op); if (u && op === '*') return `(Math.imul(${skl(x, i)},${skl(y, i)})>>>0)`;
        const k = `(${skl(x, i)}${u && op === '>>' ? '>>>' : js}${skl(y, i)})`; if (u && '^&|<<'.includes(op)) return `(${k}>>>0)`; return LOGICZNE.has(op) ? k : op === '/' && x.r !== 'f' ? `Math.trunc${k}` : licz(x.r, k);
      }) };
    }
    return a;
  }
  // kolumny: m[k * w + i]
  function mnozMacierz(x, y) {
    if (x.r === 'm' && y.r !== 'm') return { r: 'f', s: Array.from({ length: x.w }, (_, i) => licz('f', y.s.map((v, k) => `${x.s[k * x.w + i]}*${v}`).join('+'))) };
    if (x.r !== 'm') return { r: 'f', s: Array.from({ length: y.k }, (_, k) => licz('f', x.s.map((v, i) => `${v}*${y.s[k * y.w + i]}`).join('+'))) };
    return { r: 'm', w: x.w, k: y.k, s: Array.from({ length: x.w * y.k }, (_, q) => licz('f', Array.from({ length: x.k }, (_, j) => `${x.s[j * x.w + q % x.w]}*${y.s[Math.floor(q / x.w) * y.w + j]}`).join('+'))) };
  }
  function jednoargumentowe() {
    if (jest('-')) { const e = stala(jednoargumentowe()); return { ...e, s: e.s.map((k) => `(-${k})`) }; }
    if (jest('!')) { const e = jednoargumentowe(); return { r: 'b', s: e.s.map((k) => `(!${k})`) }; }
    if (jest('~')) { const e = jednoargumentowe(); return { r: e.r, s: e.s.map((k) => `(~${k}>>>0)`) }; }
    let e = podstawowe();
    for (;;) { if (jest('.')) { const pole = zn[p++]; e = { r: e.r, s: [...pole].map((c) => e.s[POLA[c]]) }; } else if (e.r === 'm' && jest('[')) { const i = stala(wyrazenie()); oczekuj(']'); if (!/^\d+$/.test(i.s[0])) blad('zmienny numer kolumny'); e = { r: 'f', s: e.s.slice(+i.s[0] * e.w, (+i.s[0] + 1) * e.w) }; } else if (e.s.length > 1 && jest('[')) { const i = stala(wyrazenie()); oczekuj(']'); const skladowe = stala(e).s; e = { r: e.r, s: [/^\d+$/.test(i.s[0]) ? skladowe[+i.s[0]] : `(${skladowe.slice(0, -1).map((v, k) => `${i.s[0]}===${k}?${v}:`).join('')}${skladowe.at(-1)})`] }; } else break; }
    return e;
  }
  const argumenty = () => { const a = []; while (zn[p] !== ')') { a.push(wyrazenie()); jest(','); } oczekuj(')'); return a; };
  const zTekstury = (k) => { const n = '_t' + tmp; tmp += 4; przed.push(`${k};const ${[0, 1, 2, 3].map((i) => `_t${+n.slice(2) + i}=G[${i}]`).join(',')};`); return { r: 'f', s: [0, 1, 2, 3].map((i) => `_t${+n.slice(2) + i}`) }; };
  const pochodna = (e, kto) => { if (glebokosc && !galezie) blad('pochodna w gałęzi'); koniecPochodnych = 1; return stala({ r: 'f', s: stala(e).s.map((k) => { const n = pochodne++; przed.push(`V[${n}]=${k};`); return kto === 'dpdx' ? `DX[${n}]` : kto === 'dpdy' ? `DY[${n}]` : `fr(Math.abs(DX[${n}])+Math.abs(DY[${n}]))`; }) }); };
  function podstawowe() {
    const t = zn[p++];
    if (t === '(') { const e = wyrazenie(); oczekuj(')'); return e; }
    if (/^\d/.test(t)) return t.endsWith('u') ? { r: 'u', s: [t.slice(0, -1)] } : { r: /[.ef]/.test(t) ? 'f' : 'i', s: [/[.ef]/.test(t) ? String(Math.fround(parseFloat(t))) : t.replace('i', '')] };
    if (t === 'true' || t === 'false') return { r: 'b', s: [t] };
    if (zn[p] !== '(') {
      if (zmienne[t]) { const z = zmienne[t]; return { r: z.r, w: z.w, k: z.k, s: z.n === 1 ? [t] : Array.from({ length: z.n }, (_, i) => `${t}_${i}`) }; }
      if (petle[t]) return { r: petle[t], s: [t] };
      if (t === celWy) { oczekuj('.'); const c = wy[zn[p++]]; return { r: 'f', s: Array.from({ length: c.n }, (_, i) => `W[${c.od + i}]`) }; }      // wyjście czytane z powrotem
      if (we[t]) return { r: we[t].r, s: Array.from({ length: we[t].n }, (_, i) => `I_${t}_${i}`) };
      if (grupy.has(t)) { oczekuj('.'); const n = zn[p++], f = pola[n]; uzyteU.add(n); return { r: f.r, w: f.w, k: f.k, s: Array.from({ length: f.n }, (_, i) => `U_${n}_${i}`) }; }
      if (bufory[t]) { oczekuj('.'); oczekuj('value'); oczekuj('['); const i = stala(wyrazenie()); oczekuj(']'); const b = bufory[t]; uzyteB.add(t); return stala({ r: b.r, s: Array.from({ length: b.n }, (_, k) => (b.n === 1 ? `B_${t}[${i.s[0]}]` : `B_${t}[${b.n}*${i.s[0]}+${k}]`)) }); }
      return { r: 'tekstura', s: [t] };
    }
    oczekuj('('); const a = argumenty(), v = /^vec(\d)<(\w+)>$/.exec(t), mt = /^mat(\d)x(\d)<f32>$/.exec(t);
    if (t === 'f32') return { r: 'f', s: [a[0].r === 'b' ? `(${a[0].s[0]}?1:0)` : licz('f', a[0].s[0])] };
    if (t === 'i32' || t === 'u32') return { r: t[0], s: [a[0].r === 'b' ? `(${a[0].s[0]}?1:0)` : `Math.trunc(${a[0].s[0]})`] };
    if (t === 'bool') return { r: 'b', s: [`(!!${a[0].s[0]})`] };
    if (v) { const r = NA_LICZBE[v[2]], s = a.map((e) => (a.length === 1 && e.s.length === 1 ? stala(e) : e)).flatMap((e) => e.s.map((k) => (r !== 'f' && e.r === 'f' ? `Math.trunc(${k})` : k))); return { r, s: s.length === 1 ? Array(+v[1]).fill(s[0]) : s.slice(0, +v[1]) }; }
    if (mt) return { r: 'm', w: +mt[2], k: +mt[1], s: a.flatMap((e) => e.s) };
    if (t === 'dpdx' || t === 'dpdy' || t === 'fwidth') return pochodna(a[0], t);
    const S = a.map(stala), suma = (x, y) => S[x].s.map((k, i) => `${k}*${S[y].s[i]}`).join('+'), T = S[0]?.r === 'tekstura' ? (uzyteT.add(S[0].s[0]), `X_${S[0].s[0]}`) : '';
    switch (t) {
      case 'dot': return { r: 'f', s: [licz('f', suma(0, 1))] };
      case 'length': return { r: 'f', s: [licz('f', `Math.sqrt(${suma(0, 0)})`)] };
      case 'distance': return { r: 'f', s: [licz('f', `Math.sqrt(${S[0].s.map((k, i) => `(${k}-${S[1].s[i]})**2`).join('+')})`)] };
      case 'normalize': { const d = '_t' + tmp++; przed.push(`const ${d}=1/Math.sqrt(${suma(0, 0)});`); return { r: 'f', s: S[0].s.map((k) => licz('f', `${k}*${d}`)) }; }
      case 'reflect': { const d = '_t' + tmp++; przed.push(`const ${d}=2*(${suma(0, 1)});`); return { r: 'f', s: S[0].s.map((k, i) => licz('f', `${k}-${d}*${S[1].s[i]}`)) }; }
      case 'cross': { const [x, y] = S.map((q) => q.s); return { r: 'f', s: [[1, 2], [2, 0], [0, 1]].map(([i, j]) => licz('f', `${x[i]}*${y[j]}-${x[j]}*${y[i]}`)) }; }
      case 'pack2x16snorm': return { r: 'u', s: [`(${[0, 1].map((i) => `((Math.floor(0.5+32767*Math.min(1,Math.max(-1,${S[0].s[i]})))&65535)<<${16 * i})`).join('|')})>>>0`] };
      case 'unpack2x16snorm': return { r: 'f', s: [16, 0].map((q) => licz('f', `Math.max(-1,(${S[0].s[0]}<<${q}>>16)/32767)`)) };
      case 'reflect': { const d = '_t' + tmp++; przed.push(`const ${d}=2*(${suma(0, 1)});`); return { r: 'f', s: S[0].s.map((k, i) => licz('f', `${k}-${d}*${S[1].s[i]}`)) }; }
      case 'all': return { r: 'b', s: [`(${S[0].s.join('&&')})`] };
      case 'any': return { r: 'b', s: [`(${S[0].s.join('||')})`] };
      case 'select': return { r: S[0].r, s: Array.from({ length: Math.max(S[0].s.length, S[1].s.length) }, (_, i) => `(${skl(S[2], i)}?${skl(S[1], i)}:${skl(S[0], i)})`) };
      case 'textureDimensions': return stala({ r: 'u', s: [`${T}.wym.width`, `${T}.wym.height`] });
      case 'textureLoad': return zTekstury(`${T}.load(${S[1].s.join(',')}${S.slice(2).map((q) => ',' + q.s[0]).join('')})`);
      case 'textureSampleLevel': return zTekstury(`${T}.lod(${S[2].s.join(',')},${S.slice(3).map((q) => q.s[0]).join(',')})`);      // tablica tekstur: (u, v, warstwa, poziom)
      case 'textureSampleGrad': return zTekstury(`${T}.grad(${S[2].s.join(',')},${S[3].s.join(',')},${S[4].s.join(',')},1)`);
      case 'textureSampleBias': case 'textureSample': { const u = pochodna(S[2], 'dpdx'), n = pochodne - u.s.length; return zTekstury(`${T}.grad(${S[2].s.join(',')},DX[${n}],DX[${n + 1}],DY[${n}],DY[${n + 1}],${S[3] ? `2**${S[3].s[0]}` : 1})`); }
      default:
    }
    const nazwa = t.startsWith('tsl_mod_') ? 'mod' : /^tsl_coord_clampS_clampT?_/.test(t) ? 'nasycone' : /^tsl_coord_repeatS_repeatT?_/.test(t) ? 'fract' : t; if (!FUNKCJE[nazwa]) blad('nieznana funkcja ' + t);
    if (FUNKCJE[nazwa].skalar) return { r: 'f', s: [licz('f', `F_${nazwa}(${S.flatMap((e) => e.s).join(',')})`)] };      // funkcja wektora o wyniku liczbowym
    const n = Math.max(...S.map((e) => e.s.length)); return { r: S[0].r, s: Array.from({ length: n }, (_, i) => licz(S[0].r, `F_${nazwa}(${S.map((e) => skl(e, i)).join(',')})`)) };
  }
  const uzyteU = new Set(), uzyteB = new Set(), uzyteT = new Set(), zStalymi = (f) => { const zapas = przed; przed = []; const k = f(), s = przed.join(''); przed = zapas; return s ? s + k : k; };
  function instrukcja() {
    if (jest('{')) { let s = '{'; glebokosc++; while (!jest('}')) s += instrukcja(); glebokosc--; return s + '}'; }
    if (jest(';')) return '';
    if (jest('return')) { while (!jest(';')) p++; return 'return true;'; }
    if (jest('discard')) { oczekuj(';'); return 'return false;'; }
    if (jest('var')) { zmienne[zn[p]] = TYP(zn[p + 2]); zn.splice(p + 1, 2); return instrukcja(); }      // `var n : T = wyrażenie;`
    if (jest('break')) { oczekuj(';'); return 'break;'; }
    if (jest('continue')) { oczekuj(';'); return 'continue;'; }
    if (jest('if')) return `{${zStalymi(() => { oczekuj('('); const w = wyrazenie().s[0]; oczekuj(')'); return `if(${w})`; })}${instrukcja()}${jest('else') ? 'else ' + instrukcja() : ''}}\n`;
    if (jest('for')) { oczekuj('('); oczekuj('var'); const n = zn[p++]; oczekuj(':'); petle[n] = NA_LICZBE[zn[p++]]; oczekuj('='); const a = wyrazenie().s[0]; oczekuj(';'); const zapas = przed; przed = []; const w = wyrazenie().s[0], pw = przed.join(''); przed = zapas; oczekuj(';'); oczekuj(n); oczekuj('++'); oczekuj(')'); return zStalymi(() => `for(let ${n}=${a};;${n}++){${pw}if(!(${w}))break;${instrukcja()}}`); }
    if (jest('let')) { const n = zn[p++]; jest(':') && p++; oczekuj('='); return zStalymi(() => { const e = wyrazenie(); oczekuj(';'); zmienne[n] = { r: e.r, n: e.s.length }; return e.s.length === 1 ? `${n}=${e.s[0]};` : e.s.map((k, i) => `${n}_${i}=${k};`).join(''); }) + '\n'; }
    const sr = zStalymi(() => {
      const n = zn[p++];
      if (n === celWy) { oczekuj('.'); const c = wy[zn[p++]]; oczekuj('='); const e = wyrazenie(); oczekuj(';'); return e.s.map((k, i) => `W[${c.od + i}]=${k};`).join(''); }
      const pole = jest('.') ? zn[p++] : null; if (!zmienne[n]) blad('nieznana zmienna ' + n);
      oczekuj('='); const e = wyrazenie(); oczekuj(';'); const cele = pole ? [...pole].map((c) => `${n}_${POLA[c]}`) : zmienne[n].n === 1 ? [n] : Array.from({ length: zmienne[n].n }, (_, i) => `${n}_${i}`);
      if (cele.length === 1) return `${cele[0]}=${e.s[0]};`;
      const s = stala({ r: e.r, s: e.s.map((k) => (prosta(k) && !/^-?[\d.]/.test(k) && !k.startsWith('_t') ? `(${k})` : k)) }).s; return cele.map((c, i) => `${c}=${s[i]};`).join('');
    });
    // stałe pomocnicze żyją w bloku instrukcji
    return (sr.includes('const ') ? `{${sr}}` : sr) + '\n';
  }
  let kod = '', dotad = ''; while (p < zn.length && zn[p] !== '}') { const przedtem = pochodne; kod += instrukcja(); if (pochodne > przedtem) dotad = kod; }
  void koniecPochodnych;
  const funkcje = new Set([...kod.matchAll(/\bF_(\w+)\(/g)].map((m) => m[1])), skladowe = (n) => { const t = zmienne[n]; return t.n === 1 ? [n] : Array.from({ length: t.n }, (_, i) => `${n}_${i}`); };
  const wstep = [
    'const fr=Math.fround,G=O.g,V=R&&R.v,DX=R&&R.dx,DY=R&&R.dy;', ...[...funkcje].map((n) => `const F_${n}=F.${n};`), ...wejscia.flatMap((q) => Array.from({ length: q.n }, (_, i) => `const I_${q.nazwa}_${i}=I[${q.od + i}];`)),
    ...[...uzyteU].map((n) => { const f = pola[n]; return f.r === 'm' ? `const _m${n}=O.uniformy.${n}.elements;` + Array.from({ length: f.n }, (_, i) => `const U_${n}_${i}=_m${n}[${i}];`).join('') : f.n === 1 ? `const U_${n}_0=fr(+O.uniformy.${n});` : `const _u${n}=O.uniformy.${n};` + [...'xyzw'].slice(0, f.n).map((c, i) => `const U_${n}_${i}=fr(_u${n}.${c}??_u${n}.${'rgba'[i]});`).join(''); }),
    ...[...uzyteB].map((n) => `const B_${n}=O.bufory.${n}??F.ZERA;`), ...[...uzyteT].map((n) => `const X_${n}=O.tekstury.${n};`)
  ].join('\n');
  const deklaracje = (k) => Object.keys(zmienne).filter((n) => k.includes(n)).map((n) => `let ${skladowe(n).map((x) => `${x}=${zmienne[n].r === 'b' ? 'false' : '0'}`).join(',')};`).join('\n');
  const zrob = (k) => { const f = new Function('I', 'O', 'W', 'R', 'F', `${wstep}\n${deklaracje(k)}\n${k}\nreturn true;`); return (I, O, W, R) => f(I, O, W, R, FUNKCJE); };
  return { struktury, wejscia, wyjscia, rozmiarWe: o, rozmiarWy: ow, pochodne, f: zrob(kod), poczatek: pochodne ? zrob(dotad) : null, uniformy: [...uzyteU], bufory: [...uzyteB], tekstury: [...uzyteT] };
}

/** Próbnik tekstury three (DataTexture z własnymi mipmapami) zgodny z `tlumaczRysunek`. `aniso` — najwięcej próbek wzdłuż dłuższej osi śladu. */
export function probnikTekstury({ poziomy, kan, polowki, powtarza, liniowo = true, aniso = 8, warstwy = 0 }, G) {
  if (warstwy) return probnikTablicy(poziomy[0], kan, G);
  const tab = polowki ? (tabP ??= Float32Array.from({ length: 65536 }, (_, h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? s * Infinity : s * (1 + m / 1024) * 2 ** (e - 15); })) : null;
  const wart = (d, i) => (tab ? tab[d[i]] : d instanceof Uint8Array ? d[i] / 255 : d[i]), n = poziomy.length;
  function dodaj(l, u, v, waga) {
    const P = poziomy[l], w = P.width, h = P.height, d = P.data, x = u * w - .5, y = v * h - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const X = (q) => (powtarza ? ((q % w) + w) % w : q < 0 ? 0 : q >= w ? w - 1 : q), Y = (q) => (powtarza ? ((q % h) + h) % h : q < 0 ? 0 : q >= h ? h - 1 : q), i0 = X(i), i1 = X(i + 1), j0 = Y(j) * w, j1 = Y(j + 1) * w;
    for (let k = 0; k < kan; k++) G[k] += waga * ((wart(d, (j0 + i0) * kan + k) * (1 - a) + wart(d, (j0 + i1) * kan + k) * a) * (1 - b) + (wart(d, (j1 + i0) * kan + k) * (1 - a) + wart(d, (j1 + i1) * kan + k) * a) * b);
  }
  const zeruj = () => { G[0] = G[1] = G[2] = 0; G[3] = 1; for (let k = 0; k < kan; k++) G[k] = 0; };
  function probka(u, v, l, waga) { l = Math.min(n - 1, Math.max(0, l)); const a = Math.floor(l), f = l - a; dodaj(a, u, v, waga * (1 - f)); if (f > 0) dodaj(a + 1, u, v, waga * f); }
  return {
    wym: poziomy[0],
    load(x, y, l = 0) { const P = poziomy[Math.min(n - 1, l)], i = Math.trunc(y) * P.width + Math.trunc(x); zeruj(); if (x >= 0 && y >= 0 && x < P.width && y < P.height) for (let k = 0; k < kan; k++) G[k] = wart(P.data, i * kan + k); },
    lod(u, v, l) { zeruj(); if (!liniowo) { const P = poziomy[0]; return this.load(Math.floor((u - Math.floor(u)) * P.width), Math.floor((v - Math.floor(v)) * P.height)); } probka(u, v, l, 1); },
    grad(u, v, ux, vx, uy, vy, mnoz) {
      zeruj(); const w = poziomy[0].width, h = poziomy[0].height, a = Math.hypot(ux * w, vx * h) * mnoz, b = Math.hypot(uy * w, vy * h) * mnoz, dl = Math.max(a, b, 1e-6), kr = Math.max(Math.min(a, b), dl / aniso, 1e-6), ile = Math.max(1, Math.min(aniso, Math.ceil(dl / kr - .01))), l = Math.log2(Math.max(dl / ile, 1e-6)), [sx, sy] = a > b ? [ux, vx] : [uy, vy];
      for (let i = 0; i < ile; i++) { const t = (i + .5) / ile - .5; probka(u + sx * t * mnoz, v + sy * t * mnoz, l, 1 / ile); }
    }
  };
}
/** Tablica tekstur bez mipmap (okna lądu ringu): warstwy jedna za drugą, zawijanie w obie strony. Bajty czyta jako 0…1. */
function probnikTablicy({ data, width: w, height: h }, kan, G) {
  const sk = data instanceof Uint8Array ? 1 / 255 : 1, n = w * h * kan;
  return {
    wym: { width: w, height: h },
    load(x, y, z) { const i = z * n + (y * w + x) * kan; G[0] = G[1] = G[2] = 0; G[3] = 1; for (let k = 0; k < kan; k++) G[k] = data[i + k] * sk; },
    lod(u, v, z) {
      const x = u * w - .5, y = v * h - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, X = (q) => ((q % w) + w) % w, Y = (q) => ((q % h) + h) % h, o = z * n, i0 = X(i), i1 = X(i + 1), j0 = Y(j) * w, j1 = Y(j + 1) * w;
      G[0] = G[1] = G[2] = 0; G[3] = 1;
      for (let k = 0; k < kan; k++) G[k] = ((data[o + (j0 + i0) * kan + k] * (1 - a) + data[o + (j0 + i1) * kan + k] * a) * (1 - b) + (data[o + (j1 + i0) * kan + k] * (1 - a) + data[o + (j1 + i1) * kan + k] * a) * b) * sk;
    }
  };
}
let tabP = null;
/** Opis próbnika z tekstury three (tylko `DataTexture` z danymi na procesorze). */
export function opisTekstury(t) {
  if (t.isArrayTexture || t.isDataArrayTexture) return { poziomy: [{ data: t.image.data, width: t.image.width, height: t.image.height }], kan: t.format === 1028 ? 1 : 4, warstwy: t.image.depth };
  const d = t.image, kan = { 1028: 1, 1030: 2, 1023: 4 }[t.format] ?? 4, polowki = t.type === 1016, poziomy = t.mipmaps?.length ? t.mipmaps.map((m) => ({ data: m.data, width: m.width, height: m.height })) : [{ data: d.data, width: d.width, height: d.height }];
  return { poziomy, kan, polowki, powtarza: t.wrapS === 1000, liniowo: t.magFilter !== 1003, aniso: Math.max(1, t.anisotropy || 1) };
}
