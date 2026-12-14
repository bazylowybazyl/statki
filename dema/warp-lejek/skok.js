// dema/warp-lejek/skok.js — TORY SCEN I SKOK ATLASA po torze (moduł czysty: bez three i DOM; demo „Warp — lejek ze śladem”).
//
// Układ: GRA 2D (x w prawo, y w dół — jak mapa układu nowej gry `src/gra/mapaUkladu.js`); scena Core3D: X = x, Y = −y.
// TORY (prawdziwe planety nowej gry, świat nie przesunięty ani przeskalowany — decyzja użytkownika 2026-12-05):
//  • odcinek prosty;
//  • tor z omijaniem kuli: łamana z PLANERA GRY (`planujTrase` — `src/okrety-szkielet/naped/trasa.js`, krok 2: punkt
//    objazdu 1,18 × promień omijania max(R + atmosfera, płyta ringu) + 2000 j.), przelatywana w demie JEDNYM skokiem:
//    narożniki łamanej zaokrąglone łukiem wpisanym (`torZTrasy`), łuk nie bliżej kuli niż jej promień omijania.
//    AGENT: automat kroku 2 leci dziś każdy odcinek ≥ 40 tys. j. OSOBNYM skokiem (ładowanie, kop, wyjście, ślizg,
//    hamulec, obrót) — wtedy ślad skoku jest prosty; czy skok ma iść po łamanej jednym ciągiem — decyzja użytkownika.
// SKOK (profil prędkości gry — `src/game/warpDrive.js`, te same funkcje co fizyka skoku gracza): ładowanie `chargeTime`
// 0,8 s, kop → prędkość przelotowa z planu (`planWarpCruise`, napęd Atlasa Mk II 175 tys. j/s — `warpTripTuneFor`), wejście
// smoothstep 0,9 s i gonienie 6/s, zwolnienie przy ciałach (`warpFlybyFactor` w miejscu i kursie statku, podłoga
// `warpSpeedFactor`), wyjście, gdy do końca toru zostaje droga rampy (`warpExitRampDistance`), rampa wyjścia z pędem
// (`createWarpExitRamp`, vEnd = 3 × prędkość bojowa — WARP_EXIT_MOMENTUM), ślizg (opóźnienie × 1,5) i hamulec.
// Wynik: poza statku (x, y, kurs gry, prędkość) i obiekt `warp` w kształcie gry dla „Nurtu” (stan, ładowanie, kierunek,
// rampa z wiekiem, ślizg — jak `obrazSkoku.js` kroku 2).
import {
  planWarpCruise, warpTripTuneFor, warpFlybyFactor, warpSpeedFactor, createWarpExitRamp, sampleWarpExitRamp,
  warpExitRampDistance, WARP_EXIT, WARP_EXIT_MOMENTUM, WARP_SLOW_FLOOR
} from '../../src/game/warpDrive.js';

/** Atlas: napęd i lot (driveModes.js: warp_mk2; shipFlightSpecs.js: atlas). */
export const ATLAS_LOT = Object.freeze({ warp: 175000, vBoj: 507, accel: 160, decel: 200, obrot: 18, chargeTime: 0.8 });

/** Odcinek prosty (gra). */
export function torOdcinek(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy) || 1;
  return { seg: [{ t: 'l', x0, y0, dx: dx / len, dy: dy / len, len }], len };
}

/**
 * Tor po łamanej (gra: punkty [{ x, y }], pierwszy = start) z narożnikami zaokrąglonymi łukiem wpisanym o promieniu
 * `R` (styczne ≤ 45% sąsiednich odcinków); `kule` ([{ x, y, r }] — promień omijania, gra): łuk zmniejszany, aż żaden
 * jego punkt nie wchodzi w kulę (łamana planera sama jest wolna). Zwraca { seg, len, punkty, rLuku: [promienie] }.
 */
