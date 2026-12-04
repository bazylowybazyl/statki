// src/3d/haloRing/k7HallSunField.js
//
// SŁOŃCE POD DACHEM HALI K-7 przy zasilaniu hali (start gry — prośba użytkownika 2026-12-04: „halę pokażemy ciemną,
// wszystkie światła wyłączone, po czym włączymy wszystko po kolei”). Kadłuby, wieże i inne rzeczy gry w hali biorą słońce
// z maski słońca Core3D, która dachu hali nie zna (kamera widzi halę przez wycięty dach) — w dzień ciemna hala miałaby
// białe okręty w pełnym słońcu. Na czas ciemności i zapalania obrys hali idzie do maski jako POLE PRZESŁANIAJĄCE
// (`Core3D.setSunOcclusionField` — ten sam kanał co mrok pola pasa asteroid: kadłub w polu jest w głębokim cieniu,
// świeci tylko własnymi światłami), siła = `k7HallSunDark(powerT)` (haloPortK7Lights.js — słońce wraca z lampami
// i reflektorami). Tekstura transmitancji (R: 0 — w hali, 1 — poza nią, miękki brzeg) w osiach sceny (x, −y gry) na
// pudle obrysu hali; przebudowa tylko przy ruchu hali. Lustro CPU dla `Core3D.sunVisibilityAtWorld` (światła własne
// modeli okrętów pytają, czy okręt jest w głębokim cieniu) — `Core3D.sunFieldCpu` na czas pola, potem dawne.
// Pole zajmuje JEDYNE miejsce pola maski — pas asteroid przy halach K-7 śpi (wycięcia NEA); gdyby pole ustawił pas,
// to nie jest nasze (porównanie tekstury) i go nie ruszamy.
import * as THREE from 'three';
import { Core3D } from '../core3d.js';

const RES = 48;
const FEATHER = 260;   // miękki brzeg obrysu [j.]
const MARGIN = 400;    // zapas pudła tekstury wokół obrysu [j.]

export class K7HallSunField {
  constructor() {
    this.data = new Uint8Array(RES * RES).fill(255);
    const t = new THREE.DataTexture(this.data, RES, RES, THREE.RedFormat, THREE.UnsignedByteType);
    t.name = 'K-7: słońce pod dachem hali';
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.NoColorSpace;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.texture = t;
    this.rect = { x0: 0, y0: 0, w: 1, h: 1 };
    this._key = '';
    this._on = false;
    this._prevCpu = null;
    // hala w osiach sceny: środek, osie huba (x — wzdłuż ringu, z — w głąb hali), połówki
    this._h = { cx: 0, cy: 0, ux: 1, uy: 0, vx: 0, vy: 1, hx: 1, hz: 1 };
    this._cpu = (x, y) => this._transmittance(x, -y);
  }

  // Transmitancja w punkcie sceny (sx, sy): 0 w obrysie, 1 dalej niż FEATHER za nim.
  _transmittance(sx, sy) {
    const h = this._h;
    const dx = sx - h.cx, dy = sy - h.cy;
    const a = Math.abs(dx * h.ux + dy * h.uy) - h.hx;
    const b = Math.abs(dx * h.vx + dy * h.vy) - h.hz;
    const d = Math.max(a, b);
    if (d <= -FEATHER) return 0;
    if (d >= 0) return 1;
    const u = 1 + d / FEATHER;
    return u * u * (3 - 2 * u);
  }

  /**
   * Klatka: `place` — ring w świecie gry (createHaloRingPlacement), `frame` — rama hali w układzie lokalnym ringu
   * (rejestr: owner.frame), `layout` — układ hali (halfWidth, backZ, frontZ), `strength` 0…1 (k7HallSunDark).
   */
  update(place, frame, layout, strength) {
    if (!(strength > 0.001) || !place || !frame || !layout) { this.release(); return; }
    // osie huba w osiach sceny: lokalne ringu → świat gry (obrót grupy) → scena (y odwrócone)
    const c = place.cos, s = place.sin;
    const lx = frame.origin.x + frame.rx * (layout.backZ + layout.frontZ) * 0.5;
    const ly = frame.origin.y + frame.ry * (layout.backZ + layout.frontZ) * 0.5;
    const h = this._h;
    h.cx = place.x + lx * c - ly * s;
    h.cy = -(place.y - (lx * s + ly * c));
    h.ux = frame.tx * c - frame.ty * s; h.uy = frame.tx * s + frame.ty * c;
    h.vx = frame.rx * c - frame.ry * s; h.vy = frame.rx * s + frame.ry * c;
    h.hx = layout.halfWidth;
    h.hz = (layout.frontZ - layout.backZ) * 0.5;
    const ex = Math.abs(h.ux) * h.hx + Math.abs(h.vx) * h.hz + MARGIN;
    const ey = Math.abs(h.uy) * h.hx + Math.abs(h.vy) * h.hz + MARGIN;
    const r = this.rect;
    const key = `${Math.round(h.cx)},${Math.round(h.cy)},${h.ux.toFixed(4)},${h.uy.toFixed(4)}`;
    if (key !== this._key) {
      this._key = key;
      r.x0 = h.cx - ex; r.y0 = h.cy - ey; r.w = 2 * ex; r.h = 2 * ey;
      for (let j = 0; j < RES; j++) {
        const sy = r.y0 + (j + 0.5) / RES * r.h;
        for (let i = 0; i < RES; i++) this.data[j * RES + i] = Math.round(255 * this._transmittance(r.x0 + (i + 0.5) / RES * r.w, sy));
      }
      this.texture.needsUpdate = true;
    }
    Core3D.setSunOcclusionField?.(this.texture, r.x0, r.y0, r.w, r.h, strength);
    if (!this._on) {
      this._on = true;
      this._prevCpu = Core3D.sunFieldCpu;
    }
    Core3D.sunFieldCpu = this._cpu;
  }

  /** Koniec pola (praca hali): maska bez pola, lustro CPU jak przed nim. */
  release() {
    if (!this._on) return;
    this._on = false;
    if (Core3D.sunOcclusionField && Core3D.sunOcclusionField.texture === this.texture) Core3D.clearSunOcclusionField?.();
    if (Core3D.sunFieldCpu === this._cpu) Core3D.sunFieldCpu = this._prevCpu;
    this._prevCpu = null;
  }
}
