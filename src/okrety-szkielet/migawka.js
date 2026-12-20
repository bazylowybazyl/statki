// Demo „okręt na szkielecie z płytami” — MIGAWKA FIZYKI worker → strona (moduł czysty: bez three i DOM; test w Node).
//
// 12-10 (fizyka w workerze): krok liczy `ScenaSzkieletu` w workerze (`fizyka.worker.js`), strona trzyma drugą
// `ScenaSzkieletu` jako LUSTRO — te same struktury i dane modeli (obraz z nich czyta), ale nigdy nie liczy kroku: po
// każdej paczce kroków dostaje migawkę i wkłada ją w lustro (`zastosujKrok`, `zastosujPaczke`).
// Migawka = dla KAŻDEGO kroku paczki: czas, statystyka, rama M i ciało główne każdego okrętu, postacie drgań, ster dysz,
// taran-bryła, zdarzenia do iskier (ślady styku par, zerwane belki, oderwania i rozbicia płyt); dla CAŁEJ paczki:
// węzły X, stan belek (zerw, plast) okrętów, które się ruszyły, zmieniony zakres póz płyt, zmienione rekordy lotu,
// nowe płyty w locie, liczniki. Bufory typowane (przekazywane bez kopii — `transfer`).
// Wzór dla gry: rozkazy (wejście, taran, strzał, przełączniki) w jedną stronę, migawka stanu w drugą — obraz nie
// czyta stanu fizyki inaczej niż przez lustro.
import { POZA_FLOAT, LOT_FLOAT } from './plyty/plyty.js';
import { SLAD } from './obraz/iskryFizyka.js';
import { zbierzWalke, zastosujWalke } from './walka/migawkaWalki.js';
import { zbierzAi, zastosujAi } from './ai/ai.js';
import { zbierzWnetrznosci, zastosujWnetrznosci } from './wnetrznosci/wnetrznosci.js';
import { zbierzBomby, zastosujBomby } from './walka/bomby.js';
import { zbierzMysliwce, zastosujMysliwce } from './mysliwce/mysliwce.js';

const RAMA = 12, CIALO = 13;    // rama M: pos 3, R 9 (sh i o liczone z pos, R, sh — sh osobno); ciało: pos 3, vel 3, angVel 3, quat 4

