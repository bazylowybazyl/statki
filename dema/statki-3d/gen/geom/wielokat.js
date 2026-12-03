// Generator statków 3D — wielokąty WYPUKŁE w płaszczyźnie XY (czysty moduł: bez three, bez DOM, działa w Node).
//
// Wielokąt = tablica punktów [x, y] w obiegu PRZECIWNYM do zegara (pole ze znakiem > 0), bez powtórzonego
// punktu zamykającego. Funkcje nie zmieniają wejścia — zwracają nowe tablice. Wynik pusty to `[]`
// (np. przycięcie, po którym nic nie zostało, albo odsunięcie większe od wielokąta).
//
// Język form okrętu: prostokąty ze ścięciami 45°, trapezy, kliny — wszystko wypukłe, a kształty wklęsłe
// (rozwidlony dziób) składa się z kilku wypukłych kawałków.

const EPS = 1e-9;
const EPS_PUNKTU = 1e-7;      // punkty bliżej siebie sklejają się w jeden

/** Pole ze znakiem (obieg przeciwny do zegara = dodatnie). */
export function pole(w) {
  let s = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

/** Środek ciężkości. Wielokąt zdegenerowany → średnia punktów. */
export function srodek(w) {
  let s = 0, cx = 0, cy = 0;
  const n = w.length;
  for (let i = 0; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    const k = a[0] * b[1] - b[0] * a[1];
    s += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k;
  }
  if (Math.abs(s) < EPS) {
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += w[i][0]; my += w[i][1]; }
    return n ? [mx / n, my / n] : [0, 0];
  }
  return [cx / (3 * s), cy / (3 * s)];
}

/** Pudło: { min: [x, y], max: [x, y] }. */
export function pudlo(w) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < w.length; i++) {
    const p = w[i];
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
  }
  return { min: [x0, y0], max: [x1, y1] };
}

/**
 * Porządkuje wielokąt: skleja punkty powtórzone, opcjonalnie usuwa współliniowe; za mało punktów albo
 * zerowe pole → [].
 */
export function oczysc(w, usunWspolliniowe = true) {
  const t = [];
  for (let i = 0; i < w.length; i++) {
    const p = w[i];
    const q = t.length ? t[t.length - 1] : null;
    if (q && Math.abs(p[0] - q[0]) < EPS_PUNKTU && Math.abs(p[1] - q[1]) < EPS_PUNKTU) continue;
    t.push([p[0], p[1]]);
  }
  while (t.length > 1 && Math.abs(t[0][0] - t[t.length - 1][0]) < EPS_PUNKTU && Math.abs(t[0][1] - t[t.length - 1][1]) < EPS_PUNKTU) t.pop();
  if (usunWspolliniowe) {
    let zmiana = true;
    while (zmiana && t.length >= 3) {
      zmiana = false;
      for (let i = 0; i < t.length; i++) {
        const a = t[(i + t.length - 1) % t.length], b = t[i], c = t[(i + 1) % t.length];
        const krzyz = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        const skala = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) + Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]);
        if (Math.abs(krzyz) <= 1e-9 * (1 + skala * skala)) { t.splice(i, 1); zmiana = true; break; }
      }
    }
  }
  if (t.length < 3 || Math.abs(pole(t)) < 1e-9) return [];
  return t;
}

/** Wielokąt w obiegu przeciwnym do zegara (odwraca, gdy trzeba). */
export function zorientuj(w) {
  return pole(w) < 0 ? w.slice().reverse().map((p) => [p[0], p[1]]) : w.map((p) => [p[0], p[1]]);
}

/** Czy wielokąt jest wypukły i w obiegu przeciwnym do zegara. */
export function czyWypukly(w, eps = 1e-7) {
  const n = w.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n], c = w[(i + 2) % n];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -eps) return false;
  }
  return pole(w) > 0;
}

/** Czy punkt leży w wielokącie wypukłym (brzeg wliczony z tolerancją `eps`). */
export function zawiera(w, x, y, eps = 1e-9) {
  const n = w.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < -eps) return false;
  }
  return true;
}

/**
 * Przycięcie półpłaszczyzną: zostaje część, gdzie nx·x + ny·y ≤ d.
 * (nx, ny) nie musi być jednostkowy.
 */
