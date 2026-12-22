// ============================================================
// NOWA GRA — OBRAZ I KADR SKOKU (krok 2 planu; strona — obraz i kamera, bez logiki napędu).
//
// Stan napędu przychodzi migawką kroku (`fiz.napedStan`, układ FIZYKI — automat `src/okrety-szkielet/naped/`). Tu:
//  - KADR SKOKU (hak `poKamerze`, JEDNA KAMERA 3D — `t.cam`, kontrakt w nagłówku `src/gra/moduly.js`): rig gry
//    `src/game/cameraRig.js` — `stepCameraRigWarp` (oddalenie `warpZoomOut` na czas ładowania i skoku, impulsy kopu
//    i wyjścia, cofnięcie przy kopie `warpLagPx`; rig na `ctx.kam.rig` — jawny wyjątek kontraktu `moduly.js`). Kadr
//    przez `zastosujKadr` (`src/gra/kamera.js`): oddalenie = oko cofnięte wzdłuż osi widoku (cel stoi); kop: w pozie
//    zablokowanej idzie wyprzedzeniem rigu w `kamera.js` (rig dostaje kurs w osiach pozy — północ w górę, jak układ gry),
//    w stanie wolnym — oko i cel cofnięte wzdłuż kursu. Bez obrotu kadru (kilwater gracza powstał pod `roll` = 0 —
//    reguła `warp-efekty`).
//  - OBRAZ SKOKU: warp „Nurt” (`src/3d/warp/warpNurt.js`) — skok gracza = KILWATER (etap A: tafla przestrzeni z klinem,
//    strugi, efekty ładowania, wir odlotu; bez soczewki świata — warp nie rusza świata, decyzja użytkownika 2026-12-05),
//    hipercruise — jego obraz (żar, opływ DIST). Encja gracza dla „Nurtu” = osobny obiekt w układzie GRY (x, y w dół, kąt
//    −yaw; `w` = długość, `h` = szerokość kadłuba — konwencja `entityWarpHullLength`). W perspektywie działa dzięki
//    `Core3D.jedenSwiat` (pass `kilwater` i warstwa DIST w kamerze 3D, kierunek refrakcji tafli z osi ekranu —
//    `kilwaterTSL.js: uOsEkranu`). Niebo nie płynie ze skokiem (plan § 4 „Niebo nieruchome”) — wrażenie prędkości
//    daje efekt napędu.
//  - BRYŁA KILWATERA (2026-12-14, user: „dawaj do gry” po prototypie Gemini 3D): lot i wyjście skoku rysuje wolumetryczny
//    kilwater wokół prawdziwego toru (`src/3d/warp/kilwater/brylaTSL.js`, sterownik `lejek.js` w trybie 'bryla') razem
//    z ładowaniem (`naciag.js`; przełącznik „Ładowanie warpa” — `PRZELACZNIK_LADOWANIA`). OŚ bryły: w locie, rampie i ślizgu
//    kurs skoku, a poza nimi — także w ładowaniu — dziób kadłuba w 3D. Wybór obrazu lotu — PRZEŁĄCZNIK W GRZE
//    „Obraz skoku” (panel F2, `PRZELACZNIK_OBRAZU_SKOKU`, na żywo): bryła (domyślnie) / tafla (etap A) / lejek (etap 1);
//    narzędzia — `__gra.przelaczniki.ustaw('obrazSkoku', v)` albo `__gra.naped.kadr({ obraz })`. Wejście sterownika co klatkę, po kadrze skoku: środek kadłuba
//    w SCENIE (`fizykaNaScene` — początek fizyki + fizyka), kurs (kierunki fizyki = sceny) i oko kamery (scena).
//  - WIDOK 3D DLA PASA: `View3D` (okno pola asteroid w perspektywie) z kamery tej klatki.
// Przeliczenia fizyka ↔ gra przez `src/gra/uklad.js`.
// ============================================================
import { WarpNurt } from '../../3d/warp/warpNurt.js';
import { stepCameraRigWarp, noteCameraRigWarp, cameraRigTune } from '../../game/cameraRig.js';
import { fizykaNaGre, fizykaNaScene, graNaFizyke, predkoscNaGre, wektorGryNaFizyke, katNaGre, yawZMacierzy } from '../uklad.js';
import { zastosujKadr } from '../kamera.js';
import { View3D } from '../../game/view3D.js';
import { Core3D } from '../../3d/core3d.js';
import { LejekKilwatera, LEJEK_TRYB, BRYLA_LADOWANIE } from '../../3d/warp/kilwater/lejek.js';
import { BRYLA, BRYLA_OGON_DOMYSLNY } from '../../3d/warp/kilwater/brylaTSL.js';

