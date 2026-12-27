// HUTA TERRA NOVY — SYMULACJA NABRZEŻA RUDY (czysty moduł: bez three i DOM; to samo ziarno losowości → ten sam przebieg).
//
// Frachtowiec M03 wpływa z 32 kontenerami rudy (16 na burtę), łapie dziobem sworzeń nabrzeża i otwiera burty. Przy każdej
// burcie stoi STANOWISKO: cztery wywrotnice, zasiek z kopcem, zasuwy i taśma do pieca. Opróżnione kontenery wracają na statek.
//
// Ziarno ma jeden stan: w kontenerze (leży) → w kontenerze (sypie się: `skrzynia.js`) → lot i kopiec jako ciało
// (`huta/ruda/ciala.js`) → kopiec (`huta/ruda/krata.js`) → taśma → piec. Liczniki stanów to liczby ziaren w pojemnikach,
// a miejsce w pojemniku docelowym jest sprawdzane PRZED przeniesieniem — `bilans()` = 0 po każdym kroku.
import { createConveyorTrack } from '../ring-dzielnice/kit/tasmociag.js';
import { bodyParams, createBodies, FLAG } from '../ring-dzielnice/huta/ruda/ciala.js';
import { REC_WORDS, createGrid, hash2 } from '../ring-dzielnice/huta/ruda/krata.js';
import { TRAIT_BIG, TRAIT_SCALES, oreOf, traitFromHash } from '../ring-dzielnice/huta/ruda/rudy.js';
import { evalBrake, evalRamp, planBrake, planRamp } from '../ring-dzielnice/huta/kompleks/ruchMasy.js';
import { KONTENER, NABRZEZE, OS, PARA, PRZESLA, SKALA, STATEK, TASMA, ZASIEK, numerKontenera, xKontenera } from './uklad.js';
import { PROG, PROMIEN_OBRAZU, utworzSkrzynie, wSciankach, wzorLadunku } from './skrzynia.js';
import { ETAP, POZA, utworzWywrotnice } from './wywrotnica.js';

export const KROK = 1 / 60;
export const STROJENIE = Object.freeze({
  cialZasieku: 9216, rezerwa: 512, osypan: 60, sprawdzen: 3000,
  zapas: 190 * 128,              // ziaren w kopcu na starcie
  falaMaszyn: 3.1,               // s — wywrotnice jednej burty ruszają kolejno, od dziobu
  przesuniecieBurt: 1.55,        // s — lewa burta w pół taktu prawej (mniej skrzyń sypie naraz)
  predkoscTasmy: 170,            // j.r./s
  wydatek: 620,                  // ziaren/s przez zasuwy
  wsad: 5760,                    // ziaren na jedno wołanie pieca (45 t)
  okres: 18, okresPelny: 11,     // s między wołaniami (krótszy, gdy kopiec rośnie ponad `duzo`)
  duzo: 210 * 128, malo: 90 * 128
});
/** Rekord ruchomego ziarna: położenie (x, z, v), położenie z początku kroku, kwaternion, cechy, rodzaj + 16 · prześwit. */
export const REK = 12;
export const RODZAJ = Object.freeze({ lot: 0, styk: 1, skrzynia: 2, tasma: 4 });
/** Zdarzenia pyłu: x, y, z [j.r. fizyki], siła 0…1, rodzaj. */
export const ZDARZENIE = Object.freeze({ uderzenie: 0, zasuwa: 3, piec: 4 });
export const FAZA = Object.freeze({ poza: 0, przylot: 1, sprzeg: 2, burtyOtw: 3, wyladunek: 4, burtyZam: 5, rozprzeg: 6, odlot: 7 });
export const FAZA_NAZWY = Object.freeze(['czekamy na statek', 'podejście', 'chwyt sworznia', 'burty się otwierają', 'wyładunek', 'burty się zamykają', 'puszcza sworzeń', 'odlot']);
/** Stan ładunku kontenera: pusty, pełny (leży wzór), sypie się (ziarna liczone). */
export const LADUNEK = Object.freeze({ pusty: 0, pelny: 1, sypie: 2 });
const MASZYN = PRZESLA.length;

