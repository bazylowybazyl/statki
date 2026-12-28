// WYPIEK ŚWIATŁA KONSTRUKCJI RINGU: dla każdego wierzchołka trzy bajty — ciepłe lampy, ile widać Ziemi, ile widać nieba. Jedno odbicie światła lamp.
//   node scripts/ring-konstrukcja/wypiek.mjs [promieni=96] [watki=3]        → assets/terra-nova/konstrukcja/swiatlo.bin (kilka minut, bez karty)
//   … tylko=generator   liczy same moduły, których nazwa pasuje, resztę bierze z pliku (gdy zmieniło się światło, a nie kształt)
// Puszczać po każdej zmianie kształtu w `src/game/ringSzeroki/konstrukcja*.js`: plik niesie odcisk siatek i gra odrzuca niepasujący.
// Lampy świecą naprawdę: lampy pod osłonami na wargach arkad i pierścień doku, linie na krawędziach, rzędy drobnych świateł na pomostach i okna sterowni.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rytmKonstrukcji } from '../../src/game/ringSzeroki/konstrukcja.js';
import { odciskModulow, zbudujModuly } from '../../src/game/ringSzeroki/konstrukcjaModuly.js';
import { T, TWORZYWA } from '../../src/game/ringSzeroki/konstrukcjaTworzywa.js';
import { Promienie } from './promienie.mjs';
import { przeksztalcenie, sasiedztwo } from './kontekst.mjs';

const krok = rytmKonstrukcji(6721000).krok / 1000, moduly = zbudujModuly(krok), M = new Map(moduly.map((m) => [m.id, m]));
/** Radiancja źródeł (jasność w obrazie przy ekspozycji 1), najmniejszy liczony udział lampy i kąt widzenia Ziemi z ringu. */
const L = { [T.LAMPA]: 11, [T.CIEPLA]: 1.6, [T.CICHA]: .7, [T.GALERIA]: .30, [T.POKLAD]: .05, [T.DROBNA]: 14, [T.ROBOCZA]: 7, [T.STRUMIEN]: .1, [T.IMPULS]: .25, [T.ISKRA]: .3 }, PROG = 3e-4, KAT_ZIEMI = Math.cos(71.6 * Math.PI / 180);
/** Duże poszycie ma wierzchołek co kilometr i więcej: lampa tuż obok jednego z nich robiłaby plamę na cały trójkąt, więc z bliska świeci tam łagodniej [km²]. */
const POSZYCIE = /^(sciana|brama|klamra|koniec|grodz|gzyms|zebro|koryto|sklepienie|wrota)/;
/** W jakim otoczeniu liczyć moduł. */
const OTOCZENIA = [['klamra', (id) => /^(klamra|generator|glowica|sciana-generator|maszyny-K)|pole.[LP]/.test(id)], ['wrota', (id) => id === 'wrota' || id === 'rogi'], ['brama', (id) => /^(brama|prety|podpora)$/.test(id)], ['otwarte', (id) => id === 'gzyms' || id === 'zebro0-krotkie'], ['zwykle', () => true]];
/** Dla każdego wierzchołka środek największego trójkąta, do którego należy [m]. */
const _srodki = new Map(), srodki = (g) => { let s = _srodki.get(g); if (s) return s; _srodki.set(g, s = new Float32Array(3 * g.n)); const pole = new Float32Array(g.n); for (let t = 0; t < g.idx.length; t += 3) { const v = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], p = v.map((i) => [g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]]), u = p[1].map((x, k) => x - p[0][k]), w = p[2].map((x, k) => x - p[0][k]), D = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); for (const i of v) if (D > pole[i]) { pole[i] = D; for (let k = 0; k < 3; k++) s[3 * i + k] = (p[0][k] + p[1][k] + p[2][k]) / 3; } } return s; };
/** Początki modułów i poziomów w wyniku (po 3 liczby na wierzchołek). */
const poczatki = new Map(); let wierzcholkow = 0; for (const m of moduly) for (let d = 0; d < m.poziomy.length; d++) { poczatki.set(m.id + d, wierzcholkow); wierzcholkow += m.poziomy[d]?.n ?? 0; }

