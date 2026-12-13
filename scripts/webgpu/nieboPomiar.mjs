// Pomiar ruchu NIEBA na zrzutach nowej gry (scena `niebo` w gra-zrzuty.mjs; reguła `niebo`, „Nowa gra: niebo nieruchome”).
// Czyste funkcje na obrazach PNG (readPng: { width, height, data RGBA }) i kamerze klatki (`__gra.kameraKlatki()` —
// kontrakt `src/gra/kamera.js`: position, przod, prawo, gora, fov, aspect, viewW, viewH).
//   • punkty gwiazd: lokalne maksima jasności nad progiem, poza maskami (ciała, okręt);
//   • przesunięcie nieba między dwoma zrzutami: głosowanie par punktów (histogram przesunięć 1 px) → dominanta;
//   • obrót kamery: kierunek gwiazdy z piksela pierwszej kamery → piksel drugiej (niebo w nieskończoności) → błąd do
//     najbliższej gwiazdy drugiego zrzutu.
import { rzutNaEkran, promienEkranu } from '../../src/gra/kamera.js';

const DEG = Math.PI / 180;

/** Koła masek [{ x, y, r }] (px CSS) ciał (kule gry: x, y, R; scena X = x, Y = −y, Z = 0) w kamerze `cam`. */
export function maskiCial(cam, kule, mnoz = 1.15) {
  const out = [];
  const t = Math.tan(cam.fov * DEG / 2);
  for (const k of kule) {
    const e = rzutNaEkran(cam, k.x, -k.y, 0);
    if (!(e.glebia > 1)) continue;
    // planety z ringiem „Halo” — pierścień ~2,2 R; korona Słońca do 1,6 R
    const R = k.R * (k.id === 'sun' ? 1.7 : (k.id === 'earth' || k.id === 'mars' || k.id === 'jupiter' || k.id === 'saturn' ? 2.4 : 1.2)) * mnoz;
    const r = R * (cam.viewH / 2) / (e.glebia * t);
    out.push({ x: e.x, y: e.y, r: r + 6 });
  }
  return out;
}

const wMasce = (maski, x, y) => {
  for (const m of maski) {
    if (m.prost) { if (x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1) return true; continue; }
    const dx = x - m.x, dy = y - m.y;
    if (dx * dx + dy * dy <= m.r * m.r) return true;
  }
  return false;
};

/**
 * Punkty gwiazd: lokalne maksima jasności (max RGB) ≥ próg w oknie 3 × 3, poza maskami i ramką `brzeg` px; próg — percentyl
 * `pc` jasności pikseli poza maskami (≥ `progMin`). Zwraca { punkty: [{ x, y, L }] (najjaśniejsze najpierw, ≤ max), prog }.
 */
export function punktyGwiazd(png, maski = [], { pc = 0.997, progMin = 40, max = 2500, brzeg = 4 } = {}) {
  const { width: W, height: H, data } = png;
  const L = new Uint8Array(W * H);
  const hist = new Uint32Array(256);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, l = Math.max(data[i], data[i + 1], data[i + 2]);
    L[y * W + x] = l;
    if (!wMasce(maski, x, y)) hist[l]++;
  }
  let n = 0; for (let i = 0; i < 256; i++) n += hist[i];
  let prog = 255, acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * pc) { prog = i; break; } }
  prog = Math.max(progMin, prog);
  const punkty = [];
  for (let y = brzeg; y < H - brzeg; y++) for (let x = brzeg; x < W - brzeg; x++) {
    const l = L[y * W + x];
    if (l < prog) continue;
    let ok = true;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const q = L[(y + dy) * W + x + dx];
      if (q > l || (q === l && (dy < 0 || (dy === 0 && dx < 0)))) { ok = false; break; }
    }
    if (!ok || wMasce(maski, x, y)) continue;
    punkty.push({ x, y, L: l });
  }
  punkty.sort((a, b) => b.L - a.L);
  return { punkty: punkty.slice(0, max), prog };
}

/**
 * Przesunięcie nieba A → B: każda para (a, b) z |b − a| ≤ R głosuje na przesunięcie (zaokrąglone do 1 px); dominanta
 * doprecyzowana średnią par w oknie ±1 px. Zwraca { dx, dy, px (długość), glosy, punktyA, punktyB, udzial (głosy / punkty A) }.
 */
