#!/usr/bin/env node
// TOR LEWEJ STRONY RINGU: SUROWE SIATKI Z BLENDERA → ZESTAW GRY `assets/terra-nova/tor21/` (krok 2 z 2). Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkt 12.1.
// Krok 1: scripts/blender/tor21/koncepcje/lewa/eksport_lewa.py (sam woła ten plik).
//   node scripts/tor21-lewa-gry.mjs                 wszystkie części          node scripts/tor21-lewa-gry.mjs wykop portal    wybrane (początek id)
//   node scripts/tor21-lewa-gry.mjs --opis          sam opis, bez przeliczania siatek;  TOR21_ZESTAW=<katalog> — próba obok gotowego zestawu
//
// Części leżą w tym samym katalogu i w tym samym formacie co dzisiejszy tor (nagłówek `tor21-gry.mjs`), ale ich opis ma własne pole `lewa` w `tor21.json`:
// dzisiejszy tor czyta `czesci` i nic o nich nie wie, więc działa i waży tyle samo. `lewa` = {
//   czesci    { <id>: wpis jak w `czesci`, dodatkowo `luna: true` (U siatek poziom0…2 = natężenie / 4 światła lamp z odbiciem od ścian), `wnetrze: true` (Słońce tu nie dochodzi,
//             zacienienie nie jest wpisane w barwę), `okres` (część powtarza się co tyle metrów, wypiek widział sąsiadów), `ekrany[].nazwa` 'cel' (licem ku −X) }
//   odmiany   { <id z układu lewa21.js>: [część dla odmiany 0, 1, …] }; id, którego tu nie ma, jest nazwą części
//   przesla   { <n>: [części] } — tor główny pod miastem A (23…159), wysokości od osi pasów (−3600) jak w dzisiejszym `przesla`; w przęsłach komór same szyny, halę stawia układ
//   dodatki   [[część, przęsło, x od jego środka]], wysokości też od osi pasów;     zamiany { <dzisiejsza część>: czym ją zastąpić, gdy tunel pod miastem A działa }
//   zejscie, wysokosciZejscia   zamiast `przesla` i `wysokosci` dla przęseł 176…186: podpory rozstawione na boki;  ramiona [[przęsło, x, strona, z od osi pasów, pochylenie]]
//   podpory   { <część>: { wysokosc, trzon, spod (spód szyny pod jej osią), walek (promień łożyska), pierwsza, co, najnizsza } } — pylony pod szynami schodzącymi przez komorę;
//             wysokość pylonu = z osi szyny − (spod + walek) / cos(pochylenia) + walek + 4 − posadzka (−4290), liczy ją `podpory` w tor21-lewa-podglad.mjs
//   ruch      { <winda>: { pomost (z na dole), klapy [[przesunięcie zamkniętego skrzydła, 1 — obrót o 180°, droga w bok, o ile niżej w kieszeni]], czasKlap, czasPomostu } }
//             `klapa-kolejki` (klapa w dnie kanału, przęsło 153): z — wierzch zamkniętego skrzydła; każdy wiersz `klapy` stoi po obu stronach otworu, droga liczy się od jego środka
//   miary     profile zjazdów, z których zgięto wykopy i portale: test porównuje je z `lewa21.js`;  drzewa — plik miejsc drzew tych części }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { BUDZETY, ZESTAW, blokiDrzew, budujCzesc, czytajSurowe, drzewo, gotowe, kodSzkla, poziomDaleki, poziomSredni, pudlo, rozpisz, spakujDrzewa, spawaj, szkloSrednie, uporzadkuj, wybierz, zapiszGlb } from './tor21-gry.mjs';
import { przenies } from './dworzec21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SUROWE_LEWEJ = path.join(KORZEN, '.tmp/blender/tor21/lewa-surowe');
const SWIECI = .55, moc = (k) => (k < .77 ? .64 : k < .98 ? 1.89 : 2.94), lum = (r, g, b) => r * .2126 + g * .7152 + b * .0722;

