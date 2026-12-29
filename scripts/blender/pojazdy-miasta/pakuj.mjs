// POJAZDY MIASTA — pakowanie: surowe trójkąty z Blendera (`buduj.py`) → dema/pojazdy-miasta/modele/pojazdy.{bin,json}.
// Zlepia rogi o tych samych danych, na poziomie 0 zdejmuje zbędne podziały gładkich powierzchni (błąd do 0,6 mm), liczy
// światło otoczenia, ustawia wirniki i szyby na końcu kolejności (jeden rysunek: najpierw wnętrze, potem szkło) i zapisuje bajty
// gotowe dla karty: pozycja 3 × float32, normalna i światło otoczenia 4 × int8, dane 4 × uint8 (materiał, światło, część,
// ton), indeksy. Modele liczą się równolegle; niezmienione bierze z pamięci w .tmp.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Drzewo, okluzja } from './okluzja.mjs';

const TEN = fileURLToPath(import.meta.url), REPO = resolve(dirname(TEN), '../../..');
// inny zestaw tą samą drogą: node pakuj.mjs --robocze .tmp/<katalog> --cel <katalog>/<nazwa>
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return isMainThread ? (i > 0 ? process.argv[i + 1] : d) : workerData[n]; };
const ROB = arg('robocze', '.tmp/pojazdy-miasta'), CEL = arg('cel', 'dema/pojazdy-miasta/modele/pojazdy'), SUR = join(REPO, ROB, 'surowe'), PAM = join(REPO, ROB, 'spakowane');
const BLAD = [0.0006, 0.0015, 0];   // dopuszczalny błąd kształtu na poziom [m]; 0 — bez odchudzania
const KOLEJNOSC = ['miejski', 'rodzinny', 'sportowy', 'limuzyna', 'dostawczy', 'autobus', 'ciezarowka', 'policja', 'karetka', 'straz', 'lotny', 'aerotaxi', 'kurier', 'patrol'];

