// ============================================================
// NOWA GRA — OBRAZ I KADR SKOKU (krok 2 planu; strona — obraz i kamera, bez logiki napędu).
//
// Stan napędu przychodzi migawką kroku (`fiz.napedStan`, układ FIZYKI — automat `src/okrety-szkielet/naped/`). Tu:
//  - KADR SKOKU (hak `poKamerze`, JEDNA KAMERA 3D — `t.cam`, kontrakt w nagłówku `src/gra/moduly.js`): rig gry
//    `src/game/cameraRig.js` — `stepCameraRigWarp` (oddalenie `warpZoomOut` na czas ładowania i skoku, impulsy kopu
//    i wyjścia, cofnięcie przy kopie `warpLagPx`). Oddalenie = oko kamery cofnięte wzdłuż osi widoku (cel bez zmian);
//    kop: w pozie zablokowanej idzie wyprzedzeniem rigu w `kamera.js` (rig dostaje kurs w osiach pozy — północ w górę,
//    jak układ gry), w stanie wolnym — oko cofnięte tutaj wzdłuż kursu. Bez obrotu kadru (kilwater gracza powstał pod
//    `roll` = 0 — reguła `warp-efekty`).
//  - OBRAZ SKOKU: warp „Nurt” (`src/3d/warp/warpNurt.js`) — skok gracza = KILWATER (etap A: tafla przestrzeni z klinem,
//    strugi, efekty ładowania, wir odlotu; bez soczewki świata — warp nie rusza świata, decyzja użytkownika 2026-12-05),
//    hipercruise — jego obraz (żar, opływ DIST). Encja gracza dla „Nurtu” = osobny obiekt w układzie GRY (x, y w dół, kąt
//    −yaw; `w` = długość, `h` = szerokość kadłuba — konwencja `entityWarpHullLength`). W perspektywie działa dzięki
//    `Core3D.jedenSwiat` (pass `kilwater` i warstwa DIST w kamerze 3D, kierunek refrakcji tafli z osi ekranu —
//    `kilwaterTSL.js: uOsEkranu`). Niebo nie płynie ze skokiem (plan § 4 „Niebo nieruchome”) — wrażenie prędkości
//    daje efekt napędu.
//  - WIDOK 3D DLA PASA: `View3D` (okno pola asteroid w perspektywie) z kamery tej klatki.
// Przeliczenia fizyka ↔ gra przez `src/gra/uklad.js`.
// ============================================================
import { WarpNurt } from '../../3d/warp/warpNurt.js';
import { stepCameraRigWarp, noteCameraRigWarp, cameraRigTune } from '../../game/cameraRig.js';
import { fizykaNaGre, yawZMacierzy } from '../uklad.js';
import { View3D } from '../../game/view3D.js';

/** Nastawy kadru i obrazu skoku (narzędzia: `__gra.naped.kadr`). */
export const KADR_SKOKU = {
  /** kop skoku w kamerze 3D (0 — bez) */
  kop: 1,
  /** oddalenie skoku w kamerze 3D (0 — bez) */
  oddalenie: 1
};

