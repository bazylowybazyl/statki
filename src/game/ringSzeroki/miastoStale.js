// TO, CO W MIEŚCIE WOJSKOWYM STOI ZAWSZE (czyste): posadzka z ulicami, tarasy kwartałów z dachami, ściany nabrzeży, dna basenów i wiadukty kolei. Jedna siatka na całe miasto,
// ta sama z bliska i z 75 km, więc sylweta nigdy nie przeskakuje. Domy na dachach dokłada osobno `miastoDomy.js`. Osie: x wzdłuż obwodu, y w poprzek ringu (z miasta), z w górę [m].
import { Bufor } from './miastoBufor.js';
import { BASENY_X, NABRZEZE as NAB, ODSUNIECIE, jestBasen, sciana } from './doki.js';
import { ALEJA, OSIE, TOR_Z, miastoWojsko } from './miastoWojsko.js';
import { stopnieKwartalu } from './miastoKwartal.js';
import { odObrysu } from './miastoGeometria.js';
import { KWARTAL, KWARTAL_T, POD_ULICA, ROWNO, ZEJSCIE, doDzielnicy, jestProba } from '../dzielnicaProbna/miejsce.js';

/** Rodzaj powierzchni w siatce stałej. */
export const POW = Object.freeze({ posadzka: 0, taras: 1, dach: 2, mur: 3, dno: 4, beton: 5, wiadukt: 6, ogrod: 7 });
export const KROK_POSADZKI = 420, WIADUKT_H = 34, SZER = 150000, DOL_LADU = -146640, DALEKO_OD_MURU = 16000, PLAC_ROWNY = 2230, GORA_LADU = -4335;
const osmio = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1, b = (v) => Math.max(0, Math.min(255, Math.round((v + 1) * 127.5))); let u = x / s, v = y / s; if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), c = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = c; } return b(u) | b(v) << 8; };

/** Miasto z prawdziwym gruntem: `lad` z `teren.js`, `s0` — środek [m od R01]. Strona i rdzeń liczą je z tych samych danych, więc wychodzi to samo. */
export function miastoNaLadzie(lad, s0, ziarno) {
  const out = {}, p = new Float64Array(1), grunt = (x, z) => { p[0] = s0 + x; const q = lad.przekrojT(p); lad.q[0] = Math.max(0, z + SZER); return lad.probkaT(q, out, 0).h; }, M = miastoWojsko({ ziarno, grunt });
  for (const k of M.kwartaly) k.rWiezy = k.wieza === undefined ? 0 : M.wieze[k.wieza].r; for (const w of M.wieze) w.g = w.kwartal < 0 ? grunt(w.x, w.z) : M.kwartaly[w.kwartal].baza; M.grunt = grunt;
  // Plac jest równy: leży tuż nad najwyższym miejscem gruntu pod sobą.
  let naj = -Infinity; for (let r = 0; r <= 2300; r += 190) for (let a = 0; a < 24; a++) naj = Math.max(naj, grunt(Math.cos(a * Math.PI / 12) * r, TOR_Z + Math.sin(a * Math.PI / 12) * r)); M.hPlacu = naj + 6;
  M.posadzka = (x, z) => { const r = Math.sqrt(x * x + (z - TOR_Z) ** 2), t = Math.min(1, Math.max(0, (r - PLAC_ROWNY) / 650)), g = r < PLAC_ROWNY + 650 ? grunt(x, z) + 2 : 0; return r < PLAC_ROWNY + 650 ? M.hPlacu + (g - M.hPlacu) * t * t * (3 - 2 * t) : grunt(x, z) + 2; }; if (jestProba()) zDzielnica(M); if (jestProba()?.tarasy) zTarasami(M); return M;
}
/** Próbna dzielnica: jej kwartał traci tarasy i domy, a ulice dookoła schodzą się z jej poziomem. */
function zDzielnica(M) {
  const k = M.kwartaly[KWARTAL], zwykla = M.posadzka; k.proba = true; M.poziomDzielnicy = Math.round(k.baza) + 1;
  M.posadzka = (x, z) => { const d = doDzielnicy(x, z), g = zwykla(x, z); if (d > ROWNO + ZEJSCIE) return g; const t = Math.max(0, (d - ROWNO) / ZEJSCIE), h = M.poziomDzielnicy - POD_ULICA; return h + (g - h) * t * t * (3 - 2 * t); };
}
/** Kwartał na tarasach: stopnie zostają, ale ściany, nawierzchnie i domy rysuje próba (`gra/dzielnicaProbna`), a posadzka dookoła jest równa z ulicą pod ścianą. */
function zTarasami(M) {
  const k = M.kwartaly[KWARTAL_T], zwykla = M.posadzka, h = k.baza - POD_ULICA, R = Math.sqrt(k.p.reduce((m, q) => Math.max(m, (q[0] - k.c[0]) ** 2 + (q[1] - k.c[1]) ** 2), 0)) + ROWNO + ZEJSCIE; k.proba = k.tarasyProby = true;
  M.posadzka = (x, z) => { const g = zwykla(x, z); if ((x - k.c[0]) ** 2 + (z - k.c[1]) ** 2 > R * R) return g; const d = -odObrysu(k.p, x, z); if (d > ROWNO + ZEJSCIE) return g; const t = Math.max(0, (d - ROWNO) / ZEJSCIE); return h + (g - h) * t * t * (3 - 2 * t); };
}
/** Wysokość dachu kwartału nad jego podstawą: ostatni stopień. */
export const szczytKwartalu = (st) => st[st.length - 1].h1;