/** Promień bryłki w rysunku z bajtu cech [j.r.] (te same wzory co `ziarna.js`). */
export const promienBrylki = (cecha, skalaRudy) => PROMIEN_OBRAZU * skalaRudy * (((cecha >> 3) & 15) === 15 ? TRAIT_BIG : TRAIT_SCALES[(cecha >> 5) & 3]);

// ---------------------------------------------------------------------------------------------------------- stanowisko
export function utworzStanowisko({ nr = 0, ruda = 'zelazo', seed = 7, wzor, zapas = STROJENIE.zapas } = {}) {
  const T = STROJENIE, ore = oreOf(ruda), Z = ZASIEK, hL = Z.layer;
  const krata = createGrid({ nx: Z.nx, nz: Z.nz, x0: Z.x0, z0: Z.z0, cell: Z.cell, layer: hL, floor: Z.floor, wallY: Z.korona, maxLayers: 64, salt: 2 + nr, tan: Math.tan(ore.ruleAngle * Math.PI / 180) });
  const zd = { buf: new Float32Array(256 * 5), n: 0, cap: 256, dropped: 0 };
  const ciala = createBodies({
    cap: T.cialZasieku, grid: krata, events: zd, eventKind: ZDARZENIE.uderzenie,
    par: bodyParams({ rest: ore.rest, fric: ore.fric, fricHit: ore.fricHit, settleSpeed: ore.settleSpeed, nudge: ore.nudge, knockSpeed: ore.knockSpeed, reserve: T.rezerwa })
  });
  const maszyny = Array.from({ length: MASZYN }, () => utworzWywrotnice());
  const skrzynie = Array.from({ length: MASZYN * 2 }, () => utworzSkrzynie({ n: KONTENER.ziaren }));
  // kontenery 16: stan ładunku, sól cech (partia)
  const ladunek = new Uint8Array(16), sol = new Uint32Array(16);
  const nrLok = (m, para, poziom) => numerKontenera(0, m, para, poziom);
  const starty = new Float64Array(MASZYN).fill(-1);
  let zegar = 0, dostarczono = 0, wPiecu = 0, weszlo = 0, partia = 0;

  const cecha = (k, i) => traitFromHash(hash2(i + k * 2048, sol[k]), ((sol[k] >>> 3) % 5) - 2);

  // -------------------------------------------------------------------- taśma: komórki jadą z taśmą
  const tor = createConveyorTrack({ pts: TASMA.pts, radius: 200, vertical: 150, width: TASMA.szer, step: 2 });
  const KM = TASMA.komorka, MM = TASMA.miejsc, BM = 512;
  if (tor.length / KM + 4 > BM) throw new Error('huta-tn: taśma dłuższa niż pierścień komórek');
  const tIle = new Uint8Array(BM), tCecha = new Uint8Array(BM * MM), mBok = new Float32Array(MM), mWar = new Uint8Array(MM);
  for (let s = 0, w = 0; s < MM; w++) for (let q = 0; q < 9 - w && s < MM; q++, s++) { mBok[s] = ((q + 1) >> 1) * (q & 1 ? 1 : -1) - ((9 - w) % 2 ? 0 : 0.5); mWar[s] = w; }
  let droga = 0, droga0 = 0, czolo = Math.floor(tor.length / KM), naTasmie = 0, jedzie = false;
  let chce = 0, zeton = 0, kolej = 0, doWolania = 4, sucho = 0;
  const NG = Z.gates.length, zasuwa = new Float32Array(NG), kolumny = Z.gates.map((x) => {
    const i0 = Math.round((x - Z.half - Z.x0) / Z.cell), j0 = Math.round((Z.gateZ - Z.half - Z.z0) / Z.cell), c = new Int32Array(36);
    for (let q = 0; q < 36; q++) c[q] = (j0 + ((q / 6) | 0)) * Z.nx + i0 + q % 6;
    return c;
  });
  const sZasuwy = Z.gates.map((x) => x - TASMA.pts[0][0]);
  const kom = (J) => ((J % BM) + BM) % BM;

  function zdarzenie(x, y, z, sila, rodzaj) {
    if (zd.n >= zd.cap) { zd.dropped++; return; }
    const o = zd.n++ * 5; zd.buf[o] = x; zd.buf[o + 1] = y; zd.buf[o + 2] = z; zd.buf[o + 3] = sila; zd.buf[o + 4] = rodzaj;
  }
  function krokZasuw(h) {
    const cel = chce > 0 ? 1 : 0, dv = h / 0.5;
    for (let k = 0; k < NG; k++) { const d = cel - zasuwa[k]; zasuwa[k] += d > dv ? dv : d < -dv ? -dv : d; }
    if (chce <= 0) { zeton = 0; sucho = 0; return; }
    zeton = Math.min(zeton + T.wydatek * h, T.wydatek * h * 2 + 1);
    let cos = false;
    while (chce > 0 && zeton >= 1) {
      let ok = false;
      for (let p = 0; p < NG && !ok; p++) {
        const k = kolej; kolej = (kolej + 1) % NG;
        if (zasuwa[k] < 0.9) continue;
        const m = kom(Math.floor((sZasuwy[k] - droga) / KM));
        if (tIle[m] >= MM) continue;
        let c = -1, nn = 0;
        for (const q of kolumny[k]) if (krata.n[q] > nn) { nn = krata.n[q]; c = q; }
        if (c < 0) continue;
        tCecha[m * MM + tIle[m]++] = krata.popBottom(c);
        krata.markDirty(c); naTasmie++; chce--; zeton--; ok = cos = true;
      }
      if (!ok) break;
    }
    if (cos) sucho = 0; else if (zasuwa[0] >= 0.9) sucho += h;
    if (sucho > 1.5) chce = 0;                       // pod zasuwami pusto: wołanie wygasa
  }
  function krokTasmy(h) {
    jedzie = naTasmie > 0 || chce > 0;
    if (!jedzie) return;
    droga += T.predkoscTasmy * h;
    while (czolo * KM + droga >= tor.length) {
      const m = kom(czolo), k = tIle[m];
      if (k > 0) {
        wPiecu += k; naTasmie -= k; tIle[m] = 0;
        const g = TASMA.koniec; zdarzenie(g[0], g[1], g[2], 0.35, ZDARZENIE.piec);
      }
      czolo--;
    }
  }
  function krokPieca(h) {
    doWolania -= h;
    if (doWolania > 0 || chce > 0 || krata.count < T.malo) return;
    chce = T.wsad; doWolania = krata.count > T.duzo ? T.okresPelny : T.okres;
  }

  // -------------------------------------------------------------------- przeniesienie ziarna ze skrzyni do zasieku
  const ram = new Float64Array(4);                   // sin, cos, wysokość osi [j.r.], prędkość windy
  let skrz = null, skrzX = 0, skrzK = 0;
  function wylot(i) {
    if (ciala.count >= ciala.cap) return false;
    const [s, c, z0, vz] = ram, w = skrz.ruch[1];
    const rb = skrz.pb[i] - OS.b, rh = skrz.ph[i] - OS.h;
    const v = NABRZEZE.os / SKALA + rb * c + rh * s;
    if (v < Z.z0 + 3) return false;                  // jeszcze nad nabrzeżem: ziarno czeka przy krawędzi skrzyni
    const ub = skrz.vb[i] + w * rh, uh = skrz.vh[i] - w * rb, a = ciala.arg;
    a[0] = skrzX + skrz.px[i]; a[1] = z0 - rb * s + rh * c; a[2] = v;
    a[3] = skrz.vx[i]; a[4] = -ub * s + uh * c + vz; a[5] = ub * c + uh * s;
    // obrót ziarna z układu skrzyni: przechył wokół x złożony z obrotem własnym (bez skoku przy krawędzi)
    const o = i * 4, x = skrz.q[o], y = skrz.q[o + 1], z = skrz.q[o + 2], q = skrz.q[o + 3], ps = Math.sin(skrz.ruch[0] / 2), pc = Math.cos(skrz.ruch[0] / 2);
    a[6] = pc * x + ps * q; a[7] = pc * y - ps * z; a[8] = pc * z + ps * y; a[9] = pc * q - ps * x;
    return ciala.spawn(cecha(skrzK, skrz.nr[i]), FLAG.FREE) >= 0;
  }
  function krokSkrzyn(m, dt) {
    const p = maszyny[m].poza;
    if (p[POZA.para] === 0) return true;
    let puste = true;
    for (let para = 0; para < 2; para++) {
      const k = nrLok(m, para, p[POZA.poziom]), b = skrzynie[m * 2 + para];
      if (ladunek[k] === LADUNEK.pelny && p[POZA.kat] > PROG) { b.wczytaj(wzor); ladunek[k] = LADUNEK.sypie; }
      if (ladunek[k] === LADUNEK.sypie) {
        b.ruch[0] = p[POZA.kat]; b.ruch[1] = p[POZA.omega]; b.ruch[2] = p[POZA.alfa]; b.ruch[3] = p[POZA.az] / SKALA;
        ram[0] = Math.sin(p[POZA.kat]); ram[1] = Math.cos(p[POZA.kat]); ram[2] = (p[POZA.winda] - NABRZEZE.osPod) / SKALA; ram[3] = 0;
        skrz = b; skrzX = xKontenera(m, para) / SKALA; skrzK = k;
        b.krok(dt, wylot);
        if (b.ile === 0) ladunek[k] = LADUNEK.pusty;
      }
      if (ladunek[k] !== LADUNEK.pusty) puste = false;
    }
    return puste;
  }

  /** Nowy statek: 16 pełnych kontenerów. */
  function zaladuj() {
    partia++;
    for (let k = 0; k < 16; k++) { ladunek[k] = LADUNEK.pelny; sol[k] = hash2(partia * 64 + k, seed + nr * 977) >>> 0; }
    weszlo += 16 * wzor.n; dostarczono++;
  }
  function wyladuj(opoznienie) { for (let m = 0; m < MASZYN; m++) starty[m] = opoznienie + m * T.falaMaszyn; }
  const gotowe = () => { for (let m = 0; m < MASZYN; m++) if (starty[m] >= 0 || !maszyny[m].gotowe || maszyny[m].poza[POZA.etap] !== ETAP.czeka) return false; return true; };

  function krok(dt) {
    zegar += dt; droga0 = droga; ciala.beginStep();
    for (let m = 0; m < MASZYN; m++) {
      if (starty[m] >= 0 && (starty[m] -= dt) < 0) { starty[m] = -1; maszyny[m].start(2); }
      maszyny[m].krok(dt, maszyny[m].poza[POZA.etap] === ETAP.wysyp ? puste(m) : false);
      krokSkrzyn(m, dt);
    }
    const h = dt / 2;
    for (let k = 0; k < 2; k++) {
      krokZasuw(h);
      ciala.substep(h);
      const wolne = Math.min(T.osypan, (ciala.cap - T.rezerwa - ciala.count) >> 3);
      if (wolne > 0) ciala.topple(wolne, T.sprawdzen);
      krokTasmy(h);
    }
    krokPieca(dt);
  }
  const puste = (m) => { const q = maszyny[m].poza[POZA.poziom]; return ladunek[nrLok(m, 0, q)] === LADUNEK.pusty && ladunek[nrLok(m, 1, q)] === LADUNEK.pusty; };

  /** Kopiec na starcie: usypany pod wywrotnicami regułą kraty (bez ciał), z kraterami po jednym wsadzie. */
  function rozbieg(n) {
    krata.setRule(Math.tan((ore.ruleAngle - 3) * Math.PI / 180));
    for (let i = 0; i < n; i++) {
      const h1 = hash2(i, seed ^ 0x51), h2 = hash2(i, seed ^ 0xA7), m = i % (MASZYN * 2);
      const x = xKontenera(m >> 1, m & 1) / SKALA + ((h1 & 1023) / 1023 - 0.5) * 84, z = Z.z0 + 52 + ((h2 & 1023) / 1023 - 0.5) * 46;
      const c = krata.findRoom(krata.colAt(x, z));
      krata.pushHashed(c, traitFromHash(hash2(i, seed ^ 0xA5A5), ((hash2((i / 5760) | 0, seed) >>> 0) % 5) - 2)); krata.markNear(c);
      if ((i & 63) === 63) krata.relax(1e9);
    }
    krata.relax(1e9);
    weszlo += n;
    chce = Math.min(T.wsad, n >> 2);
    for (let s = 0; s < 1600 && chce > 0; s++) { krokZasuw(KROK); krokTasmy(KROK); krata.relax(1e9); }
    chce = 0; zasuwa.fill(0);
    krata.setRule(Math.tan(ore.ruleAngle * Math.PI / 180));
    zd.n = 0;
  }

  // -------------------------------------------------------------------- zapis dla obrazu
  const wTas = new Float64Array(3);
  function zapiszRuchome(out, at) {
    let n = at + ciala.write(out, at);
    // ziarna w skrzyniach: położenie teraz i na początku kroku (obrót skrzyni cofnięty o krok)
    for (let m = 0; m < MASZYN; m++) {
      const p = maszyny[m].poza;
      if (p[POZA.para] === 0) continue;
      const kat = p[POZA.kat], kat0 = kat - p[POZA.omega] * KROK, z0 = (p[POZA.winda] - NABRZEZE.osPod) / SKALA;
      const s = Math.sin(kat), c = Math.cos(kat), s0 = Math.sin(kat0), c0 = Math.cos(kat0), qs = Math.sin(kat / 2), qc = Math.cos(kat / 2);
      for (let para = 0; para < 2; para++) {
        const k = nrLok(m, para, p[POZA.poziom]);
        if (ladunek[k] !== LADUNEK.sypie) continue;
        const b = skrzynie[m * 2 + para], X = xKontenera(m, para) / SKALA, V = NABRZEZE.os / SKALA;
        for (let i = 0; i < b.ile; i++) {
          const o = n * REK;
          if (o + REK > out.length) return n;
          const cc = cecha(k, b.nr[i]), r = promienBrylki(cc, ore.grainScale), h = b.ph[i], h0 = h - b.vh[i] * KROK;
          const px = wSciankach(b.px[i], b.hx, r, h), px0 = wSciankach(b.px[i] - b.vx[i] * KROK, b.hx, r, h0);
          const rb = wSciankach(b.pb[i], b.hb, r, h) - OS.b, rb0 = wSciankach(b.pb[i] - b.vb[i] * KROK, b.hb, r, h0) - OS.b, rh = h - OS.h, rh0 = h0 - OS.h;
          out[o] = X + px; out[o + 1] = z0 - rb * s + rh * c; out[o + 2] = V + rb * c + rh * s;
          out[o + 3] = X + px0; out[o + 4] = z0 - rb0 * s0 + rh0 * c0; out[o + 5] = V + rb0 * c0 + rh0 * s0;
          // obrót skrzyni wokół x (oś fizyki: b → +z, h → +y; dodatni przechył kieruje +y ku +z)
          const x = b.q[i * 4], y = b.q[i * 4 + 1], z = b.q[i * 4 + 2], w = b.q[i * 4 + 3];
          out[o + 6] = qc * x + qs * w; out[o + 7] = qc * y - qs * z; out[o + 8] = qc * z + qs * y; out[o + 9] = qc * w - qs * x;
          out[o + 10] = cc; out[o + 11] = RODZAJ.skrzynia;
          n++;
        }
      }
    }
    const cofka = droga - droga0, J0 = Math.ceil(-droga / KM);
    for (let J = czolo; J >= J0; J--) {
      const m = kom(J), ile = tIle[m];
      for (let i = 0; i < ile; i++) {
        const o = n * REK;
        if (o + REK > out.length) return n;
        const cc = tCecha[m * MM + i], h = hash2(J * 32 + i, cc);
        wTas[0] = (J + 0.5) * KM + droga + ((h & 255) / 255 - 0.5) * 2.4; wTas[1] = mBok[i] * 6 + (((h >>> 8) & 255) / 255 - 0.5) * 1.6; wTas[2] = 3 + mWar[i] * hL;
        if (wTas[0] < 0) continue;
        tor.pointFrom(wTas, out, o);
        wTas[0] = Math.max(0, wTas[0] - cofka); tor.pointFrom(wTas, out, o + 3);
        const a = ((h >>> 16) & 255) - 127.5, b = (h >>> 24) - 127.5, c = ((h >>> 4) & 255) - 127.5, d = ((h >>> 12) & 255) - 127.5, l = 1 / Math.sqrt(a * a + b * b + c * c + d * d);
        out[o + 6] = a * l; out[o + 7] = b * l; out[o + 8] = c * l; out[o + 9] = d * l;
        out[o + 10] = cc; out[o + 11] = RODZAJ.tasma;
        n++;
      }
    }
    return n;
  }
  function licz(o) {
    let k = 0; for (let i = 0; i < 16; i++) if (ladunek[i] === LADUNEK.pelny) k += wzor.n;
    let s = 0; for (let m = 0; m < MASZYN; m++) for (let para = 0; para < 2; para++) if (ladunek[nrLok(m, para, maszyny[m].poza[POZA.poziom])] === LADUNEK.sypie) s += skrzynie[m * 2 + para].ile;
    o.kontenery = k; o.sypie = s; o.lot = ciala.count; o.kopiec = krata.count; o.tasma = naTasmie; o.piec = wPiecu; o.weszlo = weszlo;
    return o;
  }
  const L = {};
  const bilans = () => { licz(L); return L.weszlo - (L.kontenery + L.sypie + L.lot + L.kopiec + L.tasma + L.piec); };

  if (zapas > 0) rozbieg(zapas);
  return {
    nr, ruda: ore, krata, ciala, maszyny, skrzynie, ladunek, sol, tor, zasuwa, zdarzenia: zd,
    zaladuj, wyladuj, gotowe, krok, zapiszRuchome, licz, bilans,
    get jedzie() { return jedzie; }, get droga() { return droga; }, get droga0() { return droga0; }, get dostaw() { return dostarczono; }
  };
}

