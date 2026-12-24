// Wielka kolejka „Golfsztrom”, czysty moduł (src/game/miastoB/kolejka.js) i listy rysowania: trasa i rozkład zgodne z projektem w Pythonie,
// składy bez kolizji, giętka iglica pod składem, belka bez szpar. Wzorzec: `python scripts/blender/tor21/miasto-b/kolejka/eksport.py wzorzec`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RAMA, naRameMiasta, utworzKolejke } from '../src/game/miastoB/kolejka.js';
import { CZESCI, NA_PUNKT, NA_WAGON, PROGI, REKORD, RZECZ, SLAD, utworzListyKolejki } from '../src/3d/miastoB/kolejkaListy.js';
import { ustawEgzemplarze } from '../src/3d/miastoB/zestawListy.js';
import { ukladTestowy } from '../scripts/miastoB-scena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const KAT = new URL('../assets/terra-nova/miasto-b/', import.meta.url), czytaj = (n) => { const b = readFileSync(new URL(n, KAT)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const opis = JSON.parse(readFileSync(new URL('kolejka.json', KAT), 'utf8')), K = utworzKolejke(opis, czytaj('kolejka-tor.bin')), WZ = JSON.parse(readFileSync(new URL('./helpers/kolejkaWzorzec.json', import.meta.url), 'utf8'));
const uklad = ukladTestowy(), listy = utworzListyKolejki(K, uklad, opis.modele), L = listy.wynik, R = new Float64Array(RAMA.ILE), { L: DL } = K;
const roznica = (a, b) => { const d = Math.abs(a - b) % DL; return Math.min(d, DL - d); };

test('trasa i rozkład: losowe chwile i miejsca zgodne z projektem co do centymetrów (umowa: 0,5 m)', () => {
  assert.equal(WZ.odcisk, opis.odcisk, 'wzorzec i pliki gry z innych wersji trasy: puść eksport.py');
  let naj = 0; for (const [t, nr, s, peron] of WZ.chwile) { naj = Math.max(naj, roznica(K.droga(t, nr), s)); assert.equal(K.torSkladu(t, nr), peron, `peron składu ${nr} w ${t}`); } assert.ok(naj < .1, `położenie składu: ${naj} m`);
  let p = 0, k = 0, g = 0; for (const [s, tor, ...r] of WZ.miejsca) { K.ramka(s, R, tor); p = Math.max(p, Math.hypot(R[0] - r[0], R[1] - r[1], R[2] - r[2])); for (let i = 3; i < 12; i++) k = Math.max(k, Math.abs(R[i] - r[i])); g = Math.max(g, Math.abs(K.sierp(s) - r[12])); }
  assert.ok(p < .02, `punkt toru: ${p} m`); assert.ok(k < 2e-3, `rama toru: ${k}`); assert.ok(g < .02, `sierp: ${g} m`);
});

test('ruch: prędkość to pochodna położenia, skład nie cofa się, sąsiednie na jednym torze trzymają odstęp przez cały obieg', () => {
  for (let t = 0; t < K.obieg; t += 7.3) {
    const a = K.droga(t, 0), b = K.droga(t + .05, 0); let d = b - a; if (d < -DL / 2) d += DL; assert.ok(d >= -1e-6, `cofa się w ${t}`); if (!K.stoi(t, 0) && !K.stoi(t + .05, 0)) assert.ok(Math.abs(d / .05 - K.predkosc(a)) < 3, `prędkość w ${t}: ${d / .05} i ${K.predkosc(a)}`);
  }
  // Prawdziwa odległość wagonów różnych składów w przestrzeni, także w rozjeździe: na sąsiednich peronach 46 m, bliżej nigdy (wagon ma 22 m szerokości).
  const n = K.skladow, S = new Float64Array(n), J = new Uint8Array(n), A = new Float64Array(RAMA.ILE), B = new Float64Array(RAMA.ILE); let naj = Infinity, tenSam = Infinity;
  for (let t = 0; t < K.obieg * 1.1; t += 1.1) {
    K.drogi(t, S); K.tory(t, J);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const d = roznica(S[i], S[j]); if (i === j || d > 600) continue; if (J[i] === J[j]) tenSam = Math.min(tenSam, d);
      for (let p = 0; p < K.wagonow; p++) { K.ramka(K.sWagonu(S[i], p), A, J[i]); for (let q = 0; q < K.wagonow; q++) { K.ramka(K.sWagonu(S[j], q), B, J[j]); naj = Math.min(naj, Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2])); } }
    }
  }
  assert.ok(naj > 45, `najbliższe wagony różnych składów ${naj.toFixed(1)} m`); assert.equal(tenSam, Infinity, `dwa składy na jednym torze co ${tenSam} m`);
});