function spakuj(nazwa) {
  const t0 = Date.now(), J = JSON.parse(readFileSync(join(SUR, nazwa + '.json'), 'utf8')), buf = readFileSync(join(SUR, nazwa + '.bin'));
  const dane = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), SZYBA = J.materialy.indexOf('szyba'); let o = 0, bajty = 0; const poziomy = [], kaw = [];
  const dopisz = (t) => { const p = bajty, b = Buffer.from(t.buffer, t.byteOffset, t.byteLength); kaw.push(b); bajty += b.length; const r = (4 - (bajty % 4)) % 4; if (r) { kaw.push(Buffer.alloc(r)); bajty += r; } return p; };
  J.rogi.forEach((k, lod) => {
    const P = new Float32Array(dane, o, k * 3); o += k * 12; const N = new Float32Array(dane, o, k * 3); o += k * 12; const D = new Uint8Array(dane, o, k * 4); o += k * 4;
    // zlepianie: pozycja co 0,05 mm, normalna w bajtach, dane bez zmian
    const mapa = new Map(), idx = new Uint32Array(k), pz = [], nz = [], dz = [];
    for (let i = 0; i < k; i++) {
      const n8 = [0, 1, 2].map((q) => Math.max(-127, Math.min(127, Math.round(N[i * 3 + q] * 127))));
      const kl = `${Math.round(P[i * 3] * 20000)},${Math.round(P[i * 3 + 1] * 20000)},${Math.round(P[i * 3 + 2] * 20000)},${n8},${D[i * 4]},${D[i * 4 + 1]},${D[i * 4 + 2]},${D[i * 4 + 3]}`;
      let v = mapa.get(kl);
      if (v === undefined) { v = pz.length / 3; mapa.set(kl, v); pz.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nz.push(...n8, 127); dz.push(D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3]); }
      idx[i] = v;
    }
    let I = idx; const pos = Float32Array.from(pz);
    if (BLAD[lod]) {
      // cechy pilnowane obok kształtu: normalna i ton (przejścia jasności świateł leżą na płaskich krążkach)
      const ile = pos.length / 3, at = new Float32Array(ile * 4); for (let i = 0; i < ile; i++) { for (let q = 0; q < 3; q++) at[i * 4 + q] = nz[i * 4 + q] / 127; at[i * 4 + 3] = dz[i * 4 + 3] / 255; }
      [I] = MeshoptSimplifier.simplifyWithAttributes(I, pos, 3, at, 4, [.012, .012, .012, .03], null, 0, BLAD[lod], ['ErrorAbsolute']);
    }
    // kolejność w jednym rysunku: nieprzezroczyste, wirnik (łopaty i smuga), szyby
    const gr = [[], [], []], WIR = [J.materialy.indexOf('lopata'), J.materialy.indexOf('smuga')]; for (let i = 0; i < I.length; i += 3) { const m = dz[I[i] * 4]; gr[m === SZYBA ? 2 : WIR.includes(m) ? 1 : 0].push(I[i], I[i + 1], I[i + 2]); }
    const kolej = Uint32Array.from([...gr[0], ...gr[1], ...gr[2]]), nowe = new Int32Array(pos.length / 3).fill(-1); let ile = 0;
    let W = new Uint32Array(kolej.length); for (let i = 0; i < kolej.length; i++) { if (nowe[kolej[i]] < 0) nowe[kolej[i]] = ile++; W[i] = nowe[kolej[i]]; }
    let p2 = new Float32Array(ile * 3), n2 = new Int8Array(ile * 4), d2 = new Uint8Array(ile * 4);
    nowe.forEach((v, s) => { if (v < 0) return; for (let q = 0; q < 3; q++) p2[v * 3 + q] = pos[s * 3 + q]; for (let q = 0; q < 4; q++) { n2[v * 4 + q] = nz[s * 4 + q]; d2[v * 4 + q] = dz[s * 4 + q]; } });
    const wynik = swiatloOtoczenia({ p: p2, n: n2, d: d2, W, SZYBA, SMUGA: J.materialy.indexOf('smuga'), CIEMNE: ['czern', 'guma', 'tapicerka'].map((n) => J.materialy.indexOf(n)), grunt: J.rodzaj !== 'latajacy', promieni: [40, 64, 96][lod], zasieg: [1.1, 1.3, 1.6][lod], rundy: [3, 1, 0][lod], prog: [0.09, 0.16, 1][lod] });
    p2 = wynik.p; n2 = wynik.n; d2 = wynik.d; W = wynik.W; ile = p2.length / 3;
    poziomy.push({ wierzcholki: ile, trojkaty: W.length / 3, zBlendera: k / 3, szyby: gr[2].length / 3, indeksy: W.length, poz: dopisz(p2), norm: dopisz(n2), dane: dopisz(d2), idx: dopisz(ile < 65536 ? Uint16Array.from(W) : W), idx32: ile >= 65536 });
  });
  const { rogi, ...reszta } = J;
  return { opis: { ...reszta, poziomy }, bajty: Buffer.concat(kaw), ms: Date.now() - t0 };
}

/**
 * Światło otoczenia wierzchołków: szyby i naklejki (bit 128 numeru części) nie zasłaniają, pod jeżdżącymi leży jezdnia, punkt próbki cofnięty w głąb
 * trójkątów. Na dużych ścianach liczba z rogów kłamie dla środka, więc krawędź, na której środek różni się od średniej
 * końców o więcej niż `prog` (na długich krawędziach próg niższy), dzieli się w połowie (tak samo po obu stronach, bez szczelin).
 */