/** Trójkąty poziomów 1 i 2 (umowa, 12.1). Szyny, rury i pomosty wind mają je z dokładnych przekrojów (Blender). */
export const BUDZETY_LEWEJ = {
  'wykop-stromy': [3800, 400], 'wykop-dlugi': [4400, 400], 'wykop-kolejki': [2400, 250], portal: [4600, 500], 'winda-gracza': [1800, 150], 'winda-statkow': [700, 56], klapa: [100, 12],
  tunel: [3300, 200], komora: [4200, 250], czolo: [3200, 200], podpora: [340, 90], 'iglica-ramie': [260, 70], 'tunel-tn-pomost': [1100, 120], 'szyb-boczny': [900, 80], 'wrota-kolejki': [500, 60], 'tunel-tn-zamkniecie': [1700, 150], 'klapa-kolejki': [260, 24]
};
Object.assign(BUDZETY, { 'platforma-aquila': BUDZETY['platforma-aquila-pod-prad'], 'platforma-pancernik': BUDZETY['platforma-pancernik-pod-prad'] });
const budzet = (id, rodzaj) => BUDZETY_LEWEJ[id] ?? (id.endsWith('-klapa') && rodzaj === 'winda' ? BUDZETY_LEWEJ.klapa : /czolo|wylot/.test(id) ? BUDZETY_LEWEJ.czolo : /^szyb-boczny/.test(id) ? BUDZETY_LEWEJ['szyb-boczny'] : BUDZETY_LEWEJ[rodzaj]);
/** Rzeczy, do których nie dochodzi Słońce: całe światło jest w łunie. */
const wnetrze = (id, rodzaj) => ['tunel', 'komora', 'rura', 'podpora'].includes(rodzaj);
/** Zasięg zacienienia w barwie części stojących na otwartym pokładzie [m]. */
const ZASIEG = { wykop: 240, portal: 150, winda: 300 };

// ── Wypiek światła ──
/**
 * Ile razy wstęgi świecą mocniej, niż pokazuje je ekran: ich jasność w kadrze jest przycięta do kilku razy biel, a prawdziwa lampa ma ją dziesiątki razy większą.
 * Dobrane tak, żeby ściana rury miała jasność z zaakceptowanego renderu Blendera (`podglad.py`): ok. 0,1 w środku kadru.
 */
const MOC_WYPIEKU = 6;
const KIERUNKI = Array.from({ length: 72 }, (_, i) => { const r = Math.sqrt((i + .5) / 72), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });

/** Reflektory części (warstwa `swiatla`): [{ p, n, moc }]. Światło bez kształtu: liczy je tylko wypiek. */
export const reflektory = (w) => (w ? Array.from({ length: w.n / 3 }, (_, t) => ({ p: [0, 1, 2].map((k) => (w.p[t * 9 + k] + w.p[t * 9 + 3 + k] + w.p[t * 9 + 6 + k]) / 3), n: [w.nor[t * 9], w.nor[t * 9 + 1], w.nor[t * 9 + 2]], moc: w.kol[t * 12] * 1000 })) : []);

/** Świecące powierzchnie jako próbki { p, n, moc = jasność · pole }: długie wstęgi pocięte co `oczko` m, drobne kawałki obok siebie złożone w jedną; do nich reflektory `R`. */
export function lampy(w, oczko = 45, R = []) {
  const K = new Map(), dodaj = (P, N, L, A) => {
    const k = `${P.map((v) => Math.round(v / oczko)).join()},${N.map((v) => Math.round(v * 1.6)).join()}`; let q = K.get(k); if (!q) K.set(k, q = { l: [], s: [0, 0, 0], n: [0, 0, 0], moc: 0, pole: 0 });
    q.l.push(P); q.moc += L * A; q.pole += A; for (let i = 0; i < 3; i++) { q.s[i] += P[i] * A; q.n[i] += N[i] * A; }
  };
  const tnij = (a, b, c, N, L) => {
    const d = [[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])), i = d.indexOf(Math.max(...d));
    if (d[i] <= oczko) { const e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]), A = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; if (A > .01) dodaj([0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), N, L, A); return; }
    const [p, q, r] = i === 0 ? [a, b, c] : i === 1 ? [b, c, a] : [c, a, b], m = [0, 1, 2].map((k) => (p[k] + q[k]) / 2); tnij(p, m, r, N, L); tnij(m, q, r, N, L);
  };
  for (let t = 0; t < w.n / 3; t++) { const kod = w.kol[t * 12 + 3]; if (kod <= SWIECI) continue; const V = [0, 1, 2].map((v) => [0, 1, 2].map((k) => w.p[t * 9 + v * 3 + k])); tnij(...V, [w.nor[t * 9], w.nor[t * 9 + 1], w.nor[t * 9 + 2]], lum(w.kol[t * 12], w.kol[t * 12 + 1], w.kol[t * 12 + 2]) * moc(kod)); }
  for (const q of R) dodaj(q.p, q.n, q.moc / 80, 80);
  const zloz = (K) => [...K.values()].map((q) => { const c = q.s.map((v) => v / q.pole), d = Math.hypot(...q.n), r = (b) => Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), blisko = q.l.reduce((a, b) => (r(b.p ?? b) < r(a.p ?? a) ? b : a)); return { p: blisko.p ?? blisko, n: d > q.pole * .3 ? q.n.map((v) => v / d) : null, moc: q.moc, pole: q.pole, dzieci: q.l[0].p ? q.l : null }; }).filter((q) => q.moc > .05);
  // grupy coraz większe: z daleka świeci cała grupa jedną próbką, z bliska jej części; w tunelu suma setek dalekich wstęg to większość światła, więc żadnej nie wolno pominąć
  let L = zloz(K); for (const g of [oczko * 4, oczko * 16]) { const M = new Map(); for (const z of L) { const N = z.n ?? [0, 0, 0], k = `${z.p.map((v) => Math.round(v / g)).join()},${N.map((v) => Math.round(v * 1.3)).join()}`; let q = M.get(k); if (!q) M.set(k, q = { l: [], s: [0, 0, 0], n: [0, 0, 0], moc: 0, pole: 0 }); q.l.push(z); q.moc += z.moc; q.pole += z.pole; for (let i = 0; i < 3; i++) { q.s[i] += z.p[i] * z.pole; q.n[i] += N[i] * z.pole; } } L = zloz(M).map((q) => ({ ...q, r: g })); }
  return L;
}