export function przytnijPolplaszczyzna(w, nx, ny, d) {
  const n = w.length;
  if (n < 3) return [];
  const wy = [];
  let a = w[n - 1];
  let da = nx * a[0] + ny * a[1] - d;
  for (let i = 0; i < n; i++) {
    const b = w[i];
    const db = nx * b[0] + ny * b[1] - d;
    if (da <= EPS) {
      if (db <= EPS) wy.push([b[0], b[1]]);
      else if (da < -EPS) { const t = da / (da - db); wy.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    } else if (db <= EPS) {
      if (db < -EPS) { const t = da / (da - db); wy.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      wy.push([b[0], b[1]]);
    }
    a = b; da = db;
  }
  return oczysc(wy, false);
}

/** Przycięcie pasem: zostaje część, gdzie d0 ≤ nx·x + ny·y ≤ d1. */
export function przytnijPasem(w, nx, ny, d0, d1) {
  return przytnijPolplaszczyzna(przytnijPolplaszczyzna(w, nx, ny, d1), -nx, -ny, -d0);
}

/** Przycięcie prostą przez dwa punkty: zostaje część po LEWEJ stronie kierunku a → b. */
export function przytnijProsta(w, ax, ay, bx, by) {
  const nx = by - ay, ny = -(bx - ax);
  return przytnijPolplaszczyzna(w, nx, ny, nx * ax + ny * ay);
}

/** Część wspólna z wielokątem wypukłym `obcinak` (obieg przeciwny do zegara). */
export function przytnijWielokatem(w, obcinak) {
  let t = w;
  for (let i = 0, n = obcinak.length; i < n && t.length; i++) {
    const a = obcinak[i], b = obcinak[(i + 1) % n];
    t = przytnijProsta(t, a[0], a[1], b[0], b[1]);
  }
  return t === w ? w.map((p) => [p[0], p[1]]) : t;
}

/**
 * Odsunięcie krawędzi do środka o `d` (inset; d < 0 — na zewnątrz, narożniki na ostro).
 * `d` — liczba albo tablica per krawędź (krawędź i biegnie od punktu i do i + 1).
 * Wynik to część wspólna odsuniętych półpłaszczyzn, więc krawędzie, które przy odsuwaniu znikają
 * (krótkie ścięcia rogów), znikają poprawnie — bez pętli i odwróconych fragmentów. Nic nie zostało → [].
 */
export function odsun(w, d) {
  const n = w.length;
  if (n < 3) return [];
  const dk = (i) => (typeof d === 'number' ? d : (d[i] || 0));
  let naZewnatrz = false;
  for (let i = 0; i < n; i++) if (dk(i) < 0) { naZewnatrz = true; break; }
  let t;
  if (naZewnatrz) {
    // start: duży kwadrat wokół wielokąta — część wspólna półpłaszczyzn domkniętego wielokąta jest ograniczona
    const p = pudlo(w);
    let m = 0;
    for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(dk(i)));
    const r = (p.max[0] - p.min[0] + p.max[1] - p.min[1] + m) * 64 + 1;
    t = [[p.min[0] - r, p.min[1] - r], [p.max[0] + r, p.min[1] - r], [p.max[0] + r, p.max[1] + r], [p.min[0] - r, p.max[1] + r]];
  } else {
    t = w;
  }
  for (let i = 0; i < n && t.length; i++) {
    const a = w[i], b = w[(i + 1) % n];
    let ex = b[0] - a[0], ey = b[1] - a[1];
    const dl = Math.sqrt(ex * ex + ey * ey);
    if (dl < EPS_PUNKTU) continue;
    ex /= dl; ey /= dl;
    const nx = ey, ny = -ex;                       // normalna na zewnątrz
    t = przytnijPolplaszczyzna(t, nx, ny, nx * a[0] + ny * a[1] - dk(i));
  }
  return oczysc(t === w ? w : t, true);
}

/**
 * Ścięcie rogów: róg i zastąpiony odcinkiem łączącym punkty odległe o `c` od rogu wzdłuż obu krawędzi
 * (dla rogu 90° to ścięcie 45° o przyprostokątnej c). `c` — liczba albo tablica per róg (0 = bez ścięcia).
 * Ścięcie większe niż ~połowa krótszej krawędzi jest ograniczane, żeby sąsiednie ścięcia się nie minęły.
 */
export function zetnijRogi(w, c) {
  const n = w.length;
  if (n < 3) return [];
  const ck = (i) => (typeof c === 'number' ? c : (c[i] || 0));
  const dl = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    dl[i] = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
  }
  // krawędź dzielona między dwa ścięcia: gdy się nie mieszczą, oba skracane proporcjonalnie
  const ogr = new Array(n);
  for (let i = 0; i < n; i++) ogr[i] = Math.max(0, ck(i));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const suma = ogr[i] + ogr[j];
    const miejsce = dl[i] * 0.98;
    if (suma > miejsce && suma > 0) { const k = miejsce / suma; ogr[i] *= k; ogr[j] *= k; }
  }
  for (let i = 0; i < n; i++) {                     // drugie przejście: krawędź poprzednia też musi pomieścić
    const j = (i + 1) % n;
    const suma = ogr[i] + ogr[j];
    const miejsce = dl[i] * 0.98;
    if (suma > miejsce && suma > 0) { const k = miejsce / suma; ogr[i] *= k; ogr[j] *= k; }
  }
  const wy = [];
  for (let i = 0; i < n; i++) {
    const p = w[i];
    const s = ogr[i];
    if (s < EPS_PUNKTU) { wy.push([p[0], p[1]]); continue; }
    const a = w[(i + n - 1) % n], b = w[(i + 1) % n];
    const la = dl[(i + n - 1) % n], lb = dl[i];
    wy.push([p[0] + (a[0] - p[0]) * (s / la), p[1] + (a[1] - p[1]) * (s / la)]);
    wy.push([p[0] + (b[0] - p[0]) * (s / lb), p[1] + (b[1] - p[1]) * (s / lb)]);
  }
  return oczysc(wy, true);
}

