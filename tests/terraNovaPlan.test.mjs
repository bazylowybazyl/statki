import test from 'node:test';
import assert from 'node:assert/strict';
import { planTerraNova } from '../src/3d/haloRing/terraNova/plan.js';
import { poleTerenu } from '../src/3d/haloRing/terraNova/teren.js';
import katalog from '../src/3d/haloRing/terraNova/katalog.json' with { type: 'json' };

// Dwa węzły na krótkim walcu, rzeka, skarpa i portal zachodzący na szew.
const L = 11100, W = 8400;
const sektory = [{ type: 'garden', name: 'AURELIA', startAngle: 0, centerAngle: Math.PI, span: 2 * Math.PI }];
const teren = (s, t) => {
  const y = t - 2450 - 165 * Math.sin(s * 2 * Math.PI / L);
  return Math.min(7, (Math.abs(y) - 85) / 8) + 60 * Math.min(1, Math.max(0, (t - 7100) / 180));
};
const wolne = (s, t, r = 0) => t > r && t < W - r &&
  (Math.abs(s - Math.round(s / L) * L) > 720 + r || Math.abs(t - W / 2) > 590 + r);
function generuj() {
  const wynik = [];
  planTerraNova({ L, W, sektory, katalog, teren, wolne, emituj: o => wynik.push(o) });
  return wynik;
}
const plan = generuj();
const drogi = plan.filter(o => o.typ === 'droga');
const domy = plan.filter(o => o.typ === 'dom');

test('Terra Nova: pojedynczy teksel stawu albo skarpy wewnątrz obróconej parceli wyklucza działkę', () => {
  const w = 512, h = 672;
  const wysokosci = new Float32Array(w * h).fill(7);
  for (let i = 13; i < wysokosci.length; i += 107) wysokosci[i] = i % 2 ? -8 : 32;
  const pole = poleTerenu({ L, W, w, h, wysokosci, zajete: [] });
  let ile = 0;
  planTerraNova({ L, W, sektory, katalog, ...pole, emituj(o) {
    if (o.typ !== 'dom') return;
    ile++;
    const c = Math.cos(o.kat), d = Math.sin(o.kat);
    for (let x = -o.dl / 2; x <= o.dl / 2; x += 6) for (let y = -o.gl / 2; y <= o.gl / 2; y += 6) {
      const z = pole.teren(o.s + c * x - d * y, o.t + d * x + c * y);
      assert.ok(z >= 0 && z < o.h && z >= o.dol - 1e-5);
    }
  } });
  assert.ok(ile > 5000);
});

test('Terra Nova: powtarzalny plan ulic, przestrzeni publicznych i stref TN2', () => {
  assert.ok(domy.length > 10000);
  assert.ok(new Set(domy.map(d => d.model)).size >= 140);
  assert.deepEqual([...new Set(domy.map(d => d.strefa))].sort(), ['centrum', 'handel', 'osiedle', 'przedmiescie']);
  for (const typ of ['park', 'las', 'stacja', 'plac']) assert.ok(plan.some(o => o.typ === typ));
  for (const klasa of ['ulica', 'dojazd', 'aleja', 'autostrada', 'lacznica', 'kolej', 'nabrzeze']) {
    assert.ok(drogi.some(d => d.klasa === klasa), klasa);
  }
  assert.ok(drogi.some(d => d.klasa === 'aleja' && d.most && d.dol < 0));
  assert.ok(drogi.some(d => d.klasa === 'lacznica' && d.h1 !== d.h2 && d.filar));
  assert.ok(drogi.some(d => d.skrzyzowanie1 && d.skrzyzowanie2));
  const druga = generuj();
  assert.equal(druga.length, plan.length);
  for (let i = 0; i < druga.length; i += 29) assert.deepEqual(druga[i], plan[i]);
});

