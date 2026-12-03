// BILANS POWIERZCHNI MIASTA: plan (src/game/cityPlan/) + grunt (warstwa gruntu i dróg) + układ osiedli
// (dema/budynki-miasta/uklad.js) → raster z góry (komórka `--krok` m, domyślnie 5) z klasą każdej komórki: jezdnia,
// chodnik, płyta bloku, pusta płyta działki, plac, woda, nabrzeże, pole celu, pas zieleni drogi, trawa (teren), rzut
// klocka (bez masek — cały prostokąt płyty modelu) albo z maskami klocków (`--maski`, wynik
// `scripts/miasto/pokrycie-klockow.mjs`): budynek, podium, zieleń na klocku, płyta klocka.
//
// Wynik: tabela udziałów w obrysie miasta (ρ ≤ 1) i w strefach planu, pokrycie zabudową poza drogami, pasy trawy
// szersze niż 30 m (transformata odległości), JSON i mapa PNG.
//
//   node scripts/miasto/bilans-miasta.mjs [--styl neon] [--r 9] [--lz 1] [--maski .tmp/miasto-gestosc/maski-klockow.json]
//        [--zestaw neon] [--out .tmp/miasto-gestosc/przed] [--krok 5]
//
// Rekord miasta jak strona `dema/miasto-razem.html` (neon stolica 9 km, morze pod −36,87°, rot 0,35, ziarno 417,3).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { planMiasta, STREFY } from '../../src/game/cityPlan/planMiasta.js';
import { promienObrysuZ } from '../../src/game/cityPlan/siatkaMiasta.js';
import { oczkoW } from '../../src/game/cityPlan/zapytaniaPlanu.js';
import { gruntMiasta } from '../../src/game/cityPlan/grunt/gruntMiasta.js';
import { RODZAJE } from '../../src/game/cityPlan/grunt/przekroje.js';
import { ukladMiasta } from '../../dema/budynki-miasta/uklad.js';
import { cityTargets } from '../../src/3d/planetGen/planetGenSiege.js';
import { encodePng } from '../webgpu/png.mjs';

const arg = (n, d) => { const k = process.argv.indexOf(`--${n}`); return k >= 0 ? process.argv[k + 1] : d; };
const STYL = arg('styl', 'neon');
const RKM = Number(arg('r', 9));
const KROK = Number(arg('krok', 5));
const OUT = arg('out', '.tmp/miasto-gestosc/przed');
const LZ = arg('lz', '0') === '1';
const ZESTAW = arg('zestaw', 'neon');
const PLIK_MASEK = arg('maski', null);
const KAT = (Number(arg('kat', -36.87)) * Math.PI) / 180;

const rekord = {
  dir: [0, 0, 1], radiusKm: RKM, sea: arg('morze', '1') === '0' ? null : [Math.cos(KAT), Math.sin(KAT)],
  rot: Number(arg('rot', 0.35)), seed: Number(arg('ziarno', 417.3)), style: STYL, capital: arg('stolica', '1') !== '0',
  kind: arg('rzeka', '1') === '0' ? 'wybrzeze' : 'ujscie'
};
const rekordCeli = { ...rekord, sea: rekord.sea || [Math.cos(KAT), Math.sin(KAT)] };
const cele = cityTargets([rekordCeli], 6000);

const t0 = performance.now();
const plan = planMiasta(rekord, cele);
const tPlan = performance.now() - t0;
const grunt = gruntMiasta(plan);
const tGrunt = performance.now() - t0 - tPlan;
let opcjeUkladu = { plan };
if (LZ) {
  const spis = JSON.parse(readFileSync('dema/budynki-miasta/lz/spis.json', 'utf8'));
  opcjeUkladu = { ...opcjeUkladu, lz: { modele: spis.modele } };
}
const uklad = ukladMiasta(rekordCeli, cele, opcjeUkladu);

// — klasy komórek
const K = ['poza', 'trawa', 'jezdnia', 'chodnik', 'plyta', 'dzialka', 'plac', 'woda', 'nabrzeze', 'pole', 'zielen', 'inne',
  'klocek', 'budynek', 'podium', 'zielenKlocka', 'bruk', 'park'];
