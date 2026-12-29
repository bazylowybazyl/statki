// Miejsce w planie miasta z położenia względem oka (`src/3d/ringStocznia/miejscePlanu.js`) wobec prawdziwej ramy miasta
// `ramaMiasta21`. Bez karty: test bierze WGSL, który three wygeneruje dla karty, i liczy go w JS z zaokrągleniem do f32
// po każdym działaniu — tak samo gubią się cyfry przy promieniu ringu 6 tys. km.
import './helpers/bezKarty.mjs';
import { staleWMiejscu } from './helpers/wgslZmienne.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Fn, instanceIndex, storage, vec3, vec4 } from 'three/tsl';
import { PLAN_TN as P, krawedzTarasu21, rozwiniecie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { PLAN_OKA, miejscePlanu, osiePlanu, ustawPlanOka, wOsiachPlanu, zgieciePrzyOku } from '../src/3d/ringStocznia/miejscePlanu.js';

const F = Math.fround, na = (f) => (...a) => { const w = a.find(Array.isArray); return w ? w.map((_, i) => f(...a.map((x) => (Array.isArray(x) ? x[i] : x)))) : f(...a); };
const suma = (a, b) => a.reduce((s, x, i) => F(s + F(x * b[i])), 0);
const DZIALANIA = {
  'f+': na((a, b) => F(a + b)), 'f-': na((a, b) => F(a - b)), 'f*': na((a, b) => F(a * b)), 'f/': na((a, b) => F(a / b)),
  'u*': (a, b) => Math.imul(a, b) >>> 0, 'u%': (a, b) => a % b, 'u>>': (a, b) => a >>> b, 'u&': (a, b) => (a & b) >>> 0, 'u^': (a, b) => (a ^ b) >>> 0,
  minus: na((a) => -a), f32: (a) => F(a), u32: (a) => Math.trunc(a), vec3: (...a) => (a.length === 1 ? [a[0], a[0], a[0]] : a.flat()), vec4: (...a) => a.flat(),
  floor: Math.floor, abs: Math.abs, sign: Math.sign, min: Math.min, max: Math.max, clamp: (x, a, b) => Math.min(Math.max(x, a), b), step: (e, x) => (x >= e ? 1 : 0),
  sin: (x) => F(Math.sin(x)), cos: (x) => F(Math.cos(x)), sqrt: (x) => F(Math.sqrt(x)), atan2: (y, x) => F(Math.atan2(y, x)), dot: suma,
  cross: (a, b) => [0, 1, 2].map((i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return F(F(a[j] * b[k]) - F(a[k] * b[j])); }),
  normalize: (a) => { const l = F(Math.sqrt(suma(a, a))); return a.map((x) => F(x / l)); }
};
// Podzbiór WGSL, którym three zapisuje te funkcje: zmienne, przypisania, if / else, działania, wbudowane funkcje.
function zWgsl(wgsl) {
  const typ = Object.fromEntries([...wgsl.matchAll(/var (\w+) : (\w+)/g)].map((m) => [m[1], m[2] === 'u32' ? 'u' : 'f']));
  const zn = wgsl.slice(wgsl.lastIndexOf('// code') + 7).match(/\d+\.?\d*(?:e[-+]?\d+)?u?|[A-Za-z_]\w*(?:<\w+>)?|&&|\|\||<=|>=|>>|[-+*/%<>=!(){}[\].,;&^]/g);
  let p = 0;
  const cz = (t) => { if (zn[p++] !== t) throw new Error(`WGSL: oczekiwano ${t}: ${zn.slice(p - 8, p + 4).join(' ')}`); };
  const POZIOMY = [['||'], ['&&'], ['^', '&'], ['<', '>', '<=', '>='], ['>>'], ['+', '-'], ['*', '/', '%']];
  function wyr(l = 0) {
    if (l === POZIOMY.length) return jeden();
    let a = wyr(l + 1);
    while (POZIOMY[l].includes(zn[p])) { const o = zn[p++], b = wyr(l + 1); a = l < 2 || l === 3 ? { t: 'b', k: `(${a.k}${o}${b.k})` } : { t: a.t, k: `D['${a.t}${o}'](${a.k},${b.k})` }; }
    return a;
  }
  function jeden() {
    const t = zn[p++];
    let e;
    if (t === '-') { const a = jeden(); return { t: a.t, k: `D.minus(${a.k})` }; }
    if (t === '(') { e = wyr(); cz(')'); } else if (/^\d/.test(t)) return t.endsWith('u') ? { t: 'u', k: t.slice(0, -1) } : { t: 'f', k: String(F(+t)) };
    else if (zn[p] === '(') {
      cz('('); const a = [];
      while (zn[p] !== ')') { a.push(wyr().k); if (zn[p] === ',') p++; }
      cz(')'); const n = t.replace(/<.*/, ''); if (!DZIALANIA[n]) throw new Error('WGSL: funkcja ' + t);
      e = { t: n === 'u32' ? 'u' : 'f', k: `D.${n}(${a})` };
    } else if (t === 'render') { cz('.'); e = { t: 'f', k: `U.${zn[p++]}` }; }
    else if (/^we\d$/.test(t)) { p += 5; e = { t: 'f', k: t }; }   // we0.value[instanceIndex]
    else { if (!typ[t]) throw new Error('WGSL: ' + t); e = { t: typ[t], k: t }; }
    while (zn[p] === '.') { p++; const s = zn[p++]; e = { t: e.t, k: s.length === 1 ? `${e.k}[${'xyzw'.indexOf(s)}]` : `${e.k}.slice(0,${s.length})` }; }
    return e;
  }
  function instr() {
    if (zn[p] === '{') { p++; let s = '{'; while (zn[p] !== '}') s += instr(); p++; return s + '}'; }
    if (zn[p] === 'if') { p++; cz('('); const w = wyr(); cz(')'); const a = instr(); if (zn[p] !== 'else') return `if(${w.k})${a}`; p++; return `if(${w.k})${a}else ${instr()}`; }
    if (zn[p] === 'wy') { p += 6; cz('='); const e = wyr(); cz(';'); return `return ${e.k};`; }
    const n = zn[p++]; cz('='); const e = wyr(); cz(';'); return `${n}=${e.k};\n`;
  }
  let kod = ''; while (zn[p] !== '}') kod += instr();
  return new Function('D', 'U', 'we0', 'we1', `let ${Object.keys(typ).filter((n) => /^nodeVar/.test(n))};\n${kod}`).bind(null, DZIALANIA);
}
const bufor = (n) => storage(new T.StorageBufferAttribute(new Float32Array(4), 4), 'vec4', 1).setName(n);
/** Funkcja TSL (dwa wektory) → vec4 jako funkcja JS liczona w f32; oko bierze z `PLAN_OKA`. */
function kernel(tsl) {
  const we = [bufor('we0'), bufor('we1')], wy = bufor('wy');
  const r = new T.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null } });
  r.hasFeature = () => false;
  const b = r.backend.createNodeBuilder(Fn(() => { wy.element(instanceIndex).assign(tsl(we[0].element(instanceIndex).xyz, we[1].element(instanceIndex).xyz)); })().compute(1, [1]), r);
  b.build();
  const f = zWgsl(staleWMiejscu(b.computeShader)), U = {};
  return (a, c = [0, 0, 1]) => { for (const u of Object.values(PLAN_OKA)) U[u.name] = u.value.toArray().map(F); return f(U, [...a.map(F), 0], [...c.map(F), 0]); };
}
const miejsce = kernel((rel) => miejscePlanu(rel)), samoZgiecie = kernel((rel) => vec4(zgieciePrzyOku(rel), 0, 0, 0));

