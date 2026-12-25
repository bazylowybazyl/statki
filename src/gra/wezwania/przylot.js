// ============================================================
// NOWA GRA — PRZYLOT I ODLOT WEZWANYCH OKRĘTÓW (obraz 3D): smuga światła wzdłuż toru i błysk w miejscu wyjścia z warpa.
//
// Własna instancja poświat z prymitywów bomb (`src/3d/bomby/efektyBomb3D.js`): jeden materiał rozgrzany przy ładowaniu, dane w buforze instancji, w biegu nic nie powstaje.
// Światło NARASTA: przez `CZASY.przed` pali się punkt wyjścia i rośnie smuga za nim, okręt pojawia się w błysku, a smuga za rufą gaśnie w niecałą sekundę. Odlot to samo w przód.
// Efekt tylko dodaje światło, więc nie zasłania pola; w pauzie stoi (czas gry).
// ============================================================
import * as THREE from 'three/webgpu';
import { utworzEfektyBomb } from '../../3d/bomby/efektyBomb3D.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { CZASY } from '../../okrety-szkielet/wezwania/wezwania.js';
import { scenaNaFizyke } from '../uklad.js';

/** Czas gaśnięcia [s], długość smugi [j.], jej półszerokość w długościach okrętu; światło małego okrętu jak dla `NAJMNIEJ` j. */
const GASNIE = 0.95, SMUGA = 2600, SZER = 0.13, NAJMNIEJ = 220, W_LOCIE = 24;
const BARWA = Object.freeze([0.4, 0.64, 1]), JASNA = Object.freeze([0.62, 0.8, 1]);
const gladko = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