if (!isMainThread) {
  const { ile: ILE, k: WATEK, watki: N, wynik, oddaje, bariera, tylko } = workerData, TYLKO = tylko && new RegExp(tylko), W3 = new Float32Array(wynik), stan = new Int32Array(bariera), KIER = []; for (let i = 0; i < ILE; i++) { const u = (i + .5) / ILE, z = Math.sqrt(1 - u), r = Math.sqrt(u), a = i * 2.399963; KIER.push([r * Math.cos(a), r * Math.sin(a), z]); }      // rozkład cosinusowy
  const czekajNaWszystkich = (nr) => { if (Atomics.add(stan, nr, 1) + 1 === N) Atomics.notify(stan, nr); else for (let v = Atomics.load(stan, nr); v < N; v = Atomics.load(stan, nr)) Atomics.wait(stan, nr, v); }, gotowe = new Set();
  OTOCZENIA.forEach(([rodzaj, czyj], nrO) => {
    if (TYLKO && !sasiedztwo(krok, rodzaj, 2).some((e) => TYLKO.test(e.id) && czyj(e.id))) return; const ile = 2, LS = sasiedztwo(krok, rodzaj, ile), Tr = [], mat = [], linie = [], wglab = [];      // `wglab`: lampa pod osłoną świeci tylko w stronę komory
    for (const e of LS) {
      const g = M.get(e.id).poziomy[0], q = przeksztalcenie(e); if (!g || e.id === 'drobnica') continue; for (let i = 0; i < g.idx.length; i += 3) { for (let k = 0; k < 3; k++) { const o = 3 * g.idx[i + (q.odwrocone ? 2 - k : k)]; Tr.push(...q.p(g.pos[o] / 1000, g.pos[o + 1] / 1000, g.pos[o + 2] / 1000)); } mat.push(g.mat[g.idx[i]]); }
      const l = g.linie; if (l) for (let i = 0; i < l.n; i += 4) { const p = (k) => q.p(l.pos[3 * (i + k)] / 1000, l.pos[3 * (i + k) + 1] / 1000, l.pos[3 * (i + k) + 2] / 1000), a = p(0), b = p(2), dl = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(dl / 1.2)); if (l.mat[i] === T.LAMPA) continue; for (let k = 0; k < n; k++) { const f = (k + .5) / n; linie.push(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, dl / n * 2 * l.pol[i] / 1000 * L[l.mat[i]] * (e.id === 'generator' && l.mat[i] === T.ROBOCZA ? 5 : 1) * .7 / Math.PI); wglab.push(l.mat[i] === T.ROBOCZA); } }
    }
    // ląd od strony Ziemi i kadłub portu zasłaniają jak ściany
    const S = 40 + ile * krok, sciana = (a, b, c, d) => { Tr.push(...a, ...b, ...c, ...a, ...c, ...d); mat.push(-1, -1); }; sciana([-S, -6, -144.6], [S, -6, -144.6], [S, -6, -4.4], [-S, -6, -4.4]); for (const [b0, z0, b1, z1] of [[-6.4, -4.35, 7.02, -4.35], [7.02, -4.35, 10.4, -3.9], [10.4, -3.9, 11.8, -2.54], [11.8, -2.54, 11.8, -1.1], [11.8, -1.1, 10.6, -.84], [10.6, -.84, -6.4, -.84], [-6.4, -.84, -6.4, -4.35]]) sciana([-S, b0, z0], [S, b0, z0], [S, b1, z1], [-S, b1, z1]);
    const P = new Promienie(Float64Array.from(Tr)), nT = mat.length, od = new Float32Array(oddaje[nrO]), KUB = 4, siatka = new Map(), zasieg = new Float64Array(linie.length / 4); // lampy w kubikach, każda sięga tyle, ile jej udział jest widoczny
    for (let i = 0; i < linie.length; i += 4) { const r = Math.min(12, Math.sqrt(linie[i + 3] / PROG)); zasieg[i / 4] = r * r; const a = [0, 1, 2].map((k) => Math.floor((linie[i + k] - r) / KUB)), b = [0, 1, 2].map((k) => Math.floor((linie[i + k] + r) / KUB)); for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = x + ',' + y + ',' + z; let l = siatka.get(k); if (!l) siatka.set(k, l = []); l.push(i); } }
    const wprost = (x, y, z, n, mk) => { let e = 0; for (const o of siatka.get(`${Math.floor(x / KUB)},${Math.floor(y / KUB)},${Math.floor(z / KUB)}`) ?? []) { const dx = linie[o] - x, dy = linie[o + 1] - y, dz = linie[o + 2] - z, d2 = dx * dx + dy * dy + dz * dz + mk; if (d2 > zasieg[o / 4] || (wglab[o / 4] && dz > .04)) continue; const d = Math.sqrt(d2), cs = (dx * n[0] + dy * n[1] + dz * n[2]) / d, w = cs * linie[o + 3] / d2; if (w < PROG * .3) continue; if (P.traf(x, y, z, dx / d, dy / d, dz / d, d - Math.min(.12, d * .3), true) < 0) e += w; } return e; };
    /** → [lampy, Ziemia, niebo]; `odbicia` — z drugim przebiegiem. */
    const probka = (x, y, z, n, odbicia, wy, mk = .02) => {
      const s = n[2] < 0 ? -1 : 1, a = -1 / (s + n[2]), b = n[0] * n[1] * a, X = [1 + s * n[0] * n[0] * a, s * b, -s * n[0]], Y = [b, s + n[1] * n[1] * a, -n[1]]; let l = 0, zie = 0, zieM = 0, niebo = 0, wBryle = 0; x += n[0] * .02; y += n[1] * .02; z += n[2] * .02;
      for (const [u, v, w] of KIER) { const d0 = X[0] * u + Y[0] * v + n[0] * w, d1 = X[1] * u + Y[1] * v + n[1] * w, d2 = X[2] * u + Y[2] * v + n[2] * w, t = P.traf(x, y, z, d0, d1, d2, 400), ku = -d1 > KAT_ZIEMI; if (ku) zieM++; if (t >= 0 && (!(P.lico > 0) || P.d < .06)) wBryle++; if (t < 0) { niebo++; if (ku) zie++; } else if (P.lico > 0 && mat[t] >= 0) l += (L[mat[t]] ?? 0) + (odbicia ? od[t] : 0); else if (P.d > 30) niebo += .5; }
      wy[0] = l / ILE + wprost(x, y, z, n, mk); wy[1] = zieM ? zie / zieM : 0; wy[2] = niebo / ILE; return wBryle > .72 * ILE;
    };
    // pierwszy przebieg na środkach trójkątów: ile światła lamp oddaje każdy z nich
    const W = [0, 0, 0], ALB = TWORZYWA.map(([b, k]) => (k >= 10 && k !== 13 ? 0 : .2126 * b[0] + .7152 * b[1] + .0722 * b[2])); for (let t = WATEK; t < nT; t += N) { if (mat[t] < 0 || ALB[mat[t]] < .02) continue; const o = 9 * t, c = [0, 1, 2].map((k) => (Tr[o + k] + Tr[o + 3 + k] + Tr[o + 6 + k]) / 3); if (Math.abs(c[0]) > krok * 1.6) continue; const u = [3, 4, 5].map((k) => Tr[o + k] - Tr[o + k - 3]), v = [6, 7, 8].map((k) => Tr[o + k] - Tr[o + k - 6]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], d = Math.hypot(...n) || 1; probka(...c, n.map((q) => q / d), false, W); od[t] = W[0] * ALB[mat[t]]; }
    czekajNaWszystkich(nrO); let ilem = 0;
    const liczPunkt = (g, i, f, s, q, id) => { const p = [0, 1, 2].map((k) => (g.pos[3 * i + k] + (f ? f * (s[3 * i + k] - g.pos[3 * i + k]) : 0)) / 1000); return probka(...q.p(...p), q.n(g.nor[3 * i], g.nor[3 * i + 1], g.nor[3 * i + 2]), true, W, POSZYCIE.test(id) ? .6 : id === 'generator' || id === 'generator-wirnik' ? .8 : .02); };
    for (const id of new Set(LS.map((e) => e.id))) {
      if (gotowe.has(id) || !czyj(id) || (TYLKO && !TYLKO.test(id))) continue; gotowe.add(id); ilem++; const e = LS.filter((q) => q.id === id).sort((a, b) => Math.abs(a.x + krok * .5) - Math.abs(b.x + krok * .5) || b.lustro - a.lustro)[0], katy = e.kreci ? [0, 1.7, 3.3, 5] : [0];      // część, która się kręci, dostaje średnią z czterech położeń
      M.get(id).poziomy.forEach((g, det) => { if (!g) return; const cel = 3 * poczatki.get(id + det), pam = new Map(); for (let i = 0; i < g.n; i++) {
        const kl = [g.pos[3 * i] / 5, g.pos[3 * i + 1] / 5, g.pos[3 * i + 2] / 5, g.nor[3 * i] * 6, g.nor[3 * i + 1] * 6, g.nor[3 * i + 2] * 6].map(Math.round), h = Math.abs(kl[0] * 73856093 ^ kl[1] * 19349663 ^ kl[2] * 83492791 ^ kl[3] * 31 ^ kl[4] * 37 ^ kl[5] * 41) % N; if (h !== WATEK) continue; const k = kl.join(); let o = pam.get(k);
        if (!o) { o = [0, 0, 0]; o.wBryle = false; for (const kat of katy) { o.wBryle = liczPunkt(g, i, 0, null, przeksztalcenie(e, kat), id) || o.wBryle; for (let j = 0; j < 3; j++) o[j] += W[j] / katy.length; } pam.set(k, o); }
        // Róg tkwi w innej bryle, a ściana wychodzi na wierzch: światło bierze się z miejsca bliżej jej środka, inaczej cała ściana byłaby czarna.
        if (o.wBryle) { const s = srodki(g); for (const f of [.3, .6, .9]) { let zle = false; o = [0, 0, 0]; for (const kat of katy) { zle = liczPunkt(g, i, f, s, przeksztalcenie(e, kat), id) || zle; for (let j = 0; j < 3; j++) o[j] += W[j] / katy.length; } if (!zle) break; } }
        W3.set(o, cel + 3 * i); } });
    }
    if (!WATEK) parentPort.postMessage(`${rodzaj}: ${nT} trójkątów, ${linie.length / 4} odcinków lamp, ${ilem} modułów`);
  });
  parentPort.postMessage({ gotowe: [...gotowe] });
} else {
  const zapisz = (b) => { writeFileSync('assets/terra-nova/konstrukcja/swiatlo.bin.nowy', b); renameSync('assets/terra-nova/konstrukcja/swiatlo.bin.nowy', 'assets/terra-nova/konstrukcja/swiatlo.bin'); };
  const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))), N = +(arg.watki ?? 3), t0 = performance.now(), wynik = new SharedArrayBuffer(12 * wierzcholkow), bariera = new SharedArrayBuffer(4 * OTOCZENIA.length);
  const trojkatow = OTOCZENIA.map(([r]) => sasiedztwo(krok, r, 2).reduce((s, e) => s + (e.id === 'drobnica' ? 0 : M.get(e.id).poziomy[0]?.trojkaty ?? 0), 0) + 16), oddaje = trojkatow.map((n) => new SharedArrayBuffer(4 * n)); let gotowe = [];
  await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok, zle) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { tylko: arg.tylko, ile: +(arg.promieni ?? 96), k, watki: N, wynik, oddaje, bariera } }); w.on('message', (m) => { if (typeof m === 'string') console.log(m, ((performance.now() - t0) / 1000).toFixed(0) + ' s'); else gotowe = m.gotowe; }); w.on('error', zle); w.on('exit', ok); })));
  if (arg.tylko) {
    const stary = readFileSync('assets/terra-nova/konstrukcja/swiatlo.bin'), D = new DataView(stary.buffer, stary.byteOffset); if (D.getUint32(0, true) !== odciskModulow(moduly) || D.getUint32(4, true) !== wierzcholkow) throw new Error('Kształt się zmienił: puść cały wypiek');
    const nowe = new Float32Array(wynik); for (const m of moduly) if (gotowe.includes(m.id)) m.poziomy.forEach((g, d) => { if (g) for (let i = 0; i < g.n; i++) { const o = 3 * (poczatki.get(m.id + d) + i); stary[8 + o] = Math.round(Math.sqrt(Math.min(1, nowe[o] / 2)) * 255); stary[9 + o] = Math.round(nowe[o + 1] * 255); stary[10 + o] = Math.round(nowe[o + 2] * 255); } });
    zapisz(stary); console.log('podmienione:', gotowe.join(' '), 'najjaśniej', ((performance.now() - t0) / 1000).toFixed(0) + ' s'); process.exit(0);
  }
  const w = new Float32Array(wynik), brak = moduly.filter((m) => !gotowe.includes(m.id)); if (brak.length) console.log('Nie stoją w żadnym otoczeniu, dostają zero lamp i pełne niebo:', brak.map((m) => m.id).join(' ')); for (const m of brak) m.poziomy.forEach((g, d) => { if (g) for (let i = 0; i < g.n; i++) { const o = 3 * (poczatki.get(m.id + d) + i); w[o] = 0; w[o + 1] = w[o + 2] = 1; } });
  const wy = new Uint8Array(8 + 3 * wierzcholkow); new DataView(wy.buffer).setUint32(0, odciskModulow(moduly), true); new DataView(wy.buffer).setUint32(4, wierzcholkow, true); let maks = 0;
  // lampy: pierwiastek z natężenia / 2, bo w ciemnych miejscach oko widzi drobne różnice
  for (let i = 0; i < w.length; i += 3) { maks = Math.max(maks, w[i]); wy[8 + i] = Math.round(Math.sqrt(Math.min(1, w[i] / 2)) * 255); wy[9 + i] = Math.round(w[i + 1] * 255); wy[10 + i] = Math.round(w[i + 2] * 255); }
  mkdirSync('assets/terra-nova/konstrukcja', { recursive: true }); zapisz(wy); console.log(wierzcholkow, 'wierzchołków', wy.length, 'B, najjaśniej', maks.toFixed(2), ((performance.now() - t0) / 1000).toFixed(0) + ' s');
}