export function torZTrasy(punkty, R = 60000, kule = []) {
  const seg = [], rLuku = [];
  let px = punkty[0].x, py = punkty[0].y;
  for (let i = 1; i < punkty.length; i++) {
    const a = punkty[i - 1], b = punkty[i], c = punkty[i + 1];
    if (!c) { seg.push(torOdcinek(px, py, b.x, b.y).seg[0]); break; }
    let d1x = b.x - a.x, d1y = b.y - a.y; const l1 = Math.hypot(d1x, d1y); d1x /= l1; d1y /= l1;
    let d2x = c.x - b.x, d2y = c.y - b.y; const l2 = Math.hypot(d2x, d2y); d2x /= l2; d2y /= l2;
    const fi = Math.acos(Math.max(-1, Math.min(1, d1x * d2x + d1y * d2y)));
    const sg = Math.sign(d1x * d2y - d1y * d2x) || 1;
    if (fi < 1e-4) continue;
    let r = Math.min(R, Math.min(0.45 * l1, 0.45 * l2) / Math.tan(fi / 2));
    let luk = null;
    for (let k = 0; k < 40; k++) {
      const t = r * Math.tan(fi / 2);
      const sx = b.x - d1x * t, sy = b.y - d1y * t;
      const cx = sx - sg * d1y * r, cy = sy + sg * d1x * r;      // środek łuku po stronie skrętu
      const a0 = Math.atan2(sy - cy, sx - cx), da = sg * fi;
      luk = { t: 'a', cx, cy, r, a0, da, len: r * fi, sx, sy, ex: b.x + d2x * t, ey: b.y + d2y * t };
      // najbliższy kuli punkt łuku (próbki) ≥ promień omijania
      let ok = true;
      for (let j = 0; j <= 24 && ok; j++) {
        const an = a0 + da * j / 24, x = cx + r * Math.cos(an), y = cy + r * Math.sin(an);
        for (const q of kule) if (Math.hypot(x - q.x, y - q.y) < q.r) { ok = false; break; }
      }
      if (ok) break;
      r *= 0.85;
    }
    seg.push(torOdcinek(px, py, luk.sx, luk.sy).seg[0]);
    seg.push(luk);
    rLuku.push(luk.r);
    px = luk.ex; py = luk.ey;
  }
  let len = 0; for (const g of seg) len += g.len;
  return { seg, len, punkty: punkty.map((p) => ({ x: p.x, y: p.y })), rLuku };
}

/** Punkt toru w drodze s [j.] (za końcem — prosta przedłużona). out: x, y, dx, dy (kurs jednostkowy, gra). */
export function punktToru(tor, s, out = { x: 0, y: 0, dx: 1, dy: 0 }) {
  let rest = Math.max(0, s);
  const n = tor.seg.length;
  for (let i = 0; i < n; i++) {
    const g = tor.seg[i];
    if (rest <= g.len || i === n - 1) {
      if (g.t === 'l') {
        out.x = g.x0 + g.dx * rest; out.y = g.y0 + g.dy * rest; out.dx = g.dx; out.dy = g.dy;
      } else {
        const u = Math.min(rest, g.len) / g.len, a = g.a0 + g.da * u, sg = Math.sign(g.da) || 1;
        out.x = g.cx + g.r * Math.cos(a); out.y = g.cy + g.r * Math.sin(a);
        out.dx = -Math.sin(a) * sg; out.dy = Math.cos(a) * sg;
        if (rest > g.len) { out.x += out.dx * (rest - g.len); out.y += out.dy * (rest - g.len); }
      }
      return out;
    }
    rest -= g.len;
  }
  return out;
}

/** Ciała do zwolnienia przy przelocie (gra: x, y, r — promień rysowanej kuli; reach 0). */
export function cialaZwolnienia(kule) {
  return kule.filter((k) => k.id !== 'sun').map((k) => ({ x: k.x, y: k.y, r: k.R, reach: 0 }))
    .concat(kule.filter((k) => k.id === 'sun').map((k) => ({ x: k.x, y: k.y, r: k.R, reach: 0 })));
}

/**
 * Skok Atlasa po torze. stany: 'postoj' (stery ręczne — W/S, A/D), 'ladowanie', 'lot', 'wyjscie' (rampa), 'slizg',
 * 'hamulec'. Obiekt `warp` (gra) i poza (`x`, `y`, `kurs` — kąt gry, `v`) aktualne po `krok`.
 */