function swiatloOtoczenia({ p, n, d, W, SZYBA, SMUGA, CIEMNE, grunt, promieni, zasieg, rundy, prog }) {
  let ile = p.length / 3; const tr = [];
  for (let i = 0; i < W.length; i += 3) if (d[W[i] * 4] !== SZYBA && d[W[i] * 4] !== SMUGA && d[W[i] * 4 + 2] < 128) for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) tr.push(p[W[i + r] * 3 + q]);
  if (grunt) tr.push(-60, -60, 0, 60, -60, 0, 60, 60, 0, -60, -60, 0, 60, 60, 0, -60, 60, 0);
  const drz = new Drzewo(Float64Array.from(tr)), P = Array.from(p), N = Array.from(n), D = Array.from(d); let I = Array.from(W); const ao = [];
  const licz = (od) => {
    const m = P.length / 3, c = new Float64Array(m * 3), w = new Float64Array(m);
    for (let i = 0; i < I.length; i += 3) for (let q = 0; q < 3; q++) { const s = (P[I[i] * 3 + q] + P[I[i + 1] * 3 + q] + P[I[i + 2] * 3 + q]) / 3; for (let r = 0; r < 3; r++) c[I[i + r] * 3 + q] += s; }
    for (const v of I) w[v]++;
    const pk = new Float64Array((m - od) * 3), nk = new Float64Array((m - od) * 3);
    for (let i = od; i < m; i++) { let l = 0; const e = [0, 1, 2].map((q) => { const v = c[i * 3 + q] / (w[i] || 1) - P[i * 3 + q]; l += v * v; return v; }); l = Math.sqrt(l) || 1; const k = Math.min(0.06, 0.015 / l); for (let q = 0; q < 3; q++) { pk[(i - od) * 3 + q] = P[i * 3 + q] + e[q] * k; nk[(i - od) * 3 + q] = N[i * 4 + q] / 127; } }
    const a = okluzja(drz, pk, nk, promieni, zasieg);
    // róg schowany w sąsiedniej bryle (narożnik kontenera pod zaczepem) bierze światło z najbliższego odsłoniętego miejsca ściany
    let zle = []; for (let i = 0; i < a.length; i++) if (a[i] < 0.07 && !CIEMNE.includes(D[(od + i) * 4])) zle.push(i);
    for (const r of [0.05, 0.11, 0.20, 0.32, 0.50]) {
      if (!zle.length) break; const pp = new Float64Array(zle.length * 3), nn = new Float64Array(zle.length * 3);
      zle.forEach((i, k) => { const v = od + i, e = [0, 1, 2].map((q) => c[v * 3 + q] / (w[v] || 1) - P[v * 3 + q]), l = Math.sqrt(e[0] ** 2 + e[1] ** 2 + e[2] ** 2) || 1, f = Math.min(r, 0.7 * l) / l; for (let q = 0; q < 3; q++) { pp[k * 3 + q] = P[v * 3 + q] + e[q] * f; nn[k * 3 + q] = N[v * 4 + q] / 127; } });
      const b = okluzja(drz, pp, nn, promieni, zasieg); zle = zle.filter((i, k) => { if (b[k] < 0.07) return true; a[i] = b[k]; return false; });
    }
    for (let i = 0; i < a.length; i++) ao[od + i] = a[i];
  };
  licz(0);
  const klP = (v) => `${Math.round(P[v * 3] * 5000)},${Math.round(P[v * 3 + 1] * 5000)},${Math.round(P[v * 3 + 2] * 5000)}`;
  for (let r = 0; r < rundy; r++) {
    // kandydaci: długie krawędzie, środek liczony raz na parę wierzchołków
    const kr = new Map(), pp = [], nn = [], pary = [];
    for (let i = 0; i < I.length; i += 3) if (D[I[i] * 4] !== SZYBA) for (let q = 0; q < 3; q++) { const a = Math.min(I[i + q], I[i + (q + 1) % 3]), b = Math.max(I[i + q], I[i + (q + 1) % 3]), k = a * 1048576 + b; if (kr.has(k)) continue; kr.set(k, 1); const l = (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2; if (l < 0.10) continue; const c = I[i + (q + 2) % 3]; for (let w = 0; w < 3; w++) { const m = (P[a * 3 + w] + P[b * 3 + w]) / 2; pp.push(m + (P[c * 3 + w] - m) * 0.02); nn.push((N[a * 4 + w] + N[b * 4 + w]) / 254); } pary.push(a, b); }
    if (!pary.length) break; const sr = okluzja(drz, Float64Array.from(pp), Float64Array.from(nn), promieni, zasieg), dziel = new Set();
    for (let i = 0; i < sr.length; i++) { const a = pary[i * 2], b = pary[i * 2 + 1]; const dlu = Math.sqrt((P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2); if (Math.abs(sr[i] - (ao[a] + ao[b]) / 2) > prog * Math.min(1, Math.max(0.35, 0.7 / dlu))) { const x = klP(a), y = klP(b); dziel.add(x < y ? x + '|' + y : y + '|' + x); } }
    if (!dziel.size) break; const od = P.length / 3, pol = new Map(), nowe = [];
    const czy = (a, b) => { const x = klP(a), y = klP(b); return dziel.has(x < y ? x + '|' + y : y + '|' + x); };
    const srodek = (a, b) => { const k = Math.min(a, b) * 1048576 + Math.max(a, b); let v = pol.get(k); if (v === undefined) { v = P.length / 3; for (let q = 0; q < 3; q++) P.push((P[a * 3 + q] + P[b * 3 + q]) / 2); { const m = [0, 1, 2].map((q) => N[a * 4 + q] + N[b * 4 + q]), l = 127 / (Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2) || 1); N.push(...m.map((c) => Math.round(c * l)), 127); } for (let q = 0; q < 4; q++) D.push(q < 3 ? D[a * 4 + q] : Math.round((D[a * 4 + q] + D[b * 4 + q]) / 2)); pol.set(k, v); } return v; };
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2], x = czy(a, b), y = czy(b, c), z = czy(c, a); if (!x && !y && !z) { nowe.push(a, b, c); continue; }
      const ab = x ? srodek(a, b) : -1, bc = y ? srodek(b, c) : -1, ca = z ? srodek(c, a) : -1;
      if (x && y && z) nowe.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); else if (x && y) nowe.push(ab, b, bc, a, ab, bc, a, bc, c); else if (y && z) nowe.push(bc, c, ca, b, bc, ca, b, ca, a); else if (z && x) nowe.push(ca, a, ab, c, ca, ab, c, ab, b); else if (x) nowe.push(a, ab, c, ab, b, c); else if (y) nowe.push(b, bc, a, bc, c, a); else nowe.push(c, ca, b, ca, a, b);
    }
    I = nowe; licz(od);
  }
  ile = P.length / 3; for (let i = 0; i < ile; i++) { N[i * 4 + 3] = Math.round(ao[i] * 127); D[i * 4 + 2] &= 127; }   // bit naklejki służył tylko tutaj
  return { p: Float32Array.from(P), n: Int8Array.from(N), d: Uint8Array.from(D), W: Uint32Array.from(I) };
}

