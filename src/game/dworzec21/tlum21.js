// TŁUM NA DWORCU: kto gdzie stoi i dokąd idzie, z czasu gry i numeru osoby (czysty moduł). Karta liczy ten sam wzór w wierzchołku
// (`src/3d/dworzec21/ludzie.js`), a procesor tylko dla kilku pasów przy oku, żeby postawić tam pełne sylwetki.
//
// PAS = prostokąt posadzki długości pola (946 m): peron, schody, plac. Każdy pas ma te same osoby (`osoby21`), różni je przesunięcie pasa.
//   peron   spacerowicze wzdłuż peronu trzema strumieniami, podróżni czekający w grupach przy drzwiach (przychodzą po odjeździe, wsiadają, gdy skład stoi) i wysiadający
//   schody  ruch w górę i w dół po biegach
//   plac    spacerowicze w obie strony i grupki, które stoją
export const OSOB = 1536, POLE_X = 945.98;
export const PAS_LUDZI = Object.freeze({ peron: 0, schody: 1, plac: 2 });
export const TLUM = Object.freeze({ drzwi: 24, wyjscia: 118.25, krok: 1.35, przyjscie: .60, wzrost: 1.75 });
const fr = (x) => x - Math.floor(x), mieszaj = (a, b, t) => a + (b - a) * t, przytnij = (x) => Math.min(1, Math.max(0, x));

/** Stałe osób: [x0 (−½…½ długości), pas w poprzek 0…1, los, los] × OSOB. Rodzaj wynika z pierwszego losu. */
export function osoby21(n = OSOB) {
  const w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { w[i * 4] = fr(i * .7548776662 + .5) - .5; w[i * 4 + 1] = fr(i * .5698402910 + .5); w[i * 4 + 2] = fr(Math.sin(i * 12.9898 + 1.7) * 43758.5453); w[i * 4 + 3] = fr(Math.sin(i * 78.233 + 4.1) * 24634.6345); }
  return w;
}

/** Droga spacerowiczów czterech temp w chwili `czas`, zawinięta na długości pola: do uniformu, żeby float32 nie gubił kroku. */
export function drogi21(czas, w = [0, 0, 0, 0]) { for (let k = 0; k < 4; k++) { const d = czas * TLUM.krok * (.78 + .16 * k); w[k] = d - POLE_X * Math.floor(d / POLE_X); } return w; }

/** Wysokość na pięciu biegach schodów tarasu: g od początku pierwszego biegu [m]. */
export const SCHODY = Object.freeze({ bieg: 78, spocznik: 16, stopien: 56.2, biegow: 5 });
export function wysokoscSchodow(g) { const k = SCHODY.bieg + SCHODY.spocznik, i = Math.min(SCHODY.biegow - 1, Math.max(0, Math.floor(g / k))); return (i + przytnij((g - i * k) / SCHODY.bieg)) * SCHODY.stopien; }

/**
 * Osoba `i` na pasie w chwili opisanej przez `D` (drogi21) i `pas`: { rodzaj, yA, yB, xS, xP, tau, odstep, postoj, gestosc, dz }.
 *   yA — krawędź przy torze, yB — przeciwny brzeg pasa (osie pasa: x wzdłuż, y w poprzek), xS ± xP — zakres w x,
 *   tau — czas od zatrzymania składu przy tym pasie [s] (−odstep + postoj … postoj) albo ≤ −900, gdy żaden tu nie staje.
 * → w: { x, y, z, jest, idzie, kat } — kat: kierunek marszu względem osi x pasa.
 */
