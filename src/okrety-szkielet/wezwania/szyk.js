// ============================================================
// WEZWANIA — SZYK (moduł czysty rdzenia): kształt okrętu z trzech kół, szyki wokół punktu, rozsunięcie miejsc.
//
// Układ FIZYKI (X wschód, Y północ, kurs od +X przeciwnie do zegara). MIEJSCE = { klucz, m, szer, x, y, kurs }: środek kadłuba, `m` — długość,
// `szer` — szerokość [j.]. Szyk stawia największe okręty na czele; `rozsun` odsuwa miejsca od siebie i od wszystkiego, co już stoi.
// ============================================================

/** Najmniejszy odstęp kształtów w szyku [j.]. Większy od `ZAPAS` dolotu (`dolot.js`), inaczej okręt nie miałby jak dolecieć na swoje miejsce obok sąsiada. */
export const ODSTEP = 90;
const RAZ = 60;                                     // najwięcej przebiegów rozsuwania

/** Wymiary modelu `d` (dane sceny): długość, szerokość i środek kadłuba względem środka masy (cx, cy). */
export function wymiary(d) { const o = d.obrys; return { m: o.x1 - o.x0, szer: o.y1 - o.y0, cx: (o.x0 + o.x1) / 2, cy: (o.y0 + o.y1) / 2 }; }
/** Kształt okrętu sceny albo lustra → out { x, y, z (środek kadłuba), kurs, m, szer }. */
export function ksztaltOkretu(ok, out) {
  const r = ok.model.ramaM, R = r.R, o = ok.d.obrys, cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
  out.x = r.pos[0] + R[0] * cx + R[1] * cy; out.y = r.pos[1] + R[3] * cx + R[4] * cy; out.z = r.pos[2]; out.kurs = Math.atan2(R[3], R[0]);
  out.m = o.x1 - o.x0; out.szer = o.y1 - o.y0;
  return out;
}

/** Promień koła kształtu: połowa szerokości kadłuba, przy bardzo wąskim ósma część długości. */
export const promienKola = (m, szer) => Math.max(szer / 2, m / 8);
/** Trzy koła wzdłuż kadłuba → out [x, y, r] × 3. */
export function kola(q, out) {
  const r = promienKola(q.m, q.szer), k = Math.max(0, q.m / 2 - r), c = Math.cos(q.kurs) * k, s = Math.sin(q.kurs) * k;
  out[0] = q.x - c; out[1] = q.y - s; out[3] = q.x; out[4] = q.y; out[6] = q.x + c; out[7] = q.y + s; out[2] = out[5] = out[8] = r;
  return out;
}
/** Odległość² punktu (x, y) od odcinka (ax, ay) → (bx, by). */
export function odOdcinka2(x, y, ax, ay, bx, by) {
  const ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy; let t = l > 1e-9 ? ((x - ax) * ux + (y - ay) * uy) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + ux * t - x, py = ay + uy * t - y; return px * px + py * py;
}
/** O ile kształt `A` wchodzi w `B` z odstępem `odstep` [j.] (≤ 0 — wolno); w `kier` kierunek od B do A w miejscu styku. */
export function zachodzi(A, B, odstep, kier) {
  let naj = -Infinity;
  for (let i = 0; i < 9; i += 3) for (let j = 0; j < 9; j += 3) {
    const x = A[i] - B[j], y = A[i + 1] - B[j + 1], d = Math.sqrt(x * x + y * y), g = A[i + 2] + B[j + 2] + odstep - d;
    if (g > naj) { naj = g; if (d > 1e-3) { kier[0] = x / d; kier[1] = y / d; } else { kier[0] = 0; kier[1] = 0; } }
  }
  return naj;
}

const _kolaM = [], _kolaS = [], bufor = (pula, i) => (pula[i] ??= new Float64Array(9));      // zapowiedź pod kursorem liczy się co klatkę
/** Miejsca bez nachodzenia: od `stale` (kształty, których nikt nie przesuwa) i od siebie; lżejszy ustępuje cięższemu. → nowa lista */
export function rozsun(L, stale = []) {
  const w = L.map((q) => ({ ...q })), K = w.map((q, i) => kola(q, bufor(_kolaM, i))), S = stale.map((q, i) => kola(q, bufor(_kolaS, i))), kier = [0, 0];
  for (let n = 0; n < RAZ; n++) {
    let ruch = 0;
    for (let i = 0; i < w.length; i++) {
      const q = w[i], m2 = q.m * q.m; let sx = 0, sy = 0, naj = 0;
      for (let j = 0; j < S.length + w.length; j++) {
        const nr = j - S.length; if (nr === i) continue;
        const g = zachodzi(K[i], nr < 0 ? S[j] : K[nr], ODSTEP, kier); if (g <= 0) continue;
        const M2 = nr < 0 ? 0 : w[nr].m * w[nr].m, waga = nr < 0 ? 1 : M2 / (M2 + m2);
        // dwa okręty dokładnie w jednym punkcie rozchodzą się każdy w swoją stronę
        if (!kier[0] && !kier[1]) { kier[0] = Math.cos(i * 2.4); kier[1] = Math.sin(i * 2.4); }
        sx += kier[0] * g * waga; sy += kier[1] * g * waga; naj = Math.max(naj, g * waga);
      }
      if (naj > 1) { q.x += sx * 0.7; q.y += sy * 0.7; kola(q, K[i]); ruch = Math.max(ruch, naj); }
    }
    if (ruch < 4) break;
  }
  return w;
}