/** Krok w workerze → pakiet kroku (po `sc.krok()`). */
export function zbierzKrok(sc, dt) {
  const n = sc.okrety.length, ramy = new Float64Array(n * (RAMA + 6)), ciala = new Float64Array(n * CIALO), drg = new Float64Array(n * 6);
  const zerwane = [], zdarzenia = [], rozbicia = [], ster = [];
  sc.okrety.forEach((ok, i) => {
    const r = ok.model.ramaM, b = ok.model.bodies[0], o = i * (RAMA + 6);
    for (let q = 0; q < 3; q++) ramy[o + q] = r.pos[q];
    for (let q = 0; q < 9; q++) ramy[o + 3 + q] = r.R[q];
    for (let q = 0; q < 3; q++) { ramy[o + 12 + q] = r.sh[q]; ramy[o + 15 + q] = r.o[q]; }
    const c = i * CIALO;
    ciala[c] = b.pos.x; ciala[c + 1] = b.pos.y; ciala[c + 2] = b.pos.z; ciala[c + 3] = b.vel.x; ciala[c + 4] = b.vel.y; ciala[c + 5] = b.vel.z;
    ciala[c + 6] = b.angVel.x; ciala[c + 7] = b.angVel.y; ciala[c + 8] = b.angVel.z; ciala[c + 9] = b.quat.x; ciala[c + 10] = b.quat.y; ciala[c + 11] = b.quat.z; ciala[c + 12] = b.quat.w;
    for (let q = 0; q < 3; q++) { drg[i * 6 + q] = ok.drgania.q[q]; drg[i * 6 + 3 + q] = ok.drgania.qPoprz[q]; }
    zerwane.push(ok.zerwane.length ? Float64Array.from(ok.zerwane) : null);
    zdarzenia.push(ok.stan.zdarzenia.length ? ok.stan.zdarzenia.map((z) => ({ ...z })) : null);
    rozbicia.push(ok.stan.rozbicia.length ? ok.stan.rozbicia.map((z) => ({ ...z })) : null);
    ster.push({ ...ok.ster });
  });
  // ślady styku par (iskry): tylko pary z kontaktem, z id okrętów (pary powstają i znikają w biegu — `swiat/swiatOkretow.js`)
  const slady = [];
  for (const p of sc.pary) if (p.styk.nSladow) slady.push({ a: p.A.id, b: p.B.id, n: p.styk.nSladow, d: p.styk.slady.slice(0, p.styk.nSladow * SLAD) });
  const T = sc.taran, cel = sc.cel;
  return {
    czas: sc.czas, dt, stat: { ...sc.stat }, ramy, ciala, drg, zerwane, zdarzenia, rozbicia, ster, slady,
    sladyTaranu: T.aktywny && cel.styk.nSladow ? { n: cel.styk.nSladow, d: cel.styk.slady.slice(0, cel.styk.nSladow * SLAD) } : null,
    taran: { aktywny: T.aktywny, pos: [T.pos[0], T.pos[1], T.pos[2]], yaw: T.yaw, v: [T.v[0], T.v[1]] },
    sterDysz: sc.sterDysz ? { ...sc.sterDysz } : null,
    walka: zbierzWalke(sc),
    // AGENT (krok 5 — AI): strona, AI wł., tryb, cel, odległość na okręt (`ai/ai.js`); lustro: `ok.strona`, `ok.aiStan`
    ai: sc.ai ? zbierzAi(sc) : null,
    // AGENT (wnętrzności): stan rdzeni i silników na okręt, zdarzenia kroku (wybuch reaktora, śmierć, silnik…) — lustro:
    // `ok.wnStan`, `ok.zniszczony`, `sc.wnetrznosci.zdKroku`
    wn: sc.wnetrznosci ? zbierzWnetrznosci(sc) : null,
    // AGENT (bomby): bomby w locie, wybuchy kroku, przeładowanie gracza, wynik zrzutu — lustro: `sc.bomby.lustro`
    bomby: sc.bomby ? zbierzBomby(sc) : null,
    // AGENT (myśliwce): maszyny w locie, zdarzenia (start, lądowanie, śmierć), stan eskadr gracza — lustro: `sc.mysliwce.lustro`
    mysliwce: sc.mysliwce ? zbierzMysliwce(sc) : null,
    // AGENT (krok 2 — napęd): stan automatu napędu gracza (worker) — lustro strony trzyma go w `napedStan`
    naped: sc.naped ? sc.naped.migawka() : null,
    atmosfera: sc.planeta21?.aktywna && !sc.gracz?.zniszczony ? { ...sc.planeta21.stan } : null
  };
}

/**
 * Koniec paczki w workerze → stan zbiorczy (od ostatniej paczki). `znane` — pamięć workera (ile płyt w locie wysłano).
 * Zwraca { paczka, transfer } — bufory do przekazania bez kopii.
 */