if (!isMainThread) {
  await MeshoptSimplifier.ready;
  parentPort.on('message', (n) => { const w = spakuj(n); writeFileSync(join(PAM, n + '.bin'), w.bajty); writeFileSync(join(PAM, n + '.json'), JSON.stringify({ klucz: workerData.klucze[n], ...w.opis })); parentPort.postMessage({ n, ms: w.ms, p: w.opis.poziomy.map((q) => q.trojkaty), z: w.opis.poziomy[0].zBlendera }); });
} else {
  mkdirSync(dirname(join(REPO, CEL)), { recursive: true }); mkdirSync(PAM, { recursive: true });
  const kod = readFileSync(TEN) + readFileSync(join(dirname(TEN), 'okluzja.mjs')), miejsce = (n) => { const i = KOLEJNOSC.indexOf(n); return i < 0 ? 99 + (JSON.parse(readFileSync(join(SUR, n + '.json'), 'utf8')).kolej ?? 0) : i; };
  const nazwy = readdirSync(SUR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort((a, b) => miejsce(a) - miejsce(b));
  const klucze = Object.fromEntries(nazwy.map((n) => [n, createHash('sha1').update(kod).update(readFileSync(join(SUR, n + '.json'))).update(readFileSync(join(SUR, n + '.bin'))).digest('hex')]));
  const praca = nazwy.filter((n) => { try { return JSON.parse(readFileSync(join(PAM, n + '.json'), 'utf8')).klucz !== klucze[n] || !existsSync(join(PAM, n + '.bin')); } catch { return true; } });
  await Promise.all(Array.from({ length: Math.min(6, praca.length) }, () => new Promise((ok, zle) => {
    const w = new Worker(TEN, { workerData: { klucze, robocze: ROB, cel: CEL } }), dalej = () => { const n = praca.shift(); if (n) w.postMessage(n); else w.terminate().then(ok); };
    w.on('error', zle); w.on('message', (m) => { console.log(m.n.padEnd(12), 'trójkąty', m.z, '→', m.p.join(' / '), ' ', m.ms, 'ms'); dalej(); }); dalej();
  })));
  let bajty = 0; const modele = [], bufory = []; let materialy, swiatla;
  for (const n of nazwy) {
    const { klucz, materialy: a, swiatla: b, ...J } = JSON.parse(readFileSync(join(PAM, n + '.json'), 'utf8')), d = readFileSync(join(PAM, n + '.bin')); materialy = a; swiatla = b;
    for (const p of J.poziomy) for (const q of ['poz', 'norm', 'dane', 'idx']) p[q] += bajty; bajty += d.length; bufory.push(d); modele.push(J);
  }
  writeFileSync(join(REPO, CEL + '.bin'), Buffer.concat(bufory)); writeFileSync(join(REPO, CEL + '.json'), JSON.stringify({ umowa: 'pojazdy-1', materialy, swiatla, bajty, modele }));
  console.log('razem', modele.length, 'modeli,', (bajty / 1e6).toFixed(2), 'MB');
}