export class SkokAtlasa {
  constructor({ L = 1980, cialaSpowolnienia = [], lot = ATLAS_LOT } = {}) {
    this.L = L;
    this.lot = lot;
    this.ciala = cialaSpowolnienia;
    this.tune = warpTripTuneFor(lot.warp);
    this.stan = 'postoj';
    this.tor = null;
    this.s = 0;
    this.v = 0;
    this.x = 0; this.y = 0; this.kurs = 0;
    this.dx = 1; this.dy = 0;
    this.t = 0;            // czas fazy
    this.vc = 0;           // prędkość przelotowa z planu
    this.prog = 0;
    this.v0 = 0;
    this.fb = 1;
    this.vEnd = WARP_EXIT_MOMENTUM.k * lot.vBoj;
    this.rampa = null;
    this.stery = { naprzod: false, wstecz: false, lewo: false, prawo: false };
    this.kopy = 0;
    this._p = { x: 0, y: 0, dx: 1, dy: 0 };
    const self = this;
    this.warp = {
      state: 'idle', charge: 0, chargeTime: lot.chargeTime, dir: { x: 1, y: 0 }, speed: lot.warp, cruise: 0, zone: 1,
      flybyFactor: 1, exitRamp: null, exitSlide: { active: false, speed: 0 }, targetBody: null, originBody: null,
      isBusy() { return self.stan === 'ladowanie' || self.stan === 'lot' || self.stan === 'wyjscie'; }
    };
  }

  /** Statek w miejscu (gra), kurs [rad gry], bez prędkości; stery ręczne. */
  ustaw(x, y, kurs) {
    this.x = x; this.y = y; this.kurs = kurs; this.v = 0; this.stan = 'postoj'; this.tor = null; this.rampa = null;
    this.dx = Math.cos(kurs); this.dy = Math.sin(kurs);
    this._warpOut();
  }

  /** Skok po torze od jego początku (statek stawiany na początku, dziobem wzdłuż toru). */
  skok(tor) {
    this.tor = tor;
    this.s = 0;
    const p = punktToru(tor, 0, this._p);
    this.x = p.x; this.y = p.y; this.dx = p.dx; this.dy = p.dy; this.kurs = Math.atan2(p.dy, p.dx);
    this.v = 0;
    this.stan = 'ladowanie'; this.t = 0;
    this.rampa = null;
    this._warpOut();
  }

  /** Skok w dziób z bieżącego miejsca (stery ręczne): prosty tor `dl` j. */
  skokWDziob(dl = 450000) {
    const tor = torOdcinek(this.x, this.y, this.x + Math.cos(this.kurs) * dl, this.y + Math.sin(this.kurs) * dl);
    const v = this.v;
    this.skok(tor);
    this.v = v;
  }

  krok(dt) {
    let rest = Math.max(0, Math.min(0.1, dt));
    while (rest > 1e-9) { const h = Math.min(rest, 1 / 120); this._krok(h); rest -= h; }
    this._warpOut();
  }