export function zbierzPaczke(sc, znane, pelna = false) {
  const transfer = [], okrety = [];
  if (!(znane.wolne instanceof Map)) znane.wolne = new Map();
  if (!znane.stan) znane.stan = new Map();
  sc.okrety.forEach((ok, i) => {
    const st = ok.stan, w = { id: ok.id };
    if (pelna || ok.liniaBrudna || ok.brylyBrudne) {
      w.X = Float64Array.from(ok.X); w.zerw = Uint8Array.from(ok.zerw); w.plast = Float32Array.from(ok.plast); w.czesc = Uint8Array.from(ok.czescWezla);
      transfer.push(w.X.buffer, w.zerw.buffer, w.plast.buffer, w.czesc.buffer);
      ok.liniaBrudna = false; ok.brylyBrudne = false;
    }
    const z = st.wezBrud([0, 0]);
    if (pelna) { z[0] = 0; z[1] = st.n; }
    if (z[1] > z[0]) { w.pozaLo = z[0]; w.poza = st.poza.slice(z[0] * POZA_FLOAT, z[1] * POZA_FLOAT); transfer.push(w.poza.buffer); }
    st.wezLotBrud((lista, n, wszystko) => {
      if (pelna || wszystko) { w.lotWszystko = st.lot.slice(); transfer.push(w.lotWszystko.buffer); return; }
      if (!n) return;
      w.lotO = Int32Array.from(lista.subarray(0, n)); w.lot = new Float32Array(n * LOT_FLOAT);
      for (let k = 0; k < n; k++) w.lot.set(st.lot.subarray(w.lotO[k] * LOT_FLOAT, (w.lotO[k] + 1) * LOT_FLOAT), k * LOT_FLOAT);
      transfer.push(w.lotO.buffer, w.lot.buffer);
    });
    const od = pelna ? 0 : (znane.wolne.get(ok.id) || 0);
    if (st.wolne.length > od) w.wolne = st.wolne.slice(od);
    w.wolneOd = od;
    znane.wolne.set(ok.id, st.wolne.length);
    // stan płyt tylko po zmianie (oderwania, rozbicia) — przy 30 okrętach pełna kopia co paczkę to ~100 kB
    const zs = st.licz.oderwane * 65536 + st.licz.rozbite;
    if (pelna || znane.stan.get(ok.id) !== zs) { w.stanPlyt = Uint8Array.from(st.stan); transfer.push(w.stanPlyt.buffer); znane.stan.set(ok.id, zs); }
    w.licz = { ...st.licz }; w.tBazy = st.tBazy; w.kotwica = [st.kotwica[0], st.kotwica[1], st.kotwica[2]]; w.kotwicaUst = st.kotwicaUst;
    w.zerwLicz = ok.zerwLicz; w.dzialajacy = ok.dzialajacy; w.wrakPowod = ok.wrakPowod; w.mnoznikStab = ok.mnoznikStab;
    w.ciala = ok.model.bodies.length; w.czesci = ok.model.czesci().length; w.aktywne = ok.model.aktywne(); w.ostatniStyk = ok.ostatniStyk ?? null;
    okrety.push(w);
  });
  return {
    paczka: { okrety, ped: sc.ped(), bryly: { ...sc.bryly.licz }, ustawienia: { trybKukiel: sc.trybKukiel, trybStabilizatorow: sc.trybStabilizatorow, sprezystosc: !!sc.sprezystosc, zderzeniaOdlamkow: sc.zderzeniaOdlamkow, trybTaranu: sc.trybTaranu,
      trybZgniotu: sc.trybZgniotu, masy: sc.masy, szkielet: sc.szkielet }, zStartu: sc.zStartu },
    transfer
  };
}

/** Strona: pakiet kroku → lustro (przed obrazem tego kroku: iskry, zapis ram obrazu). */
export function zastosujKrok(sc, k) {
  sc.czas = k.czas;
  if (k.naped !== undefined) sc.napedStan = k.naped;     // AGENT (krok 2 — napęd): stan automatu napędu (tylko odczyt)
  sc.atmosfera = k.atmosfera;
  Object.assign(sc.stat, k.stat);
  sc.okrety.forEach((ok, i) => {
    const r = ok.model.ramaM, o = i * (RAMA + 6);
    for (let q = 0; q < 3; q++) r.pos[q] = k.ramy[o + q];
    for (let q = 0; q < 9; q++) r.R[q] = k.ramy[o + 3 + q];
    for (let q = 0; q < 3; q++) { r.sh[q] = k.ramy[o + 12 + q]; r.o[q] = k.ramy[o + 15 + q]; }
    const b = ok.model.bodies[0], c = i * CIALO;
    b.pos.x = k.ciala[c]; b.pos.y = k.ciala[c + 1]; b.pos.z = k.ciala[c + 2]; b.vel.x = k.ciala[c + 3]; b.vel.y = k.ciala[c + 4]; b.vel.z = k.ciala[c + 5];
    b.angVel.x = k.ciala[c + 6]; b.angVel.y = k.ciala[c + 7]; b.angVel.z = k.ciala[c + 8]; b.quat.x = k.ciala[c + 9]; b.quat.y = k.ciala[c + 10]; b.quat.z = k.ciala[c + 11]; b.quat.w = k.ciala[c + 12];
    b._rotTick = -1;
    for (let q = 0; q < 3; q++) { ok.drgania.q[q] = k.drg[i * 6 + q]; ok.drgania.qPoprz[q] = k.drg[i * 6 + 3 + q]; }
    ok.zerwane = k.zerwane[i] ? Array.from(k.zerwane[i]) : [];
    ok.stan.zdarzenia = k.zdarzenia[i] || [];
    ok.stan.rozbicia = k.rozbicia[i] || [];
    Object.assign(ok.ster, k.ster[i]);
  });
  zastosujSlady(sc, k.slady);
  if (sc.cel) { if (k.sladyTaranu) { sc.cel.styk.nSladow = k.sladyTaranu.n; wlozSlady(sc.cel.styk, k.sladyTaranu.d); } else sc.cel.styk.nSladow = 0; }
  const T = sc.taran;
  T.aktywny = k.taran.aktywny; T.pos[0] = k.taran.pos[0]; T.pos[1] = k.taran.pos[1]; T.pos[2] = k.taran.pos[2]; T.yaw = k.taran.yaw; T.v[0] = k.taran.v[0]; T.v[1] = k.taran.v[1];
  if (k.sterDysz && sc.sterDysz) Object.assign(sc.sterDysz, k.sterDysz);
  if (k.walka) zastosujWalke(sc, k.walka);
  if (k.ai) zastosujAi(sc, k.ai);
  if (k.wn) zastosujWnetrznosci(sc, k.wn);
  if (k.bomby !== undefined) zastosujBomby(sc, k.bomby);
  if (k.mysliwce !== undefined) zastosujMysliwce(sc, k.mysliwce);
}