/** Prostokąt (x0, y0) → (x1, y1); rogi w kolejności: (x0, y0), (x1, y0), (x1, y1), (x0, y1). */
export function prostokat(x0, y0, x1, y1) {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  return [[ax, ay], [bx, ay], [bx, by], [ax, by]];
}

/**
 * Prostokąt ze ścięciami 45° na wybranych rogach.
 * `sciecia` — liczba (wszystkie rogi), tablica [x0y0, x1y0, x1y1, x0y1] albo obiekt
 * { mm, pm, pp, mp } (pierwsza litera: X, druga: Y; m = mniejsza współrzędna, p = większa) — przyprostokątne ścięć.
 */
export function prostokatSciety(x0, y0, x1, y1, sciecia = 0) {
  let c = sciecia;
  if (c && typeof c === 'object' && !Array.isArray(c)) c = [c.mm || 0, c.pm || 0, c.pp || 0, c.mp || 0];
  return zetnijRogi(prostokat(x0, y0, x1, y1), c);
}

/**
 * Trapez o podstawach równoległych do osi Y: w x0 rozciąga się od yA0 do yB0, w x1 od yA1 do yB1.
 * (Podstawy równoległe do X: zbuduj i obróć albo podaj punkty wprost.) Jedna podstawa zerowa → trójkąt.
 */
export function trapez(x0, yA0, yB0, x1, yA1, yB1) {
  return oczysc(zorientuj([[x0, yA0], [x1, yA1], [x1, yB1], [x0, yB0]]), true);
}

/** Klin (trójkąt) z trzech punktów, w obiegu przeciwnym do zegara. */
export function klin(ax, ay, bx, by, cx, cy) {
  return oczysc(zorientuj([[ax, ay], [bx, by], [cx, cy]]), false);
}

/** Wielokąt foremny: n boków, promień okręgu OPISANEGO r, pierwszy wierzchołek pod kątem `kat0` (stopnie). */
export function foremny(n, r, cx = 0, cy = 0, kat0 = 0) {
  const w = [];
  for (let i = 0; i < n; i++) {
    const k = (kat0 + (360 * i) / n) * (Math.PI / 180);
    w.push([cx + r * Math.cos(k), cy + r * Math.sin(k)]);
  }
  return w;
}

/** Przesunięcie. */
export function przesun(w, dx, dy) {
  return w.map((p) => [p[0] + dx, p[1] + dy]);
}

