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
import { powerAllowsEngines } from '../game/shipPower.js';
import { engineThrustScale } from '../game/engineIgnition.js';
import { SLAD } from './obraz/iskryFizyka.js';
import { zbierzWalke, zastosujWalke } from './walka/migawkaWalki.js';
import { zbierzAi, zastosujAi } from './ai/ai.js';
import { zbierzWnetrznosci, zastosujWnetrznosci } from './wnetrznosci/wnetrznosci.js';
import { zbierzPodglad, zbierzUszkodzenia } from './wnetrznosci/strefy.js';
import { zbierzBomby, zastosujBomby } from './walka/bomby.js';
import { zbierzMysliwce, zastosujMysliwce } from './mysliwce/mysliwce.js';
import { zbierzTor } from './naped/tor.js';
import { zbierzDok } from './dok/dok.js';
import { zastosujZdarzeniaRingu } from './ring/stan.js';
import { migawkaStykow, zastosujStyki } from './fizyka/zdarzeniaStyku.js';
import { ustawBron } from './dok/uzbrojenie.js';
import { zbierzSpadki } from './spadanie.js';

const RAMA = 18 + 7, CIALO = 13;    // rama M: pos 3, R 9, sh 3, o 3, zasilanie 3 i silniki 4; ciało: pos 3, vel 3, angVel 3, quat 4

