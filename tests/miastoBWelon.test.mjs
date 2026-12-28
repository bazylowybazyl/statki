// Źródło Welonu w Palma Nova (`src/game/miastoB/welon.js`): stoi tylko nad dużą Ziemią, woda idzie w nim do góry i spada z misy na dawną stopę, a okręt,
// kamera i pociski o nim wiedzą. Bez karty. Kształt: scripts/blender/tor21/miasto-b/welon/ksztalt.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KATALOG, plikiZKatalogu, ukladTestowy } from '../scripts/miastoB-scena.mjs';
import { nowaPoza } from '../src/game/miastoB/park.js';
import { maZrodloWelonu, modelZrodla, utworzOdZrodla, utworzWirniki, welonBezMisy } from '../src/game/miastoB/welon.js';
import { odczytajRozrywke21, utworzRozrywke21 } from '../src/game/ringStocznia/bryly21/rozrywka21.js';
import { ustawEgzemplarze } from '../src/3d/miastoB/zestawListy.js';
import { daneMorza } from '../src/3d/miastoB/laguna.js';
import { RODZAJ_WODY, siatkaWody } from '../src/3d/miastoB/wodospady.js';
import { spiszRuchome, utworzRuchome, wczytajZrodla } from '../src/3d/miastoB/ruchome.js';

const J = JSON.parse(readFileSync(new URL('../assets/terra-nova/miasto-b/welon.json', import.meta.url), 'utf8')), Z = await plikiZKatalogu(KATALOG), { D } = await daneMorza();
const p21 = ukladTestowy(5675000), ziemia = ukladTestowy(); ziemia.orbita.ladRingu = { r: ziemia.orbita.r, kat: ziemia.orbita.kat, seed: 1 };
const zrodlo = Z.modele.filter((m) => modelZrodla(m.id)), dane = odczytajRozrywke21(new Uint8Array(gunzipSync(readFileSync(new URL('../assets/terra-nova/bryly21/rozrywka21.bin', import.meta.url)))));
/** Miejsce w osiach źródła (x w bok, y w głąb, h) → plan. */
const lokalnie = (x, y, h) => { const [a, b] = J.spadek.bok, [c, d] = J.spadek.wglab, p = J.spadek.p.at(-1), g = 125; return [p[0] + c * g + a * x + c * y, p[1] + d * g + b * x + d * y, h]; };

test('Źródło stoi tylko nad dużą Ziemią i mieści się w budżecie', () => {
  assert.ok(maZrodloWelonu(ziemia.orbita) && !maZrodloWelonu(p21.orbita) && !maZrodloWelonu(null)); assert.equal(zrodlo.length, 9); assert.ok(welonBezMisy(60000) && !welonBezMisy(59999) && !welonBezMisy(undefined), 'z daleka woda znika razem z misą');
  const ile = (U) => { const E = ustawEgzemplarze(Z.modele, Z.miejsca, U), w = [0, 0, 0, 0]; for (let i = 0; i < E.n; i++) { const m = Z.modele[E.model[i]]; if (modelZrodla(m.id)) { w[3]++; for (let p = 0; p < 3; p++) w[p] += m.trojkaty[p]; } } return [w, E.n]; };
  const [w, n] = ile(ziemia), [w21, n21] = ile(p21); assert.deepEqual(w21, [0, 0, 0, 0]); assert.equal(n - n21, 24); assert.equal(w[3], 24); assert.ok(w[0] <= 60000 && w[1] <= 26000 && w[2] <= 5500, String(w));
});