const odNajwiekszych = (L) => [...L].sort((a, b) => b.m - a.m);
const obroc = (q, x, y, c, s, dx, dy, kurs) => ({ klucz: q.klucz, m: q.m, szer: q.szer, x: x + c * dx - s * dy, y: y + s * dx + c * dy, kurs });

/** Klin wokół punktu: największy na czele, reszta parami z tyłu. L — [{ klucz, m, szer }]. */
export function klin(L, x, y, kurs) {
  const c = Math.cos(kurs), s = Math.sin(kurs);
  return odNajwiekszych(L).map((q, i) => { const r = Math.ceil(i / 2); return obroc(q, x, y, c, s, -r * 430, (i % 2 ? 1 : -1) * r * 520, kurs); });
}

/** Miejsca szyku przy graczu w ramie jego kursu: [przed dziobem, w lewą burtę]. */
const MIEJSCA = Object.freeze([[250, 900], [350, -720], [-650, 1300], [1250, 560], [1350, -520], [-750, -900], [-1450, 780], [1950, 200], [-1500, -620], [550, 1750], [2050, -420], [-1250, 1750], [1450, 1350], [-1900, 250]]);
/** Cała flota przy graczu: dwie burty, od największych. */
export function przyGraczu(L, g) {
  const c = Math.cos(g.kurs), s = Math.sin(g.kurs);
  return odNajwiekszych(L).map((q, i) => { const [x, y] = MIEJSCA[i % MIEJSCA.length]; return obroc(q, g.x, g.y, c, s, x - Math.floor(i / MIEJSCA.length) * 500, y, g.kurs); });
}

/**
 * Szyk po narysowanej linii `pkt` [{ x, y }]: okręty równo po długości, największe w środku. Przód całego szyku jest prostopadły do linii, po stronie
 * `cel` (bez celu — na zewnątrz od gracza `g`), łuk linii tylko lekko rozchyla dzioby.
 */
export function poLinii(L, pkt, g, cel = null) {
  const n = L.length, dl = [0]; if (!n || !pkt.length) return [];
  for (let i = 1; i < pkt.length; i++) dl.push(dl[i - 1] + Math.sqrt((pkt[i].x - pkt[i - 1].x) ** 2 + (pkt[i].y - pkt[i - 1].y) ** 2));
  const D = dl[dl.length - 1], M = odNajwiekszych(L);
  const na = (d) => {
    let i = 1; while (i < dl.length - 1 && dl[i] < d) i++;
    const a = pkt[i - 1], b = pkt[i] || a, k = dl[i] > dl[i - 1] ? (d - dl[i - 1]) / (dl[i] - dl[i - 1]) : 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, tx: b.x - a.x, ty: b.y - a.y };
  };
  const srodek = (n - 1) / 2, kolej = M.map((_, i) => i).sort((a, b) => Math.abs(a - srodek) - Math.abs(b - srodek));
  const a = pkt[0], z = pkt[pkt.length - 1], c = Math.sqrt((z.x - a.x) ** 2 + (z.y - a.y) ** 2); let gx = Math.cos(g.kurs), gy = Math.sin(g.kurs);
  if (c > D * 0.2 && c > 1) {
    let sx = 0, sy = 0; for (const q of pkt) { sx += q.x / pkt.length; sy += q.y / pkt.length; }
    gx = -(z.y - a.y) / c; gy = (z.x - a.x) / c;
    if (gx * (cel ? cel.x - sx : sx - g.x) + gy * (cel ? cel.y - sy : sy - g.y) < 0) { gx = -gx; gy = -gy; }
  }
  return M.map((q, j) => {
    const p = na(n > 1 ? D * kolej[j] / (n - 1) : D / 2), l = Math.sqrt(p.tx * p.tx + p.ty * p.ty) || 1; let nx = -p.ty / l, ny = p.tx / l;
    if (nx * gx + ny * gy < 0) { nx = -nx; ny = -ny; }
    return { klucz: q.klucz, m: q.m, szer: q.szer, x: p.x, y: p.y, kurs: Math.atan2(gy * 0.62 + ny * 0.38, gx * 0.62 + nx * 0.38) };
  });
}