const klucz = (w, i) => `${Math.round(w.p[i * 3] * 2)},${Math.round(w.p[i * 3 + 1] * 2)},${Math.round(w.p[i * 3 + 2] * 2)},${Math.round(w.nor[i * 3] * 6)},${Math.round(w.nor[i * 3 + 1] * 6)},${Math.round(w.nor[i * 3 + 2] * 6)}`;
/**
 * Światło lamp w narożnikach `w`: wprost od każdej próbki (z promieniem widoczności, więc bez szumu) i odbite od ścian, oraz zacienienie do `zasieg` m.
 * `okres` — część powtarza się wzdłuż toru: lampy i ściany sąsiadów też się liczą, więc na styku nie ma szwu.
 * `sr` — za końcem sceny jest dalszy ciąg wnętrza, nie pustka; `R` — reflektory. → { ao, luna } na narożnik.
 */
export function wypiek(w, { okres = 0, zasieg = 300, sr: domknij = false, R: swiatla = [] } = {}) {
  let cale = w;
  if (okres) { const n = w.n, o = { n: n * 3, p: new Float32Array(n * 9), nor: new Float32Array(n * 9), kol: new Float32Array(n * 12), uv: null }; for (let s = 0; s < 3; s++) { o.p.set(w.p, s * n * 3); o.nor.set(w.nor, s * n * 3); o.kol.set(w.kol, s * n * 4); const dx = (s === 0 ? 0 : s === 1 ? 1 : -1) * okres; if (dx) for (let i = 0; i < n; i++) o.p[(s * n + i) * 3] += dx; } cale = o; }
  const traf = drzewo(cale, true), obok = okres ? [0, okres, -okres].flatMap((dx) => swiatla.map((q) => ({ ...q, p: [q.p[0] + dx, q.p[1], q.p[2]] }))) : swiatla, L = lampy(cale, 45, obok), daleko = okres ? lampy(w, 180, swiatla) : [], ao = new Float32Array(w.n), luna = new Float32Array(w.n), pam = new Map(), P = [], nr = new Uint32Array(w.n);
  for (let t = 0; t < w.n / 3; t++) for (let v = 0; v < 3; v++) {      // punkt narożnika odsunięty ku środkowi trójkąta: nie wypada w sąsiedniej ścianie
    const i = t * 3 + v, k = klucz(w, i); let q = pam.get(k); if (q === undefined) {
      pam.set(k, q = P.length); const c = [0, 1, 2].map((j) => (w.p[t * 9 + j] + w.p[t * 9 + 3 + j] + w.p[t * 9 + 6 + j]) / 3), p = [0, 1, 2].map((j) => w.p[i * 3 + j]), d = Math.hypot(...c.map((x, j) => x - p[j])), f = Math.min(.3, 2.5 / Math.max(d, .1)), n = [w.nor[i * 3], w.nor[i * 3 + 1], w.nor[i * 3 + 2]];
      P.push({ p: p.map((x, j) => x + (c[j] - x) * f + n[j] * .6), n, l: 0, d: 0, ao: 1, o: 0 });
    }
    nr[i] = q;
  }
  for (const q of P) {
    const licz = (lista) => {
      for (const s of lista) {
        const dx = s.p[0] - q.p[0], dy = s.p[1] - q.p[1], dz = s.p[2] - q.p[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1; if (s.dzieci && d < s.r * 2.2) { licz(s.dzieci); continue; }
        const ku = (dx * q.n[0] + dy * q.n[1] + dz * q.n[2]) / d; if (ku <= .005) continue; const od = s.n ? -(dx * s.n[0] + dy * s.n[1] + dz * s.n[2]) / d : .5; if (od <= .005) continue;
        const e = s.moc * ku * od / (Math.PI * Math.max(d2, s.pole * .35 + 30)); if (e < 2e-6) continue;
        const z = d - 3; if (z > 2) { const t = traf(q.p[0], q.p[1], q.p[2], dx / d, dy / d, dz / d, z); if (t >= 0 && cale.kol[t * 12 + 3] <= SWIECI) continue; }
        q.l += e;
      }
    }; licz(L);
    // ten sam kawałek stoi dalej jeszcze wiele razy: jego lampy świecą wzdłuż toru, a ściany między nimi już tylko te, które mamy
    for (let k = 2; okres && k < 9; k++) for (const zn of [1, -1]) { q.p[0] -= zn * k * okres; for (const s of daleko) { const dx = s.p[0] - q.p[0], dy = s.p[1] - q.p[1], dz = s.p[2] - q.p[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), ku = (dx * q.n[0] + dy * q.n[1] + dz * q.n[2]) / d, od = s.n ? -(dx * s.n[0] + dy * s.n[1] + dz * s.n[2]) / d : .5; if (ku > .005 && od > .005) q.d += s.moc * ku * od / (Math.PI * d2); } q.p[0] += zn * k * okres; }
    if (q.d) { const x = q.n[0] >= 0 ? 1 : -1; if (traf(q.p[0], q.p[1], q.p[2], x * .999, q.n[1] * .04, q.n[2] * .04, okres * 1.2) < 0 || traf(q.p[0], q.p[1], q.p[2], -x * .999, q.n[1] * .04, q.n[2] * .04, okres * 1.2) < 0) q.l += q.d; }
  }
  // odbicia: promienie po półkuli zapamiętują trafione ściany, a potem światło krąży między nimi, aż przestanie przybywać
  // (`sr`: promień, który wyleciał wzdłuż powtarzalnej części, trafiłby w dalsze przęsło, więc dostaje średnią)
  const nT = w.n / 3, alb = new Float32Array(nT), Lt = new Float32Array(nT), R = KIERUNKI.length, tr = new Int32Array(P.length * R).fill(-1); for (let t = 0; t < nT; t++) alb[t] = w.kol[t * 12 + 3] > SWIECI ? 0 : lum(w.kol[t * 12], w.kol[t * 12 + 1], w.kol[t * 12 + 2]) * .92;
  const pole = new Float32Array(nT); let suma = 0; for (let t = 0; t < nT; t++) { const p = w.p, o = t * 9, e = [0, 1, 2].map((k) => p[o + 3 + k] - p[o + k]), f = [0, 1, 2].map((k) => p[o + 6 + k] - p[o + k]); suma += pole[t] = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; }
  P.forEach((q, i) => {
    const [nx, ny, nz] = q.n, s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a, T = [1 + s * nx * nx * a, s * b, -s * nx], U = [b, s + ny * ny * a, -ny]; let c = 0;
    KIERUNKI.forEach(([x, y, z], j) => { const t = traf(q.p[0], q.p[1], q.p[2], T[0] * x + U[0] * y + nx * z, T[1] * x + U[1] * y + ny * z, T[2] * x + U[2] * y + nz * z, 6000); if (t < 0) return; c += Math.max(0, 1 - traf.d / zasieg); tr[i * R + j] = t % nT; }); q.ao = 1 - c / R;
  });
  for (let k = 0; k < 6; k++) { for (let t = 0; t < nT; t++) { let v = 0; for (let j = 0; j < 3; j++) v += P[nr[t * 3 + j]].l + P[nr[t * 3 + j]].o; Lt[t] = v / 3 * alb[t]; } let sr = 0; if (okres || domknij) { for (let t = 0; t < nT; t++) sr += Lt[t] * pole[t]; sr /= suma; } for (let i = 0; i < P.length; i++) { let o = 0; for (let j = 0; j < R; j++) { const t = tr[i * R + j]; if (t >= 0) o += Lt[t]; else if (okres || domknij) o += sr; } P[i].o = o / R; } }
  for (let i = 0; i < w.n; i++) { const q = P[nr[i]]; ao[i] = q.ao; luna[i] = (q.l + q.o) * MOC_WYPIEKU; }
  return { ao, luna, lamp: L.length, punktow: P.length };
}

/**
 * Co stoi obok części, gdy ją wypiekamy: [część, x, y, z, lustro]. Ściana czołowa świeci światłem hali, przed którą stoi, a komora — razem z sąsiednią odmianą, więc na styku
 * nie ma skoku jasności. Ściany mają zero wysokości na płaszczyźnie gry, pylony i wrota na posadzce albo osi szyny.
 */
const OBOK = {
  'komora-niska-a': [['komora-niska-b', 1892, 0, 0], ['komora-niska-b', -1892, 0, 0]], 'komora-niska-b': [['komora-niska-a', 1892, 0, 0, true], ['komora-niska-a', -1892, 0, 0, true]],
  'komora-wysoka-a': [['komora-wysoka-b', 1892, 0, 0], ['komora-wysoka-b', -1892, 0, 0]], 'komora-wysoka-b': [['komora-wysoka-a', 1892, 0, 0, true], ['komora-wysoka-a', -1892, 0, 0, true]],
  'komora-czolo-niskie': [['komora-niska-a', 946, 0, 0]], 'komora-czolo-wysokie': [['komora-wysoka-a', 946, 0, 0]], 'komora-wylot-niska': [['komora-niska-b', -946, 0, 0]], 'komora-wylot-wysoka': [['komora-wysoka-b', -946, 0, 0]],
  'wrota-kolejki': [['komora-wysoka-a', -300, -4700, 3600]], 'podpora-szyny': [['komora-wysoka-a', 473, -2300, 4290]], 'podpora-kolejki': [['komora-wysoka-a', 473, -4700, 4290]],
  'szyb-boczny': [['tunel-tn-serwis', 0, 0, 0]], 'szyb-boczny-koniec': [['tunel-tn-serwis', -946, 0, 0], ['tunel-tn-serwis', 946, 0, 0]], 'tunel-tn-zamkniecie': [['komora-niska-b', 946, 0, 3600]], 'tunel-tn-pomost': [['tunel-tn-serwis', 0, 0, 0], ['tunel-tn-serwis', 1892, 0, 0], ['tunel-tn-serwis', -1892, 0, 0]]
};
function zSasiadami(id, w) {
  const L = (OBOK[id] ?? []).map(([kto, x, y, z, lustro]) => { const q = wybierz(czytajSurowe(kto, SUROWE_LEWEJ).warstwy.bryla, (a) => !kodSzkla(a)), o = { n: q.n, p: new Float32Array(q.n * 3), nor: new Float32Array(q.n * 3), kol: new Float32Array(q.n * 4) }; for (let i = 0; i < q.n; i++) { const j = lustro ? i - i % 3 + 2 - i % 3 : i, m = lustro ? -1 : 1; o.p.set([q.p[j * 3] * m + x, q.p[j * 3 + 1] + y, q.p[j * 3 + 2] + z], i * 3); o.nor.set([q.nor[j * 3] * m, q.nor[j * 3 + 1], q.nor[j * 3 + 2]], i * 3); o.kol.set(q.kol.subarray(j * 4, j * 4 + 4), i * 4); } return o; });
  const R = (OBOK[id] ?? []).flatMap(([kto, x, y, z, lustro]) => reflektory(czytajSurowe(kto, SUROWE_LEWEJ).warstwy.swiatla).map((q) => ({ ...q, p: [q.p[0] * (lustro ? -1 : 1) + x, q.p[1] + y, q.p[2] + z], n: [q.n[0] * (lustro ? -1 : 1), q.n[1], q.n[2]] })));
  if (!L.length) return [w, R]; const n = w.n + L.reduce((s, q) => s + q.n, 0), o = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: null }; let k = 0; for (const q of [w, ...L]) { o.p.set(q.p, k * 3); o.nor.set(q.nor, k * 3); o.kol.set(q.kol, k * 4); k += q.n; } return [o, R];
}

