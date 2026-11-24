// src/ui/zone/zoneOverlay.js
//
// NAKŁADKA 2D STREFY MIĘDZYGWIEZDNEJ (etap 1A, SPEC § „Lot i HUD strefy w grze”, reguła `strefa-w-grze`): etykiety
// układów, punkty skoku, floty, trasa, zasięg czujników, fala skanu, HUD przy kursorze (kursor = centrum informacji,
// bez ramek) i dziennik. Dopóki obrazu GPU strefy nie ma (moduł `src/3d/sector/zoneView.js` — etap 1B), nakładka
// rysuje też OBRAZ ZASTĘPCZY: czarne tło, mgławice z gęstości rozgrywki (wypiek raz, `nebulaDensityAt`), szlaki,
// gwiazdy układów (kropki w barwie klasy), floty (groty) i Atlas z ogonem. Nic ponad poziom eksploracji.
//
// Moduł strony (kanwa 2D gry `#c`): bez three, bez stanu gry poza tym, co poda wołający (`zm` — kontroler trybu
// `src/game/zone/zoneMode.js`). Rysunek bez alokacji poza napisami (formatowane liczby).

import { STAR_CLASSES } from '../../game/sector/sectorStars.js';
import { nebulaDensityAt, jumpPointPosition, ZONE, JUMP_CORNERS } from '../../game/sector/sectorZone.js';
import { EXPLORE, EXPLORE_LABELS } from '../../game/sector/sectorExploration.js';
import { FLEET_MODE, FLEET_DEFAULTS } from '../../game/sector/sectorFleets.js';
import { SECTOR_FLIGHT } from '../../game/sector/sectorFlight.js';
import { PLANET_TYPE_LABELS } from '../../game/sector/sectorBodies.js';
import { FACTIONS } from '../../data/factions.js';
import { zoneSystemName, zoneRouteInfo, zoneRouteIndex, zoneFleetVisible, ZONE_STATE } from '../../game/zone/zoneState.js';

/** Rozmiar gwiazdy [px CSS] — jak shader dema (`STAR_SIZE`, dema/mapa-gwiezdna-obraz.js). */
export const ZONE_STAR_SIZE = Object.freeze({ k: 0.075, min: 2.6, max: 20 });
const NEBULA_PX_PER_LY = 2;
const NEBULA_COLORS = Object.freeze({ emisyjna: [255, 96, 120], pylowa: [190, 140, 110], ciemna: [70, 60, 90], fioletowa: [170, 110, 255] });
const PLANET_COLORS = Object.freeze({
  terran: '#5cc77a', ocean: '#3f86e0', desert: '#dba65c', rocky: '#a0958b', ice: '#c4e6f2',
  volcanic: '#e85f3c', barren: '#858585', toxic: '#bccd4c', gas: '#dcb88e', ice_giant: '#82bfe0'
});
const TAIL_N = 48;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v, d = 1) => Number(v).toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
export function fmtZoneTime(s) {
  if (!Number.isFinite(s)) return '—';
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return m > 0 ? `${m} min ${String(r).padStart(2, '0')} s` : `${r} s`;
}
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/**
 * Nakładka strefy dla sektora `sector`. `draw(ctx, zm, o)` — o: { W, H (px CSS), dpr, gpuImage (obraz GPU pod
 * spodem — bez obrazu zastępczego), mouseX, mouseY, keys (etykiety klawiszy) }. `pickSystem(zm, px, py)` — indeks
 * układu pod kursorem albo −1; `hit` — prostokąty klikalne ostatniej klatki (WYZNACZ KURS).
 */