// ---------------------------------------------------------------------------------------------------------- statek
export function utworzStatek() {
  const S = STATEK, K = S.klip, P = new Float64Array(5), e = new Float64Array(4);
  const st = { faza: FAZA.poza, t: 0, x: -S.przylot, vx: 0, ax: 0, klatka: K.zamkniety, kurs: 0 };
  let T = S.przerwa;
  function faza(f) {
    st.faza = f; st.t = 0;
    if (f === FAZA.przylot) T = planBrake(S.przylot, S.vPrzylot, P);
    else if (f === FAZA.sprzeg) T = (K.sprzezony - K.zamkniety) / K.fps / S.tempoSprzegu;
    else if (f === FAZA.burtyOtw || f === FAZA.burtyZam) T = (K.burtaDo - K.burtaOd) / K.fps;
    else if (f === FAZA.wyladunek) T = Infinity;
    else if (f === FAZA.rozprzeg) T = (K.rozprzegDo - K.rozprzegOd) / K.fps / S.tempoSprzegu;
    else if (f === FAZA.odlot) { planRamp(1e9, S.vOdlot, S.aOdlot, S.jOdlot, P); T = P[1] / 2 + S.odlot / P[0]; }
    else T = S.przerwa;
  }
  /** Krok; zwraca fazę, która się zaczęła, albo −1. `koniec` — wyładunek skończony. */
  function krok(dt, koniec) {
    st.t += dt;
    const f = st.faza, u = Math.min(1, st.t / T);
    st.vx = 0; st.ax = 0;
    if (f === FAZA.przylot) { evalBrake(P, st.t, e); st.x = e[0] - S.przylot; st.vx = e[1]; st.ax = e[2]; st.klatka = K.zamkniety; }
    else if (f === FAZA.sprzeg) { st.x = 0; st.klatka = K.zamkniety + u * (K.sprzezony - K.zamkniety); }
    else if (f === FAZA.burtyOtw) st.klatka = K.burtaOd + u * (K.burtaDo - K.burtaOd);
    else if (f === FAZA.wyladunek) st.klatka = K.burtaDo;
    else if (f === FAZA.burtyZam) st.klatka = K.zamykanieOd + u * (K.zamykanieDo - K.zamykanieOd);
    else if (f === FAZA.rozprzeg) st.klatka = K.rozprzegOd + u * (K.rozprzegDo - K.rozprzegOd);
    else if (f === FAZA.odlot) { evalRamp(P, st.t, e); st.x = -e[0]; st.vx = -e[1]; st.ax = -e[2]; st.klatka = K.zamkniety; }
    if (f === FAZA.wyladunek ? !koniec : st.t < T) return -1;
    const n = f === FAZA.odlot ? FAZA.poza : f + 1;
    faza(n);
    return n;
  }
  return { st, krok, faza };
}