/**
 * Ślady styku par w lustrze: para po kluczu id (lustro nie liczy par — brakująca dostaje zastępczy wpis z samym śladem;
 * iskry obrazu czytają `p.styk.slady` / `nSladow`).
 */
// ślady do tablicy styku (prawdziwy styk lustra dema — w miejscu, gdy się mieści; zastępczy — podmiana)
function wlozSlady(styk, d) { if (styk.slady && styk.slady.length >= d.length) styk.slady.set(d); else styk.slady = d; }

function zastosujSlady(sc, slady) {
  for (const p of sc.pary) p.styk.nSladow = 0;
  if (!slady || !slady.length) return;
  const M = sc._paryMapa || (sc._paryMapa = new Map());
  let nowa = false;
  for (const s of slady) {
    const key = s.a < s.b ? s.a * 1048576 + s.b : s.b * 1048576 + s.a;
    let p = M.get(key);
    if (!p) {
      const A = sc.okrety.find((o) => o.id === s.a), B = sc.okrety.find((o) => o.id === s.b);
      if (!A || !B) continue;
      p = { A, B, klucz: key, styk: { slady: s.d, nSladow: 0 } };
      M.set(key, p); nowa = true;
    }
    p.styk.slady = s.d; p.styk.nSladow = s.n;
  }
  if (nowa) sc.pary = [...M.values()].sort((x, y) => x.klucz - y.klucz);
}

/** Strona: stan zbiorczy paczki → lustro (węzły, belki, pozy i rekordy lotu płyt, płyty w locie, liczniki). */
export function zastosujPaczke(sc, P) {
  sc.okrety.forEach((ok, i) => {
    const w = P.okrety[i], st = ok.stan;
    if (w.X) { ok.X.set(w.X); ok.zerw.set(w.zerw); ok.plast.set(w.plast); ok.czescWezla.set(w.czesc); ok.liniaBrudna = true; ok.brylyBrudne = true; }
    if (w.poza) { st.poza.set(w.poza, w.pozaLo * POZA_FLOAT); st._brud(w.pozaLo); st._brud(w.pozaLo + w.poza.length / POZA_FLOAT - 1); }
    if (w.lotWszystko) { st.lot.set(w.lotWszystko); st.lotWszystko = true; }
    else if (w.lotO) for (let k = 0; k < w.lotO.length; k++) {
      const o = w.lotO[k];
      st.lot.set(w.lot.subarray(k * LOT_FLOAT, (k + 1) * LOT_FLOAT), o * LOT_FLOAT);
      if (!st._lotZnak[o]) { st._lotZnak[o] = 1; st.lotBrud[st.lotBrudN++] = o; }
    }
    if (w.wolneOd === 0) st.wolne.length = 0;
    if (w.wolne) for (const o of w.wolne) st.wolne.push(o);
    if (w.stanPlyt) st.stan.set(w.stanPlyt);
    Object.assign(st.licz, w.licz); st.tBazy = w.tBazy; st.kotwica[0] = w.kotwica[0]; st.kotwica[1] = w.kotwica[1]; st.kotwica[2] = w.kotwica[2]; st.kotwicaUst = w.kotwicaUst;
    ok.zerwLicz = w.zerwLicz; ok.dzialajacy = w.dzialajacy; ok.wrakPowod = w.wrakPowod; ok.mnoznikStab = w.mnoznikStab; ok.ostatniStyk = w.ostatniStyk ?? undefined;
    ok.zdalne = { ciala: w.ciala, czesci: w.czesci, aktywne: w.aktywne };
  });
  sc.zdalne = { ped: P.ped, bryly: P.bryly };
  Object.assign(sc.bryly.licz, P.bryly);
  Object.assign(sc, P.ustawienia);
  if (P.zStartu !== undefined) sc.zStartu = P.zStartu;
}
