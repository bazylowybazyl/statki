// src/3d/warp/kilwater/lejek.js — LEJEK KILWATERA: sterownik bryły (demo `dema/warp-lejek.html`; etap 1 — niewpięty w grę).
//
// Decyzja użytkownika 2026-12-14 („Lejek ze śladem”; docs/WARP-KILWATER-wdrozenie.md § 11): kilwater skoku gracza jako
// BRYŁA — przezroczysty lejek refrakcji wokół toru — ze śladem po prawdziwym, wygiętym torze. Wygląd = wzór tafli (lejekTSL.js).
// Fazy skoku, kształt, narastanie i osiadanie liczy dalej sterownik tafli (kilwaterGracza.js — automat etapu A, WarpNurt);
// lejek czyta jego uniformy (`U`) w kroku Core3D.fx PO nim (`order: 1`) i:
//   • tryb „Lejek”: klin lotu i hamowania rysuje lejek (siła klina przeniesiona z tafli — tafla dostaje 0, a bez ładowania,
//     kopu, błysku i podniesienia osiadania jest ukryta); ładowanie i kop zostają na tafli bez zmian (etap 1);
//   • tryb „Tafla (dziś)”: lejek ukryty, tafla jak w grze.
// ŚLAD: historia toru (SladToru — Float64Array), punkty pierścieni co klatkę po długości łuku za środkiem kadłuba; do shadera
// względem początku siatki = środek kadłuba (double w `mesh.position`). KONIEC ŚLADU („koniec w ośrodku”): 'wzor' — jak tafla
// (koniec klina przyklejony do żyłek wzoru: U.uGrowEnd, narastanie zaakceptowane 2026-12-05) albo 'swiat' — w miejscu kopu
// (droga statku od kopu po torze); hamowanie — osiadanie tafli w obu (U.uGrowEnd z settleState).
// Wejście co klatkę (strona, przed Core3D.render): `klatka(statek, kurs, kamera)` — środek kadłuba i oko kamery w scenie Core3D.

import { Core3D, KILWATER_PLANE_LAYER } from '../../core3d.js';
import { U } from './kilwaterTSL.js';
import { UL, createLejekMeshes } from './lejekTSL.js';
import { SladToru, LEJEK, LEJEK_KADLUB_PRZED, odleglosciPierscieni, promienLejka, kameraWLejku, dlugoscOdKopu } from './lejekSlad.js';
import { PHASE } from './automat.js';
import { growEndOf, growSoftOf } from './ksztalt.js';
import { IMPLOZJA } from './ksztalt.js';
import { BRYLA, BRYLA_OGON, BRYLA_OGON_DOMYSLNY, UB, createBrylaMeshes, promienObrysu } from './brylaTSL.js';

/**
 * tafla — obraz jak w grze; lejek — klin lotu i hamowania na lejku; bryla — wolumetryczny kilwater z prototypu Gemini 3D
 * (brylaTSL.js: lot i wyjście; ładowanie i kop zostają na tafli); brak — bez tafli, lejka i bryły (pomiar kosztu narzędzia).
 */
export const LEJEK_TRYB = Object.freeze({ tafla: 'tafla', lejek: 'lejek', bryla: 'bryla', brak: 'brak' });
export const LEJEK_KONIEC = Object.freeze({ wzor: 'wzor', swiat: 'swiat' });