/** Wypiek do warstwy: łuna w U, a na otwartym pokładzie także zacienienie w barwie. Świecące barwy zostają. */
function naloz(w, { ao, luna }, cien) {
  const kol = w.kol.slice(), uv = new Float32Array(w.n * 2);
  for (let i = 0; i < w.n; i++) { if (cien && kol[i * 4 + 3] <= SWIECI) { const a = Math.min(1, ao[i] * 1.06), m = .30 + .70 * a * a * (1.6 - .6 * a); for (let k = 0; k < 3; k++) kol[i * 4 + k] = Math.round(kol[i * 4 + k] * m * 512) / 512; } uv[i * 2] = Math.round(Math.min(1, luna[i] / 4) * 1024) / 1024; }
  return { ...w, kol, uv };
}

// ── Części ──
const BEZ_LUNY = new Set(['szyny', 'platforma', 'wyroznione', 'czolo']);
export function budujLewa(id) {
  if (id === 'brama-srodek-otwarta') { const q = budujCzesc('brama-srodek', path.join(SUROWE_LEWEJ, 'brama')); for (const l of [q.wpis.poziomy, q.wpis.szklo, q.wpis.ekrany]) for (const p of l ?? []) p.plik = `${id}.glb`; return q; }
  const { opis, warstwy: W } = czytajSurowe(id, SUROWE_LEWEJ);
  if (BEZ_LUNY.has(opis.rodzaj)) return budujCzesc(id, SUROWE_LEWEJ);
  const siatki = {}, plik = `${id}.glb`, wpis = { modul: opis.modul, odmiana: opis.odmiana, rodzaj: opis.rodzaj, dlugosc: opis.dlugosc }, opisy = [], wn = wnetrze(id, opis.rodzaj), [c1, c2] = budzet(id, opis.rodzaj) ?? [1e9, 1e9];
  for (const k of ['okres', 'podzialka']) if (opis[k] !== undefined) wpis[k] = opis[k];
  const dodaj = (nazwa, w) => { const g = uporzadkuj(spawaj(w)); siatki[nazwa] = g; return { plik, siatka: nazwa, trojkaty: g.idx.length / 3, prostokat: pudlo(g).map((v) => Math.round(v * 100) / 100) }; };
  const pelne = wybierz(W.bryla, (a) => !kodSzkla(a)), szyby = wybierz(W.bryla, kodSzkla), t0 = pelne.n / 3; let traf = null;
  const poziom = (p, cel) => { const w = W[`poziom${p}`]; if (w) return w; if (t0 <= cel) return pelne; const g = (p === 1 ? poziomSredni : poziomDaleki)(pelne, traf ??= drzewo(pelne), cel, wn && opis.rodzaj !== 'podpora'); opisy.push(`poziom${p}: ${g.opis}`); return rozpisz(g); };
  const [scena, obcych] = zSasiadami(id, pelne), z0 = wypiek(scena, { R: [...reflektory(W.swiatla), ...obcych], okres: OBOK[id] ? 0 : opis.okres ?? 0, zasieg: ZASIEG[opis.rodzaj] ?? 300, sr: !!OBOK[id] }), w = [pelne, poziom(1, c1), poziom(2, c2)]; opisy.push(`lamp ${z0.lamp}, punktów ${z0.punktow}`);
  wpis.luna = true; if (wn) wpis.wnetrze = true;
  wpis.poziomy = w.map((q, i) => dodaj(`poziom${i}`, naloz(q, q === pelne ? z0 : przenies(q, pelne, z0, i === 1 ? 45 : 110), !wn)));
  if (szyby.n) wpis.szklo = [dodaj('szklo0', szyby), dodaj('szklo1', szkloSrednie(szyby, 240))];
  for (const [k, q] of Object.entries(W)) if (k.startsWith('ekran-')) { const u = []; for (let i = 0; i < q.n; i++) u.push(q.uv[i * 2]); const nazwa = k.slice(6), e = { ...dodaj(k, q), strona: nazwa === 'kosmos' ? 1 : -1, u: [Math.min(...u), Math.max(...u)] }; if (nazwa === 'cel') e.nazwa = nazwa; (wpis.ekrany ??= []).push(e); }
  if (W.fala) wpis.fala = dodaj('fala', W.fala);
  return { wpis, siatki, opisy };
}