export function przesuniecieNieba(A, B, R = 260) {
  const S = 2 * R + 1;
  const hist = new Uint32Array(S * S);
  const kom = 32, siatka = new Map();
  for (const b of B) { const k = `${Math.floor(b.x / kom)},${Math.floor(b.y / kom)}`; let l = siatka.get(k); if (!l) siatka.set(k, l = []); l.push(b); }
  const zasieg = Math.ceil(R / kom);
  const pary = (fn) => {
    for (const a of A) {
      const cx = Math.floor(a.x / kom), cy = Math.floor(a.y / kom);
      for (let gy = cy - zasieg; gy <= cy + zasieg; gy++) for (let gx = cx - zasieg; gx <= cx + zasieg; gx++) {
        const l = siatka.get(`${gx},${gy}`); if (!l) continue;
        for (const b of l) { const dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) <= R && Math.abs(dy) <= R) fn(dx, dy); }
      }
    }
  };
  pary((dx, dy) => { hist[(dy + R) * S + dx + R]++; });
  let best = -1, bi = 0;
  for (let i = 0; i < hist.length; i++) if (hist[i] > best) { best = hist[i]; bi = i; }
  const mx = (bi % S) - R, my = Math.floor(bi / S) - R;
  let sx = 0, sy = 0, sn = 0;
  pary((dx, dy) => { if (Math.abs(dx - mx) <= 1 && Math.abs(dy - my) <= 1) { sx += dx; sy += dy; sn++; } });
  const dx = sn ? sx / sn : mx, dy = sn ? sy / sn : my;
  return { dx: +dx.toFixed(2), dy: +dy.toFixed(2), px: +Math.sqrt(dx * dx + dy * dy).toFixed(2), glosy: sn, punktyA: A.length, punktyB: B.length, udzial: +(sn / Math.max(1, A.length)).toFixed(3) };
}

/** Piksel CSS kierunku d (scena) w kamerze `cam` (niebo w nieskończoności) albo null (za kamerą). */
export function pikselKierunku(cam, d) {
  const g = d[0] * cam.przod[0] + d[1] * cam.przod[1] + d[2] * cam.przod[2];
  if (!(g > 1e-6)) return null;
  const t = Math.tan(cam.fov * DEG / 2);
  const ny = (d[0] * cam.gora[0] + d[1] * cam.gora[1] + d[2] * cam.gora[2]) / (g * t);
  const nx = (d[0] * cam.prawo[0] + d[1] * cam.prawo[1] + d[2] * cam.prawo[2]) / (g * t * cam.aspect);
  return { x: cam.viewW / 2 + nx * cam.viewW / 2, y: cam.viewH / 2 - ny * cam.viewH / 2 };
}

/**
 * Obrót kamery A → B: dla gwiazd A (środek piksela) kierunek z kamery A, przewidziany piksel w kamerze B; błąd = odległość
 * do najbliższej gwiazdy B (≤ `szukaj` px). Zwraca { dopasowane, punkty, udzial, bladMediana, bladP90, ruchMediana (jak daleko
 * gwiazdy przeszły na ekranie — skala pomiaru) }.
 */
export function obrotKamery(A, camA, B, camB, szukaj = 6) {
  const kom = 16, siatka = new Map();
  for (const b of B) { const k = `${Math.floor(b.x / kom)},${Math.floor(b.y / kom)}`; let l = siatka.get(k); if (!l) siatka.set(k, l = []); l.push(b); }
  const bledy = [], ruchy = [];
  let punkty = 0;
  for (const a of A) {
    const r = promienEkranu(camA, a.x + 0.5, a.y + 0.5);
    const p = pikselKierunku(camB, r.d);
    if (!p || p.x < 4 || p.y < 4 || p.x > camB.viewW - 5 || p.y > camB.viewH - 5) continue;
    punkty++;
    const px = p.x - 0.5, py = p.y - 0.5;
    let best = Infinity;
    const cx = Math.floor(px / kom), cy = Math.floor(py / kom);
    for (let gy = cy - 1; gy <= cy + 1; gy++) for (let gx = cx - 1; gx <= cx + 1; gx++) {
      const l = siatka.get(`${gx},${gy}`); if (!l) continue;
      for (const b of l) { const d = Math.hypot(b.x - px, b.y - py); if (d < best) best = d; }
    }
    if (best <= szukaj) { bledy.push(best); ruchy.push(Math.hypot(px - a.x, py - a.y)); }
  }
  const med = (v) => { if (!v.length) return null; const s = v.slice().sort((x, y) => x - y); return +s[Math.floor(s.length / 2)].toFixed(3); };
  const p90 = (v) => { if (!v.length) return null; const s = v.slice().sort((x, y) => x - y); return +s[Math.floor(s.length * 0.9)].toFixed(3); };
  return { dopasowane: bledy.length, punkty, udzial: +(bledy.length / Math.max(1, punkty)).toFixed(3), bladMediana: med(bledy), bladP90: p90(bledy), ruchMediana: med(ruchy) };
}
