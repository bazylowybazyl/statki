// ============================================================
// NOWA GRA — OBRAZ I KADR SKOKU (krok 2 planu; strona — obraz i kamera, bez logiki napędu).
//
// Stan napędu przychodzi migawką kroku (`fiz.napedStan`, układ FIZYKI — automat `src/okrety-szkielet/naped/`). Tu:
//  - KADR SKOKU (hak `poKamerze`): rig gry `src/game/cameraRig.js` — oddalenie na czas ładowania i skoku
//    (`stepCameraRigWarp`: warpZoomOut, impulsy kopu i wyjścia, cofnięcie kamery przy kopie — przez wyprzedzenie riga
//    w `kamera.js`). BEZ obrotu kadru: kilwater skoku gracza powstał pod rzut izometryczny z `cam.roll` = 0 (statek leci
//    w dowolną stronę ekranu — reguła `warp-efekty`, „Warp Kilwater”, decyzje przy wdrożeniu etapu A); obrót kursem
//    w górę zostaje jako A/B (`KADR_SKOKU.obrot = 'up'`, środek kadru liczony wtedy tutaj). Zakres głębi z kul w kadrze
//    po oddaleniu.
//  - OBRAZ SKOKU: warp „Nurt” (`src/3d/warp/warpNurt.js`) — skok gracza = KILWATER (etap A w `main`: tafla
//    przestrzeni z klinem, strugi, efekty ładowania, wir odlotu; bez soczewki świata — warp nie rusza świata, decyzja
//    użytkownika 2026-12-05), hipercruise — jego obraz (smugi, opływ). Encja gracza dla „Nurtu” = osobny obiekt w
//    układzie GRY (x, y w dół, kąt −yaw; `w` = długość, `h` = szerokość kadłuba — konwencja `entityWarpHullLength`).
//    JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13): obraz skoku działa w kamerze perspektywy — „Nurt” dostaje
//    `lensAllowed` = true w każdej kamerze gry, Core3D przy `jedenSwiat` puszcza pass `kilwater` i warstwę DIST (opływ
//    hipercruise'u) także w perspektywie, tafla liczy kierunek refrakcji z osi ekranu (`kilwaterTSL.js: uOsEkranu`).
//    Kadr skoku w kamerze 3D: oddalenie = oko wzdłuż osi widoku, kop = oko cofnięte wzdłuż kursu. Kod kamery ortho 40°
//    (oddalenie, zakres głębi z kul, obrót kadru A/B) zostaje do scalenia rundy kamery, bez rozwijania.
// Przeliczenia fizyka ↔ gra przez `src/gra/uklad.js`.
// ============================================================
import { WarpNurt } from '../../3d/warp/warpNurt.js';
import { stepCameraRigWarp, stepCameraRigRoll, noteCameraRigWarp, cameraRigTune } from '../../game/cameraRig.js';
import { fizykaNaGre, yawZMacierzy } from '../uklad.js';
import { zakresGlebiKadru } from '../cialaNiebieskie.js';
import { KAMERA_GRY, odlegloscWolnej } from '../kamera.js';
import { View3D } from '../../game/view3D.js';

const DEG = Math.PI / 180;

