// ============================================================
// NOWA GRA — POWŁOKA TARCZY NA PASIE: dwa obrysy sylwetki okrętu odsunięte na zewnątrz (pełny i zgaszony), wypiekane raz na
// okręt i rozmiar okna. Sylwetka powstaje z tych samych trójkątów, które rysuje hologram, i jego kamery — obrys zawsze pasuje
// do kadłuba pod nim. Przed obrysem znikają anteny i drobiazgi (sylwetka zwężona o `ZWEZENIE`, potem poszerzona).
// ============================================================
import { B, C } from './barwy.js';

/** [jednostki pasa] odstęp obrysu od kadłuba, grubość pełnego i zgaszonego, ciemna obwódka, zwężenie sylwetki. */
const ODSTEP = 6.6, PELNY = 2.5, BRAK = 1.7, OBWODKA = 1.7, ZWEZENIE = 2.6;
const TAU = Math.PI * 2;

/**
 * holo, widok — `HologramOkretu` i jego widok (rzut `naEkran`), lod — bryła okrętu ({ pos, idx }), miejsce — { x, y, w, h } okna hologramu [px CSS],
 * s — px na jednostkę pasa, dpr. → { pelna, brak } (kanwy w proporcji miejsca) albo null, gdy sylwetka jest pusta.
 */
export function wypieczPowloke(holo, widok, lod, miejsce, s, dpr) {
  const d = document, W = Math.max(8, Math.round(miejsce.w * dpr)), H = Math.max(8, Math.round(miejsce.h * dpr)), k = s * dpr;
  // sylwetka powstaje najwyżej w skali 1 i dopiero gotowa rośnie do rozmiaru okna: w dużym oknie wystawałyby z niej resztki anten, a obrys robiłby z nich smugi
  const kb = Math.min(1, k), Wb = Math.round(W * kb / k), Hb = Math.round(H * kb / k), sb = dpr * kb / k;
  const nowa = (w = W, h = H) => { const c = d.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const [syl, g] = nowa(Wb, Hb), { pos, idx } = lod, P = new Float32Array(pos.length / 3 * 2), p = { x: 0, y: 0 };
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) { holo.naEkran(widok, pos[i], pos[i + 1], pos[i + 2], p); P[j] = (p.x - miejsce.x) * sb; P[j + 1] = (p.y - miejsce.y) * sb; }
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath();
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 2, b = idx[i + 1] * 2, c = idx[i + 2] * 2; g.moveTo(P[a], P[a + 1]); g.lineTo(P[b], P[b + 1]); g.lineTo(P[c], P[c + 1]); g.closePath(); if (i % 900 === 897) { g.fill(); g.stroke(); g.beginPath(); } }
  g.fill(); g.stroke();
  const [mala, m] = nowa(Wb, Hb); m.drawImage(syl, 0, 0); m.globalCompositeOperation = 'destination-in'; for (let i = 0; i < 12; i++) m.drawImage(syl, Math.cos(i / 12 * TAU) * ZWEZENIE * kb, Math.sin(i / 12 * TAU) * ZWEZENIE * kb);
  const [zw, z] = nowa(); z.drawImage(mala, 0, 0, W, H);
  // po powiększeniu brzeg jest rozmyty: półprzezroczyste piksele znikają albo robią się pełne
  if (k > 1) { z.globalCompositeOperation = 'destination-in'; for (let i = 0; i < 2; i++) z.drawImage(zw, 0, 0); z.globalCompositeOperation = 'source-over'; for (let i = 0; i < 4; i++) z.drawImage(zw, 0, 0); }
  const rosnij = (r) => { const [c, q] = nowa(), n = Math.max(24, Math.ceil(r * 3)); for (let i = 0; i < n; i++) q.drawImage(zw, Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r); q.drawImage(zw, 0, 0); return c; };
  /** Pierścień od a do b [jednostki pasa] w barwie. */
  const pierscien = (a, b, barwa) => {
    const [c, q] = nowa(); q.drawImage(rosnij((b + ZWEZENIE) * k), 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(rosnij((a + ZWEZENIE) * k), 0, 0);
    q.globalCompositeOperation = 'source-in'; q.fillStyle = barwa; q.fillRect(0, 0, W, H); return c;
  };
  const zloz = (gr, barwa) => { const [c, q] = nowa(); q.drawImage(pierscien(ODSTEP - OBWODKA, ODSTEP + gr + OBWODKA, 'rgba(8,2,4,.85)'), 0, 0); q.drawImage(pierscien(ODSTEP, ODSTEP + gr, barwa), 0, 0); return c; };
  return { pelna: zloz(PELNY, B.tarcza), brak: zloz(BRAK, C('#6b1638')), blysk: pierscien(ODSTEP - 1, ODSTEP + PELNY + 1.5, '#fff') };
}