export class ObrazPrzylotu {
  constructor(ctx) {
    this.ctx = ctx; this.grupa = new THREE.Group(); this.grupa.name = 'Wezwania (smugi i błyski)'; ctx.okr3d.grupa.add(this.grupa);
    this.efekty = utworzEfektyBomb({ grupa: this.grupa, ziarno: 20261225, kulMax: 2, sladowMax: 1, punktowSladu: 4, poswiatMax: 128, kadlubkowMax: 2 });
    // z całego zestawu potrzebne są same poświaty
    this.siatka = this.efekty.siatki.find((s) => s.name === 'Bomby — poświaty'); for (const s of this.efekty.siatki) if (s !== this.siatka) this.grupa.remove(s);
    this.siatka.name = 'Wezwania — smugi i błyski'; this.L = []; this.wolne = Array.from({ length: W_LOCIE }, () => ({ q: null, id: null, odlot: false, t: 0, m: 0, x: 0, y: 0, z: 0, x0: 0, y0: 0, c: 1, s: 0 }));
    this.pocz = new Float64Array(3); this._oko = new Float64Array(3); this._kam = { przod: null, prawo: null, gora: null, oko: this._oko };
    ctx.Core3D.warmup.add({ name: 'wezwania: smuga i błysk przylotu', objects: () => [this.siatka], phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
  }

  /** Okręt `q` (`Wezwania.okrety`) wyszedł z warpa albo dostał rozkaz odlotu. */
  dodaj(q, odlot) {
    const r = this.wolne.pop(); if (!r) return; r.q = q; r.id = q.id; r.odlot = odlot; r.t = 0; r.m = Math.max(NAJMNIEJ, q.typ.m); r.c = Math.cos(q.kurs); r.s = Math.sin(q.kurs);
    r.x = r.x0 = odlot ? q.x : q.plan.x0; r.y = r.y0 = odlot ? q.y : q.plan.y0; r.z = q.z; this.L.push(r);
  }
  wyczysc() { while (this.L.length) this.wolne.push(this.L.pop()); }

  /** Poza obrazu okrętu, póki jest w świecie; potem zostaje ostatnia. */
  _poza(r) {
    const p = this.ctx.okr3d.poId.get(r.id)?.rama; if (!p) return;
    r.x = p.pos[0]; r.y = p.pos[1]; r.z = p.pos[2]; const l = Math.sqrt(p.R[0] * p.R[0] + p.R[3] * p.R[3]) || 1; r.c = p.R[0] / l; r.s = p.R[3] / l;
  }
  _smuga(x, y, z, bx, by, m, szer, jasn) { if (jasn > 0.02) this.efekty.swiatlo(x, y, z, bx, by, z, m * SZER * szer, BARWA[0], BARWA[1], BARWA[2], jasn, 4); }
  _punkt(x, y, z, r, jasn) { if (jasn > 0.02) this.efekty.swiatlo(x, y, z, x, y, z, r, JASNA[0], JASNA[1], JASNA[2], jasn, 3); }
  /** Błysk `t` s po wyjściu albo zniknięciu: małe jasne jądro i szeroka, słaba łuna, przez którą widać pole. */
  _blysk(x, y, z, m, t) { this._punkt(x, y, z, m * (0.32 + 0.1 * gladko(t / 0.2)), (1.6 + 1.2 * Math.min(1, t / 0.06)) * (1 - gladko((t - 0.04) / 0.26))); this._punkt(x, y, z, m * (0.6 + 0.8 * gladko(t / 0.35)), 0.36 * (1 - gladko((t - 0.05) / 0.5))); }

  /** Klatka: okręty z `Wezwania.okrety` (ładowanie przed wyjściem), zapisane przyloty i odloty. dt — czas gry. */
  klatka(okrety, dt, cam) {
    const e = this.efekty, L = this.L, P = this.pocz; let jest = L.length > 0;
    if (!jest) for (const q of okrety) if ((q.stan === 'leci' && q.plan) || (q.stan === 'wychodzi' && q.id === null)) { jest = true; break; }
    if (!jest) { if (this.grupa.visible) { this.grupa.visible = false; e.wyczysc(); } return; }
    this.grupa.visible = true; scenaNaFizyke(this.ctx.u, cam.cel[0], cam.cel[1], cam.cel[2], P); this.grupa.position.set(P[0], P[1], P[2]); this.grupa.updateMatrixWorld(true); e.poczatekKlatki(P[0], P[1], P[2], true);
    for (const q of okrety) {
      if (!q.plan || !(q.stan === 'leci' || (q.stan === 'wychodzi' && q.id === null))) continue;
      const k = gladko(q.stan === 'leci' ? 1 - (q.za - q.plan.T) / CZASY.przed : 1), p = q.plan, c = Math.cos(p.kurs), s = Math.sin(p.kurs), m = Math.max(NAJMNIEJ, q.typ.m), d = SMUGA * (0.25 + 0.75 * k);
      this._smuga(p.x0, p.y0, p.z, p.x0 - c * d, p.y0 - s * d, m, 0.4 + 0.6 * k, 2.4 * k); this._punkt(p.x0, p.y0, p.z, m * (0.12 + 0.2 * k), 1.6 * k);
    }
    for (let i = L.length - 1; i >= 0; i--) {
      const r = L[i]; r.t += dt; const kon = r.odlot ? CZASY.odlot : 0; if (r.t > kon + GASNIE) { L[i] = L[L.length - 1]; L.pop(); r.q = null; this.wolne.push(r); continue; }
      if (r.odlot) this._odlot(r, r.t - kon); else this._przylot(r);
    }
    scenaNaFizyke(this.ctx.u, cam.position.x, cam.position.y, cam.position.z, this._oko); const K = this._kam; K.przod = cam.przod; K.prawo = cam.prawo; K.gora = cam.gora; e.klatka(dt, K, null);
  }
  _przylot(r) {
    this._poza(r); const { t, m, c, s } = r, g = 1 - gladko(t / GASNIE), k = gladko(t / GASNIE), rx = r.x - c * m * 0.42, ry = r.y - s * m * 0.42;
    // koniec smugi dogania okręt: światło zbiega się do rufy
    const bx = r.x0 - c * SMUGA, by = r.y0 - s * SMUGA; this._smuga(rx, ry, r.z, bx + (rx - bx) * k, by + (ry - by) * k, m, 0.45 + 0.75 * g, 3 * g);
    this._blysk(r.x0 + (r.x - r.x0) * 0.4, r.y0 + (r.y - r.y0) * 0.4, r.z, m, t);
  }
  /** t < 0 — ładowanie przy dziobie, t ≥ 0 — okręt zniknął w błysku, smuga ucieka w przód. */
  _odlot(r, t) {
    if (t < 0.05) this._poza(r); const { m, c, s } = r, x = r.x + c * m * 0.45, y = r.y + s * m * 0.45;
    if (t < 0) { const k = gladko(1 + t / CZASY.odlot), d = SMUGA * 0.6 * k; this._smuga(x, y, r.z, x + c * d, y + s * d, m, 0.4 + 0.6 * k, 2.2 * k); this._punkt(x, y, r.z, m * (0.12 + 0.2 * k), 1.6 * k); return; }
    const g = 1 - gladko(t / 0.7), b = 3600 * (1 - (1 - Math.min(1, t / 0.5)) ** 3), a = Math.max(0, b - SMUGA * g);
    this._smuga(r.x + c * b, r.y + s * b, r.z, r.x + c * a, r.y + s * a, m, 0.45 + 0.75 * g, 3 * g); this._blysk(r.x, r.y, r.z, m, t);
  }
}