/**
 * Tunele Akweduktu bez okien mieszkań: te same bryły, a ściany z kodem 0,35 dostają techniczne żaluzje (kod 0,41). Z gotowych plików, więc zawsze zgodne z dzisiejszymi.
 * Dochodzi do nich posadzka za ścianą nawy, widoczna przez okna rury gracza (`TARAS`: surowe `dodatek-…` z Blendera; same nie trafiają do zestawu).
 */
const BEZ_OKIEN = { 'tunel-tn-nawa': 'tunel-akwedukt-nawa', 'tunel-tn-przy-rampie': 'tunel-akwedukt-przy-rampie', 'tunel-tn-boczne': 'tunel-akwedukt-boczne' }, ZALUZJA = [.20, .215, .225, .41];
const TARAS = { 'tunel-tn-nawa': 'dodatek-taras-waski', 'tunel-tn-przy-rampie': 'dodatek-taras-szeroki', 'tunel-tn-boczne': 'dodatek-taras-boczny' }, DODATEK = (id) => id.startsWith('dodatek');
/**
 * Bez drobiazgów w galeriach bocznych nawy, które ogląda się z ponad kilometra: `male` — do ilu metrów ma cała rzecz, `cienkie` — do ilu metrów ma jej grubość.
 * `tunel-tn-boczne` widać tylko przez okna rury, więc znikają tam też słupki i listwy cieńsze niż 5 m (2–3 px).
 */