/** cos i sin kąta w stopniach — dokładne dla wielokrotności 90° (obrót o 90° nie rozmywa współrzędnych). */
export function cosSin(stopnie) {
  const k = ((stopnie % 360) + 360) % 360;
  if (k === 0) return [1, 0];
  if (k === 90) return [0, 1];
  if (k === 180) return [-1, 0];
  if (k === 270) return [0, -1];
  const r = k * (Math.PI / 180);
  return [Math.cos(r), Math.sin(r)];
}

/** Obrót o kąt w stopniach (przeciwnie do zegara) wokół (cx, cy). */
export function obroc(w, stopnie, cx = 0, cy = 0) {
  const [c, s] = cosSin(stopnie);
  return w.map((p) => {
    const x = p[0] - cx, y = p[1] - cy;
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
}

/** Skala względem (cx, cy); ujemny iloczyn skal odwraca obieg, więc wynik jest porządkowany. */
export function skaluj(w, sx, sy = sx, cx = 0, cy = 0) {
  const t = w.map((p) => [cx + (p[0] - cx) * sx, cy + (p[1] - cy) * sy]);
  return sx * sy < 0 ? t.reverse() : t;
}

/** Lustro względem osi X (y → −y) Z ODWRÓCENIEM obiegu — wynik znów przeciwnie do zegara. */
export function lustroY(w) {
  const t = new Array(w.length);
  for (let i = 0; i < w.length; i++) { const p = w[w.length - 1 - i]; t[i] = [p[0], p[1] === 0 ? 0 : -p[1]]; }
  return t;
}

/** Długość obwodu. */
export function obwod(w) {
  let s = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    s += Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
  }
  return s;
}

/**
 * Proste krawędzi wielokąta wypukłego (obieg przeciwny do zegara): [nx, ny, c, dlugosc] z normalną jednostkową
 * NA ZEWNĄTRZ — wnętrze to nx·x + ny·y ≤ c. Krawędzie zerowej długości są pomijane.
 */
export function linieObrysu(w) {
  const linie = [];
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const dl = Math.sqrt(ex * ex + ey * ey);
    if (!(dl > 1e-9)) continue;
    const nx = ey / dl, ny = -ex / dl;
    linie.push([nx + 0, ny + 0, nx * a[0] + ny * a[1], dl]);
  }
  return linie;
}

/**
 * Odległość punktu od brzegu wielokąta wypukłego zadanego prostymi (`linieObrysu`): najmniejsza odległość od
 * prostych krawędzi — dodatnia w środku, ujemna na zewnątrz. Dla punktu wewnątrz to dokładna odległość od brzegu.
 */
export function odlegloscOdObrysu(linie, x, y) {
  let d = Infinity;
  for (let i = 0; i < linie.length; i++) {
    const l = linie[i];
    const v = l[2] - l[0] * x - l[1] * y;
    if (v < d) d = v;
  }
  return d;
}

/**
 * Główna krawędź wielokąta: kierunek jednostkowy [ux, uy] najdłuższej krawędzi, zwrócony ku +X (przy remisie ku +Y) —
 * oś u układu płyty (linie paneli idą równolegle i prostopadle do niej).
 * @param {number[][]} w
 * @param {number} [wagaOsi]  krawędź równoległa do osi X albo Y wygrywa, gdy jej długość × `wagaOsi` ≥ długość
 *        najdłuższej (1 — tylko przy remisie; 2 — płyta z jednym długim skosem zostaje w osiach okrętu)
 */
export function glownaKrawedz(w, wagaOsi = 1) {
  let naj = 0, ux = 1, uy = 0, najOsi = 0, osX = 1, osY = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const dl = Math.sqrt(ex * ex + ey * ey);
    if (!(dl > 1e-9)) continue;
    if (dl > naj * (1 + 1e-9)) { naj = dl; ux = ex / dl; uy = ey / dl; }
    const wOsi = Math.abs(ex) < 1e-9 * dl || Math.abs(ey) < 1e-9 * dl;
    if (wOsi && dl > najOsi * (1 + 1e-9)) { najOsi = dl; osX = Math.abs(ex) / dl; osY = Math.abs(ey) / dl; }
  }
  if (najOsi > 0 && najOsi * wagaOsi >= naj * (1 - 1e-9)) { ux = osX; uy = osY; }
  if (ux < -1e-9 || (Math.abs(ux) <= 1e-9 && uy < 0)) { ux = -ux; uy = -uy; }
  return [ux + 0, uy + 0];
}
