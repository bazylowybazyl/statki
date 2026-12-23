// ============================================================
// TRASA A PIERŚCIENIE PLANETY (moduł czysty). Dysk planety (`kula.dysk`, układ fizyki — pola z `pierscienieSwiata` i `odBryl`)
// to płaski, pochylony pierścień: |h| ≤ pol, od ≤ r ≤ dokad. Podróż nie zatrzymuje się w nim ani go nie przecina: trasa obok
// omija kulę wokół całego dysku, a trasa do punktu przy planecie dochodzi po jednej stronie dysku (obie strony dzieli brzeg).
// Dowód braku przecięć: odcinek między punktami po tej samej stronie zostaje po niej, a objazd planety tylko oddala od dysku.
// ============================================================

/**
 * zapas — odstęp punktów trasy od warstwy [m]; brzeg — za krawędzią dysku [m] i mnożnik punktu za nią; wysoko — najmniejsza
 * wysokość punktu za krawędzią; kurs — odstęp skoku kursem i hipercruise'u; wylot — tyle najwyżej leci się w warstwie, gdy
 * podróż zaczyna się w środku; widokR / widokH — koniec podróży do pierścieni: promień [promienie planety] i wysokość nad dyskiem;
 * wejscieSzer / wejscieKat — koniec podróży do planety: szerokość [°] po stronie oświetlonej dysku i największy kąt od południka Słońca.
 */
export const DYSK = Object.freeze({ zapas: 12000, brzeg: 150000, zaBrzegiem: 1.03, wysoko: 900000, kurs: 4000, wylot: 300000, widokR: 2.2, widokH: 600000, cien: 1.08, wejscieSzer: 27, wejscieKat: 65 });

/** Pierwsza chwila t ∈ [0, tMax], w której punkt p + t·d (względem środka dysku) jest w warstwie |h| ≤ H, r0 ≤ r ≤ r1; Infinity — nigdy. */
export function wejscieWDysk(D, px, py, pz, dx, dy, dz, H, r0, r1, tMax) {
  const n = D.n, a = D.e1, b = D.e2;
  const h = px * n[0] + py * n[1] + pz * n[2], vh = dx * n[0] + dy * n[1] + dz * n[2];
  let t0 = 0, t1 = tMax;
  if (Math.abs(vh) < 1e-12) { if (Math.abs(h) > H) return Infinity; } else {
    const ta = (-H - h) / vh, tb = (H - h) / vh;
    t0 = Math.max(0, Math.min(ta, tb)); t1 = Math.min(tMax, Math.max(ta, tb));
    if (t0 > t1) return Infinity;
  }
  const u = px * a[0] + py * a[1] + pz * a[2], v = px * b[0] + py * b[1] + pz * b[2], du = dx * a[0] + dy * a[1] + dz * a[2], dv = dx * b[0] + dy * b[1] + dz * b[2];
  const A = du * du + dv * dv, B = u * du + v * dv, C = u * u + v * v, r2 = (A * t0 + 2 * B) * t0 + C;
  if (r2 >= r0 * r0 && r2 <= r1 * r1) return t0;
  const naZewn = r2 < r0 * r0, r = naZewn ? r0 : r1, w = B * B - A * (C - r * r);
  if (!(A > 0) || w < 0) return Infinity;
  const t = (-B + (naZewn ? 1 : -1) * Math.sqrt(w)) / A;
  return t >= t0 && t <= t1 ? t : Infinity;
}

/** Chwila wyjścia z warstwy punktu, który w niej jest (Infinity — stoi). */
export function wyjscieZDysku(D, px, py, pz, dx, dy, dz, H, r0, r1) {
  const n = D.n, a = D.e1, b = D.e2, h = px * n[0] + py * n[1] + pz * n[2], vh = dx * n[0] + dy * n[1] + dz * n[2];
  let t = Math.abs(vh) < 1e-12 ? Infinity : ((vh > 0 ? H : -H) - h) / vh;
  const u = px * a[0] + py * a[1] + pz * a[2], v = px * b[0] + py * b[1] + pz * b[2], du = dx * a[0] + dy * a[1] + dz * a[2], dv = dx * b[0] + dy * b[1] + dz * b[2];
  const A = du * du + dv * dv, B = u * du + v * dv, C = u * u + v * v;
  if (A > 0) {
    t = Math.min(t, (-B + Math.sqrt(Math.max(0, B * B - A * (C - r1 * r1)))) / A);
    const w = B * B - A * (C - r0 * r0);
    if (B < 0 && w > 0) t = Math.min(t, Math.max(0, (-B - Math.sqrt(w)) / A));
  }
  return Math.max(0, t);
}