const KI = Object.fromEntries(K.map((n, k) => [n, k]));
const BARWY = {
  poza: [20, 20, 22], trawa: [96, 140, 64], jezdnia: [52, 54, 60], chodnik: [150, 150, 146], plyta: [196, 190, 172],
  dzialka: [230, 210, 120], plac: [210, 196, 160], woda: [40, 80, 130], nabrzeze: [120, 110, 100], pole: [170, 60, 60],
  zielen: [70, 120, 60], inne: [110, 100, 110], klocek: [150, 110, 190], budynek: [235, 120, 60], podium: [190, 150, 120],
  zielenKlocka: [120, 180, 90], bruk: [120, 116, 108], park: [40, 150, 50]
};
const ZRODLO = Object.fromEntries(RODZAJE.map((n) => [n, 'inne']));
Object.assign(ZRODLO, {
  teren: 'trawa', plyta: 'plyta', jezdnia: 'jezdnia', farba: 'jezdnia', kreska: 'jezdnia', zebra: 'jezdnia', swiatlo: 'jezdnia',
  chodnik: 'chodnik', kraweznik: 'chodnik', woda: 'woda', nabrzeze: 'nabrzeze', plac: 'plac', zielen: 'zielen', pole: 'pole',
  pole_rdzen: 'pole', dzialka: 'dzialka', bruk: 'bruk', park: 'park'
});
const KOD_RODZAJU = RODZAJE.map((n) => KI[ZRODLO[n]]);

// — raster
const ZASIEG = plan.R * 1.08;
const NX = Math.ceil((2 * ZASIEG) / KROK), NY = NX;
const x0 = -ZASIEG, y0 = -ZASIEG;
const klasa = new Uint8Array(NX * NY);
const zbuf = new Float32Array(NX * NY).fill(-1e9);

/** Trójkąt poziomy (z góry) do rastra: komórki, których środek leży w trójkącie, biorą klasę, gdy z wyżej. */
function trojkat(ax, ay, az, bx, by, bz, cx, cy, cz, kod) {
  const minX = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / KROK)), maxX = Math.min(NX - 1, Math.floor((Math.max(ax, bx, cx) - x0) / KROK));
  const minY = Math.max(0, Math.floor((Math.min(ay, by, cy) - y0) / KROK)), maxY = Math.min(NY - 1, Math.floor((Math.max(ay, by, cy) - y0) / KROK));
  const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(d) < 1e-9) return;
  for (let iy = minY; iy <= maxY; iy++) {
    const py = y0 + (iy + 0.5) * KROK;
    for (let ix = minX; ix <= maxX; ix++) {
      const px = x0 + (ix + 0.5) * KROK;
      const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
      const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const z = l1 * az + l2 * bz + l3 * cz;
      const k = iy * NX + ix;
      if (z >= zbuf[k]) { zbuf[k] = z; klasa[k] = kod; }
    }
  }
}
for (const kw of grunt.kawalki) {
  if (kw.warstwa !== 'grunt') continue;
  const P = kw.pozycje, N = kw.normalne, W = kw.pow, I = kw.indeksy;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (N[a * 3 + 2] < 0.7) continue;                      // ściany i lica
    const za = P[a * 3 + 2];
    if (za > 3) continue;                                  // tylko poziom gruntu
    const kod = KOD_RODZAJU[Math.round(W[a * 4])] ?? KI.inne;
    trojkat(P[a * 3] + kw.ox, P[a * 3 + 1] + kw.oy, za, P[b * 3] + kw.ox, P[b * 3 + 1] + kw.oy, P[b * 3 + 2], P[c * 3] + kw.ox, P[c * 3 + 1] + kw.oy, P[c * 3 + 2], kod);
  }
}

// — klocki: prostokąt płyty albo maska
const RZUT = { kwartal: [224, 154], zespol: [470, 336], kompleks: [720, 516], arkologia: [438, 438], wieza: [124, 124], nabrzeze: [140, 300], ccg: [104, 75] };
const maski = PLIK_MASEK && existsSync(PLIK_MASEK) ? JSON.parse(readFileSync(PLIK_MASEK, 'utf8')) : null;
const MASKA_KLASA = { pusto: -1, plyta: KI.klocek, podium: KI.podium, budynek: KI.budynek, zielen: KI.zielenKlocka };
const maskaModelu = new Map();
function maskaDla(p) {
  if (!maski) return null;
  const nn = String(p.odmiana).padStart(2, '0');
  const nazwa = p.rodzaj === 'lz' ? p.model : p.rodzaj === 'ccg' ? `ccg-wieza-${nn}` : `${p.rodzaj}${ZESTAW === 'neon' ? '' : `-${ZESTAW}`}-${nn}`;
  if (maskaModelu.has(nazwa)) return maskaModelu.get(nazwa);
  const m = (maski.modele || maski)[nazwa] || null;
  let wynik = null;
  if (m) {
    const kody = Uint8Array.from(Buffer.from(m.kody, 'base64'));
    wynik = { ...m, kody, mapa: (maski.klasy || m.klasy || []).map((n) => MASKA_KLASA[n] ?? KI.klocek) };
  }
  maskaModelu.set(nazwa, wynik);
  return wynik;
}
let bezMaski = 0;
for (const p of uklad.pozycje) {
  const [dl, gl] = p.rzut || RZUT[p.rodzaj] || [100, 100];
  const c = Math.cos(p.obrot), s = Math.sin(p.obrot);
  const m = maskaDla(p);
  if (!m) bezMaski++;
  const R2 = 0.5 * Math.hypot(dl, gl) + KROK;
  const ix0 = Math.max(0, Math.floor((p.x - R2 - x0) / KROK)), ix1 = Math.min(NX - 1, Math.floor((p.x + R2 - x0) / KROK));
  const iy0 = Math.max(0, Math.floor((p.y - R2 - y0) / KROK)), iy1 = Math.min(NY - 1, Math.floor((p.y + R2 - y0) / KROK));
  for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
    const px = x0 + (ix + 0.5) * KROK - p.x, py = y0 + (iy + 0.5) * KROK - p.y;
    const lx = px * c + py * s, ly = -px * s + py * c;     // układ modelu (X = długi bok)
    let kod;
    if (m) {
      const mx = Math.floor((lx - m.x0) / m.krok), my = Math.floor((ly - m.y0) / m.krok);
      if (mx < 0 || my < 0 || mx >= m.nx || my >= m.ny) continue;
      const kk = m.kody[my * m.nx + mx];
      kod = m.mapa[kk];
      if (kod === undefined || kod < 0) continue;
    } else {
      if (Math.abs(lx) > dl / 2 || Math.abs(ly) > gl / 2) continue;
      kod = KI.klocek;
    }
    klasa[iy * NX + ix] = kod;
  }
}

