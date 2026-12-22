// ============================================================
// RADAR 3D · B — PODKŁAD NA TARCZY: Słońce i planety (koła), ringi z kanałem lotu i pasy asteroid (pierścienie), blado,
// pod kontaktami. Czyste rysowanie na podanym `ctx`, bez DOM i bez alokacji w stanie ustalonym.
//
// Skala odległości gnie wszystko, co nie leży na okręgu wokół okrętu, więc brzeg koła idzie PUNKTAMI: łuk leżący w zasięgu,
// gęściej przy miejscu najbliższym okrętowi (tam skala gnie najmocniej), a wypełnienie domyka się po skraju zasięgu.
// ============================================================
import { radarColor } from '../../radar/radarSymbols.js';
import { rzutuj, ulamekOdleglosci } from './rzut.js';

const TAU = Math.PI * 2;
/** Odcinków łuku brzegu i najdłuższy krok po skraju zasięgu [rad]. */
const N_LUKU = 44, KROK_SKRAJU = 0.14;

const BARWY = Object.freeze({ ring: '132, 178, 214', kanal: '95, 205, 255', planeta: '120, 160, 205', slonce: '255, 190, 92', pas: '236, 170, 96' });

export const POZA = 0, LUK = 1, CALE_KOLO = 2, WSZYSTKO = 3;

/** Bufor łuku: punkty [x, y] w osiach świata na tarczy (ułamki promienia), kąty końców i kierunku na środek koła. */
export function utworzLuk() {
  return { rodzaj: POZA, n: 0, p: new Float64Array(2 * (N_LUKU + 1)), kKonca: 0, kSrodka: 0, polSkraju: 0 };
}

const roznicaKata = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };

/**
 * Brzeg koła o środku (dx, dy) względem okrętu i promieniu R w zasięgu: rodzaj POZA (nic), LUK (punkty od skraju do skraju),
 * CALE_KOLO (całe w zasięgu), WSZYSTKO (zasięg cały w kole — brzegu nie widać).
 */
export function lukKola(l, dx, dy, R, zasieg) {
  const D = Math.sqrt(dx * dx + dy * dy);
  l.n = 0;
  if (D - R >= zasieg) { l.rodzaj = POZA; return l; }
  if (D + zasieg <= R) { l.rodzaj = WSZYSTKO; return l; }
  const calosc = D + R <= zasieg;
  l.rodzaj = calosc ? CALE_KOLO : LUK;
  const b0 = D > 1e-6 ? Math.atan2(-dy, -dx) : 0;
  let g = Math.PI;
  if (!calosc) {
    const c = (D * D + R * R - zasieg * zasieg) / (2 * D * R);
    g = Math.acos(c > 1 ? 1 : c < -1 ? -1 : c);
  }
  for (let i = 0; i <= N_LUKU; i++) {
    const v = 2 * i / N_LUKU - 1, a = b0 + g * v * (0.35 + 0.65 * Math.abs(v));
    const x = dx + R * Math.cos(a), y = dy + R * Math.sin(a), d = Math.sqrt(x * x + y * y);
    const k = d > 1e-6 ? Math.min(1, ulamekOdleglosci(d, zasieg)) / d : 0;
    l.p[2 * i] = x * k; l.p[2 * i + 1] = y * k;
  }
  l.n = N_LUKU + 1;
  if (!calosc) {
    l.kSrodka = Math.atan2(dy, dx);
    l.kKonca = Math.atan2(l.p[2 * N_LUKU + 1], l.p[2 * N_LUKU]);
    l.polSkraju = Math.abs(roznicaKata(l.kSrodka, l.kKonca));
  }
  return l;
}

export function utworzPodklad() {
  const A = utworzLuk(), B = utworzLuk(), q = { x: 0, y: 0, s: 1 };
  let ctx = null, r = null, c = 1, s = 0;

  function punkt(wx, wy, nowy) {
    rzutuj(r, wx * c - wy * s, -(wx * s + wy * c), 0, q);
    if (nowy) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
  }
  function brzeg(l, nowy) {
    for (let i = 0; i < l.n; i++) punkt(l.p[2 * i], l.p[2 * i + 1], nowy && i === 0);
  }
  /** Obszar koła w zasięgu: łuk brzegu domknięty po skraju zasięgu od strony środka koła. */
  function obszar(l) {
    if (l.rodzaj === POZA) return;
    if (l.rodzaj === WSZYSTKO) {
      for (let k = 0; k < 45; k++) punkt(Math.cos(k * 0.14), Math.sin(k * 0.14), k === 0);
      ctx.closePath();
      return;
    }
    brzeg(l, true);
    if (l.rodzaj === LUK) {
      const pol = l.polSkraju, n = Math.max(1, Math.ceil(2 * pol / KROK_SKRAJU));
      const znak = roznicaKata(l.kSrodka, l.kKonca) >= 0 ? 1 : -1;
      for (let k = 1; k < n; k++) {
        const a = l.kSrodka + znak * pol * (1 - 2 * k / n);
        punkt(Math.cos(a), Math.sin(a), false);
      }
    }
    ctx.closePath();
  }
  function pierscien(dx, dy, rWew, rZew, zasieg, barwa, alfa) {
    lukKola(A, dx, dy, rZew, zasieg);
    if (A.rodzaj === POZA) return false;
    lukKola(B, dx, dy, rWew, zasieg);
    if (B.rodzaj === WSZYSTKO) return false;
    ctx.beginPath();
    obszar(A);
    obszar(B);
    ctx.fillStyle = radarColor(barwa, alfa);
    ctx.fill('evenodd');
    return true;
  }
  function linieBrzegow(barwa, alfa, lw) {
    if (!(A.n || B.n)) return;
    ctx.beginPath();
    if (A.n) brzeg(A, true);
    if (B.n) brzeg(B, true);
    ctx.strokeStyle = radarColor(barwa, alfa);
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  return {
    /** Podkład na tarczy: `rz` — rzut klatki, co / si — cosinus i sinus `we.theta`. */
    rysuj(cel, we, rz, co, si) {
      ctx = cel; r = rz; c = co; s = si;
      const T = we.teren, O = we.okret, Z = we.zasieg, lw = Math.max(1, 0.8 * rz.u);
      for (let i = 0; i < T.pasy.length; i++) {
        const p = T.pasy[i];
        if (pierscien(p.x - O.x, p.y - O.y, p.rWew, p.rZew, Z, BARWY.pas, 0.07)) linieBrzegow(BARWY.pas, 0.24, lw);
      }
      for (let i = 0; i < T.pierscienie.length; i++) {
        const p = T.pierscienie[i], dx = p.x - O.x, dy = p.y - O.y;
        if (pierscien(dx, dy, p.rWew, p.rZew, Z, BARWY.ring, 0.08)) linieBrzegow(BARWY.ring, 0.22, lw);
        if (p.kanal && pierscien(dx, dy, p.kanal.r - p.kanal.pol, p.kanal.r + p.kanal.pol, Z, BARWY.kanal, 0.1)) linieBrzegow(BARWY.kanal, 0.26, lw);
      }
      for (let i = 0; i < T.kule.length; i++) {
        const k = T.kule[i], b = k.rodzaj === 'slonce' ? BARWY.slonce : BARWY.planeta;
        lukKola(A, k.x - O.x, k.y - O.y, k.r, Z);
        if (A.rodzaj === POZA) continue;
        ctx.beginPath();
        obszar(A);
        ctx.fillStyle = radarColor(b, 0.17);
        ctx.fill();
        B.n = 0;
        linieBrzegow(b, 0.4, lw);
      }
      ctx = null; r = null;
    }
  };
}