export function osoba21(O, i, pas, D, w) {
  // jedna droga przez funkcję i bez funkcji w środku: przy oku liczy się tak tysiące osób na klatkę
  const u = O[i * 4], v = O[i * 4 + 1], a = O[i * 4 + 2], b = O[i * 4 + 3], tempo = Math.floor(b * 3.999), znak = fr(b * 7.31) < .5 ? -1 : 1, yA = pas.yA, yB = pas.yB, peron = pas.rodzaj === PAS_LUDZI.peron; w.jest = i / OSOB < pas.gestosc; w.z = 0;
  if (pas.rodzaj === PAS_LUDZI.schody) {
    const dl = Math.abs(yB - yA), kier = Math.sign(yB - yA), d = fr((v * dl + znak * D[tempo] * .62 + (a * 5) * dl) / dl) * dl; w.x = pas.xS + u * 2 * pas.xP; w.y = yA + kier * d; w.z = wysokoscSchodow(d); w.idzie = 1; w.kat = znak * kier * Math.PI / 2; return w;
  }
  if (peron ? a < .50 : a < .68) {                              // spacerowicze: wzdłuż pasa, na peronie dalej od krawędzi
    const y0 = peron ? mieszaj(yA, yB, .22) : yA; let x = u * POLE_X + znak * D[tempo]; x -= POLE_X * Math.floor(x / POLE_X + .5); w.x = x; w.y = mieszaj(y0, yB, (Math.floor(v * 3) + .24 + fr(v * 3) * .52) / 3) + Math.sin(x * .031 + a * 40) * .9; w.idzie = 1; w.kat = znak > 0 ? 0 : Math.PI; if (!peron && Math.abs(x - pas.xS) > pas.xP) w.jest = false; return w;
  }
  if (!peron) { const g = Math.floor(b * 60); w.x = pas.xS + (fr(g * .618) * 2 - 1) * pas.xP + (u * 5); w.y = mieszaj(yA, yB, .08 + .84 * fr(g * .371)) + (v - .5) * 4; w.idzie = 0; w.kat = a * 60; return w; }
  const kier = Math.sign(yB - yA), xu = u * POLE_X, xd = Math.round(xu / TLUM.drzwi) * TLUM.drzwi, od = (xu - xd) * 2 / TLUM.drzwi, xc = xd + od * Math.abs(od) * TLUM.drzwi / 2, yc = yA + kier * (2.2 + v * v * 9), xe = Math.round(xc / TLUM.wyjscia) * TLUM.wyjscia + (b - .5) * 9, ye = yB - kier * 1.5, marsz = pas.odstep - pas.postoj, tau = pas.tau;
  let x0 = xc, y0 = yc, x1 = xc, y1 = yc, t = 0, v0 = 1, znika = false; if (Math.abs(xc - pas.xS) > pas.xP) { w.jest = false; return w; }
  if (tau <= -900) { if (a >= .80) { w.jest = false; return w; } }      // przy tym odcinku nic nie staje: tylko czekający
  else if (a < .80) {
    const te = tau + marsz, przyszedl = b * marsz * TLUM.przyjscie, wsiada = 3.5 + fr(b * 13.7) * 12; if (te < przyszedl) { w.jest = false; return w; }      // te: czas od odjazdu poprzedniego składu
    if (tau > wsiada) { x1 = xd; y1 = yA - kier * .6; t = tau - wsiada; v0 = 1.7; znika = true; } else { x0 = xe; y0 = ye; t = te - przyszedl; v0 = TLUM.krok * 1.15; }
  } else {                                                      // wysiadający: od otwarcia drzwi do schodów, także już po odjeździe
    const start = 2.5 + b * 20; t = tau >= start ? tau - start : tau + marsz + pas.postoj - start; if (t < 0 || (tau < start && tau >= 0)) { w.jest = false; return w; }
    x0 = xd; y0 = yA + kier * .4; x1 = xe; y1 = ye; v0 = TLUM.krok * 1.1; znika = true;
  }
  const dx = x1 - x0, dy = y1 - y0, f = przytnij(t * v0 / (Math.sqrt(dx * dx + dy * dy) || 1)); w.x = x0 + dx * f; w.y = y0 + dy * f; w.idzie = f > 0 && f < 1 ? 1 : 0; w.kat = w.idzie ? Math.atan2(dy, dx) : -kier * Math.PI / 2 + (b - .5) * 1.4; if (znika && f >= 1) w.jest = false; return w;
}
