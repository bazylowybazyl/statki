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
import { SladToru, LEJEK, LEJEK_KADLUB_PRZED, odleglosciPierscieni, promienLejka, kameraWLejku, dlugoscOdKopu, obrysWypukly } from './lejekSlad.js';
import { PHASE } from './automat.js';
import { growEndOf, growSoftOf } from './ksztalt.js';
import { IMPLOZJA } from './ksztalt.js';
import { BRYLA, BRYLA_OGON, BRYLA_OGON_DOMYSLNY, UB, createBrylaMesh, promienObrysu } from './brylaTSL.js';
import { createNitkiMesh } from './nitkiTSL.js';
import { KOP, NACIAG, postepLadowania, stanNaciagu } from './naciag.js';

/**
 * tafla — obraz jak w grze; lejek — klin lotu i hamowania na lejku; bryla — wolumetryczny kilwater z prototypu Gemini 3D
 * (brylaTSL.js: lot i wyjście; ładowanie i kop zostają na tafli); brak — bez tafli, lejka i bryły (pomiar kosztu narzędzia).
 */
export const LEJEK_TRYB = Object.freeze({ tafla: 'tafla', lejek: 'lejek', bryla: 'bryla', brak: 'brak' });
export const LEJEK_KONIEC = Object.freeze({ wzor: 'wzor', swiat: 'swiat' });
/** Ładowanie w bryle: naciąg (naciag.js) albo dawny wir z wiązką w przód — klucze przełącznika w grze „Ładowanie warpa”. */
export const BRYLA_LADOWANIE = Object.freeze({ naciag: 'naciag', wir: 'wir' });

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
    this.meshBryla = null;           // jedna siatka: kamera poza obrysem i w nim
    this.meshNitki = null;           // komety ładowania „naciąg” (nitkiTSL.js)
    this.ladowanieBryly = BRYLA_LADOWANIE.naciag;
    this.gora = { x: 0, y: 0, z: 1 };                  // góra okrętu w scenie (strona, co klatkę)
    this.kule = new Float64Array(BRYLA.kul * 4);       // najbliższe kule ciał: x, y, z sceny i R (R = 0 — puste; strona)
    this.ogonBryly = BRYLA_OGON_DOMYSLNY; // szerokość ogona bryły (`BRYLA_OGON`: wąski / średni / szeroki — prototyp)
    const NB = BRYLA.pierscienie;
    this._bRR = new Float64Array(NB);
    this._bS = new Float64Array(NB);
    this._bR = new Float64Array(NB);
    this._bStos = new Int32Array(NB);
    this._nac = stanNaciagu(0);
    this._bWL = { d: 0, r: 0, i: -1, q: Infinity };
    this._bOdl = new Float64Array(NB);
    this._bPos = new Float64Array(NB * 3);
    this._bTan = new Float64Array(NB * 3);
    this._b = { on: false, wf: 0, head: 0, tail: 0, flow: 0, wyjscie: -1, zegar: NaN, faza: -1,
      wir: 0, zacisk: 0, wirFaza: 0, wiazka: 0, wiazkaDo: 0,
      lad: 0, d1: 0, a1: 0, d2: 0, a2: 0, plaszcz: 0, zwez: 0, zasieg: 5, ladFaza: 0, czapaR: NACIAG.czapaLotu, prosto: false };
    this.statsBryla = { widoczna: 0, wf: 0, head: 0, tail: 0, faza: '', wir: 0, wiazka: 0, wiazkaDo: 0, lad: 0, ogon: '' };
  }

  /** Siatka, rozgrzewka i krok Core3D.fx (po WarpNurt.init — kilwater tafli już jest). */
  attach(scene, kilwaterGracza) {
    if (this.mesh || !scene || !Core3D.kilwaterBackdrop) return this;
    this.kg = kilwaterGracza || null;
    const { przod, tyl } = createLejekMeshes(Core3D.kilwaterBackdrop.texture);
    for (const m of [przod, tyl]) { m.layers.set(KILWATER_PLANE_LAYER); m.visible = false; scene.add(m); }
    this.mesh = przod;
    this.meshTyl = tyl;
    const bryla = createBrylaMesh(Core3D.kilwaterBackdrop.texture);
    const nitki = createNitkiMesh();
    for (const m of [bryla, nitki]) { m.layers.set(KILWATER_PLANE_LAYER); m.visible = false; scene.add(m); }
    this.meshBryla = bryla;
    this.meshNitki = nitki;
    Core3D.warmup?.add({ name: 'kilwater: lejek', objects: () => [przod, tyl, bryla, nitki], layer: KILWATER_PLANE_LAYER, phase: 'loading' });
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
    b.lad = 0; b.prosto = false;
  }

  _fx() {
    const kg = this.kg, M = kg ? kg.meshes : null, mesh = this.mesh, tyl = this.meshTyl;
    if (!mesh || !M) return;
    tyl.visible = false;
    this.stats.tyl = 0;
    // strugi i tafla leżą na wysokości okrętu (sterownik tafli zna tylko płaszczyznę gry)
    if (kg.on && kg.visible) for (const m of M.list) if (m.position.z !== this.slad.gz) { m.position.z = this.slad.gz; m.updateMatrixWorld(true); }
    if (this.tryb === LEJEK_TRYB.bryla) { mesh.visible = false; this._fxBryla(); return; }
    if (this.meshBryla) { this.meshBryla.visible = false; this.meshNitki.visible = false; }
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
    const kg = this.kg, M = kg.meshes, G = kg.G, b = this._b, bm = this.meshBryla;
    if (!bm) return;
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
    const nowe = this.ladowanieBryly !== BRYLA_LADOWANIE.wir, laduje = f === PHASE.CHARGE;
    if (lot && b.faza !== PHASE.BURST && b.faza !== PHASE.CRUISE) {
      // kop: ślad rusza od stanu, który zostawiło ładowanie; oś ogona od miejsca kopu, nie po torze sprzed skoku
      b.tail = b.prosto ? Math.max(0.5, b.tail) : 0.5;
      b.on = true; b.head = 0; b.wf = Math.max(b.wf, KOP.wf); b.wyjscie = -1; b.prosto = false;
      this.slad.odTeraz();
    }
    const L = Math.max(40, Number(kg.L) || 1700);
    const kP = L / BRYLA.dlugoscOkretu;
    // WEJŚCIE I WYJŚCIE W 3D: wir ładowania (oś wzdłuż kursu, zacisk z napięciem ładowania) i wiązka od środka kadłuba —
    // w ładowaniu do punktu skoku, po kopie wystrzeliwuje i gaśnie, przy wyjściu sięga miejsca zatrzymania (zwiastun)
    const ga = (x, tau) => 1 - Math.exp(-dt / tau);
    this._naciag(b, f, dt, nowe ? postepLadowania(G.chargeTension) : 0, nowe);
    if (laduje && !nowe) {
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
    } else if (b.on && !(laduje && b.prosto)) {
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
    st.lad = +b.lad.toFixed(3);
    const slad = b.on && (b.tail > b.head + 0.2 || b.wf >= 0.01);
    const ww = b.wir > 0.002 || b.wiazka > 0.002 || b.lad > 0.002;
    if (!on || (!slad && !ww)) { bm.visible = false; this.meshNitki.visible = false; st.widoczna = 0; this.stats.widoczny = 0; return; }
    // pierścienie obrysu: od czoła (czapa, wiązka, szyjka wiru) do końca (ślad + zapas, wylot wiru) [s prototypu]
    const W = BRYLA.wir;
    let sPrzod = slad ? (b.wf > 0.01 ? BRYLA.czolo : 3.4) : -1e9;
    let sKoniec = slad ? 3.4 - (b.tail + BRYLA.zapasOgona) : 1e9;
    if (b.wir > 0.002) { sPrzod = Math.max(sPrzod, W.szyjka + 2.5); sKoniec = Math.min(sKoniec, W.wylot - 2.5); }
    if (b.wiazka > 0.002) { sPrzod = Math.max(sPrzod, b.wiazkaDo + 2.5); sKoniec = Math.min(sKoniec, BRYLA.srodekKadluba - 1.5); }
    // naciąg: dokąd sięga obłok i wgniecenie (granica marszu w `krokMarszu`), z zapasem
    const nac = b.lad > 0.002 ? BRYLA.zasiegWgniecenia + 0.5 : 0;
    if (nac > 0) { sPrzod = Math.max(sPrzod, BRYLA.kadlub.dziob + nac + 1.2); sKoniec = Math.min(sKoniec, BRYLA.kadlub.rufa - nac - 1.2); }
    const odl0 = BRYLA.srodekKadluba - sPrzod, odl1 = BRYLA.srodekKadluba - sKoniec;
    const N = BRYLA.pierscienie, odl = this._bOdl, pos = this._bPos, tan = this._bTan;
    odleglosciPierscieni(odl0 * kP, odl1 * kP, N, odl, BRYLA.gestosc);
    this.slad.probkuj(odl, N, pos, tan, b.prosto);
    const A = UB.uSlad.array, rr = this._bRR, sB = this._bS, rB = this._bR;
    const zbieg = BRYLA_OGON[this.ogonBryly] ?? BRYLA_OGON[BRYLA_OGON_DOMYSLNY];
    let R = 0;
    for (let i = 0; i < N; i++) {
      const s = BRYLA.srodekKadluba - odl[i] / kP;
      // obrys bez wcięć i wypukły (jedna warstwa ścian tylnych na promień): otoczka śladu, wir, wiązka, naciąg
      if (i > 0) R = Math.max(R, promienObrysu(s, slad ? b.wf : 0, b.wir, b.zacisk, b.wiazka > 0.002 ? b.wiazkaDo : -1e9, zbieg, nac));
      sB[i] = s; rB[i] = R;
    }
    obrysWypukly(sB, rB, N, this._bStos);
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      A[i].set(pos[o], pos[o + 1], pos[o + 2], sB[i]);
      A[N + i].set(tan[o], tan[o + 1], tan[o + 2], rB[i]);
      rr[i] = rB[i] * kP;
    }
    UB.uKP.value = kP;
    UB.uProsty.value = osProsta(pos, tan, N, 0.02 * kP) ? 1 : 0;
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
    UB.uCzapaR.value = b.czapaR;
    UB.uLad.value = b.lad;
    UB.uLadPowloki.value.set(b.d1, b.a1, b.d2, b.a2);
    UB.uLadPlaszcz.value = b.plaszcz;
    UB.uLadFaza.value = b.ladFaza;
    UB.uLadZwez.value = b.zwez;
    UB.uLadZasieg.value = b.zasieg;
    // góra okrętu: w ładowaniu za kadłubem, od kopu stoi (ogon nie obraca się z beczką okrętu)
    if (b.prosto || !slad || UB.uGora.value.lengthSq() < 0.5) UB.uGora.value.set(this.gora.x, this.gora.y, this.gora.z);
    UB.uFlowPhase.value = b.flow;
    UB.uUserRefraction.value = 1;
    UB.uUserWake.value = 1;
    const sl = this.slad;
    bm.position.set(sl.gx, sl.gy, sl.gz);
    bm.updateMatrixWorld(true);
    // oko i osie kamery, która rysuje pass (ta klatka); bez niej — oko podane przez stronę
    let cx = this._cam.x - sl.gx, cy = this._cam.y - sl.gy, cz = this._cam.z - sl.gz;
    const cam = Core3D.getPassCamera ? Core3D.getPassCamera(false) : null;
    if (cam && cam.matrixWorld) {
      const e = cam.matrixWorld.elements;
      UB.uCamRight.value.set(e[0], e[1], e[2]).normalize();
      UB.uCamUp.value.set(e[4], e[5], e[6]).normalize();
      cx = e[12] - sl.gx; cy = e[13] - sl.gy; cz = e[14] - sl.gz;
    }
    UB.uCamL.value.set(cx, cy, cz);
    const wl = kameraWLejku(cx, cy, cz, pos, rr, N, this._bWL);
    UB.uFi0.value = Math.max(0, wl.i);
    st.wObrysie = wl.q < 1 ? 1 : 0;
    const K = this.kule, UK = UB.uKule.array;
    for (let k = 0; k < BRYLA.kul; k++) {
      const o = k * 4;
      if (K[o + 3] > 0) UK[k].set((K[o] - sl.gx) / kP, (K[o + 1] - sl.gy) / kP, (K[o + 2] - sl.gz) / kP, K[o + 3] / kP); else UK[k].set(0, 0, 0, 0);
    }
    bm.visible = true;
    const nm = this.meshNitki;
    nm.visible = b.lad > 0.002;
    if (nm.visible) { nm.position.copy(bm.position); nm.updateMatrixWorld(true); }
    st.widoczna = 1;
    this.stats.widoczny = 1;
    this.stats.dlugosc = +(sPrzod - sKoniec).toFixed(1);
    if (!this._pierwszaBryla && Core3D.warmup && typeof Core3D.warmup.compileNow === 'function') {
      this._pierwszaBryla = true;
      Core3D.warmup.compileNow([bm, nm], { name: 'kilwater: bryła (pierwszy skok)', layer: KILWATER_PLANE_LAYER });
    }
  }

  /**
   * Ładowanie „naciąg” (naciag.js): w ładowaniu stan z postępu p — komety, światło na burtach, czapa i ślad od dziobu; po
   * kopie kadłub wchłania komety, a czapa rozlewa się do zasięgu lotu; przerwane ładowanie puszcza (komety gasną
   * w miejscu, czapa i ślad gasną jak przy wyjściu).
   */
  _naciag(b, f, dt, p, nowe) {
    if (f === PHASE.CHARGE && nowe) {
      // ślad poprzedniego skoku albo przerwanego ładowania jeszcze widać — najpierw szybko gaśnie, potem rusza nowy od dziobu
      let gasnie = false;
      if (!b.prosto || !b.on || b.head > 0) {
        if (b.on && b.wf > 0.02) { gasnie = true; b.wf *= Math.exp(-dt / 0.07); b.head += 30 * dt; } else { b.on = true; b.prosto = true; b.head = 0; b.wyjscie = -1; }
      }
      const n = stanNaciagu(p, this._nac);
      b.lad = b.prosto ? Math.max(n.sila, b.lad * Math.exp(-dt / 0.13)) : 0; b.d1 = n.d1; b.a1 = n.a1; b.d2 = n.d2; b.a2 = n.a2; b.plaszcz = n.plaszcz; b.zwez = n.zwez; b.zasieg = Math.max(n.zasieg, b.zasieg - 14 * dt);
      b.ladFaza += n.tempo * dt;
      if (!gasnie) { b.wf = n.wf; b.tail = n.ogon; b.czapaR = n.czapaR; }
      return;
    }
    if (f === PHASE.BURST || f === PHASE.CRUISE) {
      b.czapaR += (NACIAG.czapaLotu - b.czapaR) * (1 - Math.exp(-dt / 0.09));
      if (b.lad > 0) {
        // kadłub wchłania nitki i płaszcz (nic nie zostaje na śladzie)
        b.lad *= Math.exp(-dt / 0.06); b.zasieg *= Math.exp(-dt / 0.05); b.plaszcz *= Math.exp(-dt / 0.035);
        b.d1 *= Math.exp(-dt / 0.05); b.d2 *= Math.exp(-dt / 0.05); b.ladFaza += 6 * dt;
      }
    } else if (b.lad > 0) {
      b.lad *= Math.exp(-dt / 0.13); b.d1 += 7 * dt; b.d2 += 7 * dt; b.plaszcz *= Math.exp(-dt / 0.08);
    }
    if (b.lad < 0.002) b.lad = 0;
    if (!b.on && b.lad === 0) { b.prosto = false; b.czapaR = NACIAG.czapaLotu; b.zasieg = 0; }
  }
}

/** Czy pierścienie osi leżą na prostej ze styczną czoła (odchyłka ≤ tol [j. świata]) — skok gry zawsze, zakręt i dema nie. */
function osProsta(pos, tan, N, tol) {
  const tx = tan[0], ty = tan[1], tz = tan[2], tt = tol * tol;
  for (let i = 1; i < N; i++) {
    const o = i * 3, dx = pos[o] - pos[0], dy = pos[o + 1] - pos[1], dz = pos[o + 2] - pos[2];
    const w = dx * tx + dy * ty + dz * tz;
    const ax = dx - tx * w, ay = dy - ty * w, az = dz - tz * w;
    if (ax * ax + ay * ay + az * az > tt || tan[o] * tx + tan[o + 1] * ty + tan[o + 2] * tz < 0.9999) return false;
  }
  return true;
}

const PHASE_NAZWA = Object.freeze(['DRIFT', 'CHARGE', 'BURST', 'CRUISE', 'BRAKE', 'EXIT']);