// — obrys i strefy
const wObrysie = new Uint8Array(NX * NY);
const strefaKom = new Uint8Array(NX * NY);
const { N: NR, W: WR, strefa } = plan.oczka;
for (let iy = 0; iy < NY; iy++) for (let ix = 0; ix < NX; ix++) {
  const x = x0 + (ix + 0.5) * KROK, y = y0 + (iy + 0.5) * KROK;
  const k = iy * NX + ix;
  if (Math.hypot(x, y) <= promienObrysuZ(plan.obrys, x, y)) wObrysie[k] = 1;
  const { i, j } = oczkoW(plan, x, y);
  strefaKom[k] = i < -NR || i > NR || j < -NR || j > NR ? 0 : strefa[(i + NR) * WR + (j + NR)];
}

// — pasy trawy: transformata odległości (fazowa 3-4) od komórek nie-trawy; szerokość pasa = 2 × odległość
function pasySzersze(maska, prog) {
  const INF = 1e9, d = new Float32Array(NX * NY);
  for (let k = 0; k < d.length; k++) d[k] = maska[k] ? INF : 0;
  const a = 1, b = Math.SQRT2;
  for (let iy = 0; iy < NY; iy++) for (let ix = 0; ix < NX; ix++) {
    const k = iy * NX + ix; if (!d[k]) continue;
    let v = d[k];
    if (ix > 0) v = Math.min(v, d[k - 1] + a);
    if (iy > 0) { v = Math.min(v, d[k - NX] + a); if (ix > 0) v = Math.min(v, d[k - NX - 1] + b); if (ix < NX - 1) v = Math.min(v, d[k - NX + 1] + b); }
    d[k] = v;
  }
  for (let iy = NY - 1; iy >= 0; iy--) for (let ix = NX - 1; ix >= 0; ix--) {
    const k = iy * NX + ix; if (!d[k]) continue;
    let v = d[k];
    if (ix < NX - 1) v = Math.min(v, d[k + 1] + a);
    if (iy < NY - 1) { v = Math.min(v, d[k + NX] + a); if (ix < NX - 1) v = Math.min(v, d[k + NX + 1] + b); if (ix > 0) v = Math.min(v, d[k + NX - 1] + b); }
    d[k] = v;
  }
  // komórka „w pasie > prog”: odległość od brzegu > prog / 2 (środek pasa) — rozszerzamy na cały pas: komórka pasa,
  // której sąsiedztwo w promieniu dist ma środek szerszy niż prog; przybliżenie: liczymy pole środków × prog
  let srodki = 0;
  const poleKom = KROK * KROK;
  for (let k = 0; k < d.length; k++) if (wObrysie[k] && d[k] * KROK > prog / 2) srodki++;
  return { m2Srodkow: srodki * poleKom, d };
}