test('iglica: pod każdym składem w rozjeździe leży jego tor, a belka nigdzie nie skacze w bok', () => {
  const S = new Float64Array(K.skladow), J = new Uint8Array(K.skladow); let ile = 0;
  for (let t = 0; t < K.obieg * 1.1; t += 5.7) {
    K.drogi(t, S); K.tory(t, J);
    for (let nr = 0; nr < K.skladow; nr++) for (let i = 0; i < 10; i++) { const s = K.sWagonu(S[nr], i), w = K.rozjazd(s); if (w > 0 && w < 1) { ile++; assert.ok(Math.abs(K.bokIglicy(s, S, J) - w * K.przesuniecia[J[nr]]) < 1e-9, `skład ${nr} w ${s.toFixed(0)}`); } }
    let b = K.bokIglicy(K.rozjazdOd, S, J); for (let s = K.rozjazdOd; s < K.peronyOd; s += 4) { const c = K.bokIglicy(s, S, J); assert.ok(Math.abs(c - b) < 6, `skok belki ${c - b} m`); b = c; }
  }
  assert.ok(ile > 30, `sprawdzone wagony: ${ile}`); K.drogi(50, S); assert.equal(K.bokIglicy(K.rozjazdOd - 5, S, J), 0);
});

test('belka: odcinki stykają się co do ułamka milimetra, punkty co 5 m na trasie projektu, szpara jest tylko w głębi tunelu', () => {
  const N = L.odcinkow, P = (i, j) => { const o = (i * (CZESCI + 1) + j) * NA_PUNKT; return [0, 1, 2].map((k) => listy.srodki[i * 3 + k] + L.tor[o + k]); }, G = listy.listaOdcinkow; let dl = 0, przerwy = 0; K.drogi(0, L.S); listy.klatka({ x: P(0, 0)[0], y: P(0, 0)[1], z: 0 }, 0, { przod: [1, 0, 0], fov: 50, aspect: 1.78, wiersze: 1080 });
  for (let i = L.iglic + 24; i < N; i++) {
    const o = G[i]; dl += o.s1 - o.s0; if (i + 1 < N) { const d = Math.hypot(...P(i, CZESCI).map((v, k) => v - P(i + 1, 0)[k])); if (d > 1) { przerwy++; assert.ok(K.wTunelu(o.s1) && K.wTunelu(G[i + 1].s0), `szpara w ${o.s1}`); } else assert.ok(d < .003, `szpara ${d} m w ${o.s1}`); }
    for (const j of [0, 7, CZESCI]) { K.ramka(o.s0 + (o.s1 - o.s0) * j / CZESCI, R); naRameMiasta(uklad, R); const p = P(i, j); assert.ok(Math.hypot(p[0] - R[0], p[1] - R[1], p[2] - R[2]) < .003); }
  }
  assert.equal(przerwy, 1); assert.ok(dl > DL - 4900 - 1230 && dl < DL);
  // osie po przejściu do ramy miasta są prawoskrętne: model staje bez odbicia
  K.ramka(31200, R); naRameMiasta(uklad, R); const w = [R[4] * R[8] - R[5] * R[7], R[5] * R[6] - R[3] * R[8], R[3] * R[7] - R[4] * R[6]]; for (let k = 0; k < 3; k++) assert.ok(Math.abs(w[k] - R[9 + k]) < 1e-4);
});