/** → { p: Float32Array (x, y, z), d: Uint32Array ([normalna | rodzaj << 16 | kwartał << 21, u | v << 16]), idx: Uint32Array, bajty }. u i v po ćwierć metra. */
export function siatkaStala(M) {
  const B = new Bufor(), nr = [], znak = (k) => { while (nr.length < B.ile) nr.push(k); }, { grunt, posadzka } = M;
  // ── Posadzka: kratka rozpięta między skrajami i ścianami nabrzeży ──
  const nx = Math.round(118000 / KROK_POSADZKI), ny = Math.round(120000 / KROK_POSADZKI), W = [];
  // Główna kratka kończy się równo, `PRZY` metrów od osi alei przydokowych. Reszta do ściany nabrzeża, dalszej przy okrętach i dworcu, to osobne paski: inaczej kratka ścina się skosem i przebija teren.
  const PRZY = ALEJA / 2 + ODSUNIECIE.przeladunek - 560, linia = (x, gora) => SZER + (gora ? OSIE.dokiG(x) + PRZY : OSIE.dokiD(x) - PRZY), PASKOW = 7;
  for (let j = 0; j <= ny; j++) { const w = []; for (let i = 0; i <= nx; i++) { let z = -SZER + 15000 + 120000 * j / ny, x = 0; for (let q = 0; q < 4; q++) { x = OSIE.skrajL(z) - 250 + (OSIE.skrajP(z) - OSIE.skrajL(z) + 500) * i / nx; z = -SZER + linia(x, false) * (1 - j / ny) + linia(x, true) * j / ny; } w.push([x, z, posadzka(x, z)]); } W.push(w); }
  B.siec(W, POW.posadzka, { uv: () => [0, DALEKO_OD_MURU] });      // v niesie metry do muru nabrzeża
  // ── Baseny i groble ──
  for (const gora of [false, true]) {
    const brzeg = W[gora ? ny : 0], w = brzeg.map(([x]) => [x, sciana(x, gora) - SZER, gora ? NAB.gora : NAB.dol]), paski = Array.from({ length: PASKOW + 1 }, (_, k) => brzeg.map((q, i) => { const z = q[1] + (w[i][1] - q[1]) * k / PASKOW; return [q[0], z, k === PASKOW ? w[i][2] : grunt(q[0], z) + (k ? 1 : 2)]; })), odMuru = (i, k) => (jestBasen(brzeg[i][0], gora) || Math.abs(brzeg[i][0]) >= BASENY_X ? Math.abs(w[i][1] - paski[k][i][1]) : DALEKO_OD_MURU); B.siec(gora ? paski : paski.slice().reverse(), POW.posadzka, { uv: (j, i) => [0, odMuru(i, gora ? j : PASKOW - j)] }); const kr = gora ? GORA_LADU : DOL_LADU, n = gora ? NAB.gora : NAB.dol, dno = gora ? NAB.dnoGora : NAB.dnoDol; let u = 0;
    for (let i = 0; i < nx; i++) {
      const a = w[i], b = w[i + 1], l = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), ba = jestBasen(a[0], gora) || Math.abs(a[0]) >= BASENY_X, bb = jestBasen(b[0], gora) || Math.abs(b[0]) >= BASENY_X, pelne = !ba && !bb;
      const pas = (x0, x1, z0, z1, h, m) => { const q = [[x0, z0, h], [x1, z1, h], [x1, kr, h], [x0, kr, h]]; if (!gora) q.reverse(); B.czw(...q, m, q.map((v) => [0, m === POW.dno ? Math.abs(kr - (v[0] === x0 ? z0 : z1)) - Math.abs(v[1] - kr) : 300])); };      // grobla ma po bokach alei betonową płytę
      if (pelne) pas(a[0], b[0], a[1], b[1], n, POW.posadzka); else {
        pas(a[0], b[0], a[1], b[1], dno, POW.dno); const q = gora ? [[b[0], b[1], dno], [a[0], a[1], dno], [a[0], a[1], n], [b[0], b[1], n]] : [[a[0], a[1], dno], [b[0], b[1], dno], [b[0], b[1], n], [a[0], a[1], n]]; B.czw(...q, POW.mur, gora ? [[u + l, 0], [u, 0], [u, n - dno], [u + l, n - dno]] : [[u, 0], [u + l, 0], [u + l, n - dno], [u, n - dno]]);
        // ściana boczna grobli
        if (ba !== bb) { const s = ba ? 1 : -1, x = ba ? b[0] : a[0], z0 = ba ? b[1] : a[1], L = Math.abs(kr - z0); pas(ba ? b[0] - 1 : a[0], ba ? b[0] : a[0] + 1, z0, z0, n, POW.posadzka); const lo = [[x - s, z0, dno], [x - s, kr, dno], [x - s, kr, n], [x - s, z0, n]], uv = [[0, 0], [L, 0], [L, n - dno], [0, n - dno]]; if ((s > 0) === gora) B.czw(lo[1], lo[0], lo[3], lo[2], POW.mur, [uv[1], uv[0], uv[3], uv[2]]); else B.czw(...lo, POW.mur, uv); }
      } u += l;
    }
  }
  znak(0);
  // ── Tarasy kwartałów ──
  for (const k of M.kwartaly) {
    if (k.proba) { k.stopnie ??= stopnieKwartalu(k); znak(k.id); continue; }
    const st = k.stopnie ?? (k.stopnie = stopnieKwartalu(k)); let pod = -70; for (const s of st) { const n = s.p.length, h0 = k.baza + s.h0 + (s === st[0] ? pod : 0), h1 = k.baza + s.h1; let u = 0; for (let i = 0; i < n; i++) { const a = s.p[i], b = s.p[(i + 1) % n], l = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), v0 = s === st[0] ? 0 : s.h0 + 70; B.czw([a[0], a[1], h0], [b[0], b[1], h0], [b[0], b[1], h1], [a[0], a[1], h1], POW.taras, [[u, v0], [u + l, v0], [u + l, s.h1 + 70], [u, s.h1 + 70]]); u += l; } B.pokrywa(s.p, h1, s === st[st.length - 1] ? POW.dach : POW.ogrod); } znak(k.id);
  }
  // ── Wiadukty kolei nad osiami ulic ──
  for (const f of [OSIE.towar, OSIE.ludzie]) {
    const P = []; for (let z = -141500; z <= -9000; z += 240) if (z + SZER > sciana(f(z), false) + 40 && z + SZER < sciana(f(z), true) - 40) P.push([f(z), z, grunt(f(z), z) + WIADUKT_H]); for (const [o0, h0, o1, h1, m] of [[13, -7, 13, 0, POW.beton], [13, 0, -13, 0, POW.wiadukt], [-13, 0, -13, -7, POW.beton], [-13, -7, 13, -7, POW.beton]]) { let u = 0; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = Math.sqrt((b[0] - a[0]) ** 2 + 240 ** 2), g = (q, o, h) => [q[0] + o, q[1], q[2] + h]; B.czw(g(a, o0, h0), g(b, o0, h0), g(b, o1, h1), g(a, o1, h1), m, [[u, 0], [u + l, 0], [u + l, 26], [u, 26]]); u += l; } }
    for (const q of P) B.pudlo(q[0] - 4, q[0] + 4, q[1] - 9, q[1] + 9, q[2] - WIADUKT_H - 14, q[2] - 7, POW.beton);
  } znak(0);
  const n = B.ile, d = new Uint32Array(2 * n), b16 = (v) => Math.max(0, Math.min(65535, Math.round(v * 4))); for (let i = 0; i < n; i++) { d[2 * i] = (osmio(B.n[3 * i], B.n[3 * i + 1], B.n[3 * i + 2]) | B.m[i] << 16 | nr[i] << 21) >>> 0; d[2 * i + 1] = (b16(B.uv[2 * i]) | b16(B.uv[2 * i + 1]) << 16) >>> 0; }
  return { p: Float32Array.from(B.p), d, idx: Uint32Array.from(B.idx), n, bajty: 20 * n + 4 * B.idx.length };
}
