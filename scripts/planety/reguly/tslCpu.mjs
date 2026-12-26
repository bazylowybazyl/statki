// Mały wykonawca TSL na procesorze: te same reguły planety (`src/3d/planetaReguly/`), które na karcie buduje `three/tsl`, tutaj liczą się na
// paczkach pikseli. Dzięki temu wygląd reguł ogląda się w Node, bez Chrome i bez karty, a test może porównać barwy z liczbami.
//
// Wartość to `V`: 1…4 składowe, każda jest liczbą (stała dla paczki) albo Float32Array. `If` nakłada maskę na przypisania. Obsługiwane są
// tylko działania używane w regułach; brak działania kończy się wyjątkiem, a nie cichym zerem.
let n = 0, maska = null;
export function paczka(ile) { n = ile; maska = null; }

const PETLE = new Map();
/** Pętla po paczce dla wyrażenia, skompilowana raz na kształt argumentów (liczba albo tablica). */
function petla(wyr, args) {
  let klucz = wyr;
  for (const a of args) klucz += typeof a === 'number' ? 'n' : 't';
  let f = PETLE.get(klucz);
  if (!f) {
    const nazwy = 'abcde'.slice(0, args.length).split('');
    let w = wyr;
    nazwy.forEach((x, i) => { if (typeof args[i] !== 'number') w = w.replace(new RegExp(`\\b${x}\\b`, 'g'), `${x}[i]`); });
    f = args.every(a => typeof a === 'number') ? new Function('n', ...nazwy, `return Math.fround(${wyr})`)
      : new Function('n', ...nazwy, `const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=${w};return o`);
    PETLE.set(klucz, f);
  }
  return f(n, ...args);
}
const naV = x => x instanceof V ? x : new V([typeof x === 'boolean' ? Number(x) : x]);
function kazda(wyr, ...arg) {
  const v = arg.map(naV), ile = Math.max(...v.map(a => a.c.length)), c = [];
  for (let k = 0; k < ile; k++) c.push(petla(wyr, v.map(a => a.c[a.c.length === 1 ? 0 : k])));
  return new V(c);
}
const POLA = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

export class V {
  constructor(c, rodzic = null, ktore = null) { this.c = c; this.rodzic = rodzic; this.ktore = ktore; }
  toVar() { return new V(this.c.slice()); }
  assign(x) {
    const v = naV(x);
    this.c = this.c.map((stare, k) => {
      const nowe = v.c[v.c.length === 1 ? 0 : k];
      return maska ? petla('c?a:b', [nowe, stare, maska]) : nowe;
    });
    if (this.rodzic) { const r = this.rodzic.c.slice(); this.ktore.forEach((j, k) => { r[j] = this.c[k]; }); this.rodzic.c = r; }
    return this;
  }
  add(...x) { return x.reduce((s, y) => kazda('a+b', s, y), this); }
  sub(...x) { return x.reduce((s, y) => kazda('a-b', s, y), this); }
  mul(...x) { return x.reduce((s, y) => kazda('a*b', s, y), this); }
  div(x) { return kazda('a/b', this, x); }
  negate() { return kazda('-a', this); }
  oneMinus() { return kazda('1-a', this); }
  max(x) { return kazda('Math.max(a,b)', this, x); }
  min(x) { return kazda('Math.min(a,b)', this, x); }
  clamp(a = 0, b = 1) { return kazda('Math.min(c,Math.max(b,a))', this, a, b); }
  acos() { return kazda('Math.acos(a)', this); }
  divAssign(x) { return this.assign(this.div(x)); }
  addAssign(x) { return this.assign(this.add(x)); }
  subAssign(x) { return this.assign(this.sub(x)); }
  mulAssign(x) { return this.assign(this.mul(x)); }
  lessThan(x) { return kazda('+(a<b)', this, x); }
  greaterThan(x) { return kazda('+(a>b)', this, x); }
  and(x) { return kazda('a*b', this, x); }
  or(x) { return kazda('+(a+b>0)', this, x); }
  not() { return kazda('1-a', this); }
  select(a, b) { return kazda('a?b:c', this, a, b); }
}
for (const s of 'x y z w r g b a xy xz yz zw yx xyz zxy yzx rgb rg xw'.split(' ')) {
  Object.defineProperty(V.prototype, s, { get() {
    const i = [...s].map(k => POLA[k]);
    for (const k of i) if (k >= this.c.length) throw new Error(`Brak składowej .${s} w wartości o ${this.c.length} składowych`);
    return new V(i.map(k => this.c[k]), this, i);
  } });
}
const sklej = ile => (...x) => {
  const c = x.flatMap(a => naV(a).c);
  if (c.length !== 1 && c.length !== ile) throw new Error(`vec${ile} z ${c.length} składowych`);
  return new V(c.length === 1 ? Array(ile).fill(c[0]) : c);
};
export const float = x => { const v = naV(x); if (v.c.length !== 1) throw new Error('float z wektora'); return new V(v.c.slice()); }, int = float, bool = float;
export const vec2 = sklej(2), vec3 = sklej(3), vec4 = sklej(4), ivec2 = vec2, ivec3 = vec3;
const f1 = w => x => kazda(w, x), f2 = w => (x, y) => kazda(w, x, y);
export const abs = f1('Math.abs(a)'), floor = f1('Math.floor(a)'), fract = f1('a-Math.floor(a)'), sin = f1('Math.sin(a)'), cos = f1('Math.cos(a)'), asin = f1('Math.asin(a)'),
  sqrt = f1('Math.sqrt(a)'), exp = f1('Math.exp(a)'), log = f1('Math.log(a)'), log2 = f1('Math.log2(a)'), sign = f1('Math.sign(a)');
