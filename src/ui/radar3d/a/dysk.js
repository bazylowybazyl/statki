// ============================================================
// RADAR 3D · WARIANT A — DYSK: tło kopuły i szkło dysku, okręgi zasięgu z opisem w km (warstwy w pamięci podręcznej płócien),
// podziałka co 30° z północą, kreska kursu i własny okręt.
// ============================================================
import { RADAR_RGB } from '../../radar/radarConfig.js';
import { radarRingStep } from '../../radar/radarDisplay.js';
import { drawRadarText, radarColor, stampRadarText } from '../../radar/radarSymbols.js';
import { nowePlotno } from '../kontrakt.js';
import { elipsa, rzutuj } from './rzut.js';
import { szerNapisu } from './uklad.js';

const TAU = Math.PI * 2;
/** Własny okręt: grot (wzdłuż, w lewo) [jednostki projektu na dysku]. */
const GROT = Object.freeze([[9, 0], [-6.5, 5.8], [-3.2, 0], [-6.5, -5.8]]);

const el = { y: 0, a: 0, b: 0 }, q = { x: 0, y: 0, s: 1 }, q2 = { x: 0, y: 0, s: 1 };
const rogi = [{ x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }];

export function utworzDysk() {
  const w = { tlo: null, siatka: null, zasieg: -1, W: 0, H: 0, u: 0 };
  const opisy = new Float64Array(3 * 8);   // lewy brzeg, środek w pionie i szerokość opisów okręgów
  let nOpisow = 0;
  let stN = null;

  /** Tło kopuły i szkło dysku z bokiem (grubość dysku od strony gracza). */
  function rysujTlo(g, r, K, linia) {
    const u = K.u, t = g.createLinearGradient(0, 0, 0, K.H);
    t.addColorStop(0, 'rgb(5, 9, 14)');
    t.addColorStop(0.5, 'rgb(9, 16, 24)');
    t.addColorStop(1, 'rgb(4, 7, 11)');
    g.fillStyle = t;
    g.fillRect(0, 0, K.W, K.H);
    elipsa(r, 1, el);
    g.beginPath();
    g.ellipse(r.cx, el.y, el.a, el.b, 0, 0, Math.PI);
    g.ellipse(r.cx, el.y + 2.6 * u, el.a, el.b, 0, Math.PI, 0, true);
    g.closePath();
    g.fillStyle = 'rgb(46, 74, 95)';
    g.fill();
    const s = g.createRadialGradient(r.cx, r.cy, 0, r.cx, r.cy, el.a);
    s.addColorStop(0, 'rgb(24, 43, 58)');
    s.addColorStop(0.62, 'rgb(17, 31, 43)');
    s.addColorStop(1, 'rgb(12, 23, 33)');
    g.beginPath();
    g.ellipse(r.cx, el.y, el.a, el.b, 0, 0, TAU);
    g.fillStyle = s;
    g.fill();
    g.lineWidth = linia;
    g.strokeStyle = radarColor(RADAR_RGB.grid, 0.6);
    g.stroke();
  }

  /** Okręgi zasięgu; liczba stoi na okręgu przy prawej półosi, jednostka tylko przy ostatnim. */
  function rysujSiatke(g, r, K, zasieg, linia) {
    const u = K.u, krok = radarRingStep(zasieg);
    let ile = 0;
    nOpisow = 0;
    while ((ile + 1) * krok < zasieg * 0.97) ile++;
    g.lineWidth = linia;
    g.strokeStyle = radarColor(RADAR_RGB.grid, 0.24);
    for (let i = 1; i <= ile; i++) {
      elipsa(r, i * krok / zasieg, el);
      g.beginPath();
      g.ellipse(r.cx, el.y, el.a, el.b, 0, 0, TAU);
      g.stroke();
    }
    g.font = `${K.czcionka}px Consolas, "Courier New", monospace`;
    for (let i = 1; i <= ile; i++) {
      elipsa(r, i * krok / zasieg, el);
      if (i * krok / zasieg > 0.93 && ile > 1) continue;
      const km = String(Math.round(i * krok / 100) / 10).replace('.', ',');
      const tekst = i === ile ? `${km} km` : km, x = Math.round(r.cx + el.a - szerNapisu(K, km) / 2), y = Math.round(el.y);
      drawRadarText(g, tekst, x, y, RADAR_RGB.label, 0.62, 'left', 'middle', 2.4 * u);
      if (nOpisow < 8) { opisy[nOpisow * 3] = x; opisy[nOpisow * 3 + 1] = y; opisy[nOpisow * 3 + 2] = szerNapisu(K, tekst); nOpisow++; }
    }
  }

  return {
    zmianaKadru() { w.W = 0; },
    /** Tło ze szkłem i siatka dla bieżącego kadru i zasięgu (przejście zasięgu — siatka rysowana wprost). */
    przygotuj(r, we, linia) {
      const K = we.kadr;
      if (w.W !== K.W || w.H !== K.H || w.u !== K.u) {
        w.W = K.W; w.H = K.H; w.u = K.u; w.zasieg = -1;
        w.tlo = nowePlotno(K.W, K.H);
        w.siatka = nowePlotno(K.W, K.H);
        if (w.tlo) rysujTlo(w.tlo.getContext('2d'), r, K, linia);
      }
      if (we.zasiegStaly && w.siatka && w.zasieg !== we.zasieg) {
        const g = w.siatka.getContext('2d');
        g.clearRect(0, 0, K.W, K.H);
        rysujSiatke(g, r, K, we.zasieg, linia);
        w.zasieg = we.zasieg;
      }
    },
    tlo(ctx, r, we, linia) {
      if (w.tlo) ctx.drawImage(w.tlo, 0, 0); else rysujTlo(ctx, r, we.kadr, linia);
    },
    siatka(ctx, r, we, linia) {
      if (we.zasiegStaly && w.siatka) ctx.drawImage(w.siatka, 0, 0); else rysujSiatke(ctx, r, we.kadr, we.zasieg, linia);
    },
    /** Ile opisów okręgów zasłoniłby napis w prostokącie. */
    zaslonieteOpisy(K, x0, y0, x1, y1) {
      let ile = 0;
      for (let i = 0; i < nOpisow; i++) {
        const x = opisy[i * 3], y = opisy[i * 3 + 1], sz = opisy[i * 3 + 2], wy = K.czcionka * 0.5;
        if (x0 < x + sz && x1 > x && y0 < y + wy && y1 > y - wy) ile++;
      }
      return ile;
    },
    /** Podziałka co 30° (dłuższa co 90°, najdłuższa — północ) i litera N. c, s — cosinus i sinus `we.theta`. */
    podzialka(ctx, r, K, c, s, linia, font) {
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        // kierunek świata od północy: (sin a, −cos a) w układzie gry → na dysku
        const a = i * Math.PI / 6, X = Math.sin(a) * c + Math.cos(a) * s, Y = Math.cos(a) * c - Math.sin(a) * s;
        const wew = i === 0 ? 0.9 : i % 3 === 0 ? 0.93 : 0.96;
        rzutuj(r, X, Y, 0, q);
        rzutuj(r, X * wew, Y * wew, 0, q2);
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q2.x, q2.y);
      }
      ctx.lineWidth = linia;
      ctx.strokeStyle = radarColor(RADAR_RGB.grid, 0.6);
      ctx.stroke();
      rzutuj(r, s * 0.82, c * 0.82, 0, q);
      stN = stampRadarText(ctx, stN, 'N', font, q.x, q.y, RADAR_RGB.label, 0.55, 'center', 'middle', 2 * K.u);
    },
    /** Kreska kursu od okrętu do skraju dysku. */
    kurs(ctx, r, we, linia) {
      const f = we.okret.kurs + we.theta, X = Math.cos(f), Y = -Math.sin(f);
      rzutuj(r, X * 0.1, Y * 0.1, 0, q);
      rzutuj(r, X, Y, 0, q2);
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(q2.x, q2.y);
      ctx.lineWidth = linia;
      ctx.strokeStyle = radarColor(RADAR_RGB.heading, 0.6);
      ctx.stroke();
    },
    /** Własny okręt: dwutonowy grot leżący na dysku. */
    okret(ctx, r, we) {
      const u = we.kadr.u, f = we.okret.kurs + we.theta, X = Math.cos(f), Y = -Math.sin(f), j = u / r.R;
      for (let i = 0; i < 4; i++) {
        const a = GROT[i][0] * j, b = GROT[i][1] * j;
        rzutuj(r, X * a - Y * b, Y * a + X * b, 0, rogi[i]);
      }
      const d = rogi[0], l = rogi[1], t = rogi[2], p = rogi[3];
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y); ctx.lineTo(l.x, l.y); ctx.lineTo(t.x, t.y); ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.lineWidth = 2.6 * u;
      ctx.strokeStyle = radarColor(RADAR_RGB.outline, 0.85);
      ctx.stroke();
      ctx.fillStyle = radarColor('206, 238, 255', 1);
      ctx.fill();
      // jedna burta w cieniu — grot czyta się jako bryła
      const c = l.x > p.x ? l : p;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y); ctx.lineTo(t.x, t.y);
      ctx.closePath();
      ctx.fillStyle = radarColor('78, 142, 184', 1);
      ctx.fill();
    }
  };
}
