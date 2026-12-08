// Plan miasta — GIĘCIE BUDYNKÓW: prosty model budynku (x wzdłuż frontu, y w głąb, front na y = yF < 0, środek rzutu
// w (0, 0)) wygięty po łuku o krzywiźnie κ [1/m]. Środek frontu (x = 0, y = yF) zostaje w miejscu, x staje się długością
// łuku wzdłuż linii frontu, y − yF — odsunięciem w głąb po normalnej łuku. κ > 0: środek łuku po stronie budynku (+y,
// wnętrze strefy — łuk wypukły, zaokrąglony narożnik, obwód koła), κ < 0: środek po stronie ulicy (łuk wklęsły — rondo
// widziane z kwartału). κ = 0 — model bez zmian. Wysokość (z) się nie zmienia.
//
// Ten sam wzór liczy materiał budynku w TSL (`dema/budynki-miasta/ccg.js`, `giecie: true`) — zmiana tu = zmiana tam.
// Czysty JS (przeglądarka i Node), bez three i DOM.

/** Najmniejsza |κ| liczona wzorem łuku (poniżej — prosto; ta sama granica w materiale TSL). */
export const KAPPA_ZERO = 1e-6;

/**
 * Punkt modelu (x, y) po wygięciu (układ budynku: początek w środku prostego rzutu). Wynik do `out` [x', y'].
 * Front: F(x) = (sin a / κ, yF + 2 sin²(a/2) / κ), a = κ·x; normalna w głąb N = (−sin a, cos a); punkt = F + N·(y − yF).
 */
export function wygnijPunkt(x, y, kappa, yF, out = [0, 0]) {
  const k = Math.abs(kappa) < KAPPA_ZERO ? (kappa < 0 ? -KAPPA_ZERO : KAPPA_ZERO) : kappa;
  const a = k * x, s = Math.sin(a), c = Math.cos(a), h = Math.sin(a / 2);
  const d = y - yF;
  out[0] = s / k - s * d;
  out[1] = yF + (2 * h * h) / k + c * d;
  return out;
}

/** Wektor (normalna ściany) w punkcie x po wygięciu: obrót o kąt κ·x. Wynik do `out` [nx', ny']. */
export function wygnijKierunek(nx, ny, kappa, x, out = [0, 0]) {
  const a = kappa * x, s = Math.sin(a), c = Math.cos(a);
  out[0] = nx * c - ny * s;
  out[1] = nx * s + ny * c;
  return out;
}

/**
 * Punkt modelu w świecie: wygięcie, potem obrót o `obrot` i przesunięcie do (x0, y0) — jak rekord instancji budynku
 * (x0, y0 = środek prostego rzutu, obrót osi x modelu). Wynik do `out`.
 */
export function wygnijDoSwiata(x, y, b, out = [0, 0]) {
  wygnijPunkt(x, y, b.kappa || 0, b.yF, out);
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  const px = out[0], py = out[1];
  out[0] = b.x + px * c - py * s;
  out[1] = b.y + px * s + py * c;
  return out;
}

/**
 * Odwrotność `wygnijPunkt`: punkt po wygięciu (x', y') → punkt prostego modelu (x, y). Wynik do `out`.
 * Łuk ma środek C = (0, yF + 1/κ), a punkt po wygięciu to C + ρ · (sin a, −cos a), ρ = 1/κ − (y − yF), a = κ·x —
 * stąd a z kąta wokół C, y z odległości od C (znak κ: po której stronie frontu leży środek). Dokładna dla |a| < π.
 */
export function odegnijPunkt(X, Y, kappa, yF, out = [0, 0]) {
  const k = Math.abs(kappa) < KAPPA_ZERO ? (kappa < 0 ? -KAPPA_ZERO : KAPPA_ZERO) : kappa;
  const zn = k > 0 ? 1 : -1;
  const ex = X, ey = Y - (yF + 1 / k);
  const a = Math.atan2(zn * ex, -zn * ey);
  const rho = zn * Math.sqrt(ex * ex + ey * ey);
  out[0] = a / k;
  out[1] = yF + 1 / k - rho;
  return out;
}

/**
 * Punkt świata → punkt prostego modelu budynku `b` ({ x, y, obrot, kappa, yF }) — odwrotność `wygnijDoSwiata`.
 * Wynik do `out`.
 */
export function odegnijZeSwiata(X, Y, b, out = [0, 0]) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  const ox = X - b.x, oy = Y - b.y;
  return odegnijPunkt(c * ox + s * oy, -s * ox + c * oy, b.kappa || 0, b.yF, out);
}

/**
 * Rama gięcia w punkcie prostego modelu (x, y): obrót a = κ·x i skala wzdłuż frontu s = 1 − κ·(y − yF) (odcinek
 * dx wzdłuż x po wygięciu ma długość s · dx; κ > 0 — tył ściśnięty, κ < 0 — rozciągnięty). Pochodna gięcia w punkcie
 * to R(a) · diag(s, 1). Wynik do `out` [a, s].
 */
export function ramaGiecia(x, y, kappa, yF, out = [0, 0]) {
  out[0] = kappa * x;
  out[1] = 1 - kappa * (y - yF);
  return out;
}

/**
 * Krzywizna ze znakiem okręgu przez trzy punkty (A, M, E po kolei): κ > 0, gdy łuk skręca w lewo (środek po lewej).
 * Punkty prawie współliniowe → 0.
 */
export function krzywiznaTrzechPunktow(A, M, E) {
  const ax = M[0] - A[0], ay = M[1] - A[1], bx = E[0] - M[0], by = E[1] - M[1], cx = E[0] - A[0], cy = E[1] - A[1];
  const la = Math.sqrt(ax * ax + ay * ay), lb = Math.sqrt(bx * bx + by * by), lc = Math.sqrt(cx * cx + cy * cy);
  if (la < 1e-9 || lb < 1e-9 || lc < 1e-9) return 0;
  const k = (2 * (ax * by - ay * bx)) / (la * lb * lc);
  return Math.abs(k) < KAPPA_ZERO ? 0 : k;
}

/**
 * Rzut wygiętego budynku jako łańcuch czworokątów wypukłych (front i tył co ≤ `krok` m wzdłuż x) w świecie:
 * [[[x, y] × 4], …] (kolejność: front_i, front_i+1, tył_i+1, tył_i). `b` = { x, y, obrot, kappa, yF, xMin, xMax, gl }.
 */
export function lancuchRzutu(b, krok = 6) {
  const n = Math.max(1, Math.ceil((b.xMax - b.xMin) / krok));
  const yT = b.yF + b.gl;
  const F = [], T = [];
  for (let i = 0; i <= n; i++) {
    const x = b.xMin + ((b.xMax - b.xMin) * i) / n;
    F.push(wygnijDoSwiata(x, b.yF, b, [0, 0]));
    T.push(wygnijDoSwiata(x, yT, b, [0, 0]));
  }
  const q = [];
  for (let i = 0; i < n; i++) q.push([F[i], F[i + 1], T[i + 1], T[i]]);
  return q;
}