export const step = f2('+(b>=a)'), pow = f2('Math.pow(a,b)');
export const atan = (y, x) => x === undefined ? kazda('Math.atan(a)', y) : kazda('Math.atan2(a,b)', y, x);
export const min = (...x) => x.reduce((s, y) => kazda('Math.min(a,b)', s, y)), max = (...x) => x.reduce((s, y) => kazda('Math.max(a,b)', s, y));
export const clamp = (x, a = 0, b = 1) => kazda('Math.min(c,Math.max(b,a))', x, a, b);
export const mix = (x, y, t) => kazda('a+(b-a)*c', x, y, t);
export function smoothstep(lo, hi, x) {
  if (typeof lo === 'number' && typeof hi === 'number' && lo >= hi) throw new Error(`smoothstep(${lo}, ${hi}): WGSL odrzuca malejące krawędzie`);
  const t = kazda('Math.min(1,Math.max(0,(c-a)/(b-a)))', lo, hi, x);
  return kazda('a*a*(3-2*a)', t);
}
export function dot(x, y) { const a = naV(x), b = naV(y); let s = 0; a.c.forEach((_, k) => { s = kazda('a+b*c', s, new V([a.c[k]]), new V([b.c[k]])); }); return s; }
export const length = x => sqrt(dot(x, x)), normalize = x => naV(x).div(length(x));
export const cross = (a, b) => vec3(a.y.mul(b.z).sub(a.z.mul(b.y)), a.z.mul(b.x).sub(a.x.mul(b.z)), a.x.mul(b.y).sub(a.y.mul(b.x)));
export const select = (c, a, b) => naV(c).select(a, b);

/** Czy w paczce ktoś spełnia warunek. */
const ktos = m => typeof m === 'number' ? m > 0 : m.some(v => v > 0);
export function If(warunek, tak) {
  const dawna = maska, w = naV(warunek).c[0];
  const wykonaj = (m, f) => { maska = dawna ? petla('a*b', [dawna, m]) : m; if (typeof maska === 'number' && maska > 0) maska = null; if (maska === null || ktos(maska)) f(); maska = dawna; };
  wykonaj(w, tak);
  let reszta = petla('1-a', [w]);
  const dalej = { ElseIf(war, f) { const m = naV(war).c[0]; wykonaj(petla('a*b', [reszta, m]), f); reszta = petla('a*(1-b)', [reszta, m]); return dalej; }, Else(f) { wykonaj(reszta, f); } };
  return dalej;
}
/** Stała liczba obrotów (`Loop(n, …)`) albo `{ start: 0, end }` z końcem liczonym w pikselu. */
export function Loop(ile, f) {
  if (typeof ile === 'number') { for (let i = 0; i < ile; i++) f({ i: float(i) }); return; }
  const koniec = naV(ile.end), c = koniec.c[0], razy = typeof c === 'number' ? c : c.reduce((a, b) => Math.max(a, b), 0);
  for (let i = 0; i < razy; i++) If(koniec.greaterThan(i), () => f({ i: float(i) }));
}

/** Tabela wartości czytana stałym numerem (`array(…).element(i)`). */
export const array = lista => ({ element(i) { const nr = naV(i).c[0]; if (typeof nr !== 'number') throw new Error('Numer w tabeli musi być stały w paczce'); return new V(lista[nr].c.slice()); } });

/** Funkcja spoza TSL liczona na paczce: `f(i, wyjscia, …składowe)`. Tak wchodzą szum i odczyty tablic. */
export function wlasna(ile, f, ...arg) {
  const we = arg.flatMap(a => naV(a).c).map(c => typeof c === 'number' ? new Float32Array(n).fill(c) : c), wy = Array.from({ length: ile }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) f(i, wy, ...we);
  return new V(wy);
}