export class LejekKilwatera {
  constructor() {
    this.tryb = LEJEK_TRYB.lejek;
    this.koniec = LEJEK_KONIEC.wzor;
    this.skalaUkladu = 1;            // mnożnik skali układu (orbity × n, prędkości × n) — lejekSlad.js: dlugoscOdKopu
    this.slad = new SladToru();
    this.kg = null;                  // KilwaterGracza (WarpNurt.kilwater)
    this.mesh = null;                // ściany przednie (zawsze, gdy lejek jest)
    this.meshTyl = null;             // ściany tylne (tylko z kamerą w lejku albo przy nim — LEJEK.wnetrzeDo + zapas)
    const N = LEJEK.pierscienie;
    this._odl = new Float64Array(N);
    this._pos = new Float64Array(N * 3);
    this._tan = new Float64Array(N * 3);
    this._rr = new Float64Array(N);
    this._cam = { x: 0, y: 0, z: 0 };
    this._drogaKopu = 0;
    this._faza = -1;
    this._wL = { d: 0, r: 0, i: -1, q: Infinity };
    this.stats = { klatki: 0, widoczny: 0, dlugosc: 0, wLejku: 0, tyl: 0, faza: '', taflaUkryta: 0, sila: 0 };
    // bryła (prototyp Gemini 3D): stan prototypu — moc pola, początek i koniec śladu za rufą [j. prototypu], faza żyłek
    this.meshBryla = null;           // ściany przednie (kamera poza obrysem)
    this.meshBrylaW = null;          // ściany tylne (kamera w obrysie)
    this.ogonBryly = BRYLA_OGON_DOMYSLNY; // szerokość ogona bryły (`BRYLA_OGON`: wąski / średni / szeroki — prototyp)
    const NB = BRYLA.pierscienie;
    this._bRR = new Float64Array(NB);
    this._bWL = { d: 0, r: 0, i: -1, q: Infinity };
    this._bOdl = new Float64Array(NB);
    this._bPos = new Float64Array(NB * 3);
    this._bTan = new Float64Array(NB * 3);
    this._b = { on: false, wf: 0, head: 0, tail: 0, flow: 0, wyjscie: -1, zegar: NaN, faza: -1,
      wir: 0, zacisk: 0, wirFaza: 0, wiazka: 0, wiazkaDo: 0 };
    this.statsBryla = { widoczna: 0, wf: 0, head: 0, tail: 0, faza: '', wir: 0, wiazka: 0, wiazkaDo: 0, ogon: '' };
  }

  /** Siatka, rozgrzewka i krok Core3D.fx (po WarpNurt.init — kilwater tafli już jest). */
  attach(scene, kilwaterGracza) {
    if (this.mesh || !scene || !Core3D.kilwaterBackdrop) return this;
    this.kg = kilwaterGracza || null;
    const { przod, tyl } = createLejekMeshes(Core3D.kilwaterBackdrop.texture);
    for (const m of [przod, tyl]) { m.layers.set(KILWATER_PLANE_LAYER); m.visible = false; scene.add(m); }
    this.mesh = przod;
    this.meshTyl = tyl;
    const B = createBrylaMeshes(Core3D.kilwaterBackdrop.texture);
    for (const m of [B.przod, B.wnetrze]) { m.layers.set(KILWATER_PLANE_LAYER); m.visible = false; scene.add(m); }
    this.meshBryla = B.przod;
    this.meshBrylaW = B.wnetrze;
    Core3D.warmup?.add({ name: 'kilwater: lejek', objects: () => [przod, tyl, B.przod, B.wnetrze], layer: KILWATER_PLANE_LAYER, phase: 'loading' });
    // po kroku „kilwater gracza” (order 0): czyta jego uniformy tej klatki
    Core3D.addFxStep({ name: 'kilwater: lejek', order: 1, update: () => this._fx() });
    return this;
  }

  /** Strona, co klatkę przed Core3D.render: środek kadłuba (scena), kurs (wektor sceny), oko kamery (scena). */
  klatka(statek, kurs, kamera) {
    const L = this.kg ? Math.max(40, this.kg.L || 1700) : 1700;
    this.slad.minKrok = LEJEK.krokZapisu * L;
    this.slad.zapisz(statek.x, statek.y, statek.z, kurs.x, kurs.y, kurs.z || 0);
    this._cam.x = kamera.x; this._cam.y = kamera.y; this._cam.z = kamera.z;
  }

  /** Skala układu (podgląd orbit × n): koniec śladu „w miejscu kopu” i próg teleportu historii idą przez nią. */
  ustawSkaleUkladu(m) {
    this.skalaUkladu = Number(m) > 0 ? Number(m) : 1;
    this.slad.progTeleportu = 4e6 * this.skalaUkladu;
    return this.skalaUkladu;
  }

  /** Nowa scena / teleport: historia toru od nowa. */
  wyczysc() {
    this.slad.wyczysc(); this._faza = -1;
    const b = this._b;
    b.on = false; b.wf = 0; b.head = 0; b.tail = 0; b.wyjscie = -1; b.faza = -1; b.wir = 0; b.zacisk = 0; b.wiazka = 0;
  }