function bezDrobnych(w, male, cienkie) {
  const K = new Map(), r = [], nr = new Int32Array(w.n), f = (a) => { while (r[a] !== a) a = r[a] = r[r[a]]; return a; };
  for (let i = 0; i < w.n; i++) { const k = `${w.p[i * 3]},${w.p[i * 3 + 1]},${w.p[i * 3 + 2]}`; let q = K.get(k); if (q === undefined) { K.set(k, q = r.length); r.push(q); } nr[i] = q; }
  for (let i = 0; i < w.n; i += 3) { r[f(nr[i])] = f(nr[i + 1]); r[f(nr[i + 1])] = f(nr[i + 2]); }
  const P = new Map(); for (let i = 0; i < w.n; i++) { const a = f(nr[i]); let q = P.get(a); if (!q) P.set(a, q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let k = 0; k < 3; k++) { q[k] = Math.min(q[k], w.p[i * 3 + k]); q[k + 3] = Math.max(q[k + 3], w.p[i * 3 + k]); } }
  const zle = new Set([...P].filter(([, q]) => Math.abs(q[1] + q[4]) > 2520 && [0, 1, 2].map((k) => q[k + 3] - q[k]).sort((a, b) => a - b).some((v, k) => k === 1 && v < cienkie || k === 2 && v < male)).map(([a]) => a)), ile = Array.from({ length: w.n / 3 }, (_, t) => t).filter((t) => !zle.has(f(nr[t * 3]))), o = { n: ile.length * 3, uv: null };
  for (const [k, d] of [['p', 9], ['nor', 9], ['kol', 12]]) { o[k] = new Float32Array(ile.length * d); ile.forEach((t, i) => o[k].set(w[k].subarray(t * d, t * d + d), i * d)); } return o;
}
const polacz = (a, b) => { const o = { n: a.n + b.n, uv: null }; for (const [k, d] of [['p', 3], ['nor', 3], ['kol', 4]]) { o[k] = new Float32Array(o.n * d); o[k].set(a[k]); o[k].set(b[k], a.n * d); } return o; };
export async function bezOkien(id, wzor) {
  const { wczytajCzesc } = await import('./tor21-podglad.mjs'), S = await wczytajCzesc(ZESTAW, BEZ_OKIEN[id]), siatki = {}, plik = `${id}.glb`, wpis = JSON.parse(JSON.stringify(wzor)), nowy = new Map(), taras = czytajSurowe(TARAS[id], SUROWE_LEWEJ).warstwy;
  for (const [nazwa, g] of Object.entries(S)) {
    if (!nazwa.startsWith('poziom')) { siatki[nazwa] = uporzadkuj({ ...g, idx: g.idx.slice() }); continue; }
    let w = rozpisz(g); for (let t = 0; t < w.n / 3; t++) if (Math.abs(w.kol[t * 12 + 3] - .35) < .02 && Math.abs(w.nor[t * 9 + 2]) < .6) for (let v = 0; v < 3; v++) w.kol.set(ZALUZJA, t * 12 + v * 4);
    if (nazwa === 'poziom0') w = bezDrobnych(w, 6, id === 'tunel-tn-boczne' ? 5 : 0);
    if (nazwa !== 'poziom2') w = polacz(w, nazwa === 'poziom0' ? taras.bryla : taras.poziom1);
    siatki[nazwa] = uporzadkuj(spawaj(w)); nowy.set(nazwa, siatki[nazwa]);
  }
  for (const l of [wpis.poziomy, wpis.szklo, wpis.ekrany, [wpis.fala, wpis.para]]) for (const p of l ?? []) if (p) { p.plik = plik; const g = nowy.get(p.siatka); if (g) { p.trojkaty = g.idx.length / 3; p.prostokat = pudlo(g).map((v) => Math.round(v * 100) / 100); } }
  return { wpis: { ...wpis, zamiast: BEZ_OKIEN[id] }, siatki, opisy: [] };
}