const R0 = 6025000, OBWOD = 2 * Math.PI * R0, LICZBA = Math.round(OBWOD / 1892);
const ring = (kat) => { const o = { r: R0, kat, obwod: OBWOD, liczba: LICZBA, krok: OBWOD / LICZBA }, u = rozwiniecie21(o); return { o, u, rama: ramaMiasta21(o, u) }; };
const losowe = (z) => () => (z = (z * 16807) % 2147483647) / 2147483647;
const doPlanu = (d) => d - P.L * Math.round(d / P.L), wzgledem = (p, oko) => [p.x - oko.x, p.y - oko.y, p.z - oko.z];
const { abs, max } = Math;

test('Miejsce w planie 21: próba płaskiego ringu zeruje zgięcie w obu funkcjach TSL', () => {
  const { o } = ring(.7);
  o.ladRingu = { r: o.r, kat: o.kat, seed: 21 };
  const u = rozwiniecie21(o), rama = ramaMiasta21(o, u), oko = rama.punkt(0, 6000, 1250, {});
  ustawPlanOka(oko.x, oko.y, oko.z, o, u);
  for (const s of [-24000, 0, 6000, 19000, u.zespol]) {
    const rel = wzgledem(rama.punkt(s, 15300, 50, {}), oko), m = miejsce(rel);
    assert.equal(m[3], 0);
    assert.equal(samoZgiecie(rel)[0], 0);
    assert.ok(abs(m[1] - 15300) < .1 && abs(m[2] - 50) < .1);
  }
});