  _fx() {
    const kg = this.kg, M = kg ? kg.meshes : null, mesh = this.mesh, tyl = this.meshTyl;
    if (!mesh || !M) return;
    tyl.visible = false;
    this.stats.tyl = 0;
    if (this.tryb === LEJEK_TRYB.bryla) { mesh.visible = false; this._fxBryla(); return; }
    if (this.meshBryla) this.meshBryla.visible = false;
    if (this.meshBrylaW) this.meshBrylaW.visible = false;
    this.kg.bezDrobinGracza = false;
    this.stats.klatki++;
    const G = kg.G;
    // droga w chwili kopu (koniec śladu 'swiat'); faza z automatu tafli
    if (G.phase === PHASE.BURST && this._faza !== PHASE.BURST) this._drogaKopu = this.slad.drogaTeraz;
    this._faza = G.phase;
    this.stats.faza = PHASE_NAZWA[G.phase] || '';
    if (this.tryb === LEJEK_TRYB.brak) { M.plane.visible = false; mesh.visible = false; this.stats.widoczny = 0; return; }
    const on = kg.on && kg.visible && this.tryb === LEJEK_TRYB.lejek;
    const sila = on ? U.uWakeStrength.value : 0;
    this.stats.sila = sila;
    if (!on) { mesh.visible = false; this.stats.widoczny = 0; this.stats.taflaUkryta = 0; return; }
    // tafla bez klina lotu i hamowania (rysuje go lejek); bez ładowania, kopu, błysku i podniesienia — ukryta
    U.uWakeStrength.value = 0;
    U.uOvertakeStrength.value = 0;
    const kopOkno = U.uKickFx.value.y > 0.5 && U.uKickT.value > -IMPLOZJA.time && U.uKickT.value < 0;
    const taflaPusta = U.uChargeTension.value < 1e-3 && U.uFlashIntensity.value < 1e-3 && U.uSettle.value.y < 1e-3
      && U.uShockAlpha.value < 1e-3 && !kopOkno;
    if (taflaPusta) M.plane.visible = false;
    this.stats.taflaUkryta = taflaPusta ? 1 : 0;
    if (sila <= 0.001) { mesh.visible = false; this.stats.widoczny = 0; return; }
    const k = Math.max(1e-3, kg.k);
    // koniec klina [j. wzoru, układ sW]: jak tafla (żyłki) albo w miejscu kopu; hamowanie — osiadanie tafli
    let gEnd = U.uGrowEnd.value, gSoft = U.uGrowSoft.value;
    if (this.koniec === LEJEK_KONIEC.swiat && G.phase !== PHASE.BRAKE) {
      const Dw = dlugoscOdKopu(this.slad.drogaTeraz, this._drogaKopu, k, this.skalaUkladu);
      gEnd = growEndOf(Dw); gSoft = growSoftOf(Dw);
    }
    UL.uWakeStrength.value = sila;
    UL.uGrowEnd.value = gEnd;
    UL.uGrowSoft.value = gSoft;
    UL.uK.value = k;
    // zasięg pierścieni: od przodu (pod kadłubem) do końca klina + miękki brzeg, najdalej LEJEK.zasieg
    const shift = U.uWakeShift.value;
    const sFront = LEJEK.przod;
    const sEnd = Math.min(sFront - 1, Math.max(-LEJEK.zasieg, gEnd - 2.5 * gSoft - shift));
    const N = LEJEK.pierscienie, odl = this._odl;
    odleglosciPierscieni((LEJEK_KADLUB_PRZED - sFront) * k, (LEJEK_KADLUB_PRZED - sEnd) * k, N, odl);
    const pos = this._pos, tan = this._tan, rr = this._rr;
    this.slad.probkuj(odl, N, pos, tan);
    const A = UL.uTrail.array;
    const wideK = U.uWideK.value, sq = U.uWakeSqueeze.value;
    for (let i = 0; i < N; i++) {
      const s = LEJEK_KADLUB_PRZED - odl[i] / k;
      const o = i * 3;
      A[i].set(pos[o], pos[o + 1], pos[o + 2], s);
      A[N + i].set(tan[o], tan[o + 1], tan[o + 2], 0);
      rr[i] = promienLejka(s + shift, wideK, sq) * k;
    }
    // początek siatki = środek kadłuba (double); kamera względem niego
    const sl = this.slad;
    mesh.position.set(sl.gx, sl.gy, sl.gz);
    mesh.updateMatrixWorld(true);
    tyl.position.copy(mesh.position);
    tyl.updateMatrixWorld(true);
    const cx = this._cam.x - sl.gx, cy = this._cam.y - sl.gy, cz = this._cam.z - sl.gz;
    UL.uCamL.value.set(cx, cy, cz);
    mesh.visible = true;
    const w = kameraWLejku(cx, cy, cz, pos, rr, N, this._wL);
    // ściany tylne: z kamerą w przekroju (vIn > 0 od q < LEJEK.wnetrzeDo) — z zapasem, żeby nie migały na brzegu
    tyl.visible = w.q < LEJEK.wnetrzeDo * 1.15;
    this.stats.tyl = tyl.visible ? 1 : 0;
    this.stats.widoczny = 1;
    this.stats.dlugosc = +(sFront - sEnd).toFixed(1);
    this.stats.wLejku = w.q < 1 ? 1 : 0;
    // pierwsza klatka z lejkiem: kompilacja w tle, jeśli rejestr jeszcze nie rozgrzał (jak tafla)
    if (!this._pierwsza && Core3D.warmup && typeof Core3D.warmup.compileNow === 'function') {
      this._pierwsza = true;
      Core3D.warmup.compileNow([mesh, tyl], { name: 'kilwater: lejek (pierwszy skok)', layer: KILWATER_PLANE_LAYER });
    }
  }

