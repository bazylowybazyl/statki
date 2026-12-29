// Planetarna odmiana czujki PPM. Błona 360° i kolce struny (namiarTSL.js) na wspólnej kanwie HUD-u.
// Każdy grot prowadzi do jednego z numerów odkrytych przez X. Środek podąża za okrętem w perspektywie.
import { B, OBW } from './barwy.js';
import { granice, luk, odcinek, tekst, wygladz } from './rysik.js';
import { kolorMiejsca, znacznik } from './falaPlanety.js';
import { kmTekst } from './znakiSwiata.js';

const q = { x: 0, y: 0, depth: 0 }, TAU = Math.PI * 2;
const N = 180, X = new Float64Array(N), Y = new Float64Array(N);
for (let i = 0; i < N; i++) { X[i] = Math.cos(i * TAU / N); Y[i] = Math.sin(i * TAU / N); }

/** Na globie wskazujemy numer wprost. Za horyzontem kierunek daje styczna do najkrótszego
 * łuku po planecie w punkcie pod okrętem. Obrót kamery zmienia jedynie rzut tego kierunku. */
export function kierunkiMiejsc(s, v, gr, E) {
  const c = v.kam.cam, P = c.prawo, G = c.gora, u = E.u;
  v.project(gr.x, gr.y, q, gr.z);
  const przyOkrecie = q.depth > 0 && q.x > 215 * u && q.x < E.W - 865 * u && q.y > 220 * u && q.y < E.H - 300 * u;
  s.cx = przyOkrecie ? q.x : Math.min(E.W / 2, E.W - 875 * u);
  s.cy = przyOkrecie ? Math.min(q.y, E.H - 422 * u) : E.H * 0.46;
  s.gora = s.cy > E.H - 488 * u;
  const x = gr.x - s.k.x, y = s.k.y - gr.y, z = gr.z || 0, d = Math.sqrt(x * x + y * y + z * z);
  for (let i = 0; i < s.odkryte; i++) {
    const p = s.punkty[i], n = p.kierunek, dot = (x * n[0] + y * n[1] + z * n[2]) / d;
    p.odl = Math.acos(granice(dot, -1, 1)) * s.R;
    const a = n[0] - x * dot / d, b = n[1] - y * dot / d, f = n[2] - z * dot / d;
    let dx = a * P[0] + b * P[1] + f * P[2], dy = -(a * G[0] + b * G[1] + f * G[2]);
    if (p.naEkranie) { dx = p.gx - s.cx; dy = p.gy - s.cy; }
    const l = Math.sqrt(dx * dx + dy * dy);
    p.dx = l > 1e-8 ? dx / l : 0; p.dy = l > 1e-8 ? dy / l : -1;
  }
}

/** Bezpośrednie wskazanie numeru lub nazwy ma pierwszeństwo przed kierunkiem. */
export function celStrzalki(s, mx, my, u) {
  if (s.nad) return s.nad;
  const x = mx - s.cx, y = my - s.cy, d = Math.sqrt(x * x + y * y);
  if (d < 36 * u) return null;
  let prog = 0.965 * d, cel = null;
  for (let i = 0; i < s.odkryte; i++) {
    const p = s.punkty[i], zgodnosc = x * p.dx + y * p.dy;
    if (zgodnosc > prog) { prog = zgodnosc; cel = p; }
  }
  return cel;
}

function blona(g, s, r, t) {
  g.beginPath();
  for (let j = 0; j < N; j++) {
    const x = X[j], y = Y[j];
    let szczyt = 0;
    for (let i = 0; i < s.odkryte; i++) {
      const p = s.punkty[i], zgodnosc = Math.max(0, 1 - 32 * (1 - x * p.dx - y * p.dy));
      szczyt = Math.max(szczyt, zgodnosc ** 2 * (s.wskazany === p ? 34 : 14));
    }
    const a = j * TAU / N, drganie = Math.sin(6 * a - t * 5) * 2 + Math.sin(17 * a + t * 9);
    const promien = r + szczyt + drganie;
    if (j) g.lineTo(x * promien, y * promien); else g.moveTo(x * promien, y * promien);
  }
  g.closePath();
  g.fillStyle = B.tarcza; g.globalAlpha = 0.08; g.fill();
  g.strokeStyle = OBW; g.globalAlpha = 0.72; g.lineWidth = 5; g.stroke();
  g.strokeStyle = B.tarcza; g.globalAlpha = 0.28; g.lineWidth = 9; g.stroke();
  g.globalAlpha = 1; g.lineWidth = 1.8; g.stroke();
  // Łuk pod kursorem. Kolce wyrastają z błony, wybrany jest dłuższy i dostaje numer.
  luk(g, 0, 0, r - 10, r - 10, s.az - 0.32, s.az + 0.32, 1, B.kosc, 2);
}

function grot(g, p, r, wybrany, t) {
  const x = p.dx, y = p.dy, a = r + (wybrany ? 23 : 7), b = a + (wybrany ? 25 : 15), w = wybrany ? 11 : 7;
  g.beginPath();
  g.moveTo(a * x - y * w, a * y + x * w);
  g.lineTo(b * x, b * y);
  g.lineTo(a * x + y * w, a * y - x * w);
  g.lineTo((a + 4) * x, (a + 4) * y); g.closePath();
  g.lineWidth = 4; g.strokeStyle = OBW; g.stroke();
  g.fillStyle = wybrany ? B.kosc : kolorMiejsca(p); g.fill();
  if (wybrany) znacznik(g, p, x * (b + 17), y * (b + 17), 1, t - p.od, 1);
}

export function rysujCzujkePlanety(g, E, s) {
  const p = s.czujka ? s.wskazany : s.cel;
  if (!s.czujka && !p) return;
  const t = s.wiek - s.odPPM, r = s.czujka ? 126 * (0.62 + 0.38 * wygladz(t / 0.22)) : 71;
  g.save(); g.translate(s.cx, s.cy); g.scale(E.u, E.u); g.lineJoin = 'round';
  if (s.czujka) {
    blona(g, s, r, t);
    for (let i = 0; i < s.odkryte; i++) {
      const q = s.punkty[i];
      if (q !== p) grot(g, q, r, false, s.wiek);
    }
  }
  if (p) {
    grot(g, p, r, true, s.wiek);
    const y = s.gora ? -r - 114 : r + 99;
    tekst(g, p.nazwa, -8, y, 20, B.kosc, 700, 'right', 2.6);
    tekst(g, kmTekst(p.odl), 8, y, 20, kolorMiejsca(p), 700, 'left', 2.6);
    odcinek(g, 0, y - 15, 0, y, 1, B.drugi, 1.5);
    const odczyt = p === s.cel && p.typ === 'sygnal' && s.nisko;
    tekst(g, odczyt ? 'Odczyt sygnału' : p.opis, 0, y + 21, 17, B.drugi, 600, 'center', 2.4);
    if (odczyt) {
      odcinek(g, -80, y + 32, 80, y + 32, 1, B.cien, 2);
      odcinek(g, -80, y + 32, -80 + 160 * s.odczyt, y + 32, 1, B.tarcza, 4);
    }
  }
  g.restore();
}
