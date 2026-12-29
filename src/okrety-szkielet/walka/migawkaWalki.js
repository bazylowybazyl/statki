// NOWA GRA (krok 3) — MIGAWKA WALKI worker → strona (moduł czysty: bez three, DOM i okna). Wołana z `migawka.js`.
//
// Na KAŻDY krok: pociski w locie (tablice: serial, broń, rodzaj, pozycja f64, prędkość, prędkość odziedziczona, wiek),
// wieże każdego okrętu (kurs, pochylenie, żywa, przeładowanie, błąd celowania, cel wieży PD, energia i amunicja — w kolejności `sc.okrety`; okręt bez wież
// — null), zdarzenia kroku (strzały `ZD_STRZAL`, trafienia `ZD_TRAF` — płaskie Float64Array). Bez obiektu na pocisk.
// Lustro (`zastosujWalke`) wkłada to w `sc.walka` strony (te same pola co w workerze: `n`, `px`…) i w `ok.walka`
// okrętów (`WiezeOkretu`: tablice + poprzedni kurs i pochylenie do interpolacji obrazu); zdarzenia kroku — `walka.zd`.
import { ZD_STRZAL, ZD_TRAF } from './walka.js';
import { ZD_ODLAMEK, ZD_WODA } from './wodaPlanety.js';
import { zbierzTarcze, zastosujTarcze, buforyTarcz } from '../tarcze/migawkaTarcz.js';

/** Worker: walka po kroku → pakiet (tablice nowe — do przekazania bez kopii). */
export function zbierzWalke(sc) {
  const W = sc.walka;
  if (!W) return null;
  const n = W.n;
  const pos = new Float64Array(n * 3), vel = new Float32Array(n * 3), ivel = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = W.px[i]; pos[i * 3 + 1] = W.py[i]; pos[i * 3 + 2] = W.pz[i];
    vel[i * 3] = W.vx[i]; vel[i * 3 + 1] = W.vy[i]; vel[i * 3 + 2] = W.vz[i];
    ivel[i * 3] = W.ivx[i]; ivel[i * 3 + 1] = W.ivy[i]; ivel[i * 3 + 2] = W.ivz[i];
  }
  const wieze = sc.okrety.map((ok) => {
    const w = ok.walka;
    if (!w || !w.n) return null;
    return { yaw: w.yaw.slice(), pitch: w.pitch.slice(), zyje: w.zyje.slice(), przel: w.przel.slice(), blad: w.blad.slice(), salwa: w.salwa.slice(),
      ladowanie: w.ladowanie.slice(),
      // automat (`automat.js`): cel wieży, maska grup, ostatnia salwa w cele
      celA: w.celA.slice(), auto: w.autoMaska, salwaNr: w.salwaNr, salwaCele: w.salwaCele, salwaWyrz: w.salwaWyrz,
      // skupienie ognia: okręt, w którego część biją wieże i rakiety (−1 — brak albo część padła)
      skup: w.skupCel,
      // obrona punktowa (`obronaPunktowa.js`): cel wieży PD (slot małego celu, −1 brak), obrona okrętu działa
      pd: w.pd ? w.pd.cel.slice() : null, pdAkt: w.pd ? w.pd.aktywna : false,
      // zasoby (`zasoby.js`): akumulator, moc reaktora i salwy w wyrzutniach
      energia: w.zasoby.energia, moc: w.zasoby.moc, amunicja: w.zasoby.amunicja.slice() };
  });
  return {
    // tarcze (`tarcze/migawkaTarcz.js`): stan na okręt, przełącznik, zdarzenia pola, bity dziur po zmianie
    ...zbierzTarcze(sc, W),
    n, serial: W.serial.slice(0, n), bron: W.bron.slice(0, n), rodzaj: W.rodzaj.slice(0, n), wiek: W.wiek.slice(0, n), pos, vel, ivel,
    // strona pocisku (`stronaP`, indeks `indeksStrony`) — obraz bomb i rakiet maszyn w barwie strony
    stronaP: W.stronaP.slice(0, n),
    strzaly: W.strzaly.slice(0, W.nStrzalow * ZD_STRZAL), trafienia: W.trafienia.slice(0, W.nTrafien * ZD_TRAF),
    // pociski i wiązki w wodzie planety (`wodaPlanety.js`) — tylko gdy są
    woda: W.nWody ? W.wodaZd.slice(0, W.nWody * ZD_WODA) : null,
    odlamkiWody: W.odlamkiWody.n ? W.odlamkiWody.zd.slice(0, W.odlamkiWody.n * ZD_ODLAMEK) : null,
    wieze, licz: { ...W.licz },
    // obrona punktowa: tryb przełącznika, pociski PD w locie, małe cele w rejestrze
    pdTryb: W.pdTryb, nPd: W.nPd, male: W.male.ile,
    // nastawy zasięgu (`bronie.js`) — tylko po zmianie (rozkaz `nastawyWalki`, nowa `Walka` po resecie): lustro ma te same
    nastawy: W._nastawyWyslane !== W.nastawy ? (W._nastawyWyslane = W.nastawy) : null
  };
}