// ---------------------------------------------------------------------------------------------------------- nabrzeże
/** Układ tablicy stanu migawki (Float64Array). Maszyna: 9 liczb pozy, kontener: ładunek + sól. */
export const STAN = Object.freeze({
  czas: 0, statekX: 1, klatka: 2, faza: 3, statekV: 4, statekA: 5, kurs: 6, krokMs: 7,
  st: 16, stRozmiar: 128,                                          // blok stanowiska
  droga: 0, droga0: 1, zasuwy: 2, maszyny: 16, ladunek: 64, sol: 80, licz: 96, rozmiar: 16 + 256
});
export const LICZ = Object.freeze(['kontenery', 'sypie', 'lot', 'kopiec', 'tasma', 'piec', 'weszlo']);

export function utworzNabrzeze({ rudy = ['zelazo', 'miedz'], seed = 7, zapas, start = 'przylot' } = {}) {
  const wzor = wzorLadunku(KONTENER.ziaren);
  const st = rudy.map((ruda, nr) => utworzStanowisko({ nr, ruda, seed: seed + nr * 101, wzor, ...(zapas === undefined ? {} : { zapas }) }));
  const statek = utworzStatek();
  let czas = 0;
  function fazaSie(f) {
    if (f === FAZA.przylot) { statek.st.kurs++; for (const s of st) s.zaladuj(); }
    else if (f === FAZA.wyladunek) st.forEach((s, i) => s.wyladuj(0.2 + i * STROJENIE.przesuniecieBurt));
  }
  function krok(dt = KROK) {
    czas += dt;
    let koniec = true;
    for (const s of st) { s.krok(dt); if (!s.gotowe()) koniec = false; }
    const f = statek.krok(dt, koniec && statek.st.t > 0.1);
    if (f >= 0) fazaSie(f);
  }
  const L = {};
  function zapiszStan(o) {
    const q = statek.st;
    o[STAN.czas] = czas; o[STAN.statekX] = q.x; o[STAN.klatka] = q.klatka; o[STAN.faza] = q.faza; o[STAN.statekV] = q.vx; o[STAN.statekA] = q.ax; o[STAN.kurs] = q.kurs;
    for (let i = 0; i < st.length; i++) {
      const b = STAN.st + i * STAN.stRozmiar, s = st[i];
      o[b + STAN.droga] = s.droga; o[b + STAN.droga0] = s.droga0;
      for (let k = 0; k < 8; k++) o[b + STAN.zasuwy + k] = s.zasuwa[k];
      for (let m = 0; m < MASZYN; m++) for (let k = 0; k < POZA.rozmiar; k++) o[b + STAN.maszyny + m * 12 + k] = s.maszyny[m].poza[k];
      for (let k = 0; k < 16; k++) { o[b + STAN.ladunek + k] = s.ladunek[k]; o[b + STAN.sol + k] = s.sol[k]; }
      s.licz(L); for (let k = 0; k < LICZ.length; k++) o[b + STAN.licz + k] = L[LICZ[k]];
    }
    return o;
  }
  if (start === 'przylot') { statek.faza(FAZA.przylot); fazaSie(FAZA.przylot); }
  else if (start === 'wyladunek') { statek.st.kurs = 1; for (const s of st) s.zaladuj(); statek.st.x = 0; statek.faza(FAZA.burtyOtw); }
  return { wzor, st, statek: statek.st, krok, zapiszStan, bilans: () => st.map((s) => s.bilans()), get czas() { return czas; } };
}
export { REC_WORDS, PARA };
