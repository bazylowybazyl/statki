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

/** tafla — obraz jak w grze; lejek — klin lotu i hamowania na lejku; brak — bez tafli i lejka (pomiar kosztu narzędzia). */
export const LEJEK_TRYB = Object.freeze({ tafla: 'tafla', lejek: 'lejek', brak: 'brak' });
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
  }

  /** Siatka, rozgrzewka i krok Core3D.fx (po WarpNurt.init — kilwater tafli już jest). */
  attach(scene, kilwaterGracza) {
    if (this.mesh || !scene || !Core3D.kilwaterBackdrop) return this;
    this.kg = kilwaterGracza || null;
    const { przod, tyl } = createLejekMeshes(Core3D.kilwaterBackdrop.texture);
    for (const m of [przod, tyl]) { m.layers.set(KILWATER_PLANE_LAYER); m.visible = false; scene.add(m); }
    this.mesh = przod;
    this.meshTyl = tyl;
    Core3D.warmup?.add({ name: 'kilwater: lejek', objects: () => [przod, tyl], layer: KILWATER_PLANE_LAYER, phase: 'loading' });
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
  wyczysc() { this.slad.wyczysc(); this._faza = -1; }

  _fx() {
    const kg = this.kg, M = kg ? kg.meshes : null, mesh = this.mesh, tyl = this.meshTyl;
    if (!mesh || !M) return;
    tyl.visible = false;
    this.stats.tyl = 0;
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
}

const PHASE_NAZWA = Object.freeze(['DRIFT', 'CHARGE', 'BURST', 'CRUISE', 'BRAKE', 'EXIT']);
