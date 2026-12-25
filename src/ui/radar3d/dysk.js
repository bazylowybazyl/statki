// ============================================================
// RADAR 3D KOKPITU — DYSK: szkło dysku, okręgi zasięgu z opisem w km (warstwy w pamięci podręcznej płócien), podziałka co 30°
// z północą, zasięg broni w ręce, kreska kursu i własny okręt. Barwy — `we.barwy`; poza dyskiem płótno jest przezroczyste.
// ============================================================
import { radarRingStep } from '../radar/radarDisplay.js';
import { drawRadarText, radarColor, stampRadarText } from '../radar/radarSymbols.js';
import { elipsa, rzutuj } from './rzut.js';
import { szerNapisu } from './uklad.js';

const TAU = Math.PI * 2;
/** Własny okręt: grot (wzdłuż, w lewo) [jednostki projektu na dysku]. */
const GROT = Object.freeze([[7.4, 0], [-5.2, 4.6], [-2.6, 0], [-5.2, -4.6]]);

const el = { y: 0, a: 0, b: 0 }, q = { x: 0, y: 0, s: 1 }, q2 = { x: 0, y: 0, s: 1 };
const rogi = [{ x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }];

/** Pismo radaru (jak reszta interfejsu). */
export const pismo = (px) => `condensed 600 ${px}px Bahnschrift, "Arial Narrow", sans-serif`;
/** Promień litery N na dysku. */
export const POLNOC = 0.82;