/** Krok w workerze → pakiet kroku (po `sc.krok()`). */
export function zbierzKrok(sc, dt, zOsrodkiem = true) {
  const n = sc.okrety.length, ramy = new Float64Array(n * RAMA), ciala = new Float64Array(n * CIALO), drg = new Float64Array(n * 6);
  const zerwane = [], zdarzenia = [], rozbicia = [], ster = [];
  let deimos = null, superlaser = null;
  sc.okrety.forEach((ok, i) => {
    if (ok.deimos?.brud) {
      (deimos ??= []).push(i, { ...ok.deimos.stan });
      ok.deimos.brud = false;
    }
    if (ok.superlaser?.brud) {
      (superlaser ??= []).push(i, { ...ok.superlaser.stan });
      ok.superlaser.brud = false;
    }
    const r = ok.model.ramaM, b = ok.model.bodies[0], o = i * RAMA;
    for (let q = 0; q < 3; q++) ramy[o + q] = r.pos[q];
    for (let q = 0; q < 9; q++) ramy[o + 3 + q] = r.R[q];
    for (let q = 0; q < 3; q++) { ramy[o + 12 + q] = r.sh[q]; ramy[o + 15 + q] = r.o[q]; }
    const p = ok.shipPower, e = ok.engineIgn;
    ramy[o + 18] = p.state; ramy[o + 19] = p.t; ramy[o + 20] = p.serial;
    ramy[o + 21] = e.state; ramy[o + 22] = e.t; ramy[o + 23] = e.serial; ramy[o + 24] = e.hot ? 1 : 0;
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
  // ślady styku ze ścianą ringu tą samą drogą: druga strona pary to 0 (okręty mają id od 1), więc iskry rysuje ten sam kod
  if (sc.ring) for (const ok of sc.okrety) if (ok.ring !== null && ok.ring.nSladow) slady.push({ a: ok.id, b: 0, n: ok.ring.nSladow, d: ok.ring.slady.slice(0, ok.ring.nSladow * SLAD) });
  const T = sc.taran, cel = sc.cel;
  // Praca napędu z tego samego kroku co dysze manewrowe, także przy sterowaniu autopilota.
  // W locie kinematycznym automat omija krokLotu, więc jego ostatnie stery już nie obowiązują.
  const lot = sc.gracz && !sc.gracz.zniszczony && !sc.naped?.wyj?.kinematyka && !sc.tor?.trzyma && !sc.tor?.prowadzi && !sc.dok?.faza &&
    powerAllowsEngines(sc.gracz) && engineThrustScale(sc.gracz) > 0 ? sc.lot : null;
  return {
    czas: sc.czas, dt, stat: { ...sc.stat }, ramy, ciala, drg, zerwane, zdarzenia, rozbicia, ster, slady,
    sladyTaranu: T.aktywny && cel.styk.nSladow ? { n: cel.styk.nSladow, d: cel.styk.slady.slice(0, cel.styk.nSladow * SLAD) } : null,
    taran: { aktywny: T.aktywny, pos: [T.pos[0], T.pos[1], T.pos[2]], yaw: T.yaw, v: [T.v[0], T.v[1]] },
    // obrót kadłuba gracza: stabilizacja (L), powrót do płaszczyzny (Home), tryb A/B — lustro: `sc.stabilizacja`,
    // `sc.powrotPlaszczyzny`, `sc.trybObrotu` (kokpit)
    stab: sc.stabilizacja !== false, powrot: !!sc.powrotPlaszczyzny, trybObrotu: sc.trybObrotu || 'dysze',
    // poziom walki (`poziom.js`) i horyzont planety, z którego kamera ma „górę” (`horyzont.js`); lustro: `sc.poziom`, `sc.horyzontStan`
    poziom: sc.poziom ?? 0, horyzont: sc.horyzont?.k ? { id: sc.horyzont.k.id ?? 'planeta21', t: sc.horyzont.t } : null,
    sterDysz: sc.sterDysz ? { ...sc.sterDysz,
      glowny: lot ? lot.ciagGlowny * lot.ciag : 0, obroty: lot?.naped?.rpm ?? 0,
      dopalacz: !!lot?.dopalacz, hamowanie: lot?.hamulec ? lot.ciag : 0,
      rewers: sc.lot?.rewers ?? 0, wstecz: lot?.ciagWstecz ?? 0      // osłony silników i gaz do przodu (`ciagWsteczny.js`)
    } : null,
    walka: zbierzWalke(sc),
    // AGENT (krok 5 — AI): strona, AI wł., tryb, cel, odległość na okręt (`ai/ai.js`); lustro: `ok.strona`, `ok.aiStan`
    ai: sc.ai ? zbierzAi(sc) : null,
    // AGENT (wnętrzności): stan rdzeni i silników na okręt, zdarzenia kroku (wybuch reaktora, śmierć, silnik…) — lustro:
    // `ok.wnStan`, `ok.zniszczony`, `sc.wnetrznosci.zdKroku`
    wn: sc.wnetrznosci ? zbierzWnetrznosci(sc) : null,
    // AGENT (bomby): bomby w locie, wybuchy kroku, przeładowanie gracza, wynik zrzutu — lustro: `sc.bomby.lustro`
    bomby: sc.bomby ? zbierzBomby(sc) : null,
    superbron: sc.superbronie?.migawka() ?? null, deimos, superlaser,
    // pierścienie planety: zdarzenia brył z tego kroku (numerowane) albo null; lustro: `sc.pierscienie` (`zbite`, `wersja`, `zdarzenia`)
    pierscienie: sc.pierscienie?.migawka() ?? null,
    // ściany ringu: uderzenia, tarcie, zgniot i pociski z tego kroku (`ring/stan.js`: `ZD_RINGU`, `TYP_RINGU`) albo null; lustro: `sc.zdarzeniaRingu`
    ring: sc.ring?.migawka() ?? null,
    // zderzenia i tarcie okręt–okręt z tego kroku (`fizyka/zdarzeniaStyku.js`: `ZD_STYKU`) albo null; lustro: `sc.zdarzeniaStyku`
    styki: migawkaStykow(sc),
    // nowe dziury w płytach (`plyty/dziury.js`, rekord `ZD_DZIURY`) albo null; lustro: `sc.noweDziury`. Wynik rozkazu ich nie zabiera
    dziury: zOsrodkiem ? sc.lam?.migawka() ?? null : null,
    // nowe cięcia gorącą wiązką (`walka/rzaz.js`, rekord `ZD_RZAZU`) albo null; lustro: `sc.noweRzazy`
    rzazy: zOsrodkiem ? sc.lam?.migawkaRzazow() ?? null : null,
    // statki w ringu: poprawki wobec wzoru i zdarzenia (rozbicie, styk) albo null; lustro: `sc.ruchRingu` (`poprawki`, `zdarzenia`)
    ruchRingu: sc.ruchRingu?.migawka() ?? null,
    // grunt i woda, które ustąpiły pod kadłubem (`osrodek/`): zmienione prostokąty pola i wyrzut; lustro: `sc.osrodek`. Wynik rozkazu
    // go nie zabiera (`zOsrodkiem`), bo strona czyta pole tylko w haku kroku: po F9 zostawałby krater-widmo
    osrodek: zOsrodkiem ? sc.planeta21?.osrodek?.pakuj() ?? null : null,
    // AGENT (myśliwce): maszyny w locie, zdarzenia (start, lądowanie, śmierć), stan eskadr gracza — lustro: `sc.mysliwce.lustro`
    mysliwce: sc.mysliwce ? zbierzMysliwce(sc) : null,
    // AGENT (krok 2 — napęd): stan automatu napędu gracza (worker) — lustro strony trzyma go w `napedStan`
    naped: sc.naped ? sc.naped.migawka() : null,
    // okręty spadające na planetę (`spadanie.js`): wysokość, napór, żar i największe części; lustro: `sc.spadki`
    spadki: zbierzSpadki(sc),
    atmosfera: sc.planeta21?.aktywna && (!sc.gracz?.zniszczony || sc.planeta21.stan.rozbity) ? { ...sc.planeta21.stan } : null,
    // ograniczenie prędkości w stoczni wojskowej, pole tylko w jej strefie; lustro: `sc.limitPredkosci`
    ...(sc.limitPredkosci ? { limitV: sc.limitPredkosci } : null),
    // jazda po torze szybkiego ruchu (`naped/tor.js`), pole tylko w grze z torem; lustro: `sc.torStan`
    ...(sc.tor ? { tor: zbierzTor(sc.tor) } : null),
    // dok okrętu (`dok/dok.js`), pole tylko w grze z dokiem; lustro: `sc.dokStan`, zmiany broni idą też w wieże lustra
    ...(sc.dok ? { dok: zbierzDok(sc), paliwo: sc.gracz?.paliwo ? [sc.gracz.paliwo.ile, sc.gracz.paliwo.maks] : null, ...(sc.dok.oddane ? { dokBron: sc.dok.oddane } : null) } : null)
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
  if (!znane.wersje) znane.wersje = new Map();
  sc.okrety.forEach((ok, i) => {
    const st = ok.stan, w = { id: ok.id };
    if (pelna || ok.liniaBrudna || ok.brylyBrudne) {
      w.X = Float64Array.from(ok.X); w.zerw = Uint8Array.from(ok.zerw); w.plast = Float32Array.from(ok.plast); w.czesc = Uint8Array.from(ok.czescWezla);
      transfer.push(w.X.buffer, w.zerw.buffer, w.plast.buffer, w.czesc.buffer);
      ok.liniaBrudna = false; ok.brylyBrudne = false;
    }
    // Pierwsza wyrwa lub domknięcie kadłuba w doku. Odśwież także te grodzie,
    // których mocowania nawet nie drgnęły. W zwykłej paczce zostaje lista zmian.
    if (!pelna && st.grodzieOd < st.n && !!znane.wolne.get(ok.id) !== !!st.wolne.length) {
      for (let o = st.grodzieOd; o < st.n; o++) st._brud(o);
    }
    const lo = pelna ? 0 : st.brudLo, hi = pelna ? st.n : st.brudHi, n = st.brudN;
    if (hi > lo) {
      // Rozproszone zmiany: wspólny bufor rekordów i indeksów. Dla gęstych szybsza jest jedna kopia.
      if (!pelna && n * 3 < hi - lo) {
        const buf = new ArrayBuffer(n * (POZA_FLOAT + 1) * 4);
        const P = w.poza = new Float32Array(buf, 0, n * POZA_FLOAT);
        const O = w.pozaO = new Uint32Array(buf, P.byteLength, n);
        let k = 0;
        for (let o = lo; o < hi; o++) if (st.brudne[o]) {
          O[k] = o;
          for (let j = 0; j < POZA_FLOAT; j++) P[k * POZA_FLOAT + j] = st.poza[o * POZA_FLOAT + j];
          k++;
        }
      } else {
        w.pozaLo = lo;
        w.poza = st.poza.slice(lo * POZA_FLOAT, hi * POZA_FLOAT);
      }
      transfer.push(w.poza.buffer);
      st.wezBrud();
    }
    st.wezLotBrud((lista, n, wszystko) => {
      if (pelna || wszystko) { w.lotWszystko = st.lot.slice(); transfer.push(w.lotWszystko.buffer); return; }
      if (!n) return;
      w.lotO = Int32Array.from(lista.subarray(0, n)); w.lot = new Float32Array(n * LOT_FLOAT);
      for (let k = 0; k < n; k++) w.lot.set(st.lot.subarray(w.lotO[k] * LOT_FLOAT, (w.lotO[k] + 1) * LOT_FLOAT), k * LOT_FLOAT);
      transfer.push(w.lotO.buffer, w.lot.buffer);
    });
    // płyta zamontowana w doku znika z listy, więc cała lista idzie od nowa
    const od = pelna || (znane.wersje.get(ok.id) || 0) !== st.wersjaWolnych ? 0 : (znane.wolne.get(ok.id) || 0);
    znane.wersje.set(ok.id, st.wersjaWolnych);
    if (st.wolne.length > od) w.wolne = st.wolne.slice(od);
    w.wolneOd = od;
    znane.wolne.set(ok.id, st.wolne.length);
    // stan płyt tylko po zmianie (oderwania, rozbicia) — przy 30 okrętach pełna kopia co paczkę to ~100 kB
    const zs = st.wersjaStanu * 4294967296 + st.licz.oderwane * 65536 + st.licz.rozbite;
    if (pelna || znane.stan.get(ok.id) !== zs) { w.stanPlyt = Uint8Array.from(st.stan); transfer.push(w.stanPlyt.buffer); znane.stan.set(ok.id, zs); }
    w.licz = { ...st.licz }; w.tBazy = st.tBazy; w.kotwica = [st.kotwica[0], st.kotwica[1], st.kotwica[2]]; w.kotwicaUst = st.kotwicaUst;
    w.zerwLicz = ok.zerwLicz; w.dzialajacy = ok.dzialajacy; w.wrakPowod = ok.wrakPowod; w.mnoznikStab = ok.mnoznikStab;
    // uszkodzenia okrętu gracza (strefy nośności, HP płyt) — hologram kokpitu; rzadko i tylko po zmianie (`wnetrznosci/strefy.js`)
    if (ok === sc.gracz) { const u = zbierzUszkodzenia(sc, pelna); if (u) { w.uszkodzenia = u; transfer.push(u.buffer); } }
    else if (ok.id === sc.podglad) { const u = zbierzPodglad(sc, ok, pelna); if (u) { w.uszkodzenia = u; transfer.push(u.buffer); } }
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
  if (k.poziom !== undefined) sc.poziom = k.poziom;
  sc.horyzontStan = k.horyzont ?? null;
  sc.spadki = k.spadki ?? null;
  sc.torStan = k.tor ?? null;
  sc.dokStan = k.dok ?? null;
  if (k.paliwo && sc.gracz) { const P = sc.gracz.paliwo ??= { ile: 0, maks: 0 }; P.ile = k.paliwo[0]; P.maks = k.paliwo[1]; }
  sc.limitPredkosci = k.limitV ?? 0;
  const zmianyBroni = k.dokBron ?? k.dok?.wymiana?.zmiany;
  if (zmianyBroni && sc.gracz) { sc.walka.wiezeOkretu(sc.gracz); for (const [i, id] of zmianyBroni) ustawBron(sc.gracz, i, id); }
  sc.osrodek = k.osrodek ?? null;
  Object.assign(sc.stat, k.stat);
  sc.okrety.forEach((ok, i) => {
    const r = ok.model.ramaM, o = i * RAMA;
    for (let q = 0; q < 3; q++) r.pos[q] = k.ramy[o + q];
    for (let q = 0; q < 9; q++) r.R[q] = k.ramy[o + 3 + q];
    for (let q = 0; q < 3; q++) { r.sh[q] = k.ramy[o + 12 + q]; r.o[q] = k.ramy[o + 15 + q]; }
    const p = ok.shipPower, e = ok.engineIgn;
    p.state = k.ramy[o + 18]; p.t = k.ramy[o + 19]; p.serial = k.ramy[o + 20];
    e.state = k.ramy[o + 21]; e.t = k.ramy[o + 22]; e.serial = k.ramy[o + 23]; e.hot = !!k.ramy[o + 24];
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
  if (k.stab !== undefined) { sc.stabilizacja = k.stab; sc.powrotPlaszczyzny = k.powrot; sc.trybObrotu = k.trybObrotu; }
  if (k.walka) zastosujWalke(sc, k.walka);
  if (k.ai) zastosujAi(sc, k.ai);
  if (k.wn) zastosujWnetrznosci(sc, k.wn);
  if (k.bomby !== undefined) zastosujBomby(sc, k.bomby);
  if (sc.pierscienie) sc.pierscienie.zastosuj(k.pierscienie);
  zastosujZdarzeniaRingu(sc, k.ring);
  zastosujStyki(sc, k.styki);
  sc.noweDziury = k.dziury ?? null;
  sc.noweRzazy = k.rzazy ?? null;
  if (sc.ruchRingu) sc.ruchRingu.zastosuj(k.ruchRingu);
  if (k.superbron && sc.superbronie) Object.assign(sc.superbronie.stan, k.superbron);
  if (k.deimos) for (let i = 0; i < k.deimos.length; i += 2)
    Object.assign(sc.okrety[k.deimos[i]].deimos.stan, k.deimos[i+1]);
  if (k.superlaser) for (let i = 0; i < k.superlaser.length; i += 2)
    Object.assign(sc.okrety[k.superlaser[i]].superlaser.stan, k.superlaser[i+1]);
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
      const A = sc.okrety.find((o) => o.id === s.a), B = s.b === 0 ? null : sc.okrety.find((o) => o.id === s.b);      // 0 — ściana ringu
      if (!A || B === undefined) continue;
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
    if (w.pozaO) {
      for (let k = 0; k < w.pozaO.length; k++) {
        const o = w.pozaO[k];
        for (let j = 0; j < POZA_FLOAT; j++) st.poza[o * POZA_FLOAT + j] = w.poza[k * POZA_FLOAT + j];
        st._brud(o);
      }
    } else if (w.poza) {
      st.poza.set(w.poza, w.pozaLo * POZA_FLOAT);
      const hi = w.pozaLo + w.poza.length / POZA_FLOAT;
      for (let o = w.pozaLo; o < hi; o++) st._brud(o);
    }
    if (w.lotWszystko) { st.lot.set(w.lotWszystko); st.lotWszystko = true; }
    else if (w.lotO) for (let k = 0; k < w.lotO.length; k++) {
      const o = w.lotO[k];
      st.lot.set(w.lot.subarray(k * LOT_FLOAT, (k + 1) * LOT_FLOAT), o * LOT_FLOAT);
      if (!st._lotZnak[o]) { st._lotZnak[o] = 1; st.lotBrud[st.lotBrudN++] = o; }
    }
    if (w.wolneOd === 0) st.wolne.length = 0;
    if (w.wolne) for (const o of w.wolne) st.wolne.push(o);
    if (sc.lustro && st.brudHi > st.grodzieOd && !st.wolne.length) {
      st.poza.fill(0, st.grodzieOd * POZA_FLOAT);
    }
    if (w.stanPlyt) st.stan.set(w.stanPlyt);
    if (w.uszkodzenia) ok.uszkodzenia = w.uszkodzenia;
    Object.assign(st.licz, w.licz); st.tBazy = w.tBazy; st.kotwica[0] = w.kotwica[0]; st.kotwica[1] = w.kotwica[1]; st.kotwica[2] = w.kotwica[2]; st.kotwicaUst = w.kotwicaUst;
    ok.zerwLicz = w.zerwLicz; ok.dzialajacy = w.dzialajacy; ok.wrakPowod = w.wrakPowod; ok.mnoznikStab = w.mnoznikStab; ok.ostatniStyk = w.ostatniStyk ?? undefined;
    ok.zdalne = { ciala: w.ciala, czesci: w.czesci, aktywne: w.aktywne };
  });
  sc.zdalne = { ped: P.ped, bryly: P.bryly };
  Object.assign(sc.bryly.licz, P.bryly);
  Object.assign(sc, P.ustawienia);
  if (P.zStartu !== undefined) sc.zStartu = P.zStartu;
}