export class ObrazSkoku {
  constructor(ctx) {
    this.ctx = ctx;
    this.licz = { klatki: 0, klatkiSkoku: 0, kopy: 0, wyjscia: 0 };
    this.statek = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, w: 1980, h: 600, dead: false, pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } };
    this.warp = {
      state: 'idle', charge: 0, chargeTime: 0.8, dir: { x: 1, y: 0 }, speed: 0, cruise: 0, zone: 1, flybyFactor: 1, exitRamp: null,
      exitSlide: false, targetBody: null, originBody: null,
      isBusy() { return this.state !== 'idle' || !!(this.exitRamp && this.exitRamp.active); }
    };
    this.rampa = null;
    this.hyper = { state: 'idle', charge: 0, chargeTime: 4, dir: 0, speed: 0, vmax: 0 };
    this.ramka = { dt: 0, cam: null, camShake: null, camFollow: true, ship: this.statek, warp: this.warp, hyper: this.hyper, trafficTime: 0,
      lensAllowed: true, anchorSX: NaN, anchorSY: NaN };
    this._wIn = { dt: 0, state: 'idle', charge: 0, dirX: 1, dirY: 0, exitAge: -1, exitSlow: 0.7, exitHalt: 1.35, zoomRef: 0, zoomRefFar: 0, zoomBase: 0,
      arriving: false, arrivalDist: -1, viewW: 1600, viewH: 900, hyper: false };
    this._g = [0, 0];
    this._ostStan = 'idle';
    this._ostHiper = 'idle';
    this._czas = 0;
    this.wl = false;
  }

  async start() {
    // warp „Nurt” (ośrodek, duszki, drobiny, boki kadru, kilwater): siatki i kroki Core3D.fx z wpisami rozgrzewki —
    // przed `Core3D.warmup.flush` (moduły startują pod kurtyną, przed rozgrzewką)
    WarpNurt.init();
    this.wl = !!WarpNurt.initialized;
    const g = this.ctx.fiz?.gracz;
    if (g) { const ob = g.d.obrys; this.statek.w = ob.x1 - ob.x0; this.statek.h = ob.y1 - ob.y0; }
  }

  /** Stan napędu (fizyka) → `warp` i `hyper` w kształcie gry (układ GRY: y w dół) dla „Nurtu” i rigu kamery. */
  _przepisz(st, dt) {
    const w = this.warp, s = st ? st.warp : null;
    if (!s) { w.state = 'idle'; w.exitRamp = null; return; }
    w.state = s.state; w.charge = s.charge; w.chargeTime = s.chargeTime;
    w.dir.x = s.dir.x; w.dir.y = -s.dir.y;
    w.speed = s.speed; w.cruise = s.cruise; w.zone = s.zone; w.flybyFactor = s.flybyFactor;
    w.exitSlide = !!s.slide;
    const r = s.exitRamp;
    if (r) {
      // rampa: kopia z migawki (wiek z kroku fizyki 60 Hz; między krokami dosuwany zegarem obrazu — obraz płynny)
      if (!this.rampa || this.rampa.t0 !== r.t0) this.rampa = { _ageMig: NaN };
      const R = this.rampa;
      if (R._ageMig !== r.age) { Object.assign(R, r); R._ageMig = r.age; R.dirY = -r.dirY; }
      else if (R.active) R.age = Math.min(R.age + dt, R.tHalt);
      else R.age += dt;
      w.exitRamp = R;
    } else { w.exitRamp = null; this.rampa = null; }
    const h = this.hyper, hs = st.hiper;
    h.state = hs.state === 'spool' ? 'charging' : hs.state === 'active' ? 'active' : hs.state === 'drop' ? 'drop' : 'idle';
    h.chargeTime = hs.spool || 4;
    h.charge = hs.state === 'spool' ? Math.min(1, hs.t / Math.max(0.05, h.chargeTime)) : 0;
    h.speed = hs.speed; h.vmax = hs.vmax;
  }

  /**
   * Hak `poKamerze`: kadr skoku (oddalenie, kop) w kamerze 3D, widok 3D dla pasa i klatka „Nurtu”. st — `fiz.napedStan`,
   * t — argument haków (`t.cam` — kamera tej klatki, przepisywana w miejscu).
   */
  poKamerze(st, t) {
    this.licz.klatki++;
    const ctx = this.ctx, cam = t.cam, kam = ctx.kam;
    if (!cam || !kam || !cam.position) return;
    const dt = t.dtGry;
    this._czas += dt;
    this._przepisz(st, dt);
    const w = this.warp, h = this.hyper;
    // poza gracza w układzie gry (rama obrazu — interpolowana; jak `stan.ship` w start.js)
    const og = ctx.okr3d?.obrazGracza(), b0 = ctx.fiz?.gracz?.model.bodies[0];
    if (!og || !b0) return;
    const pos = og.rama.pos;
    fizykaNaGre(ctx.u, pos[0], pos[1], this._g);
    const S = this.statek, yaw = yawZMacierzy(og.rama.R);
    S.x = S.pos.x = this._g[0]; S.y = S.pos.y = this._g[1]; S.angle = -yaw;
    S.vx = S.vel.x = b0.vel.x; S.vy = S.vel.y = -b0.vel.y;
    // zdarzenia rigu: kop (ładowanie → skok), wyjście (skok → rampa); hipercruise — lekkie pchnięcie
    const stan = w.state;
    if (stan === 'active' && this._ostStan !== 'active') { noteCameraRigWarp(kam.rig, 'kick'); this.licz.kopy++; }
    if (this._ostStan === 'active' && stan !== 'active') { noteCameraRigWarp(kam.rig, 'exit'); this.licz.wyjscia++; }
    if (h.state === 'active' && this._ostHiper !== 'active') noteCameraRigWarp(kam.rig, 'kick');
    if (this._ostHiper === 'active' && h.state !== 'active') noteCameraRigWarp(kam.rig, 'exit');
    this._ostStan = stan; this._ostHiper = h.state;
    const warpZajety = w.isBusy() || w.exitSlide || !!(w.exitRamp);
    const hiperZajety = h.state !== 'idle';
    if (warpZajety || hiperZajety) this.licz.klatkiSkoku++;
    // --- rig skoku: kurs w osiach pozy zablokowanej (północ w górę = układ gry, y w dół)
    const r = w.exitRamp, tune = cameraRigTune, wi = this._wIn;
    wi.dt = dt; wi.viewW = ctx.okno.W; wi.viewH = ctx.okno.H; wi.zoomBase = kam.zoom;
    if (hiperZajety && !warpZajety) {
      wi.state = h.state === 'charging' ? 'charging' : h.state === 'active' ? 'active' : 'idle';
      wi.charge = h.charge; wi.hyper = true;
      wi.dirX = Math.cos(S.angle); wi.dirY = Math.sin(S.angle);
    } else {
      wi.state = stan === 'charging' ? 'charging' : stan === 'active' ? 'active' : 'idle';
      wi.charge = w.chargeTime > 0 ? w.charge / w.chargeTime : 0; wi.hyper = false;
      if (stan === 'charging' && st?.warp && Number.isFinite(st.warp.chargeAngle)) { wi.dirX = Math.cos(st.warp.chargeAngle); wi.dirY = -Math.sin(st.warp.chargeAngle); }
      else { wi.dirX = w.dir.x; wi.dirY = w.dir.y; }
    }
    wi.exitAge = r ? r.age : -1; wi.exitSlow = r ? r.tSlowEnd : 0.7; wi.exitHalt = r ? r.tHalt : 1.35;
    wi.arriving = w.exitSlide;
    stepCameraRigWarp(kam.rig, wi, tune);
    // --- kamera 3D: oddalenie = oko wzdłuż osi widoku (cel bez zmian); kop w stanie wolnym — oko wzdłuż kursu
    const mnoz = KADR_SKOKU.oddalenie ? Math.exp(kam.rig.warpZoomLog || 0) : 1;
    const f = cam.przod, P = cam.position;
    if (Math.abs(mnoz - 1) > 1e-4 && f) {
      const dl = (1 / mnoz - 1) * (cam.odleglosc || 0);
      P.x -= f[0] * dl; P.y -= f[1] * dl; P.z -= f[2] * dl;
      cam.odleglosc = (cam.odleglosc || 0) + dl;
      if (cam.far < cam.odleglosc + 2e5) cam.far = cam.odleglosc + 2e5;
    }
    const lagPx = KADR_SKOKU.kop ? kam.rig.warpLagPx || 0 : 0;
    if (lagPx > 1e-3 && cam.stan === 'wolna') {
      const lag = lagPx * (ctx.okno.H / 1080) / Math.max(1e-6, kam.zoom * mnoz);
      // kurs w scenie: warp — kierunek skoku (gra: y w dół → scena: −y), hipercruise — dziób
      const hip = hiperZajety && !warpZajety;
      const kx = hip ? Math.cos(yaw) : w.dir.x, ky = hip ? Math.sin(yaw) : -w.dir.y;
      P.x -= kx * lag; P.y -= ky * lag;
    }
    this._widok3D(cam);
    // --- klatka „Nurtu” (kilwater, hipercruise) — kamera 3D (pass kilwatera i DIST przy `Core3D.jedenSwiat`)
    if (this.wl) {
      const R = this.ramka;
      R.dt = dt; R.cam = cam; R.camShake = cam; R.camFollow = true;
      R.trafficTime = this._czas;
      R.lensAllowed = true;
      R.anchorSX = -(kam.rig.nominalX || 0); R.anchorSY = -(kam.rig.nominalY || 0);
      WarpNurt.player?.setLensFrame?.(kam.zoom, kam.zoom * tune.warpZoomOut, tune.warpArrivalFill, w.exitSlide);
      WarpNurt.update(R);
    }
  }

  /** `View3D` (widok gry dla modułów 3D — okno pola pasa asteroid) = kamera 3D tej klatki (po oddaleniu i kopie). */
  _widok3D(cam) {
    const p = cam.position, f = cam.przod, d = cam.odleglosc || 1;
    if (!f || !cam.gora) { if (View3D.active) { View3D.active = false; View3D.mode = 'classic'; } return; }
    const t = this._cel3D || (this._cel3D = { x: 0, y: 0, z: 0 }), up = this._gora3D || (this._gora3D = { x: 0, y: 0, z: 1 });
    t.x = p.x + f[0] * d; t.y = p.y + f[1] * d; t.z = p.z + f[2] * d;
    up.x = cam.gora[0]; up.y = cam.gora[1]; up.z = cam.gora[2];
    View3D.setLookAt(p, t, up, cam.fov, this.ctx.okno.W, this.ctx.okno.H, cam.near, cam.far);
    View3D.active = true; View3D.mode = cam.stan || 'zablokowana';
  }

  stats() {
    return { ...this.licz, nurt: this.wl ? { ...(WarpNurt.stats || {}) } : null,
      kilwater: this.wl && WarpNurt.kilwater ? { ...(WarpNurt.kilwater.stats || {}) } : null };
  }
}