  _krok(dt) {
    const T = this.lot;
    this.t += dt;
    if (this.stan === 'postoj') {
      const st = this.stery;
      const w = ((st.lewo ? 1 : 0) - (st.prawo ? 1 : 0)) * T.obrot * Math.PI / 180;
      this.kurs -= w * dt;          // gra: y w dół — obrót w lewo (przeciwnie do zegara na ekranie) = kąt gry maleje
      const a = st.naprzod ? T.accel : st.wstecz ? -T.decel : -Math.sign(this.v) * Math.min(Math.abs(this.v) / dt, T.decel * 0.5);
      this.v = Math.max(-T.vBoj * 0.4, Math.min(T.vBoj, this.v + a * dt));
      this.dx = Math.cos(this.kurs); this.dy = Math.sin(this.kurs);
      this.x += this.dx * this.v * dt; this.y += this.dy * this.v * dt;
      return;
    }
    if (this.stan === 'ladowanie') {
      this.v = Math.max(0, this.v - T.decel * dt);
      this._ruch(dt);
      if (this.t >= T.chargeTime) this._kop();
      return;
    }
    if (this.stan === 'lot') {
      this.prog = Math.min(1, this.prog + dt / 0.9);
      const ease = this.prog * this.prog * (3 - 2 * this.prog);
      this.fb = warpFlybyFactor(this.x, this.y, this.dx, this.dy, this.ciala);
      const vmax = this.vc * warpSpeedFactor(1, this.fb, WARP_SLOW_FLOOR);
      const vs = Math.min(this.v0, vmax);
      const target = vs + (vmax - vs) * ease;
      this.v += (target - this.v) * Math.min(1, 6 * dt);
      this._ruch(dt);
      if (this.tor.len - this.s <= warpExitRampDistance(this.v, this.L, this.vEnd)) {
        this.rampa = createWarpExitRamp({ v0: this.v, hullLength: this.L, dirX: this.dx, dirY: this.dy, vEnd: this.vEnd });
        this.stan = 'wyjscie'; this.t = 0;
      }
      return;
    }
    if (this.stan === 'wyjscie' || this.stan === 'slizg' || this.stan === 'hamulec') {
      const R = this.rampa;
      if (R) { R.age += dt; if (R.age >= R.tHalt) R.active = false; }
      if (this.stan === 'wyjscie') {
        this.v = sampleWarpExitRamp(R, R.age).speed;
        if (R.age >= R.tHalt) { this.stan = 'slizg'; this.t = 0; this.v = this.vEnd; }
      } else if (this.stan === 'slizg') {
        this.v = Math.max(T.vBoj, this.v - WARP_EXIT_MOMENTUM.slideDecelMul * T.decel * dt);
        if (this.v <= T.vBoj + 1e-6) { this.stan = 'hamulec'; this.t = 0; }
      } else {
        this.v = Math.max(0, this.v - T.decel * dt);
      }
      if (R && R.age > R.tHalt + WARP_EXIT.settle) this.rampa = null;
      this._ruch(dt);
      if (this.stan === 'hamulec' && this.v <= 0 && !this.rampa) this.stan = 'postoj';
    }
  }

  _kop() {
    const tor = this.tor, p = this._p;
    punktToru(tor, this.s, p);
    // ciała względem cięciwy od miejsca kopu do końca toru (plan prędkości gry liczy po prostej)
    const e = punktToru(tor, tor.len, { x: 0, y: 0, dx: 1, dy: 0 });
    let cx = e.x - p.x, cy = e.y - p.y;
    const cl = Math.hypot(cx, cy) || 1; cx /= cl; cy /= cl;
    const bodies = this.ciala.map((b) => ({ along: (b.x - p.x) * cx + (b.y - p.y) * cy, lateral: (b.y - p.y) * cx - (b.x - p.x) * cy, r: b.r, reach: b.reach }));
    const plan = planWarpCruise({ dist: tor.len - this.s, v0: this.v, hullLength: this.L, bodies, floor: WARP_SLOW_FLOOR }, this.tune);
    this.vc = plan.speed;
    this.v0 = this.v;
    this.prog = 0;
    this.stan = 'lot'; this.t = 0;
    this.kopy++;
  }

  _ruch(dt) {
    this.s += this.v * dt;
    const p = punktToru(this.tor, this.s, this._p);
    this.x = p.x; this.y = p.y; this.dx = p.dx; this.dy = p.dy;
    this.kurs = Math.atan2(p.dy, p.dx);
  }

  /** Obiekt `warp` w kształcie gry (WarpNurt / WarpPlayerFx / kilwater). */
  _warpOut() {
    const w = this.warp;
    w.state = this.stan === 'ladowanie' ? 'charging' : this.stan === 'lot' ? 'active' : 'idle';
    w.charge = this.stan === 'ladowanie' ? Math.min(this.t, w.chargeTime) : 0;
    w.dir.x = this.dx; w.dir.y = this.dy;
    w.cruise = this.vc;
    w.flybyFactor = this.stan === 'lot' ? this.fb : 1;
    w.exitRamp = this.rampa;
    w.exitSlide.active = this.stan === 'slizg';
    w.exitSlide.speed = this.v;
  }
}