/** Nastawy kadru i obrazu skoku (narzędzia: `__gra.naped.kadr`). */
export const KADR_SKOKU = {
  /** kop skoku w kamerze 3D (0 — bez) */
  kop: 1,
  /** oddalenie skoku w kamerze 3D (0 — bez) */
  oddalenie: 1,
  /** obraz lotu i wyjścia skoku: 'bryla' (wolumetryczny kilwater wokół toru), 'tafla' (etap A), 'lejek' (etap 1) —
   *  ustawia przełącznik w grze „Obraz skoku” */
  obraz: 'bryla',
  /** szerokość ogona bryły: 'waski' / 'sredni' / 'szeroki' (prototyp) — przełącznik w grze „Ogon bryły skoku” */
  ogonBryly: BRYLA_OGON_DOMYSLNY,
  /** ładowanie w bryle: 'naciag' (naciag.js) / 'wir' (dawne) — przełącznik w grze „Ładowanie warpa” */
  ladowanie: BRYLA_LADOWANIE.naciag
};

/** Przełącznik w grze (rejestr `src/gra/przelaczniki.js`, panel F2): obraz lotu skoku gracza. Bez nowych pipeline'ów —
 *  wszystkie trzy obrazy są w rozgrzewce, zmiana to widoczność siatek (`naZywo`). */
export const PRZELACZNIK_OBRAZU_SKOKU = Object.freeze({
  id: 'obrazSkoku', nazwa: 'Obraz skoku (warp)', krotko: 'skok',
  opis: 'Kilwater lotu w skoku: bryła — wolumetryczny ślad 3D wokół toru (prototyp Gemini), tafla — płaska tafla z klinem (dawny obraz), lejek — wzór tafli na rurze wokół toru (próba 1). Tafla i lejek mają dawne, płaskie ładowanie.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'bryla', etykieta: 'bryła 3D' }),
    Object.freeze({ wartosc: 'tafla', etykieta: 'tafla' }),
    Object.freeze({ wartosc: 'lejek', etykieta: 'lejek' })
  ]),
  domyslna: 'bryla', tryb: 'naZywo'
});

/** Przełącznik w grze: szerokość ogona bryły (user 2026-12-14: „węższy tył — wali za szeroko”). Uniform — `naZywo`. */
export const PRZELACZNIK_OGONA_BRYLY = Object.freeze({
  id: 'brylaOgon', nazwa: 'Ogon bryły skoku', krotko: 'ogon',
  opis: 'Szerokość śladu 3D za statkiem w skoku: wąski i średni — przy rufie jak dotąd, dalej przestaje się rozszerzać; szeroki — prototyp Gemini (wachlarz rośnie przez cały ślad).',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'waski', etykieta: 'wąski' }),
    Object.freeze({ wartosc: 'sredni', etykieta: 'średni' }),
    Object.freeze({ wartosc: 'szeroki', etykieta: 'szeroki (prototyp)' })
  ]),
  domyslna: BRYLA_OGON_DOMYSLNY, tryb: 'naZywo'
});