const kadr = (s, bok = 200, gora = 80) => { K.ramka(s, R, -1); naRameMiasta(uklad, R); const o = [0, 1, 2].map((k) => R[k] + R[6 + k] * bok + R[9 + k] * gora), f = [0, 1, 2].map((k) => R[k] - o[k]), l = Math.hypot(...f); return [{ x: o[0], y: o[1], z: o[2] }, { przod: f.map((v) => v / l), fov: 50, aspect: 16 / 9, wiersze: 1080 }]; };
test('listy: rekordy mają ciągłe kawałki listy, ludzie tylko do 300 m, smuga tylko za składem, budżet 0,3 mln trójkątów także z fotela', () => {
  let najw = 0;
  for (const [s, bok, gora] of [[69560, 120, 40], [21150, 60, 20], [320, 30, 20], [7435, 2, 1.2], [80100, 300, 60], [40000, 3000, 900]]) {
    const t = K.chwila(s) + (s > 330 ? opis.postoj : 0); listy.klatka(...kadr(s, bok, gora).toSpliced(1, 0, t)); let suma = 0; for (let w = 0; w < L.wzory.length; w++) { const o = w * REKORD; assert.equal(L.rekordy[o + 4], suma); for (let i = suma; i < suma + L.rekordy[o + 1]; i++) assert.equal(L.lista[i * 2 + 1], w); suma += L.rekordy[o + 1]; }
    assert.equal(suma, L.ile); assert.equal(L.brak, 0); najw = Math.max(najw, L.trojkaty); if (bok > PROGI.ludzie[2] * 1.4 + 40) assert.equal(L.ludzi, 0, `ludzie z ${bok} m`); else if (bok < 200) assert.ok(L.ludzi > 200, `ludzi ${L.ludzi} w ${s}`);
  }
  assert.ok(najw < 3e5, `najwięcej trójkątów ${najw}`);
  // smuga: tuż za ogonem mała odległość, przed dziobem nic z tego składu
  const t = 400; listy.klatka(...kadr(K.droga(t, 5), 400, 200).toSpliced(1, 0, t)); const S = K.drogi(t, new Float64Array(26)), ogon = S[5] - opis.dl / 2, zaOgonem = listy.listaOdcinkow.findIndex((o) => o.tor === -1 && o.s0 <= ogon && o.s1 > ogon), d = ogon - listy.listaOdcinkow[zaOgonem].s0;
  assert.ok(Math.abs(L.slady[zaOgonem * 4] - d) < .01 && L.slady[zaOgonem * 4 + 1] > .2); const przed = listy.listaOdcinkow.findIndex((o) => o.tor === -1 && o.s0 > S[5] + opis.dl / 2 + 10); assert.ok(L.slady[przed * 4] > 300, 'przed dziobem świeci dopiero smuga następnego składu'); assert.ok(SLAD > 0 && NA_WAGON === 20 && RZECZ.wagon === 1);
});

test('klatka nie zostawia śmieci pamięci', async () => {
  const [oko, widok] = kadr(69560, 150, 60); let t = 700; const f = () => listy.klatka(oko, t += 1 / 60, widok), ile = await untilSteady(() => allocatedBytes(f, 300), (v) => v < 40000); assert.ok(ile < 40000, `${ile} bajtów na 300 klatek`);
});

test('głowice podpór: miejsce i kwaternion z zestawu miasta trzymają belkę, przód wzdłuż toru i góra w górę toru', () => {
  const Zm = JSON.parse(readFileSync(new URL('miasto-b.json', KAT), 'utf8')), ids = Object.keys(Zm.rozstaw.kolejka).filter((k) => k.startsWith('kolejka_glowica')), E = ustawEgzemplarze(ids.map((id) => ({ id, ...Zm.modele[id] })), new Map(ids.map((k) => [k, Zm.rozstaw.kolejka[k]])), uklad), P = [];
  for (let s = 0; s < DL; s += 6) { K.ramka(s, R, -1); naRameMiasta(uklad, R); P.push([s, R[0], R[1], R[2]]); }
  const obroc = (q, [x, y, z]) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; }, il = (a, i) => a[0] * R[i] + a[1] * R[i + 1] + a[2] * R[i + 2];
  let przod = 1, gora = 1, dMin = Infinity, dMax = 0; assert.ok(E.n > 85, `głowic ${E.n}`);
  for (let i = 0; i < E.n; i++) {
    const D = E.dane.subarray(i * 16, i * 16 + 16), odl = (s) => { K.ramka(s, R, -1); naRameMiasta(uklad, R); return Math.hypot(R[0] - D[0], R[1] - D[1], R[2] - D[2]); }; let naj = P[0], d0 = Infinity; for (const q of P) { const d = Math.hypot(q[1] - D[0], q[2] - D[1], q[3] - D[2]); if (d < d0) { d0 = d; naj = q; } }
    let s = naj[0], d = odl(s); for (let k = 3; k > .005; k /= 2) for (const z of [-k, k]) if (odl(s + z) < d) { d = odl(s + z); s += z; } odl(s);
    przod = Math.min(przod, Math.abs(il(obroc(D.subarray(4, 8), [1, 0, 0]), 3))); gora = Math.min(gora, il(obroc(D.subarray(4, 8), [0, 0, 1]), 9)); const pod = d - K.sierp(s); dMin = Math.min(dMin, pod); dMax = Math.max(dMax, pod);
  }
  assert.ok(przod > .9995 && gora > .9995, `najgorszy kąt: przód ${(Math.acos(Math.min(1, przod)) * 57.3).toFixed(2)}°, góra ${(Math.acos(Math.min(1, gora)) * 57.3).toFixed(2)}°`); assert.ok(dMin > 35.9 && dMax < 36.1, `głowica pod spodem belki (36 m pod osią i sierp): ${dMin.toFixed(2)}…${dMax.toFixed(2)} m`);
});