const wys = (k, p) => (p.x - k.x) * k.dysk.n[0] + (p.y - k.y) * k.dysk.n[1] + ((p.z || 0) - (k.z || 0)) * k.dysk.n[2];
const uv = (k, p, D = k.dysk) => { const x = p.x - k.x, y = p.y - k.y, z = (p.z || 0) - (k.z || 0); return [x * D.e1[0] + y * D.e1[1] + z * D.e1[2], x * D.e2[0] + y * D.e2[1] + z * D.e2[2]]; };
const punkt = (k, u, v, h, D = k.dysk) => { const { e1, e2, n } = D; return { x: k.x + u * e1[0] + v * e2[0] + h * n[0], y: k.y + u * e1[1] + v * e2[1] + h * n[1], z: (k.z || 0) + u * e1[2] + v * e2[2] + h * n[2] }; };

/** Promień kuli wokół całego dysku: trasa, która zaczyna się i kończy poza nią, omija ją całą. */
export const zasiegDysku = (k) => k.dysk.dokad + DYSK.brzeg;
const wZasiegu = (p, k) => (p.x - k.x) ** 2 + (p.y - k.y) ** 2 + ((p.z || 0) - (k.z || 0)) ** 2 <= zasiegDysku(k) ** 2;
/** Dysk, w którego zasięgu leży początek albo koniec trasy (null — trasa żadnego nie dotyczy). */
export function dyskTrasy(a, b, kule) { for (const k of kule) if (k.dysk && (wZasiegu(a, k) || wZasiegu(b, k))) return k; return null; }
export const pozaZasiegiem = (a, b, k) => !wZasiegu(a, k) && !wZasiegu(b, k);

/** Punkt podróży w warstwie dysku (z zapasem) → najbliższy punkt nad nią albo pod nią; poza warstwą bez zmian. */
export function pozaWarstwa(p, kule) {
  for (const k of kule) {
    if (!k.dysk) continue;
    const D = k.dysk, h = wys(k, p), H = D.pol + DYSK.zapas;
    if (Math.abs(h) >= H) continue;
    const [u, v] = uv(k, p), r = Math.sqrt(u * u + v * v);
    if (r < D.od - DYSK.zapas || r > D.dokad + DYSK.zapas) continue;
    return { ...p, ...punkt(k, u, v, (h < 0 ? -1 : 1) * (H + 3000)) };
  }
  return p;
}

/** Kierunek (u, v) od Słońca w płaszczyźnie dysku i znak strony oświetlonej. */
const slonceDysku = (D) => {
  const L = D.L, lu = L[0] * D.e1[0] + L[1] * D.e1[1] + L[2] * D.e1[2], lv = L[0] * D.e2[0] + L[1] * D.e2[1] + L[2] * D.e2[2];
  return { lu, lv, strona: L[0] * D.n[0] + L[1] * D.n[1] + L[2] * D.n[2] < 0 ? -1 : 1 };
};
/**
 * Koniec podróży do olbrzyma: tuż nad granicą powietrza (promień `r` od środka), w dzień. Miejsce wybiera strona przylotu, najwyżej
 * `wejscieKat` od południka Słońca. `k.dzien` to osie { e1, e2, n } i kierunek na Słońce `L`: u planety z pierścieniami osie dysku, wtedy
 * punkt leży na półkuli, nad którą stoi jego oświetlona strona; bez nich płaszczyzna gry (`szer: 0`).
 */
export function punktNadChmurami(k, skad, r) {
  const D = k.dzien, { lu, lv, strona } = slonceDysku(D), [u, v] = uv(k, skad, D), s = (D.szer ?? DYSK.wejscieSzer) * Math.PI / 180, max = DYSK.wejscieKat * Math.PI / 180, os = Math.atan2(lv, lu);
  let d = (u * u + v * v > 1 ? Math.atan2(v, u) : os) - os;
  d = Math.max(-max, Math.min(max, Math.atan2(Math.sin(d), Math.cos(d))));
  return punkt(k, Math.cos(os + d) * Math.cos(s) * r, Math.sin(os + d) * Math.cos(s) * r, strona * Math.sin(s) * r, D);
}

/**
 * Koniec podróży do pierścieni: nad stroną dysku oświetloną przez Słońce, od strony przylotu, na zewnątrz
 * przerwy Enckego — przed dziobem leżą po kolei A, Cassini, B, C i planeta. Miejsce w cieniu planety przesuwa się po
 * okręgu do najbliższego oświetlonego.
 */
export function punktNadDyskiem(k, skad) {
  const D = k.dysk, { lu, lv, strona } = slonceDysku(D), r = k.R * DYSK.widokR;
  const [u, v] = uv(k, skad);
  let kat = u * u + v * v > 1 ? Math.atan2(v, u) : 0;
  // cień jest walcem za planetą: odległość punktu od osi cienia większa niż jej promień
  const l = Math.sqrt(lu * lu + lv * lv);
  const c = l > 1e-9 ? Math.sqrt(Math.max(0, 1 - (DYSK.cien / DYSK.widokR) ** 2)) / l : 1;
  if (c < 1) {
    const os = Math.atan2(-lv, -lu), pol = Math.acos(c);
    let d = kat - os; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < pol) kat = os + (d < 0 ? -pol : pol);
  }
  return punkt(k, Math.cos(kat) * r, Math.sin(kat) * r, strona * DYSK.widokH);
}