/** Płótno warstwy w pamięci podręcznej; w Node null — warstwa rysuje się wtedy wprost na `ctx`. */
function nowePlotno(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function utworzDysk() {
  const w = { tlo: null, siatka: null, opisy: [null, null], zasieg: -1, W: 0, H: 0, u: 0, barwy: null };
  // opisy okręgów: [po prawej, po lewej] × (lewy brzeg, środek w pionie, szerokość); `prawe` — przejście: 1 prawe, 0 lewe
  const opisy = [new Float64Array(3 * 8), new Float64Array(3 * 8)], teksty = [];
  let nOpisow = 0, prawe = 1;
  let stN = null;

  /** Szkło dysku z bokiem (grubość dysku od strony gracza) i czterema średnicami. */
  function rysujTlo(g, r, K, linia, Q) {
    const u = K.u;
    elipsa(r, 1, el);
    g.beginPath();
    g.ellipse(r.cx, el.y, el.a, el.b, 0, 0, Math.PI);
    g.ellipse(r.cx, el.y + 1.8 * u, el.a, el.b, 0, Math.PI, 0, true);
    g.closePath();
    g.fillStyle = radarColor(Q.bok, 1);
    g.fill();
    const s = g.createRadialGradient(r.cx, r.cy, 0, r.cx, r.cy, el.a);
    s.addColorStop(0, radarColor(Q.dysk[0], 1));
    s.addColorStop(0.7, radarColor(Q.dysk[1], 1));
    s.addColorStop(1, radarColor(Q.dysk[2], 1));
    g.beginPath();
    g.ellipse(r.cx, el.y, el.a, el.b, 0, 0, TAU);
    g.fillStyle = s;
    g.fill();
    g.lineWidth = 1.5 * linia;
    g.strokeStyle = radarColor(Q.okrag, 0.5);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8, X = Math.cos(a), Y = Math.sin(a);
      rzutuj(r, X, Y, 0, q); rzutuj(r, -X, -Y, 0, q2);
      g.moveTo(q.x, q.y); g.lineTo(q2.x, q2.y);
    }
    g.lineWidth = linia;
    g.strokeStyle = radarColor(Q.okrag, 0.1);
    g.stroke();
  }

  /** Okręgi zasięgu. */
  function rysujSiatke(g, r, zasieg, linia, Q) {
    const krok = radarRingStep(zasieg);
    g.lineWidth = linia;
    g.strokeStyle = radarColor(Q.okrag, 0.3);
    for (let i = 1; i * krok < zasieg * 0.97; i++) {
      elipsa(r, i * krok / zasieg, el);
      g.beginPath();
      g.ellipse(r.cx, el.y, el.a, el.b, 0, 0, TAU);
      g.stroke();
    }
  }

  /** Miejsca opisów po obu stronach dysku: liczba stoi na okręgu przy półosi, jednostka tylko przy ostatnim. */
  function ulozOpisy(r, K, zasieg) {
    const krok = radarRingStep(zasieg);
    let ile = 0;
    while ((ile + 1) * krok < zasieg * 0.97) ile++;
    nOpisow = 0;
    for (let i = 1; i <= ile && nOpisow < 8; i++) {
      if (i * krok / zasieg > 0.93 && ile > 1) continue;
      elipsa(r, i * krok / zasieg, el);
      const km = String(Math.round(i * krok / 100) / 10).replace('.', ','), k = nOpisow * 3;
      teksty[nOpisow] = i === ile ? `${km} km` : km;
      const sz = szerNapisu(K, teksty[nOpisow]);
      opisy[0][k] = Math.round(r.cx + el.a - szerNapisu(K, km) / 2);
      // po lewej jednostka idzie ku środkowi — opis odsuwa się od poprzedniego
      opisy[1][k] = Math.round(Math.min(r.cx - el.a - sz / 2, nOpisow ? opisy[1][k - 3] - 2 - sz : Infinity));
      opisy[0][k + 1] = opisy[1][k + 1] = Math.round(el.y);
      opisy[0][k + 2] = opisy[1][k + 2] = sz;
      nOpisow++;
    }
  }

  function rysujOpisy(g, K, strona, alfa, Q) {
    const o = opisy[strona];
    g.font = pismo(K.czcionka);
    for (let i = 0; i < nOpisow; i++) drawRadarText(g, teksty[i], o[i * 3], o[i * 3 + 1], Q.drugi, alfa, 'left', 'middle', 2 * K.u);
  }

  /** Po której stronie stoją opisy: 1 — po prawej, 0 — po lewej (litera N bliżej niż 1 px od prawych), między nimi przejście. */
  function stronaOpisow(r, K, c, s) {
    rzutuj(r, s * POLNOC, c * POLNOC, 0, q);
    const o = opisy[0], px = K.czcionka * 0.3, wy = K.czcionka;
    let blisko = Infinity;
    for (let i = 0; i < nOpisow; i++) {
      const dx = Math.max(o[i * 3] - q.x - px, q.x - px - o[i * 3] - o[i * 3 + 2]), dy = Math.abs(o[i * 3 + 1] - q.y) - wy;
      blisko = Math.min(blisko, Math.max(dx, dy));
    }
    const t = Math.min(1, Math.max(0, (blisko - 1) / (5 * K.u)));
    return t * t * (3 - 2 * t);
  }

  return {
    zmianaKadru() { w.W = 0; },
    /** Tło ze szkłem i siatka dla bieżącego kadru i zasięgu (przejście zasięgu — siatka rysowana wprost). */
    przygotuj(r, we, linia) {
      const K = we.kadr;
      if (w.W !== K.W || w.H !== K.H || w.u !== K.u || w.barwy !== we.barwy) {
        w.W = K.W; w.H = K.H; w.u = K.u; w.barwy = we.barwy; w.zasieg = -1;
        w.tlo = nowePlotno(K.W, K.H);
        w.siatka = nowePlotno(K.W, K.H);
        w.opisy[0] = nowePlotno(K.W, K.H);
        w.opisy[1] = nowePlotno(K.W, K.H);
        if (w.tlo) rysujTlo(w.tlo.getContext('2d'), r, K, linia, we.barwy);
      }
      if (!we.zasiegStaly || !w.siatka) { ulozOpisy(r, K, we.zasieg); w.zasieg = -1; return; }
      if (w.zasieg === we.zasieg) return;
      w.zasieg = we.zasieg;
      ulozOpisy(r, K, we.zasieg);
      const g = w.siatka.getContext('2d');
      g.clearRect(0, 0, K.W, K.H);
      rysujSiatke(g, r, we.zasieg, linia, we.barwy);
      for (let i = 0; i < 2; i++) {
        const o = w.opisy[i].getContext('2d');
        o.clearRect(0, 0, K.W, K.H);
        rysujOpisy(o, K, i, 1, we.barwy);
      }
    },
    tlo(ctx, r, we, linia) {
      ctx.clearRect(0, 0, we.kadr.W, we.kadr.H);
      if (w.tlo) ctx.drawImage(w.tlo, 0, 0); else rysujTlo(ctx, r, we.kadr, linia, we.barwy);
    },
    /** Okręgi z opisem w km — z tej strony dysku, po której nie stoi litera N (przejście płynne). */
    siatka(ctx, r, we, linia, c, s) {
      const gotowe = we.zasiegStaly && w.siatka;
      if (gotowe) ctx.drawImage(w.siatka, 0, 0); else rysujSiatke(ctx, r, we.zasieg, linia, we.barwy);
      prawe = stronaOpisow(r, we.kadr, c, s);
      for (let i = 0; i < 2; i++) {
        const alfa = i ? 1 - 2 * prawe : 2 * prawe - 1;   // jedna strona gaśnie, dopiero potem druga się pojawia
        if (alfa < 0.02) continue;
        if (!gotowe) { rysujOpisy(ctx, we.kadr, i, alfa, we.barwy); continue; }
        ctx.globalAlpha = alfa;
        ctx.drawImage(w.opisy[i], 0, 0);
        ctx.globalAlpha = 1;
      }
    },
    /** Ile opisów okręgów zasłoniłby napis w prostokącie. */
    zaslonieteOpisy(K, x0, y0, x1, y1) {
      const o = opisy[prawe >= 0.5 ? 0 : 1];
      let ile = 0;
      for (let i = 0; i < nOpisow; i++) {
        const x = o[i * 3], y = o[i * 3 + 1], sz = o[i * 3 + 2], wy = K.czcionka * 0.5;
        if (x0 < x + sz && x1 > x && y0 < y + wy && y1 > y - wy) ile++;
      }
      return ile;
    },
    /** Podziałka co 30° (dłuższa co 90°, najdłuższa — północ) i litera N. c, s — cosinus i sinus `we.theta`. */
    podzialka(ctx, r, K, c, s, linia, font, Q) {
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
      ctx.strokeStyle = radarColor(Q.okrag, 0.6);
      ctx.stroke();
      rzutuj(r, s * POLNOC, c * POLNOC, 0, q);
      stN = stampRadarText(ctx, stN, 'N', font, q.x, q.y, Q.napis, 0.7, 'center', 'middle', 2 * K.u);
    },
    /** Zasięg broni w ręce — przerywany okrąg, gdy mieści się na dysku. */
    zasiegBroni(ctx, r, we, linia) {
      const z = we.zasiegBroni / we.zasieg;
      if (!(z > 0.03 && z < 0.97)) return;
      ctx.beginPath();
      for (let i = 0; i < 48; i++) {
        const a = i / 48 * TAU, b = (i + 0.5) / 48 * TAU;
        rzutuj(r, Math.cos(a) * z, Math.sin(a) * z, 0, q); rzutuj(r, Math.cos(b) * z, Math.sin(b) * z, 0, q2);
        ctx.moveTo(q.x, q.y); ctx.lineTo(q2.x, q2.y);
      }
      ctx.lineWidth = 1.3 * linia;
      ctx.strokeStyle = radarColor(we.barwy.zasieg, 1);
      ctx.stroke();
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
      ctx.strokeStyle = radarColor(we.barwy.kurs, 0.6);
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
      ctx.lineWidth = 2 * u;
      ctx.strokeStyle = radarColor(we.barwy.obwodka, 0.85);
      ctx.stroke();
      ctx.fillStyle = radarColor(we.barwy.okret, 1);
      ctx.fill();
      // jedna burta w cieniu — grot czyta się jako bryła
      const c = l.x > p.x ? l : p;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y); ctx.lineTo(t.x, t.y);
      ctx.closePath();
      ctx.fillStyle = radarColor(we.barwy.drugi, 1);
      ctx.fill();
    }
  };
}