  /**
   * Bryła (prototyp Gemini 3D, brylaTSL.js). Stan prototypu z faz automatu tafli (zegar efektu WarpNurt — pauza stoi):
   * kop → ślad od rufy (koniec 0,5, moc pola 0,32), lot → moc 1, koniec śladu rośnie z prędkością prototypu
   * (BRYLA.narastanie [j. prot./s]) do BRYLA.ogon, wyjście / hamowanie → moc gaśnie, ślad odrywa się od rufy (początek
   * +16 j./s) i kurczy od końca (−12 j./s), najdłużej 4,2 s. Tafla jak w trybie „Lejek”: bez klina lotu, fali doganiającej
   * i podniesienia osiadania (wyjście rysuje bryła); ładowanie i kop zostają na tafli.
   */
  _fxBryla() {
    const kg = this.kg, M = kg.meshes, G = kg.G, b = this._b, bm = this.meshBryla, bw = this.meshBrylaW;
    if (!bm || !bw) return;
    const zeg = Number(kg.clock) || 0;
    const dt = Number.isFinite(b.zegar) ? Math.max(0, Math.min(0.05, zeg - b.zegar)) : 0;
    b.zegar = zeg;
    const on = kg.on && kg.visible;
    // tafla w trybie bryły ukryta całkiem (ładowanie, kop, lot i wyjście rysuje bryła — wejście i wyjście w 3D, user
    // 2026-12-14); płaskie drobiny gracza (wir zbierania, nić zwiastuna, ślad wlotu, snop, poświaty punktów) — wyłączone
    // (`kg.bezDrobinGracza`); strugi zostają
    M.plane.visible = false;
    this.stats.taflaUkryta = 1;
    kg.bezDrobinGracza = true;
    // stan prototypu z faz automatu
    const f = G.phase;
    const lot = f === PHASE.BURST || f === PHASE.CRUISE;
    const wyj = f === PHASE.EXIT || f === PHASE.BRAKE;
    if (lot && b.faza !== PHASE.BURST && b.faza !== PHASE.CRUISE) {
      b.on = true; b.head = 0; b.tail = 0.5; b.wf = Math.max(b.wf, 0.32); b.wyjscie = -1;
    }
    const L = Math.max(40, Number(kg.L) || 1700);
    const kP = L / BRYLA.dlugoscOkretu;
    // WEJŚCIE I WYJŚCIE W 3D: wir ładowania (oś wzdłuż kursu, zacisk z napięciem ładowania) i wiązka od środka kadłuba —
    // w ładowaniu do punktu skoku, po kopie wystrzeliwuje i gaśnie, przy wyjściu sięga miejsca zatrzymania (zwiastun)
    const ga = (x, tau) => 1 - Math.exp(-dt / tau);
    if (f === PHASE.CHARGE) {
      const c = Math.min(1, Math.max(0, Number(G.chargeTension) || 0));
      b.wir += (c - b.wir) * ga(0, 0.08);
      b.zacisk = c;
      b.wiazka += (c - b.wiazka) * ga(0, 0.08);
      b.wiazkaDo = BRYLA.srodekKadluba + BRYLA.punktSkoku * c * c * (3 - 2 * c);
    } else if (f === PHASE.BURST) {
      b.wir *= Math.exp(-dt / 0.12);
      b.wiazka *= Math.exp(-dt / 0.25);
      b.wiazkaDo = Math.min(BRYLA.srodekKadluba + 90, b.wiazkaDo + 160 * dt);
    } else if (wyj && kg.arr && Number.isFinite(kg.arr.sx)) {
      const A = kg.arr;
      const rem = Math.sqrt((A.sx - kg.shipX) * (A.sx - kg.shipX) + (A.sy - kg.shipY) * (A.sy - kg.shipY)) / kP;
      b.wiazka += (Math.max(0, Math.min(1, Number(A.herald) || 0)) - b.wiazka) * ga(0, 0.06);
      b.wiazkaDo = BRYLA.srodekKadluba + Math.min(60, rem);
      b.wir *= Math.exp(-dt / 0.2);
    } else {
      b.wir *= Math.exp(-dt / 0.2);
      b.wiazka *= Math.exp(-dt / 0.2);
    }
    if (b.wir < 1e-4) b.wir = 0;
    if (b.wiazka < 1e-4) b.wiazka = 0;
    b.wirFaza += (1.2 + 5 * b.wir) * dt;
    if (lot) {
      b.wf += (1 - b.wf) * (1 - Math.exp(-4.5 * dt));
      b.head += (0 - b.head) * (1 - Math.exp(-8 * dt));
      // koniec śladu: prototyp rośnie z prędkością swojego okrętu (BRYLA.narastanie — w grze okręt jest o rzędy szybszy,
      // więc to tylko podgląd); w grze 'wzor' — narastanie tafli (koniec przy żyłkach, przyjęte 2026-12-05), 'swiat' —
      // droga od kopu po torze (koniec w ośrodku); długość [j. prot.] = 2,9 + odległość końca za środkiem kadłuba / kP
      let dKoniec;
      if (this.koniec === LEJEK_KONIEC.swiat) {
        if (G.phase === PHASE.BURST && this._faza !== PHASE.BURST) this._drogaKopu = this.slad.drogaTeraz;
        dKoniec = Math.max(0, this.slad.drogaTeraz - this._drogaKopu) / Math.max(1e-6, this.skalaUkladu);
      } else {
        dKoniec = (LEJEK_KADLUB_PRZED - (U.uGrowEnd.value - U.uGrowSoft.value)) * Math.max(1e-3, kg.k);
      }
      b.tail = Math.max(b.tail, Math.min(BRYLA.ogon, 2.9 + dKoniec / kP));
    } else if (b.on) {
      if (b.wyjscie < 0) b.wyjscie = 0;
      b.wyjscie += dt;
      b.wf += (0 - b.wf) * (1 - Math.exp(-3.5 * dt));
      b.head += 16 * dt;
      b.tail = Math.max(b.head + 0.5, b.tail - 12 * dt);
      if (b.head >= b.tail - 1 || b.wyjscie > 4.2 || (!wyj && f !== PHASE.DRIFT && b.wyjscie > 0.5)) b.on = false;
    }
    b.faza = f;
    this._faza = f;
    b.flow += (2.4 + 10.5 * b.wf) * dt;
    const st = this.statsBryla;
    st.wf = +b.wf.toFixed(3); st.head = +b.head.toFixed(2); st.tail = +b.tail.toFixed(2); st.faza = PHASE_NAZWA[f] || '';
    st.wir = +b.wir.toFixed(3); st.wiazka = +b.wiazka.toFixed(3); st.wiazkaDo = +b.wiazkaDo.toFixed(1); st.ogon = this.ogonBryly;
    const slad = b.on && (b.tail > b.head + 0.2 || b.wf >= 0.01);
    const ww = b.wir > 0.002 || b.wiazka > 0.002;
    if (!on || (!slad && !ww)) { bm.visible = false; bw.visible = false; st.widoczna = 0; this.stats.widoczny = 0; return; }
    // pierścienie obrysu: od czoła (czapa, wiązka, szyjka wiru) do końca (ślad + zapas, wylot wiru) [s prototypu]
    const W = BRYLA.wir;
    let sPrzod = slad ? (b.wf > 0.01 ? BRYLA.czolo : 3.4) : -1e9;
    let sKoniec = slad ? 3.4 - (b.tail + BRYLA.zapasOgona) : 1e9;
    if (b.wir > 0.002) { sPrzod = Math.max(sPrzod, W.szyjka + 2.5); sKoniec = Math.min(sKoniec, W.wylot - 2.5); }
    if (b.wiazka > 0.002) { sPrzod = Math.max(sPrzod, b.wiazkaDo + 2.5); sKoniec = Math.min(sKoniec, BRYLA.srodekKadluba - 1.5); }
    const odl0 = BRYLA.srodekKadluba - sPrzod, odl1 = BRYLA.srodekKadluba - sKoniec;
    const N = BRYLA.pierscienie, odl = this._bOdl, pos = this._bPos, tan = this._bTan;
    odleglosciPierscieni(odl0 * kP, odl1 * kP, N, odl, BRYLA.gestosc);
    this.slad.probkuj(odl, N, pos, tan);
    const A = UB.uSlad.array, rr = this._bRR;
    const zbieg = BRYLA_OGON[this.ogonBryly] ?? BRYLA_OGON[BRYLA_OGON_DOMYSLNY];
    let R = 0;
    for (let i = 0; i < N; i++) {
      const s = BRYLA.srodekKadluba - odl[i] / kP;
      // obrys bez wcięć (jedna warstwa ścian tylnych na promień): otoczka śladu, wir, wiązka
      R = Math.max(R, promienObrysu(s, slad ? b.wf : 0, b.wir, b.zacisk, b.wiazka > 0.002 ? b.wiazkaDo : -1e9, zbieg));
      const o = i * 3;
      A[i].set(pos[o], pos[o + 1], pos[o + 2], s);
      A[N + i].set(tan[o], tan[o + 1], tan[o + 2], R);
      rr[i] = R * kP;
    }
    UB.uKP.value = kP;
    UB.uOdl0.value = odl0;
    UB.uOdl1.value = odl1;
    UB.uTrailHeadBack.value = slad ? b.head : 0;
    UB.uTrailTailBack.value = slad ? b.tail : 0;
    UB.uWarpFactor.value = slad ? b.wf : 0;
    UB.uWir.value = b.wir;
    UB.uWirZacisk.value = b.zacisk;
    UB.uWirFaza.value = b.wirFaza;
    UB.uWiazka.value = b.wiazka;
    UB.uWiazkaDo.value = b.wiazkaDo;
    UB.uOgonZbieg.value = zbieg;
    UB.uFlowPhase.value = b.flow;
    UB.uUserRefraction.value = 1;
    UB.uUserWake.value = 1;
    const sl = this.slad;
    bm.position.set(sl.gx, sl.gy, sl.gz);
    bm.updateMatrixWorld(true);
    bw.position.copy(bm.position);
    bw.updateMatrixWorld(true);
    const cx = this._cam.x - sl.gx, cy = this._cam.y - sl.gy, cz = this._cam.z - sl.gz;
    UB.uCamL.value.set(cx, cy, cz);
    // kamera w obrysie (odległość od osi < promień pierścieni, z zapasem w środku przekroju) — ściany tylne, inaczej przednie
    const wq = kameraWLejku(cx, cy, cz, pos, rr, N, this._bWL).q;
    const wObrysie = wq < 0.98;
    st.wObrysie = wObrysie ? 1 : 0;
    const cam = Core3D.getPassCamera ? Core3D.getPassCamera(false) : null;
    if (cam && cam.matrixWorld) {
      const e = cam.matrixWorld.elements;
      UB.uCamRight.value.set(e[0], e[1], e[2]).normalize();
      UB.uCamUp.value.set(e[4], e[5], e[6]).normalize();
    }
    bm.visible = !wObrysie;
    bw.visible = wObrysie;
    st.widoczna = 1;
    this.stats.widoczny = 1;
    this.stats.dlugosc = +(sPrzod - sKoniec).toFixed(1);
    if (!this._pierwszaBryla && Core3D.warmup && typeof Core3D.warmup.compileNow === 'function') {
      this._pierwszaBryla = true;
      Core3D.warmup.compileNow([bm, bw], { name: 'kilwater: bryła (pierwszy skok)', layer: KILWATER_PLANE_LAYER });
    }
  }
}

const PHASE_NAZWA = Object.freeze(['DRIFT', 'CHARGE', 'BURST', 'CRUISE', 'BRAKE', 'EXIT']);