/** Przełącznik w grze: ładowanie skoku w bryle (zgłoszenie 2026-12-22: dawne „słabym efektem”). Uniformy — `naZywo`. */
export const PRZELACZNIK_LADOWANIA = Object.freeze({
  id: 'ladowanieSkoku', nazwa: 'Ładowanie warpa', krotko: 'ładowanie',
  opis: 'Ładowanie skoku przy obrazie „bryła 3D”: nowe — przestrzeń ściąga się na kadłub, a na dziobie skrapla się czapa lotu; dawne — wir wokół okrętu z wiązką w przód.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: BRYLA_LADOWANIE.naciag, etykieta: 'nowe' }),
    Object.freeze({ wartosc: BRYLA_LADOWANIE.wir, etykieta: 'dawne' })
  ]),
  domyslna: BRYLA_LADOWANIE.naciag, tryb: 'naZywo'
});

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
      lensAllowed: true, tylkoKilwater: true, anchorSX: NaN, anchorSY: NaN };
    this._wIn = { dt: 0, state: 'idle', charge: 0, dirX: 1, dirY: 0, exitAge: -1, exitSlow: 0.7, exitHalt: 1.35, zoomRef: 0, zoomRefFar: 0, zoomBase: 0,
      arriving: false, arrivalDist: -1, viewW: 1600, viewH: 900, hyper: false };
    this._g = [0, 0];
    this._v2 = [0, 0];
    this._ostStan = 'idle';
    this._ostHiper = 'idle';
    this._czas = 0;
    this.wl = false;
    this.bryla = null;
    this._bStatek = { x: 0, y: 0, z: 0 };
    this._bKurs = { x: 1, y: 0, z: 0 };
  }

  async start() {
    // warp „Nurt” (ośrodek, duszki, drobiny, boki kadru, kilwater): siatki i kroki Core3D.fx z wpisami rozgrzewki —
    // przed `Core3D.warmup.flush` (moduły startują pod kurtyną, przed rozgrzewką)
    WarpNurt.init();
    this.wl = !!WarpNurt.initialized;
    // bryła kilwatera (siatka, wpis rozgrzewki, krok Core3D.fx po kroku „kilwater gracza”) — też przed `flush`
    if (this.wl && WarpNurt.kilwater && Core3D.scene) {
      this.bryla = new LejekKilwatera().attach(Core3D.scene, WarpNurt.kilwater);
      this.bryla.tryb = LEJEK_TRYB.bryla;
    }
    // przełącznik w grze „Obraz skoku” (panel F2): zapisany wybór działa od pierwszej klatki
    const R = this.ctx.przelaczniki;
    if (R && typeof R.dodaj === 'function') {
      const zastosuj = (v) => { KADR_SKOKU.obraz = String(v); };
      try { zastosuj(R.ma?.(PRZELACZNIK_OBRAZU_SKOKU.id) ? R.wartosc(PRZELACZNIK_OBRAZU_SKOKU.id) : R.dodaj({ ...PRZELACZNIK_OBRAZU_SKOKU, przyZmianie: zastosuj })); }
      catch (e) { this.ctx.zglos?.(`napęd: przełącznik obrazu skoku — ${e?.stack || e}`); }
      const zastosujOgon = (v) => { KADR_SKOKU.ogonBryly = String(v); };
      try { zastosujOgon(R.ma?.(PRZELACZNIK_OGONA_BRYLY.id) ? R.wartosc(PRZELACZNIK_OGONA_BRYLY.id) : R.dodaj({ ...PRZELACZNIK_OGONA_BRYLY, przyZmianie: zastosujOgon })); }
      catch (e) { this.ctx.zglos?.(`napęd: przełącznik ogona bryły — ${e?.stack || e}`); }
      const zastosujLad = (v) => { KADR_SKOKU.ladowanie = String(v); };
      try { zastosujLad(R.ma?.(PRZELACZNIK_LADOWANIA.id) ? R.wartosc(PRZELACZNIK_LADOWANIA.id) : R.dodaj({ ...PRZELACZNIK_LADOWANIA, przyZmianie: zastosujLad })); }
      catch (e) { this.ctx.zglos?.(`napęd: przełącznik ładowania skoku — ${e?.stack || e}`); }
    }
    const g = this.ctx.fiz?.gracz;
    if (g) { const ob = g.d.obrys; this.statek.w = ob.x1 - ob.x0; this.statek.h = ob.y1 - ob.y0; }
  }

  /** Stan napędu (fizyka) → `warp` i `hyper` w kształcie gry (układ GRY: y w dół) dla „Nurtu” i rigu kamery. */
  _przepisz(st, dt) {
    const w = this.warp, s = st ? st.warp : null;
    if (!s) { w.state = 'idle'; w.exitRamp = null; return; }
    w.state = s.state; w.charge = s.charge; w.chargeTime = s.chargeTime;
    predkoscNaGre(s.dir.x, s.dir.y, this._v2); w.dir.x = this._v2[0]; w.dir.y = this._v2[1]; w.dir.z = s.dir.z || 0;
    w.speed = s.speed; w.cruise = s.cruise; w.zone = s.zone; w.flybyFactor = s.flybyFactor;
    w.exitSlide = !!s.slide;
    const r = s.exitRamp;
    if (r) {
      // rampa: kopia z migawki (wiek z kroku fizyki 60 Hz; między krokami dosuwany zegarem obrazu — obraz płynny)
      if (!this.rampa || this.rampa.t0 !== r.t0) this.rampa = { _ageMig: NaN };
      const R = this.rampa;
      if (R._ageMig !== r.age) { Object.assign(R, r); R._ageMig = r.age; R.dirY = predkoscNaGre(r.dirX, r.dirY, this._v2)[1]; }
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
    S.x = S.pos.x = this._g[0]; S.y = S.pos.y = this._g[1]; S.angle = katNaGre(yaw);
    predkoscNaGre(b0.vel.x, b0.vel.y, this._v2); S.vx = S.vel.x = this._v2[0]; S.vy = S.vel.y = this._v2[1];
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
      if (stan === 'charging' && st?.warp && Number.isFinite(st.warp.chargeAngle)) { predkoscNaGre(Math.cos(st.warp.chargeAngle), Math.sin(st.warp.chargeAngle), this._v2); wi.dirX = this._v2[0]; wi.dirY = this._v2[1]; }
      else { wi.dirX = w.dir.x; wi.dirY = w.dir.y; }
    }
    wi.exitAge = r ? r.age : -1; wi.exitSlow = r ? r.tSlowEnd : 0.7; wi.exitHalt = r ? r.tHalt : 1.35;
    wi.arriving = w.exitSlide;
    stepCameraRigWarp(kam.rig, wi, tune);
    // --- kamera 3D przez kontrakt kamery (`zastosujKadr`, `src/gra/kamera.js`): oddalenie = oko wzdłuż osi widoku
    // (cel stoi; `warpZoomLog` rigu to log skali px — odległość × 1 / mnoż); kop w stanie wolnym — oko i cel cofnięte
    // wzdłuż kursu (w zablokowanej kop niesie wyprzedzenie rigu w `kamera.js`)
    const mnoz = KADR_SKOKU.oddalenie ? Math.exp(kam.rig.warpZoomLog || 0) : 1;
    const kd = this._kadr || (this._kadr = { oddalenie: 1, przesuniecie: null, _p: [0, 0, 0] });
    kd.oddalenie = Math.abs(mnoz - 1) > 1e-4 ? 1 / mnoz : 1; kd.przesuniecie = null;
    const lagPx = KADR_SKOKU.kop ? kam.rig.warpLagPx || 0 : 0;
    if (lagPx > 1e-3 && cam.stan === 'wolna') {
      const lag = lagPx * (ctx.okno.H / 1080) / Math.max(1e-6, kam.zoom * mnoz);
      // kurs w scenie: warp — kierunek skoku (układ gry → scena przez `uklad.js`), hipercruise — dziób (fizyka = scena)
      const hip = hiperZajety && !warpZajety;
      const k2 = this._v2;
      const M = og.rama.R;
      if (hip) { k2[0] = M[0]; k2[1] = M[3]; } else wektorGryNaFizyke(w.dir.x, w.dir.y, k2);
      kd._p[0] = -k2[0] * lag; kd._p[1] = -k2[1] * lag; kd._p[2] = -(hip ? M[6] : w.dir.z) * lag; kd.przesuniecie = kd._p;
    }
    if (kd.oddalenie !== 1 || kd.przesuniecie) zastosujKadr(cam, kd, ctx.kule);
    this._widok3D(cam);
    // --- bryła kilwatera: historia toru (środek kadłuba, oś), góra okrętu, kule ciał i oko kamery tej klatki (scena = fizyka)
    if (this.bryla) {
      const ob = KADR_SKOKU.obraz;
      this.bryla.tryb = ob === 'tafla' ? LEJEK_TRYB.tafla : ob === 'lejek' ? LEJEK_TRYB.lejek : LEJEK_TRYB.bryla;
      this.bryla.ogonBryly = KADR_SKOKU.ogonBryly;
      this.bryla.ladowanieBryly = KADR_SKOKU.ladowanie;
      const bs = this._bStatek, bk = this._bKurs, k2 = this._v2, sc = this._bSc || (this._bSc = [0, 0, 0]);
      fizykaNaScene(ctx.u, pos[0], pos[1], Number(pos[2]) || 0, sc);     // pozycja: scena = początek fizyki + fizyka
      bs.x = sc[0]; bs.y = sc[1]; bs.z = sc[2];
      // OŚ: kurs skoku tylko w locie, rampie i ślizgu. W ładowaniu `w.dir` trzyma kierunek POPRZEDNIEGO skoku (nowy ustawia
      // dopiero kop), więc efekt stoi na dziobie kadłuba w 3D; po kopie oś dochodzi z dziobu na kurs w ~0,1 s
      const M = og.rama.R;
      if (warpZajety && stan !== 'charging') {
        wektorGryNaFizyke(w.dir.x, w.dir.y, k2);
        const a = 1 - Math.exp(-dt / 0.04);
        bk.x += (k2[0] - bk.x) * a; bk.y += (k2[1] - bk.y) * a; bk.z += ((w.dir.z || 0) - bk.z) * a;
      } else { bk.x = M[0]; bk.y = M[3]; bk.z = M[6]; }
      const go = this.bryla.gora;
      go.x = M[2]; go.y = M[5]; go.z = M[8];
      this._kuleBryly(sc);
      this.bryla.klatka(bs, bk, cam.position);
    }
    // --- klatka „Nurtu” (kilwater, hipercruise) — kamera 3D (pass kilwatera i DIST przy `Core3D.jedenSwiat`)
    if (this.wl) {
      const R = this.ramka;
      R.dt = dt; R.cam = cam; R.camShake = cam; R.camFollow = true;
      R.trafficTime = this._czas;
      // `lensAllowed` — opływ hipercruise'u (HyperFlow) liczy się tylko przy nim; `tylkoKilwater` wyłącza resztę gałęzi
      // liczonych z góry (soczewka świata, smugi gwiazd i `?warpSW=1`, boki kadru) — w kamerze 3D byłyby nie na miejscu
      R.lensAllowed = true; R.tylkoKilwater = true;
      R.anchorSX = -(kam.rig.nominalX || 0); R.anchorSY = -(kam.rig.nominalY || 0);
      WarpNurt.player?.setLensFrame?.(kam.zoom, kam.zoom * tune.warpZoomOut, tune.warpArrivalFill, w.exitSlide);
      WarpNurt.update(R);
    }
  }

  /** Najbliższe kule ciał (scena) dla bryły: zasłaniają ją planety, także z kamerą w środku efektu. */
  _kuleBryly(sc) {
    const kule = this.ctx.kule, K = this.bryla.kule, n = BRYLA.kul, dl = this._kulaDl || (this._kulaDl = new Float64Array(n)), p = this._kulaP || (this._kulaP = [0, 0, 0]);
    dl.fill(Infinity); K.fill(0);
    for (let i = 0; kule && i < kule.length; i++) {
      const c = kule[i];
      graNaFizyke(this.ctx.u, c.x, c.y, this._v2);
      fizykaNaScene(this.ctx.u, this._v2[0], this._v2[1], 0, p);
      const dx = p[0] - sc[0], dy = p[1] - sc[1], dz = p[2] - sc[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) - c.R;
      // wstawienie do listy n najbliższych (rosnąco)
      for (let k = 0; k < n; k++) {
        if (d >= dl[k]) continue;
        for (let j = n - 1; j > k; j--) { dl[j] = dl[j - 1]; for (let q = 0; q < 4; q++) K[j * 4 + q] = K[(j - 1) * 4 + q]; }
        dl[k] = d; K[k * 4] = p[0]; K[k * 4 + 1] = p[1]; K[k * 4 + 2] = p[2]; K[k * 4 + 3] = c.R;
        break;
      }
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
      kilwater: this.wl && WarpNurt.kilwater ? { ...(WarpNurt.kilwater.stats || {}) } : null,
      bryla: this.bryla ? { tryb: this.bryla.tryb, ...this.bryla.statsBryla } : null };
  }
}