test('Miejsce w planie 21: zgodne z ramą miasta, także przy szwie planu, szwie ringu i w pasie zmiany zgięcia', () => {
  const los = losowe(4711), q = [];
  // Drugi kąt stawia szew ringu przy ±π, gdzie skacze też `atan2` oka.
  for (const kat of [-1.5635, Math.PI - 1e-4, 1.2]) {
    const { o, u, rama } = ring(kat);
    for (const [zasieg, h, wPlanie, wPionie] of [[20000, 0, .05, .05], [20000, 33, .15, .1], [20000, 60, .3, .15], [100000, 0, .1, .05], [500000, 0, .5, .3]]) {
      const E = [0, 0, 0, 0];
      for (let i = 0; i < 1500; i++) {
        const gdzie = i % 4, s0 = gdzie === 0 ? los() * 400 - 200 : gdzie === 1 ? Math.floor(los() * u.powtorzenia) * u.okres + los() * 400 - 200
          : gdzie === 2 ? (Math.floor(los() * u.zespoly) + .5) * u.zespol : los() * o.obwod;
        const oko = { ...rama.punkt(s0, 6000 * los(), 200 + 4000 * los(), q) }, s = s0 + (los() * 2 - 1) * zasieg, t = los() * P.W;
        ustawPlanOka(oko.x, oko.y, oko.z, o, u);
        const m = miejsce(wzgledem(rama.punkt(s, t, h, q), oko));
        for (const [k, e] of [abs(doPlanu(m[0] - s / u.skala)), abs(m[1] - t), abs(m[2] - h), abs(m[3] - zgiecie21(u, s))].entries()) E[k] = max(E[k], e);
      }
      const opis = `kąt ${kat}, do ${zasieg} m, h ${h}: s ${E[0].toFixed(3)}, t ${E[1].toFixed(3)}, h ${E[2].toFixed(3)}, zgięcie ${E[3].toFixed(4)}`;
      assert.ok(E[0] <= wPlanie && E[1] <= wPlanie && E[2] <= wPionie && E[3] <= .003, opis);
    }
  }
});

test('Miejsce w planie 21: s nie zawija się przez szew planu, więc odcinek drogi można interpolować', () => {
  const { o, u, rama } = ring(.4), los = losowe(99);
  for (let i = 0; i < 400; i++) {
    const szew = Math.floor(los() * u.powtorzenia) * u.okres, oko = { ...rama.punkt(szew + (los() * 2 - 1) * 15000, 2000, 900, {}) }, t = los() * P.W;
    ustawPlanOka(oko.x, oko.y, oko.z, o, u);
    const [a, b] = [-30, 30].map((d) => miejsce(wzgledem(rama.punkt(szew + d * u.skala, t, 0, {}), oko))[0]);
    assert.ok(abs(b - a - 60) < .05, `skok ${b - a} m`);
  }
});

test('Miejsce w planie 21: dach tarasu rozpoznany zawsze, grunt i to, co nad nim wisi — nigdy', () => {
  const { o, u, rama } = ring(-1.5635), los = losowe(31), g = {};
  let naDachu = 0;
  for (let proba = 0; naDachu < 3000; proba++) {
    const s0 = los() * o.obwod, s = s0 + (los() * 2 - 1) * 20000, f = zgiecie21(u, s);
    if (f < .829) continue;   // niżej `metropolia21.js` nic na dachu nie stawia
    naDachu++;
    const oko = { ...rama.punkt(s0, 2000, 7000 * los(), {}) }, w = los(), osad = 42 * los() - 14, th = o.kat - s / o.r;
    ustawPlanOka(oko.x, oko.y, oko.z, o, u);
    krawedzTarasu21(u, s, g);   // jak `naDachu` w `metropolia21.js`
    const y = o.r + g.przod + (g.tyl - g.przod) * w, rel = wzgledem({ x: y * Math.cos(th), y: y * Math.sin(th), z: g.dach - osad }, oko), m = miejsce(rel);
    const E = [abs(doPlanu(m[0] - s / u.skala - .29 * P.L)), abs(m[1] - (.044 + .47 * w) * P.W), abs(m[2] + osad)];
    assert.ok(m[3] === -1 && max(...E) < .05, `dach przy zgięciu ${f}: ${E}`);
    assert.equal(samoZgiecie(rel)[0], 0);
  }
  // Pasaż nad miastem biegnie do 730 m nad gruntem.
  for (let i = 0; i < 6000; i++) {
    const s = los() * o.obwod, t = los() * P.W, oko = { ...rama.punkt(s, 0, 3000, {}) };
    ustawPlanOka(oko.x, oko.y, oko.z, o, u);
    const m = miejsce(wzgledem(rama.punkt(s, t, 735 * los() - 5, {}), oko));
    assert.ok(abs(m[1] - t) < 40, `grunt t ${t} wzięty za dach: ${m}`);
  }
});