export function createZoneOverlay(sector) {
  const ov = {
    sector,
    nebulaCanvas: null,
    _nebulaReady: false,
    tail: new Float32Array(TAIL_N * 2),
    tailN: 0,
    tailHead: 0,
    tailAcc: 0,
    hit: { route: { x: 0, y: 0, w: 0, h: 0, on: false } },
    _p: { x: 0, y: 0 },
    _q: { x: 0, y: 0 },
    _jp: { x: 0, y: 0 },
    view: { x: 0, y: 0, z: 190, W: 1600, H: 900 },

    /** Mgławice z gęstości rozgrywki (ta sama funkcja co HUD) — wypiek raz, ~10 ms. */
    bakeNebulae() {
      if (ov._nebulaReady) return ov.nebulaCanvas;
      const B = sector.bounds;
      const w = Math.ceil((B.x1 - B.x0) * NEBULA_PX_PER_LY);
      const h = Math.ceil((B.y1 - B.y0) * NEBULA_PX_PER_LY);
      const c = makeCanvas(w, h);
      const g = c.getContext('2d');
      const img = g.createImageData(w, h);
      const d = img.data;
      for (const n of sector.nebulae) {
        const col = NEBULA_COLORS[n.kind] || NEBULA_COLORS.emisyjna;
        const r = n.rx * 1.3;
        const x0 = Math.max(0, Math.floor((n.x - r - B.x0) * NEBULA_PX_PER_LY));
        const x1 = Math.min(w - 1, Math.ceil((n.x + r - B.x0) * NEBULA_PX_PER_LY));
        const y0 = Math.max(0, Math.floor((n.y - r - B.y0) * NEBULA_PX_PER_LY));
        const y1 = Math.min(h - 1, Math.ceil((n.y + r - B.y0) * NEBULA_PX_PER_LY));
        for (let py = y0; py <= y1; py++) {
          const wy = B.y0 + (py + 0.5) / NEBULA_PX_PER_LY;
          for (let px = x0; px <= x1; px++) {
            const wx = B.x0 + (px + 0.5) / NEBULA_PX_PER_LY;
            const dens = nebulaDensityAt(n, wx, wy);
            if (dens <= 0.01) continue;
            const i = (py * w + px) * 4;
            const a = Math.min(1, dens) * (n.kind === 'ciemna' ? 0.55 : 0.42);
            // mieszanie z tym, co już jest (mgławice się nakładają)
            const old = d[i + 3] / 255;
            const na = a + old * (1 - a);
            if (na <= 0) continue;
            d[i] = (col[0] * a + d[i] * old * (1 - a)) / na;
            d[i + 1] = (col[1] * a + d[i + 1] * old * (1 - a)) / na;
            d[i + 2] = (col[2] * a + d[i + 2] * old * (1 - a)) / na;
            d[i + 3] = na * 255;
          }
        }
      }
      g.putImageData(img, 0, 0);
      ov.nebulaCanvas = c;
      ov._nebulaReady = true;
      return c;
    },

    toScreen(x, y, out) {
      const v = ov.view;
      out.x = (x - v.x) * v.z + v.W / 2;
      out.y = (y - v.y) * v.z + v.H / 2;
      return out;
    },
    toWorld(px, py, out) {
      const v = ov.view;
      out.x = v.x + (px - v.W / 2) / v.z;
      out.y = v.y + (py - v.H / 2) / v.z;
      return out;
    },

    /** Układ pod kursorem (bez ukrytych) — indeks albo −1. */
    pickSystem(zm, px, py, radius = 16) {
      const st = zm.state;
      let best = -1;
      let bd = radius * radius;
      const S = sector.systems;
      for (let i = 0; i < S.length; i++) {
        if (st.exploration.level[i] === EXPLORE.HIDDEN) continue;
        ov.toScreen(S[i].x, S[i].y, ov._p);
        const d = (ov._p.x - px) ** 2 + (ov._p.y - py) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    },

    /** Klik w „WYZNACZ KURS” (prostokąt ostatniej klatki). */
    hitRoute(px, py) {
      const r = ov.hit.route;
      return r.on && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    },

    /** Ogon Atlasa (obraz zastępczy): próbka co 0,06 s. */
    pushTail(x, y, dt) {
      ov.tailAcc += dt;
      if (ov.tailAcc < 0.06 && ov.tailN > 0) return;
      ov.tailAcc = 0;
      ov.tailHead = (ov.tailHead + 1) % TAIL_N;
      ov.tail[ov.tailHead * 2] = x;
      ov.tail[ov.tailHead * 2 + 1] = y;
      if (ov.tailN < TAIL_N) ov.tailN++;
    },
    resetTail() { ov.tailN = 0; },

    draw(ctx, zm, o) {
      const st = zm.state;
      if (!st) return;
      const W = o.W;
      const H = o.H;
      const dpr = o.dpr || 1;
      const cam = zm.cam;
      const v = ov.view;
      v.x = cam.x; v.y = cam.y; v.z = cam.view || cam.zoom; v.W = W; v.H = H;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!o.gpuImage) drawBackdrop(ctx, zm, W, H);
      drawMarks(ctx, zm, W, H, o);
      if (zm.map.open) drawMapHud(ctx, zm, W, H, o);
      else if (zm.mode === 'zone' && !zm.locked) drawHud(ctx, zm, W, H, o);
      drawLog(ctx, zm, W, H);
      ctx.restore();
    }
  };

  const inView = (x, y, m, W, H) => {
    ov.toScreen(x, y, ov._p);
    return ov._p.x > -m && ov._p.x < W + m && ov._p.y > -m && ov._p.y < H + m;
  };
  const starSize = (cls) => clamp(ov.view.z * ZONE_STAR_SIZE.k, ZONE_STAR_SIZE.min, ZONE_STAR_SIZE.max) * (STAR_CLASSES[cls]?.mapSize || 1);
  const factionColor = (id) => FACTIONS[id]?.color || '#94a3b8';

  function drawBackdrop(ctx, zm, W, H) {
    const st = zm.state;
    const P = ov._p;
    const Q = ov._q;
    const z = ov.view.z;
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, W, H);
    // mgławice (gęstość rozgrywki)
    const neb = ov.bakeNebulae();
    const B = sector.bounds;
    ov.toScreen(B.x0, B.y0, P);
    ov.toScreen(B.x1, B.y1, Q);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(neb, P.x, P.y, Q.x - P.x, Q.y - P.y);
    ctx.globalAlpha = 1;
    // brzeg sektora
    ctx.strokeStyle = 'rgba(120, 150, 210, 0.16)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1;
    ctx.strokeRect(P.x, P.y, Q.x - P.x, Q.y - P.y);
    ctx.setLineDash([]);
    // szlaki handlowe
    ctx.strokeStyle = `rgba(150, 175, 220, ${0.10 + 0.08 * smooth01(10, 60, z)})`;
    ctx.beginPath();
    const S = sector.systems;
    for (const l of sector.lanes) {
      ov.toScreen(S[l[0]].x, S[l[0]].y, P);
      ov.toScreen(S[l[1]].x, S[l[1]].y, Q);
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(Q.x, Q.y);
    }
    ctx.stroke();
    // gwiazdy układów
    for (let i = 0; i < S.length; i++) {
      const lv = st.exploration.level[i];
      if (lv === EXPLORE.HIDDEN) continue;
      const s = S[i];
      const r = starSize(s.star) * 0.42;
      if (!inView(s.x, s.y, r + 4, W, H)) continue;
      ctx.fillStyle = STAR_CLASSES[s.star]?.color || '#fff';
      ctx.globalAlpha = lv >= EXPLORE.SCANNED ? 1 : 0.7;
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (r > 2.5) {
        ctx.globalAlpha *= 0.25;
        ctx.beginPath();
        ctx.arc(P.x, P.y, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // floty (groty w barwie frakcji, piraci czerwoni)
    const viewer = zm.mode === 'zone' ? st.ship : null;
    const sense = zm.mode === 'zone' ? st.ship.zone.sensorMul : 1;
    const fl = st.fleets.fleets;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (!zoneFleetVisible(st, f, viewer || st.ship, sense)) continue;
      if (!inView(f.x, f.y, 20, W, H)) continue;
      const col = f.kind === 'pirate' ? '#ff6a5a' : factionColor(f.faction);
      const sz = clamp(4 + z * 0.012, 4, 9);
      const c = Math.cos(f.heading);
      const sn = Math.sin(f.heading);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(P.x + c * sz, P.y + sn * sz);
      ctx.lineTo(P.x - c * sz * 0.7 - sn * sz * 0.55, P.y - sn * sz * 0.7 + c * sz * 0.55);
      ctx.lineTo(P.x - c * sz * 0.7 + sn * sz * 0.55, P.y - sn * sz * 0.7 - c * sz * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    // Atlas z ogonem
    if (zm.mode === 'zone') {
      const sh = st.ship;
      if (ov.tailN > 1) {
        ctx.strokeStyle = 'rgba(90, 230, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < ov.tailN; k++) {
          const j = (ov.tailHead - k + TAIL_N) % TAIL_N;
          ov.toScreen(ov.tail[j * 2], ov.tail[j * 2 + 1], P);
          if (k === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      ov.toScreen(sh.x, sh.y, P);
      const c = Math.cos(sh.heading);
      const sn = Math.sin(sh.heading);
      const sz = 9;
      ctx.fillStyle = '#7ff0ff';
      ctx.beginPath();
      ctx.moveTo(P.x + c * sz, P.y + sn * sz);
      ctx.lineTo(P.x - c * sz * 0.8 - sn * sz * 0.6, P.y - sn * sz * 0.8 + c * sz * 0.6);
      ctx.lineTo(P.x - c * sz * 0.4, P.y - sn * sz * 0.4);
      ctx.lineTo(P.x - c * sz * 0.8 + sn * sz * 0.6, P.y - sn * sz * 0.8 - c * sz * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawMarks(ctx, zm, W, H, o) {
    const st = zm.state;
    const S = sector.systems;
    const P = ov._p;
    const Q = ov._q;
    const z = ov.view.z;
    const exp = st.exploration;
    // studnie i punkty skoku (z bliska)
    const jpA = smooth01(45, 90, z);
    if (jpA > 0) {
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        if (exp.level[i] === EXPLORE.HIDDEN || !inView(s.x, s.y, ZONE.jumpRadius * z + 20, W, H)) continue;
        ov.toScreen(s.x, s.y, P);
        ctx.strokeStyle = `rgba(140, 200, 255, ${0.42 * jpA})`;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(P.x, P.y, ZONE.jumpRadius * z, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let c = 0; c < 4; c++) {
          jumpPointPosition(s, c, ov._jp);
          ov.toScreen(ov._jp.x, ov._jp.y, Q);
          const active = zm.mode === 'zone' && st.jumpActive && st.jump.index === i && st.jump.corner === c;
          const r = active ? 7 : 4.5;
          ctx.fillStyle = active ? 'rgba(150, 240, 255, 0.95)' : `rgba(130, 200, 255, ${0.55 * jpA})`;
          ctx.beginPath();
          ctx.moveTo(Q.x, Q.y - r); ctx.lineTo(Q.x + r, Q.y); ctx.lineTo(Q.x, Q.y + r); ctx.lineTo(Q.x - r, Q.y);
          ctx.closePath();
          ctx.fill();
          if (active || (jpA > 0.9 && z > 140)) {
            ctx.font = '10px system-ui, sans-serif';
            ctx.fillStyle = `rgba(150, 210, 255, ${active ? 1 : 0.55})`;
            ctx.textAlign = 'center';
            ctx.fillText(JUMP_CORNERS[c].key, Q.x, Q.y + (JUMP_CORNERS[c].dy > 0 ? 17 : -10));
          }
        }
      }
    }
    // skan w toku: łuk wokół gwiazdy
    ctx.lineWidth = 2;
    for (let i = 0; i < S.length; i++) {
      if (exp.level[i] >= EXPLORE.SCANNED || exp.scan[i] <= 0) continue;
      const s = S[i];
      if (!inView(s.x, s.y, 40, W, H)) continue;
      const r = Math.max(10, 0.25 * z);
      ctx.strokeStyle = 'rgba(150, 255, 200, 0.85)';
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, exp.scan[i] / SECTOR_FLIGHT.scanTime));
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    // etykiety układów
    ctx.textAlign = 'left';
    const routeIdx = zoneRouteIndex(st);
    for (let i = 0; i < S.length; i++) {
      const lv = exp.level[i];
      if (lv === EXPLORE.HIDDEN) continue;
      const s = S[i];
      if (!inView(s.x, s.y, 80, W, H)) continue;
      const sel = i === zm.map.selected;
      const isRoute = i === routeIdx;
      const show = sel || isRoute || z >= 22 || (s.named && z >= 14) || s.id === 'sol' || i === zm.pageIndex;
      if (!show) continue;
      const off = starSize(s.star) * 1.3 + 6;
      ctx.font = `${sel ? 600 : 500} ${s.named || sel ? 12 : 11}px system-ui, sans-serif`;
      const alpha = lv >= EXPLORE.SCANNED ? 0.92 : 0.5;
      ctx.fillStyle = isRoute ? `rgba(140, 240, 255, ${alpha})` : s.zone === 'core' ? `rgba(225, 235, 255, ${alpha})` : `rgba(200, 210, 230, ${alpha})`;
      ctx.fillText(zoneSystemName(st, i), P.x + off, P.y - 2);
      let lineY = P.y + 11;
      if (z >= 70 && lv >= EXPLORE.SEEN) {
        ctx.font = '10px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(150, 165, 190, 0.8)';
        ctx.fillText(STAR_CLASSES[s.star]?.label + (s.companion ? ` + ${STAR_CLASSES[s.companion]?.label}` : ''), P.x + off, lineY);
        lineY += 12;
      }
      if (z >= 70 && lv >= EXPLORE.SCANNED) {
        for (let k = 0; k < s.planets.length; k++) {
          ctx.fillStyle = PLANET_COLORS[s.planets[k].type] || '#999';
          ctx.beginPath();
          ctx.arc(P.x + off + 4 + k * 9, lineY - 3, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (lv >= EXPLORE.VISITED) {
        if (s.faction && s.zone === 'core' && z >= 12) {
          ctx.strokeStyle = factionColor(s.faction);
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(P.x, P.y, off - 2, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1;
        }
        if (s.pirateBase) {
          ctx.strokeStyle = 'rgba(255, 90, 80, 0.9)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(P.x, P.y - off); ctx.lineTo(P.x + off, P.y); ctx.lineTo(P.x, P.y + off); ctx.lineTo(P.x - off, P.y);
          ctx.closePath();
          ctx.stroke();
          ctx.lineWidth = 1;
        }
      }
      if (sel || isRoute) {
        ctx.strokeStyle = isRoute ? 'rgba(140, 240, 255, 0.85)' : 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(P.x, P.y, off + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (i === zm.pageIndex && zm.mode === 'system') {
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(127, 240, 255, 0.9)';
        ctx.fillText('TU JESTEŚ', P.x + off, P.y - 16);
      }
    }
    // floty: kółko, pościg, nazwa (widoczne)
    const fl = st.fleets.fleets;
    const viewer = st.ship;
    const sense = zm.mode === 'zone' ? st.ship.zone.sensorMul : 1;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (!zoneFleetVisible(st, f, viewer, sense) || !inView(f.x, f.y, 60, W, H)) continue;
      const hunting = f.mode === FLEET_MODE.HUNT;
      const r = clamp(6 + z * 0.02, 6, 18);
      ctx.globalAlpha = hunting ? 0.8 : 0.16 + 0.18 * smooth01(20, 90, z);
      ctx.strokeStyle = f.kind === 'pirate' ? '#ff6a5a' : factionColor(f.faction);
      ctx.lineWidth = hunting ? 1.4 : 1;
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;
      if (hunting) {
        const tgt = f.target === -2 ? st.ship : fl[f.target];
        if (tgt && (f.target !== -2 || zm.mode === 'zone')) {
          ov.toScreen(tgt.x, tgt.y, Q);
          ctx.strokeStyle = 'rgba(255, 110, 90, 0.55)';
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      if (z >= 80) {
        ctx.font = '10px system-ui, sans-serif';
        ctx.fillStyle = f.kind === 'pirate' ? 'rgba(255, 140, 125, 0.9)' : 'rgba(190, 205, 225, 0.75)';
        ctx.textAlign = 'center';
        ctx.fillText(`${f.name}${hunting ? ' — pościg' : ''}`, P.x, P.y - r - 5);
        ctx.textAlign = 'left';
      }
    }
    // trasa: linia do celu, autopilot
    const from = st.ship;
    if (routeIdx >= 0) {
      const s = S[routeIdx];
      ov.toScreen(from.x, from.y, P);
      ov.toScreen(s.x, s.y, Q);
      ctx.strokeStyle = 'rgba(140, 240, 255, 0.45)';
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(Q.x, Q.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (zm.map.selected >= 0 && zm.map.selected !== routeIdx) {
      const s = S[zm.map.selected];
      ov.toScreen(from.x, from.y, P);
      ov.toScreen(s.x, s.y, Q);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(Q.x, Q.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (zm.mode === 'zone' && st.autopilot) {
      ov.toScreen(st.autopilot.x, st.autopilot.y, Q);
      ctx.strokeStyle = 'rgba(140, 240, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(Q.x, Q.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    // zasięg czujników, fala skanu, podpis Atlasa
    if (zm.mode === 'zone') {
      ov.toScreen(st.ship.x, st.ship.y, P);
      const sens = SECTOR_FLIGHT.sensorRange * st.ship.zone.sensorMul * z;
      if (z >= 25 && sens < Math.max(W, H) * 1.5) {
        ctx.strokeStyle = 'rgba(120, 220, 255, 0.12)';
        ctx.beginPath();
        ctx.arc(P.x, P.y, sens, 0, Math.PI * 2);
        ctx.stroke();
      }
      // zasięg paliwa (okrąg zasięgu przelotu)
      const range = st.ship.fuel / SECTOR_FLIGHT.fuelPerLy * z;
      if (range > 20 && range < Math.max(W, H) * 3) {
        ctx.strokeStyle = st.ship.fuel < 25 ? 'rgba(255, 150, 90, 0.22)' : 'rgba(255, 220, 140, 0.10)';
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.arc(P.x, P.y, range, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const sp = st.scanPulse;
      const age = sp.t >= 0 ? st.clock - sp.t : Infinity;
      if (age < ZONE_STATE.scanWave) {
        const u = age / ZONE_STATE.scanWave;
        ov.toScreen(sp.x, sp.y, Q);
        const reach = SECTOR_FLIGHT.sensorRange * st.ship.zone.sensorMul * ZONE_STATE.scanReach * z;
        ctx.strokeStyle = `rgba(150, 255, 200, ${0.7 * (1 - u)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Q.x, Q.y, reach * Math.sqrt(u), 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(200, 240, 255, 0.9)';
      ctx.textAlign = 'center';
      ctx.fillText('ATLAS', P.x, P.y + 22);
      ctx.textAlign = 'left';
    }
  }

  function textLines(ctx, lines, x, y, o) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    let yy = y;
    for (const l of lines) {
      if (!l) continue;
      ctx.fillStyle = l.c || 'rgba(215, 230, 250, 0.92)';
      ctx.font = l.b ? '600 12px system-ui, sans-serif' : '12px system-ui, sans-serif';
      ctx.fillText(l.t, x, yy);
      yy += 16;
    }
    ctx.shadowBlur = 0;
    return yy;
  }

  // HUD lotu przy kursorze (bez ramek): paliwo i zasięg, prędkość i napęd, warunki, cel trasy, alarm, punkt skoku.
  function drawHud(ctx, zm, W, H, o) {
    const st = zm.state;
    const sh = st.ship;
    const F = SECTOR_FLIGHT;
    const zs = sh.zone;
    const x = clamp((o.mouseX ?? W * 0.6) + 22, 12, W - 330);
    const y = clamp((o.mouseY ?? H * 0.6) + 26, 20, H - 190);
    const L = [];
    L.push({ t: `PALIWO ${fmt(sh.fuel, 0)} / ${F.fuelMax} · zasięg ${fmt(sh.fuel / F.fuelPerLy, 0)} ly`, c: sh.fuel < 25 ? '#ffae7a' : null, b: true });
    L.push({ t: `${fmt(sh.speed, 2)} ly/s · napęd ${Math.round(sh.drive * 100)}%${sh.burn ? ' · NURT' : ''}${sh.fuel <= 0 ? ' · DRYF' : ''}` });
    if (zs.storm > 0.05) L.push({ t: `BURZA ${Math.round(zs.storm * 100)}% — wiatr, paliwo ×${fmt(zs.fuelMul, 2)}`, c: '#ff8f8f' });
    else if (zs.nebula > 0.05) L.push({ t: `mgławica ${Math.round(zs.nebula * 100)}% — prędkość ×${fmt(zs.speedMul, 2)}, czujniki ×${fmt(zs.sensorMul, 2)}`, c: '#e8c27a' });
    const ri = zoneRouteIndex(st);
    if (ri >= 0) {
      const r = zoneRouteInfo(sector, sh.x, sh.y, sh.fuel, ri);
      L.push({ t: `KURS: ${zoneSystemName(st, ri)} · ${fmt(r.dist, 1)} ly · ${fmtZoneTime(r.time)} · paliwo ${fmt(r.fuel, 0)}${!r.enough ? ' — ZA MAŁO' : r.noReturn ? ' — BEZ POWROTU' : ''}`, c: !r.enough || r.noReturn ? '#ff9b7a' : '#8ff0ff' });
    }
    if (st.pursuit) {
      const p = st.pursuit;
      L.push({ t: `POŚCIG: ${p.name}, ${fmt(p.dist, 2)} ly${Number.isFinite(p.eta) ? `, kontakt za ~${Math.max(1, Math.round(p.eta))} s` : ' — uciekasz'}`, c: '#ff6a5a', b: true });
    }
    if (st.jumpActive) {
      L.push({ t: `PUNKT SKOKU ${JUMP_CORNERS[st.jump.corner].key} — ${zoneSystemName(st, st.jump.index)} · ${o.keys?.jump || 'Enter'}: skok`, c: '#9ff5ff', b: true });
    } else if (st.near.index >= 0) {
      L.push({ t: `najbliżej: ${zoneSystemName(st, st.near.index)} · ${fmt(st.near.dist, 1)} ly`, c: 'rgba(170, 190, 215, 0.85)' });
    }
    if (st.autopilot) L.push({ t: 'AUTOPILOT — W / S / A / D przejmuje stery', c: '#e8c27a' });
    L.push({ t: `${o.keys?.map || 'M'} mapa · ${o.keys?.scan || 'X'} skan${st.scanCd > 0 ? ` (${Math.ceil(st.scanCd)} s)` : ''} · ${o.keys?.attack || 'F'} atak · PPM autopilot`, c: 'rgba(150, 165, 190, 0.7)' });
    textLines(ctx, L, x, y, o);
  }

  // Mapa gwiezdna (podgląd z układu albo mapa w strefie): karta wybranego układu przy nim, trasa, WYZNACZ KURS.
  function drawMapHud(ctx, zm, W, H, o) {
    const st = zm.state;
    const S = sector.systems;
    const hit = ov.hit.route;
    hit.on = false;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(160, 220, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(zm.mode === 'zone'
      ? `MAPA GWIEZDNA · ${o.keys?.map || 'M'} — powrót do lotu · LPM — wybór układu · ${o.keys?.route || 'R'} — wyznacz kurs · ${o.keys?.autopilot || 'T'} — autopilot`
      : `MAPA GWIEZDNA · ${o.keys?.map || 'M'} — powrót do gry · Tab — CIC · LPM — wybór układu · ${o.keys?.route || 'R'} — wyznacz kurs`, W / 2, 28);
    ctx.textAlign = 'left';
    const i = zm.map.selected;
    if (i < 0) return;
    const s = S[i];
    const lv = st.exploration.level[i];
    ov.toScreen(s.x, s.y, ov._p);
    // karta pod podpisem układu (nazwa, klasa, planety — do ~22 px pod gwiazdą)
    const off = starSize(s.star) * 1.3 + 6;
    const x = clamp(ov._p.x + off, 12, W - 340);
    const y = clamp(ov._p.y + 44, 40, H - 220);
    const from = st.ship;
    const r = zoneRouteInfo(sector, from.x, from.y, from.fuel, i);
    const L = [];
    L.push({ t: `${zoneSystemName(st, i)} · ${EXPLORE_LABELS[lv]}`, b: true });
    L.push({ t: `${STAR_CLASSES[s.star]?.label || s.star}${s.companion ? ` + ${STAR_CLASSES[s.companion]?.label}` : ''} · ${s.zone === 'core' ? 'rdzeń' : 'pogranicze'}`, c: 'rgba(170, 185, 210, 0.9)' });
    if (lv >= EXPLORE.VISITED && s.faction) L.push({ t: `właściciel: ${FACTIONS[s.faction]?.name || s.faction}${s.pirateBase ? ' — kryjówka' : ''}`, c: factionColor(s.faction) });
    if (lv >= EXPLORE.SCANNED) {
      const kinds = s.planets.map((p) => PLANET_TYPE_LABELS[p.type] || p.type).slice(0, 6).join(', ');
      L.push({ t: `planet ${s.planets.length}${s.belts.length ? ` · pasy ${s.belts.length}` : ''}${kinds ? ` · ${kinds}` : ''}`, c: 'rgba(170, 185, 210, 0.9)' });
    } else L.push({ t: `zawartość nieznana (skan ≤ ${fmt(SECTOR_FLIGHT.scanRange, 1)} ly)`, c: 'rgba(150, 160, 180, 0.8)' });
    if (i !== zm.pageIndex || zm.mode === 'zone') {
      L.push({ t: `${fmt(r.dist, 1)} ly · przelot ${fmtZoneTime(r.time)} · nurt ${fmtZoneTime(r.timeBurn)}` });
      L.push({ t: `paliwo na lot ${fmt(r.fuel, 0)} z ${fmt(from.fuel, 0)}${!r.enough ? ' — ZA MAŁO PALIWA' : ''}`, c: !r.enough ? '#ff9b7a' : null });
      if (r.enough && r.noReturn) L.push({ t: 'BEZ POWROTU — po dolocie paliwa nie starczy do układu z tankowaniem', c: '#ff9b7a', b: true });
      else if (s.zone === 'core' && s.faction) L.push({ t: 'tankowanie: pełny bak po przylocie', c: 'rgba(150, 230, 170, 0.85)' });
    }
    const yy = textLines(ctx, L, x, y, o);
    if (i !== zm.pageIndex || zm.mode === 'zone') {
      const isRoute = zoneRouteIndex(st) === i;
      const label = isRoute ? 'KURS WYZNACZONY' : `WYZNACZ KURS  (${o.keys?.route || 'R'})`;
      ctx.font = '600 12px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 16;
      hit.x = x - 8; hit.y = yy - 4; hit.w = w; hit.h = 22; hit.on = !isRoute;
      ctx.strokeStyle = isRoute ? 'rgba(140, 240, 255, 0.4)' : 'rgba(140, 240, 255, 0.9)';
      ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      ctx.fillStyle = isRoute ? 'rgba(140, 240, 255, 0.6)' : '#9ff5ff';
      ctx.fillText(label, x, yy + 11);
    }
  }

  function drawLog(ctx, zm, W, H) {
    const st = zm.state;
    if (!st.log.length || (!zm.showsZone)) return;
    ctx.font = '11px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 3;
    let y = H - 18;
    for (let k = st.log.length - 1, n = 0; k >= 0 && n < 6; k--, n++) {
      const l = st.log[k];
      const age = st.clock - l.t;
      ctx.globalAlpha = clamp(1 - (age - 12) / 8, 0.25, 1);
      ctx.fillStyle = l.cls === 'hot' ? '#ff8f80' : l.cls === 'disc' ? '#9fe8c0' : 'rgba(200, 215, 235, 0.9)';
      ctx.fillText(`${clock(l.t)}  ${l.text}`, 16, y);
      y -= 15;
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  return ov;
}

/** Zakrycie przejścia `fade` (czerń o alfie `cover`) — efekty z rejestru (etap 3) rysują własne. */
export function drawZoneTransitionCover(ctx, tr, W, H, dpr = 1) {
  if (!tr || !(tr.cover > 0.001) || tr.fx !== 'fade') return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = tr.cover;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  if (tr.phase === 'hold' && tr.params?.targetName && tr.kind === 'arrive') {
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(200, 230, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(`SKOK: ${String(tr.params.targetName).toUpperCase()}`, W / 2, H / 2);
  }
  ctx.restore();
}

/** Liczba relay (UI): flota w zasięgu przekaźników rdzenia. */
export const ZONE_RELAY_MARGIN = FLEET_DEFAULTS.relayMargin;