test('Woda: Welon spada z wargi misy na dawną stopę, a w ramionach płynie do góry; nad Planetą 21 bez zmian', () => {
  const welon = (q) => { const w = { top: -1e9, dol: 1e9, s: 0, x: 0, g: 0 }; for (let i = 0; i < q.B.length; i += 4) if (Math.floor(q.B[i + 3] + 1e-4) === RODZAJ_WODY.welon) { const h = q.A[i + 2]; w.top = Math.max(w.top, h); w.s = Math.max(w.s, q.B[i]); if (h < w.dol) w.dol = h; } return w; };
  const stara = siatkaWody(D, p21), nowa = siatkaWody(D, ziemia, J), a = welon(stara), b = welon(nowa);
  assert.ok(Math.abs(a.top - 7155) < 30 && Math.abs(b.top - J.warga) < 30, `${a.top} ${b.top}`); assert.ok(Math.abs(a.dol - b.dol) < 2, `stopa ${a.dol} ${b.dol}`); assert.ok(Math.abs(a.s - b.s) < 25, `miara drogi ${a.s} ${b.s}: pył i mgła u dołu mają zostać takie same`);
  // poza Welonem, słupami i kipielą w misie każda woda jest ta sama
  assert.equal(nowa.A.length - stara.A.length, 4 * (2 * 11 * J.slupy[0].p.length + 16 + przyrost(nowa, stara)));
  for (const { p, r } of J.slupy) { assert.ok(p.at(-1)[2] > J.warga && p.at(-1)[2] < J.warga + 40, 'słup kończy się w misie'); assert.ok(p[40][2] > 2200 && Math.min(...r) > 5); }
  let w = 0; for (let i = 0; i < nowa.B.length; i += 4) { const k = nowa.B[i + 3]; if (Math.floor(k + 1e-4) !== RODZAJ_WODY.kurtyna || nowa.B[i] !== 70) continue; if (nowa.A[i + 2] > 4500) { w++; assert.ok(nowa.B[i + 1] > 60, 'czas lotu rośnie ku górze'); } } assert.ok(w > 100, String(w));
  for (const q of [nowa]) for (const t of [q.A, q.B, q.N]) assert.ok(t.every(Number.isFinite));
});
/** Ile wierzchołków więcej mają same tafle Welonu: krótsza droga ma mniej poprzecznych rzędów. */
function przyrost(a, b) { const ile = (q) => { let n = 0; for (let i = 3; i < q.B.length; i += 4) { const k = Math.floor(q.B[i] + 1e-4); if (k === RODZAJ_WODY.welon || k === RODZAJ_WODY.welonMgla) n++; } return n; }; return ile(a) - ile(b); }

test('Wirniki: stoją tam, gdzie modele, kręcą się wokół własnej osi i niczego nie wyginają', async () => {
  const W = utworzWirniki(J.wirniki), wy = nowaPoza(), rozstaw = Z.opis.rozstaw.welon; assert.deepEqual([...W.idy].sort(), ['welon_lopatki', 'welon_wirnik', 'welon_wirnik_l']);
  for (const id of W.idy) for (let nr = 0; nr < W.ile(id); nr++) {
    const q = J.wirniki.filter((v) => v.id === id)[nr], m = rozstaw[id][nr]; assert.ok(Math.hypot(q.p[0] - m[0], q.p[1] - m[1], q.p[2] - m[2]) < .2, id);
    let byl = null; for (const t of [0, .7, 1.9, 3601.3]) {
      W.chwila(t); W.pozaTeraz(id, nr, wy); const X = [wy.xx, wy.xg, wy.xh], Y = [wy.yx, wy.yg, wy.yh], Q = [wy.zx, wy.zg, wy.zh], il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      for (const v of [X, Y, Q]) assert.ok(Math.abs(il(v, v) - 1) < 2e-4); assert.ok(Math.abs(il(X, Y)) < 1e-4 && Math.abs(il(X, Q)) < 1e-4 && Math.abs(il(Y, Q)) < 1e-4);
      assert.ok(il([X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], Q) > .999, 'bez odbicia'); const os = id === 'welon_lopatki' ? Q : Y.map((v) => -v); assert.ok(il(os, q.os) > .999); if (byl) assert.ok(il(X, byl) < .9999, 'obrót'); byl = X;
    }
  }
  const zr = await wczytajZrodla(ziemia), spis = spiszRuchome(Z.modele, zr); assert.deepEqual(zr.braki, []); assert.equal(spis.lista.filter((q) => modelZrodla(q.id)).length, 18); assert.equal((await wczytajZrodla(p21)).welon, null);
  const R = utworzRuchome({ modele: Z.modele, spis, uklad: ziemia, dane: new Float32Array(spis.n * 16), od: 0, wspolne: { lista: new Uint32Array(spis.n * 4), szkloLista: new Uint32Array(spis.n * 2), od: 0, odSzkla: 0, coKlatke: true } }), i = spis.lista.findIndex((q) => q.id === 'welon_wirnik'), a = Array.from(R.E.dane.slice(i * 16 + 4, i * 16 + 8)); R.ustaw(2); assert.ok(a.some((v, k) => Math.abs(v - R.E.dane[i * 16 + 4 + k]) > .05), 'zegar dochodzi do wirników'); assert.ok(R.E.dane.every(Number.isFinite));
});