const KOM = KROK * KROK;
const suma = (filtr) => { const s = new Float64Array(K.length); for (let k = 0; k < klasa.length; k++) if (filtr(k)) s[klasa[k]] += KOM; return s; };
const tabela = (s) => {
  const razem = s.reduce((a, b) => a + b, 0) || 1;
  const o = {};
  for (let k = 0; k < K.length; k++) if (s[k] > 0) o[K[k]] = { km2: +(s[k] / 1e6).toFixed(3), udzial: +(s[k] / razem).toFixed(4) };
  return { km2: +(razem / 1e6).toFixed(3), klasy: o };
};
const DROGI = new Set([KI.jezdnia, KI.chodnik, KI.zielen]);
const ZABUDOWA = new Set([KI.budynek, KI.podium, KI.klocek, KI.zielenKlocka]);
const pokrycie = (s) => {
  let zab = 0, budynek = 0, mianownik = 0;
  for (let k = 0; k < K.length; k++) {
    if (DROGI.has(k) || k === KI.woda || k === KI.poza || k === KI.pole) continue;
    mianownik += s[k];
    if (ZABUDOWA.has(k)) zab += s[k];
    if (k === KI.budynek || k === KI.podium) budynek += s[k];
  }
  return { plytyKlockow: +(zab / (mianownik || 1)).toFixed(4), bryly: maski ? +(budynek / (mianownik || 1)).toFixed(4) : null, km2PozaDrogami: +(mianownik / 1e6).toFixed(3) };
};

const wynik = {
  rekord, styl: STYL, lz: LZ, maski: !!maski, bezMaski, krok: KROK,
  czasy: { planMs: Math.round(tPlan), gruntMs: Math.round(tGrunt) },
  pozycje: uklad.pozycje.length, liczby: uklad.liczby,
  miasto: { ...tabela(suma((k) => wObrysie[k])), pokrycie: pokrycie(suma((k) => wObrysie[k])) },
  strefy: {}
};
for (let s = 1; s < STREFY.length; s++) {
  const t = suma((k) => wObrysie[k] && strefaKom[k] === s);
  if (t.reduce((a, b) => a + b, 0) < 1) continue;
  wynik.strefy[STREFY[s]] = { ...tabela(t), pokrycie: pokrycie(t) };
}
const trawa = new Uint8Array(NX * NY), pusto = new Uint8Array(NX * NY);
for (let k = 0; k < klasa.length; k++) {
  trawa[k] = wObrysie[k] && klasa[k] === KI.trawa ? 1 : 0;
  pusto[k] = wObrysie[k] && (klasa[k] === KI.trawa || klasa[k] === KI.plyta || klasa[k] === KI.dzialka || klasa[k] === KI.bruk) ? 1 : 0;
}
const pT = pasySzersze(trawa, 30), pP = pasySzersze(pusto, 30);
wynik.pasy30 = { trawaSrodkiKm2: +(pT.m2Srodkow / 1e6).toFixed(3), pustoSrodkiKm2: +(pP.m2Srodkow / 1e6).toFixed(3), opis: 'pole komórek dalej niż 15 m od czegokolwiek innego niż trawa (pusto: trawa, pusta płyta, pusta działka, bruk) — środki pasów szerszych niż 30 m' };

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/bilans.json`, JSON.stringify(wynik, null, 1));
// — mapa (co druga komórka przy dużym rastrze)
const sk = NX > 2400 ? 2 : 1, W2 = Math.floor(NX / sk), H2 = Math.floor(NY / sk);
const img = new Uint8Array(W2 * H2 * 4);
for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
  const k = (NY - 1 - y * sk) * NX + x * sk;                  // północ u góry
  const kl = wObrysie[k] ? klasa[k] : 0;
  let [r, g, b] = BARWY[K[kl]];
  if (pP.d[k] * KROK > 15 && wObrysie[k]) { r = 255; g = 40; b = 200; }   // środek pustego pasu > 30 m
  const o = (y * W2 + x) * 4;
  img[o] = r; img[o + 1] = g; img[o + 2] = b; img[o + 3] = 255;
}
writeFileSync(`${OUT}/mapa.png`, encodePng({ width: W2, height: H2, data: img }));

const pr = (n, t) => console.log(`${n.padEnd(12)} ${String(t.km2).padStart(7)} km²  ` + Object.entries(t.klasy).sort((a, b) => b[1].udzial - a[1].udzial).map(([k, v]) => `${k} ${(v.udzial * 100).toFixed(1)}%`).join(', '));
pr('miasto', wynik.miasto);
for (const [n, t] of Object.entries(wynik.strefy)) pr(n, t);
console.log('pokrycie (płyty klocków / poza drogami):', Object.fromEntries([['miasto', wynik.miasto.pokrycie], ...Object.entries(wynik.strefy).map(([n, t]) => [n, t.pokrycie])].map(([n, p]) => [n, `${(p.plytyKlockow * 100).toFixed(1)}%${p.bryly !== null ? ` / bryły ${(p.bryly * 100).toFixed(1)}%` : ''}`])));
console.log('pasy > 30 m (środki):', wynik.pasy30, `pozycje ${wynik.pozycje}, bez maski ${bezMaski}`);
console.log(`→ ${OUT}/bilans.json, ${OUT}/mapa.png`);