/** Strojenie kadru skoku w nowej grze (liczby rigu — `cameraRigTune`). */
export const KADR_SKOKU = {
  /** obrót kadru w skoku i hipercruise'ie: 'off' (jak kilwater w grze — decyzja etapu A) | 'up' (kurs w górę — A/B) */
  obrot: 'off',
  /** [s] przejście środka kadru z obrotem (kop) ↔ środek `kamera.js` (wyprzedzenie riga) */
  przejscie: 0.8,
  /** A/B: obraz skoku „Nurtu” (kilwater) także w wolnej kamerze perspektywy (dziś tylko kamera 40° — `lensAllowed`) */
  kilwaterWolna: false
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
    this._rIn = { dt: 0, state: 'idle', dirX: 1, dirY: 0, exitAge: -1, exitHalt: 0, arriving: false, mode: KADR_SKOKU.obrot, omega: 0, hold: false };
    this._g = [0, 0];
    this._ostStan = 'idle';
    this._ostHiper = 'idle';
    this._waga = 0;            // udział środka kadru z obrotem (0 — `kamera.js`)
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
   * Hak `poKamerze`: kadr skoku (zoom, obrót, środek, zakres głębi) i klatka „Nurtu”. st — `fiz.napedStan`,
   * t — argument haków (`t.cam` — kamera tej klatki, przepisywana w miejscu).
   */
  poKamerze(st, t) {
    this.licz.klatki++;
    const ctx = this.ctx, cam = t.cam, kam = ctx.kam;
    if (!cam || !kam) return;
    const dt = t.dtGry, dtK = t.dtK;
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
    // --- zoom i kop (rig gry) — w obu kamerach; obrót kadru tylko w kamerze 40°
    const r = w.exitRamp, tune = cameraRigTune;
    const wi = this._wIn;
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
    // obrót kadru: kurs w górę (kierunek w osiach EKRANU — rig liczy w nich kop)
    const ri = this._rIn;
    ri.dt = dt; ri.arriving = w.exitSlide; ri.exitAge = wi.exitAge; ri.exitHalt = wi.exitHalt;
    ri.state = wi.state; ri.dirX = wi.dirX; ri.dirY = wi.dirY; ri.hold = hiperZajety && h.state === 'drop';
    ri.mode = kam.tryb === 'gra' ? KADR_SKOKU.obrot : 'off';
    ri.omega = hiperZajety && !warpZajety ? 0 : tune.warpJumpRollOmega;
    stepCameraRigRoll(kam.rig, ri, tune);
    const roll = kam.rig.roll || 0, rc = Math.cos(roll), rs = Math.sin(roll);
    // kop riga w osiach ekranu: kurs obrócony o −roll
    const dx = wi.dirX, dy = wi.dirY;
    wi.dirX = rc * dx + rs * dy; wi.dirY = -rs * dx + rc * dy;
    stepCameraRigWarp(kam.rig, wi, tune);
    const mnoz = Math.exp(kam.rig.warpZoomLog || 0);
    // --- obraz skoku: kamera tej klatki z oddaleniem (i w 40° z obrotem kadru)
    const tilt = KAMERA_GRY.tiltDeg * DEG;
    if (kam.tryb === 'gra') {
      cam.zoom = kam.zoom * mnoz;
      cam.roll = roll;
      // środek kadru z obrotem: statek + przesunięcie wysokości wzdłuż „góry” obróconego kadru + kop (lag riga)
      const chce = Math.abs(roll) > 1e-4 ? 1 : 0;   // bez obrotu — środek z `kamera.js` (wyprzedzenie riga wzdłuż kursu + kop)
      const k = dtK > 0 ? Math.min(1, dtK / KADR_SKOKU.przejscie) : 1;
      this._waga += (chce - this._waga) * (chce > this._waga ? 1 : k);
      if (this._waga > 1e-3) {
        const z = pos[2], tg = Math.tan(tilt);
        const lag = (kam.rig.warpLagPx || 0) * (ctx.okno.H / 1080) / Math.max(1e-6, cam.zoom);
        const cx = S.x + rs * z * tg - w.dir.x * lag * (stan === 'active' ? 1 : 0);
        const cy = S.y - rc * z * tg - w.dir.y * lag * (stan === 'active' ? 1 : 0);
        cam.x += (cx - cam.x) * this._waga; cam.y += (cy - cam.y) * this._waga;
      }
      // zakres głębi z kul w obróconym i oddalonym kadrze (pół-przekątna w obu osiach)
      const hw = ctx.okno.W * 0.5 / cam.zoom, hh = ctx.okno.H * 0.5 / (cam.zoom * Math.cos(tilt)), d = Math.sqrt(hw * hw + hh * hh);
      if (ctx.kule) zakresGlebiKadru(ctx.kule, cam.x, cam.y, d, d, cam);
    }
    // WIDOK 3D DLA PASA (jeden świat): pas asteroid w perspektywie liczy okno pola z `View3D` (pudło płaszczyzny gry pod
    // stożkiem kamery — `asteroidBelt._computeView3D`); bez niego w wolnej kamerze nie rysował żadnej skały
    if (kam.tryb === 'gra') {
      // (oddalenie i zakres głębi kamery 40° — wyżej)
    } else if (cam.mode === 'free3d') {
      // KAMERA 3D (jedna kamera gry — decyzja 2026-12-13): oddalenie skoku = odsunięcie oka od celu wzdłuż osi widoku;
      // KOP = cofnięcie oka wzdłuż kursu (rig: warpLagPx, px przy 1080 wierszach → j. świata w odległości celu: 1 / zoom)
      if (Math.abs(mnoz - 1) > 1e-4 && kam.baza) {
        const f = kam.baza.przod, dl = (1 / mnoz - 1) * (ctx.okno.H / (2 * Math.max(1e-6, kam.zoom) * Math.tan(KAMERA_GRY.fov * DEG / 2)));
        cam.position.x -= f[0] * dl; cam.position.y -= f[1] * dl; cam.position.z -= f[2] * dl;
      }
      const lagPx = kam.rig.warpLagPx || 0;
      if (lagPx > 1e-3) {
        const lag = lagPx * (ctx.okno.H / 1080) / Math.max(1e-6, kam.zoom * mnoz);
        // kurs w scenie: warp — kierunek skoku (gra: y w dół → scena: −y), hipercruise — dziób
        const kx = hiperZajety && !warpZajety ? Math.cos(yaw) : w.dir.x, ky = hiperZajety && !warpZajety ? Math.sin(yaw) : -w.dir.y;
        cam.position.x -= kx * lag; cam.position.y -= ky * lag;
      }
      this._waga = 0;
    }
    // widok 3D dla pasa — po przestawieniu oka (kadr tej klatki)
    this._widok3D(cam, kam);
    // --- klatka „Nurtu” (kilwater, hipercruise) — w każdej kamerze gry (kamera 3D: pass kilwatera przy `Core3D.jedenSwiat`)
    if (this.wl) {
      const R = this.ramka;
      R.dt = dt; R.cam = cam; R.camShake = cam; R.camFollow = true;
      R.trafficTime = this._czas;
      // jedna kamera 3D (decyzja użytkownika 2026-12-13): obraz skoku gracza w każdej kamerze gry (perspektywa i — do
      // scalenia rundy kamery — pochylona 40°); `kilwaterWolna` zostaje dla zgodności narzędzi
      R.lensAllowed = true;
      R.anchorSX = -(kam.rig.nominalX || 0); R.anchorSY = -(kam.rig.nominalY || 0);
      WarpNurt.player?.setLensFrame?.(kam.zoom, kam.zoom * tune.warpZoomOut, tune.warpArrivalFill, w.exitSlide);
      WarpNurt.update(R);
    }
  }

  /** `View3D` (widok gry dla modułów 3D) = wolna kamera tej klatki; kamera 40° — nieaktywny (pas liczy okno z kamery gry). */
  _widok3D(cam, kam) {
    if (cam.mode !== 'free3d' || !kam.baza) { if (View3D.active) { View3D.active = false; View3D.mode = 'classic'; } return; }
    const p = cam.position, f = kam.baza.przod, d = odlegloscWolnej(kam.zoom, this.ctx.okno.H);
    const t = this._cel3D || (this._cel3D = { x: 0, y: 0, z: 0 }), up = this._gora3D || (this._gora3D = { x: 0, y: 0, z: 1 });
    t.x = p.x + f[0] * d; t.y = p.y + f[1] * d; t.z = p.z + f[2] * d;
    up.x = kam.baza.gora[0]; up.y = kam.baza.gora[1]; up.z = kam.baza.gora[2];
    View3D.setLookAt(p, t, up, cam.fov, this.ctx.okno.W, this.ctx.okno.H, cam.near, cam.far);
    View3D.active = true; View3D.mode = 'wolna';
  }

  stats() {
    return { ...this.licz, roll: +(this.ctx.kam?.rig?.roll || 0).toFixed(3), nurt: this.wl ? { ...(WarpNurt.stats || {}) } : null,
      kilwater: this.wl && WarpNurt.kilwater ? { ...(WarpNurt.kilwater.stats || {}) } : null };
  }
}