/** Strona: pakiet walki → lustro (`sc.walka`, `ok.walka`). */
export function zastosujWalke(sc, k) {
  const W = sc.walka;
  if (!W || !k) return;
  const n = Math.min(k.n, W.px.length);
  W.n = n;
  for (let i = 0; i < n; i++) {
    W.px[i] = k.pos[i * 3]; W.py[i] = k.pos[i * 3 + 1]; W.pz[i] = k.pos[i * 3 + 2];
    W.vx[i] = k.vel[i * 3]; W.vy[i] = k.vel[i * 3 + 1]; W.vz[i] = k.vel[i * 3 + 2];
    W.ivx[i] = k.ivel[i * 3]; W.ivy[i] = k.ivel[i * 3 + 1]; W.ivz[i] = k.ivel[i * 3 + 2];
  }
  if (k.stronaP) W.stronaP.set(k.stronaP.subarray(0, n));
  W.serial.set(k.serial.subarray(0, n)); W.bron.set(k.bron.subarray(0, n)); W.rodzaj.set(k.rodzaj.subarray(0, n)); W.wiek.set(k.wiek.subarray(0, n));
  W.zd = { strzaly: k.strzaly, nStrzalow: k.strzaly.length / ZD_STRZAL, trafienia: k.trafienia, nTrafien: k.trafienia.length / ZD_TRAF, tarcze: null, nTarcz: 0, woda: k.woda || null, nWody: k.woda ? k.woda.length / ZD_WODA : 0 };
  W.zd.odlamkiWody = k.odlamkiWody ?? null;
  zastosujTarcze(sc, W, k);
  Object.assign(W.licz, k.licz);
  if (k.nastawy) W.ustawNastawy(k.nastawy);
  if (k.pdTryb) W.ustawObrone(k.pdTryb);
  W.nPd = k.nPd | 0; W.maleIle = k.male | 0;
  sc.okrety.forEach((ok, i) => {
    const w = k.wieze[i];
    if (!w) return;
    const T = W.wiezeOkretu(ok);
    if (!T.yawPoprz) { T.yawPoprz = new Float32Array(T.n); T.pitchPoprz = new Float32Array(T.n); T.yawPoprz.set(w.yaw); T.pitchPoprz.set(w.pitch); }
    else { T.yawPoprz.set(T.yaw); T.pitchPoprz.set(T.pitch); }
    T.yaw.set(w.yaw); T.pitch.set(w.pitch); T.zyje.set(w.zyje); T.przel.set(w.przel); T.blad.set(w.blad); T.salwa.set(w.salwa);
    if (w.ladowanie) T.ladowanie.set(w.ladowanie);
    if (w.celA) T.celA.set(w.celA);
    if (w.auto !== T.autoMaska) { T.autoMaska = w.auto | 0; for (let g = 0; g < T.auto.length; g++) T.auto[g] = (T.autoMaska >> g) & 1; }
    T.salwaNr = w.salwaNr | 0; T.salwaCele = w.salwaCele | 0; T.salwaWyrz = w.salwaWyrz | 0;
    T.skupCel = w.skup ?? -1;
    if (w.pd && T.pd) { T.pd.cel.set(w.pd); T.pd.aktywna = !!w.pdAkt; }
    if (w.amunicja) { T.zasoby.energia = w.energia; T.zasoby.moc = w.moc; T.zasoby.amunicja.set(w.amunicja); }
  });
}

/** Bufory pakietu walki do `transfer`. */
export function buforyWalki(k, out) {
  if (!k) return out;
  if (k.stronaP) out.push(k.stronaP.buffer);
  if (k.woda) out.push(k.woda.buffer);
  if (k.odlamkiWody) out.push(k.odlamkiWody.buffer);
  out.push(k.serial.buffer, k.bron.buffer, k.rodzaj.buffer, k.wiek.buffer, k.pos.buffer, k.vel.buffer, k.ivel.buffer, k.strzaly.buffer, k.trafienia.buffer);
  return buforyTarcz(k, out);
}