test('Zderzenia: ramiona, pompy i misa są twarde nad Ziemią, przez środek można przelecieć, a nad Planetą 21 jest pusto', () => {
  const Z_ = utworzRozrywke21({ uklad: ziemia, dane }), P_ = utworzRozrywke21({ uklad: p21, dane }), pytaj = (B, U, [x, g, h]) => { const Q = new Float64Array(8); Q[0] = U.s0 + x; Q[1] = -2160 - g; Q[2] = h - 419; Q[3] = 600; B.zbierz(Q); return Q[3]; };
  const O = utworzOdZrodla(J.kapsuly), kapsula = ([x, g, h]) => { O.Q[0] = x; O.Q[1] = g; O.Q[2] = h; O.Q[3] = 600; O.licz(); return O.Q[3]; };
  for (const [opis, p] of [['pień pompy', lokalnie(780, 1830, 700)], ['pień lewej pompy', lokalnie(-780, 1830, 700)], ['silnik pompy', lokalnie(780, 1990, 1900)], ['misa', lokalnie(0, 215, 4930)], ['zbiornik', lokalnie(0, 2700, 20)]]) { assert.ok(pytaj(Z_, ziemia, p) < 25, `${opis}: ${pytaj(Z_, ziemia, p).toFixed(0)}`); assert.ok(kapsula(p) < 25, `${opis}, kamera: ${kapsula(p).toFixed(0)}`); }
  for (const zn of [-1, 1]) { const p = lokalnie(zn * 1050, 1320 + 150, 3480); assert.ok(pytaj(Z_, ziemia, p) < 60, `ramię ${zn}: ${pytaj(Z_, ziemia, p).toFixed(0)}`); }
  const srodek = lokalnie(0, 900, 3400); assert.ok(pytaj(Z_, ziemia, srodek) > 199, `między ramionami ${pytaj(Z_, ziemia, srodek).toFixed(0)}`); assert.equal(pytaj(P_, p21, lokalnie(0, 215, 4930)), 600); assert.equal(pytaj(P_, p21, lokalnie(1050, 1470, 3480)), 600);
  // kapsuły kamery są ostrożne: nigdy nie mówią, że jest dalej niż do prawdziwej bryły
  let z = 7; const los = () => (z = z * 16807 % 2147483647) / 2147483647; let zle = 0, bliskie = 0; for (let i = 0; i < 4000; i++) { const p = lokalnie((los() - .5) * 3000, los() * 2400 - 300, 2750 + los() * 3300), d = pytaj(Z_, ziemia, p);      // wyżej niż wzgórza, bliżej niż półki rezydencji
    if (d > 190 || d < 0) continue; bliskie++; if (kapsula(p) > d + 45) zle++; } assert.ok(bliskie > 150 && zle <= bliskie * .02, `${zle} z ${bliskie}`);
});