test('Terra Nova: obwód kolei i autostrady zamknięty w poziomie i w pionie, z pominięciem tunelu', () => {
  for (const klasa of ['autostrada', 'kolej']) {
    const trasa = drogi.filter(d => d.klasa === klasa);
    let ds = 0;
    for (let i = 0; i < trasa.length; i++) {
      const a = trasa[i], b = trasa[(i + 1) % trasa.length];
      const x = b.s1 - a.s2;
      assert.ok(Math.abs(x - L * Math.round(x / L)) < 1e-6);
      assert.ok(Math.abs(a.t2 - b.t1) < 1e-6);
      assert.ok(Math.abs(a.h2 - b.h1) < 1e-6);
      assert.ok(Math.abs(a.a2 - b.a1) < 1e-6);
      const spadek = klasa === 'kolej' ? 0.045 : 0.075;
      assert.ok(Math.abs(a.h2 - a.h1) <= spadek * Math.sqrt((a.s2 - a.s1) ** 2 + (a.t2 - a.t1) ** 2) + 1e-6);
      ds += a.s2 - a.s1;
    }
    assert.ok(Math.abs(ds - L) < 1e-5);
  }
  for (const o of plan) assert.ok(wolne(o.s, o.t), 'przejazd przez ring ma być pusty');
});

test('Terra Nova: tarasy obejmują całą działkę, pod fundamentem jest ląd', () => {
  for (const o of domy) {
    const m = katalog[o.model], c = Math.cos(o.kat), d = Math.sin(o.kat);
    assert.equal(o.dl, m.dl);
    assert.equal(o.gl, m.gl);
    assert.ok(o.wjazd > 0 && Math.abs(o.hWjazdu - o.h) <= 22);
    assert.ok(wolne(o.s, o.t, Math.sqrt(m.dl ** 2 + m.gl ** 2) * 0.5));
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const x = (m.dl / 2 + 1.3) * i, y = (m.gl / 2 + 1.3) * j;
      const h = teren(o.s + c * x - d * y, o.t + d * x + c * y);
      assert.ok(h >= 0 && h < o.h && h >= o.dol - 0.1);
    }
  }
});

test('Terra Nova: fundamenty rozłączne z pozostałymi domami, jezdniami i estakadami również na szwie', () => {
  // Niezależny przegląd obrysów w pasie przesuwanym wzdłuż s (z kopią przy szwie).
  const obrysy = [];
  for (const o of [...domy, ...drogi]) {
    const dom = o.typ === 'dom';
    const k = dom ? o.kat : Math.atan2(o.t2 - o.t1, o.s2 - o.s1);
    const dl = dom ? o.dl + 2.6 : Math.sqrt((o.s2 - o.s1) ** 2 + (o.t2 - o.t1) ** 2);
    const gl = dom ? o.gl + 2.6 : o.szer;
    const c = Math.cos(k), d = Math.sin(k);
    const osie = [[c, d], [-d, c]];
    const punkty = [];
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const x = dl * i / 2, y = gl * j / 2;
      punkty.push([c * x - d * y, d * x + c * y]);
    }
    const z = { s: o.s, t: o.t, dom, osie, punkty };
    obrysy.push(z);
    if (o.s < 180) obrysy.push({ ...z, s: o.s + L });
  }
  obrysy.sort((a, b) => a.s - b.s);
  function rozlaczne(a, b) {
    for (const osie of [a.osie, b.osie]) for (const [x, y] of osie) {
      let r = 0, s = 0;
      for (let i = 0; i < 4; i++) {
        r = Math.max(r, a.punkty[i][0] * x + a.punkty[i][1] * y);
        s = Math.max(s, b.punkty[i][0] * x + b.punkty[i][1] * y);
      }
      if (Math.abs((b.s - a.s) * x + (b.t - a.t) * y) >= r + s) return true;
    }
    return false;
  }
  for (let i = 0; i < obrysy.length; i++) {
    const a = obrysy[i];
    for (let j = i + 1; j < obrysy.length && obrysy[j].s - a.s < 180; j++) {
      const b = obrysy[j];
      if ((!a.dom && !b.dom) || Math.abs(b.t - a.t) >= 180) continue;
      assert.ok(rozlaczne(a, b));
    }
  }
});