test('Miejsce w planie 21: zgięcie tarasu na całym widocznym ringu', () => {
  const { o, u, rama } = ring(2.6), los = losowe(8);
  let E = 0;
  for (let i = 0; i < 6000; i++) {
    const s0 = los() * o.obwod, oko = { ...rama.punkt(s0, 0, 2000 + 300000 * los(), {}) }, s = s0 + (los() * 2 - 1) * 4.1e6;
    ustawPlanOka(oko.x, oko.y, oko.z, o, u);
    E = max(E, abs(samoZgiecie(wzgledem(rama.punkt(s, los() * P.W, 0, {}), oko))[0] - zgiecie21(u, s)));
  }
  assert.ok(E < .003, 'zgięcie ' + E);
});

test('Miejsce w planie 21: osie planu z normalnej parceli', () => {
  const { o, u, rama } = ring(-1.5635), los = losowe(5), os = [0, 1].map((k) => kernel((rel, Z) => { const e = osiePlanu(Z, rel); return vec4(k ? e.et : e.es, 0); }));
  const wOsiach = kernel((rel, Z) => vec4(wOsiachPlanu(vec3(.3, -.5, .8), Z, rel), 0));
  for (let i = 0; i < 1500; i++) {
    const s0 = los() * o.obwod, oko = { ...rama.punkt(s0, 3000, 900, {}) }, s = s0 + (los() * 2 - 1) * 30000, t = los() * P.W, kat = 6 * los();
    ustawPlanOka(oko.x, oko.y, oko.z, o, u);
    const p = { ...rama.punkt(s, t, 0, {}) }, Z = [p.nx, p.ny, p.nz], rel = wzgledem(p, oko), es = os[0](rel, Z), et = os[1](rel, Z), a = { ...rama.punkt(s, t + 1, 0, {}) };
    assert.ok(max(abs(et[0] - a.x + p.x), abs(et[1] - a.y + p.y), abs(et[2] - a.z + p.z)) < .001, 'oś t');
    const ds = rama.punkt(s + 1, t, 0, {}); assert.ok((ds.x - p.x) * es[0] + (ds.y - p.y) * es[1] + (ds.z - p.z) * es[2] > .99, 'zwrot osi s');
    // Oś X działki obróconej o kąt to w planie (cos, sin) — tak czyta ją materiał domów. Rama w pasie zmiany zgięcia ma
    // osie lekko skośne (taras przesuwa się w t), stąd zapas.
    const X = rama.punkt(s, t, 0, {}, kat), c = X.ax * es[0] + X.ay * es[1] + X.az * es[2], d = X.ax * et[0] + X.ay * et[1] + X.az * et[2];
    assert.ok(abs(c - Math.cos(kat)) < .15 && abs(d - Math.sin(kat)) < .15, `kąt ${kat}: ${c}, ${d}`);
    const w = wOsiach(rel, Z), v = [.3, -.5, .8];
    for (const [j, e] of [es, et, Z].entries()) assert.ok(abs(w[j] - v[0] * e[0] - v[1] * e[1] - v[2] * e[2]) < 1e-5);
  }
});

test('Miejsce w planie 21: graf buduje się tanio', (t) => {
  // `.toVar()` wyrażenia pyta o typ przy każdym użyciu (reguła `webgpu-tsl`, pułapka 40). Liczba pytań, nie czas ściany.
  let pytan = 0;
  for (const K of new Set(Object.values(T).filter((v) => typeof v === 'function' && (v === T.Node || v.prototype instanceof T.Node)))) {
    if (!Object.hasOwn(K.prototype, 'getNodeType')) continue;
    const dawna = K.prototype.getNodeType;
    K.prototype.getNodeType = function (...a) { pytan++; return dawna.apply(this, a); };
    t.after(() => { K.prototype.getNodeType = dawna; });
  }
  kernel((rel) => miejscePlanu(rel));
  assert.ok(pytan > 500 && pytan < 40000, 'pytań o typ: ' + pytan);
});