/** Trasa a → punkty nie wchodzi w warstwę z zapasem; start w środku może z niej wylecieć krótką drogą. */
export function wolnaOdDysku(a, punkty, k) {
  const D = k.dysk, H = D.pol + DYSK.zapas, r0 = D.od - DYSK.zapas, r1 = D.dokad + DYSK.zapas;
  let p = a;
  for (const q of punkty) {
    let x = p.x - k.x, y = p.y - k.y, z = (p.z || 0) - (k.z || 0), dx = q.x - p.x, dy = q.y - p.y, dz = (q.z || 0) - (p.z || 0), reszta = 1;
    if (p === a && wejscieWDysk(D, x, y, z, 0, 0, 0, H, r0, r1, 0) === 0) {
      const t = wyjscieZDysku(D, x, y, z, dx, dy, dz, H, r0, r1) + 1e-9;
      if (!(t < 1) || t * Math.sqrt(dx * dx + dy * dy + dz * dz) > DYSK.wylot) return false;
      x += dx * t; y += dy * t; z += dz * t; reszta = 1 - t;
      if (Math.abs(x * D.n[0] + y * D.n[1] + z * D.n[2]) >= H * (1 - 1e-6)) { p = q; continue; }   // wyszedł górą albo dołem: już nie wróci
    }
    if (wejscieWDysk(D, x, y, z, dx, dy, dz, H, r0, r1, reszta) < Infinity) return false;
    p = q;
  }
  return true;
}

/** Punkt za krawędzią dysku na promieniu przez `p` (gdy `p` leży przy osi — od strony `q`), po stronie `s` dysku. */
function zaKrawedzia(k, p, q, s) {
  let [u, v] = uv(k, p), l = Math.sqrt(u * u + v * v);
  if (l < 0.05 * k.R) { [u, v] = uv(k, q); l = Math.sqrt(u * u + v * v); }
  const r = zasiegDysku(k) * DYSK.zaBrzegiem, c = l > 1 ? u / l : 1, w = l > 1 ? v / l : 0;
  return punkt(k, c * r, w * r, s * Math.max(Math.abs(wys(k, p)), DYSK.wysoko));
}

/**
 * Trasa z początkiem albo końcem przy planecie `k` z dyskiem. `planuj(a, b, duza)` — trasa omijająca kule; `duza` — planeta
 * razem z całym dyskiem. Gdy prosta droga przecina dysk, podróż idzie przez punkty za jego krawędzią: przy starcie po stronie
 * startu, przy końcu po stronie końca, a między nimi dookoła całości.
 */
export function trasaPrzyDysku(a, b, k, planuj) {
  const prosto = planuj(a, b, false);
  if (wolnaOdDysku(a, prosto, k)) return prosto;
  const hA = wys(k, a), hB = wys(k, b);
  if (wZasiegu(a, k)) {
    const w = zaKrawedzia(k, a, b, (Math.abs(hA) < k.dysk.pol + DYSK.zapas ? hB : hA) < 0 ? -1 : 1);
    return planuj(a, w, false).concat(trasaPrzyDysku(w, b, k, planuj));
  }
  if (!wZasiegu(b, k)) return planuj(a, b, true);
  const w = zaKrawedzia(k, b, a, hB < 0 ? -1 : 1);
  return planuj(a, w, true).concat(planuj(w, b, false));
}

/**
 * Promień lotu bez celu (skok kursem, hipercruise) do dysku: droga do warstwy brył z odstępem. Start w warstwie: 0, gdy lot
 * szedłby nią długo, inaczej wylot jest wolny, a `out.wyjscie` mówi, jak daleko trzeba dolecieć.
 */
export function promienDoDysku(k, px, py, pz, dx, dy, dz, out) {
  const D = k.dysk, r0 = D.odBryl ?? D.od, r1 = D.dokad;
  const H = D.pol + 230, HZ = D.pol + DYSK.kurs, w = (h, t) => wejscieWDysk(D, px + dx * t, py + dy * t, pz + dz * t, dx, dy, dz, h, r0, r1, Infinity);
  const t = w(HZ, 0);
  if (t > 0) return t;
  if (w(H, 0) > 0) return w(H, 0);
  const wy = wyjscieZDysku(D, px, py, pz, dx, dy, dz, HZ, r0, r1);
  if (!(wy < DYSK.wylot)) return 0;
  if (wy > out.wyjscie) out.wyjscie = wy;
  return wy + 1 + w(HZ, wy + 1);
}