function zrob({ id, wzor }, q) {
  fs.writeFileSync(path.join(ZESTAW, `${id}.glb`), zapiszGlb(q.siatki, q.wpis.czolo ? 21 : 18)); const w = q.wpis;
  return { id, wpis: w, log: `${id.padEnd(28)} ${w.poziomy.map((p) => p.trojkaty).join(' / ')}${w.szklo ? ` + szkło ${w.szklo.map((p) => p.trojkaty).join(' / ')}` : ''}, ${(fs.statSync(path.join(ZESTAW, `${id}.glb`)).size / 1024).toFixed(0)} kB${q.opisy.map((s) => `\n      ${s}`).join('')}` };
}

async function main() {
  const par = process.argv.slice(2), chce = par.filter((a) => !a.startsWith('--')).flatMap((a) => (DODATEK(a) ? Object.keys(TARAS).filter((id) => TARAS[id].startsWith(a)) : [a])), sam = par.includes('--opis'), cel = path.join(ZESTAW, 'tor21.json'), surowe = JSON.parse(fs.readFileSync(path.join(SUROWE_LEWEJ, 'opis.json'), 'utf8')), T = JSON.parse(fs.readFileSync(cel, 'utf8')), stare = T.lewa?.czesci ?? {};
  const ids = [...fs.readdirSync(SUROWE_LEWEJ).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).filter((id) => !DODATEK(id)), ...(fs.existsSync(path.join(SUROWE_LEWEJ, 'brama/brama-srodek.bin')) ? ['brama-srodek-otwarta'] : []), ...Object.keys(BEZ_OKIEN)].sort(), kolejka = [], gotowe_ = {};
  for (const id of ids) if (!sam && (!chce.length || chce.some((q) => id.startsWith(q)))) kolejka.push({ id, wzor: T.czesci[BEZ_OKIEN[id]] }); else if (stare[id]) gotowe_[id] = stare[id];
  let bledy = 0; await Promise.all(Array.from({ length: Math.min(6, kolejka.length) }, () => new Promise((ok) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { tor21lewa: true } }), dalej = () => (kolejka.length ? w.postMessage(kolejka.shift()) : w.terminate().then(ok));
    w.on('error', (e) => { bledy++; console.error(e); ok(); }); w.on('message', (q) => { if (q?.blad) { bledy++; console.error(q.id, q.blad); } else if (q) { gotowe_[q.id] = q.wpis; console.log(q.log); } dalej(); });
  })));
  const czesci = Object.fromEntries(Object.keys(gotowe_).sort().map((id) => [id, gotowe_[id]])), drzewa = [];
  // drzewa otwartej Bramy: osobny plik, bo `drzewa.bin` należy do dzisiejszego zestawu i jego kolejność jest w opisie
  const plikD = path.join(SUROWE_LEWEJ, 'brama/brama-srodek.json'), B = czesci['brama-srodek-otwarta']; if (B && fs.existsSync(plikD)) { const q = blokiDrzew(JSON.parse(fs.readFileSync(plikD, 'utf8')).drzewa), b = spakujDrzewa(q.lista); B.bloki = q.bloki; B.drzewa = [0, b.length / 16]; drzewa.push(b); fs.writeFileSync(path.join(ZESTAW, 'lewa-drzewa.bin'), Buffer.concat(drzewa)); }
  for (const id of Object.keys(stare)) if (!czesci[id] && !T.czesci[id]) fs.rmSync(path.join(ZESTAW, `${id}.glb`), { force: true });
  const swieze = JSON.parse(fs.readFileSync(cel, 'utf8')), tmp = `${cel}.${process.pid}`; fs.writeFileSync(tmp, JSON.stringify({ ...swieze, lewa: { czesci, ...surowe, drzewa: 'lewa-drzewa.bin' } }) + '\n'); fs.renameSync(tmp, cel);
  const MB = Object.keys(czesci).reduce((s, id) => s + fs.statSync(path.join(ZESTAW, `${id}.glb`)).size, 0) / 1048576; console.log(`lewa strona: ${Object.keys(czesci).length} części, ${MB.toFixed(2)} MB`); if (bledy) process.exitCode = 1;
}

if (!isMainThread && workerData?.tor21lewa) {
  await gotowe(); parentPort.on('message', async (z) => { try { parentPort.postMessage(zrob(z, z.wzor ? await bezOkien(z.id, z.wzor) : budujLewa(z.id))); } catch (e) { parentPort.postMessage({ id: z.id, blad: e.stack }); } }); parentPort.postMessage(null);
} else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
