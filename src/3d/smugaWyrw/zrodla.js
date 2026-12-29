// SMUGA Z ROZDARĆ — skąd i ile leci (czysty moduł, bez three i strony).
//
// Metoda za RallyBench (`src/fx/leaks.ts`, `src/fx/steam.ts`; https://github.com/matthewthedude/rallybench, MIT, © 2026 @matthewabides):
// para nie wychodzi z punktu, tylko z krawędzi otworu, najpierw tryska pod ciśnieniem, a potem to, co zostało, wypala się długo i słabnie.
// U nas krawędź to blachy, które zostały wokół dziury po oderwanej płycie.

/** Dysz na jedno rozdarcie. */
export const DYSZ = 10;
/**
 * odstep — czas między porcjami jednej dyszy [s]; para — ile trwa wyrzut [s]; zapas — ile sekund pali się dym z rozdarcia o promieniu `wzorzec`;
 * rho — gęstość powietrza [kg/m³], od której smuga się pojawia i przy której jest pełna; scal — rozdarcia bliżej niż tyle promieni to jedno.
 */
export const ZRODLA = { odstep: 1 / 22, para: 3.2, zapas: 46, wzorzec: 26, rho: [0.004, 0.11], scal: 1.1, promien: [9, 62] };

const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const gladko = x => { const t = sat(x); return t * t * (3 - 2 * t); };

/** Udział powietrza 0…1: w próżni i bardzo wysoko 0, przy ziemi 1. */
export const ilePowietrza = rho => (rho > 0 ? gladko((Math.log(rho) - Math.log(ZRODLA.rho[0])) / (Math.log(ZRODLA.rho[1]) - Math.log(ZRODLA.rho[0]))) : 0);

/** Ile pary `t` sekund po rozdarciu: gwałtowny wyrzut, który gaśnie. */
export const moceParzy = t => (t < 0 || t > ZRODLA.para ? 0 : Math.exp(-t / 1.15) * (1 - gladko((t - ZRODLA.para + 0.9) / 0.9)));
/** Ile dymu: narasta po wyrzucie i słabnie razem z zapasem 1 → 0. */
export const moceDymu = (t, zapas) => gladko((t - 0.35) / 1.9) * (zapas <= 0 ? 0 : Math.sqrt(sat(zapas)) * (0.35 + 0.65 * gladko(zapas * 1.6)));

const _b = new Float64Array(DYSZ), _o = new Int32Array(DYSZ), _q = new Float64Array(DYSZ * 3);

/**
 * Miejsca dysz na brzegu dziury. `M` — opis obiektów okrętu (n, srodek), `A` — pudła obiektów (6 liczb), `stan` — 0 znaczy, że blacha
 * trzyma się okrętu. (x, y, z) i normalna — w ramie modelu, r — promień rozdarcia. Wpisuje do `kotwy` (numer blachy) i `lok` (punkt P0).
 * → liczba dysz.
 */
export function brzegDziury(M, A, stan, x, y, z, nx, ny, nz, r, kotwy, lok) {
  // osie w płaszczyźnie dziury
  let ax = Math.abs(nx) < 0.8 ? 1 : 0, ay = ax ? 0 : 1, az = 0;
  const d0 = ax * nx + ay * ny; ax -= d0 * nx; ay -= d0 * ny; az -= d0 * nz;
  const l0 = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= l0; ay /= l0; az /= l0;
  const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, zasieg = 2.4 * r + 14;
  _b.fill(Infinity); _o.fill(-1);
  let najblizsza = -1, naj = Infinity;
  for (let o = 0; o < M.n; o++) {
    if (stan[o] !== 0) continue;
    const b = o * 6, cx = Math.min(A[b + 3], Math.max(A[b], x)), cy = Math.min(A[b + 4], Math.max(A[b + 1], y)), cz = Math.min(A[b + 5], Math.max(A[b + 2], z));
    const dx = cx - x, dy = cy - y, dz = cz - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(d < zasieg)) continue;
    if (d < naj) { naj = d; najblizsza = o; }
    // Pudło, w którym leży środek dziury, to konstrukcja pod nią: brzegu nie wyznacza. Blacha głęboko pod spodem też nie.
    const u = dx * ax + dy * ay + dz * az, v = dx * bx + dy * by + dz * bz, wPlaszczyznie = Math.sqrt(u * u + v * v);
    if (wPlaszczyznie < 0.22 * r || dx * nx + dy * ny + dz * nz < -0.8 * r) continue;
    const k = Math.min(DYSZ - 1, Math.floor((Math.atan2(v, u) / (2 * Math.PI) + 0.5) * DYSZ));
    if (d < _b[k]) { _b[k] = d; _o[k] = o; _q[k * 3] = cx; _q[k * 3 + 1] = cy; _q[k * 3 + 2] = cz; }
  }
  if (najblizsza < 0) return 0;
  let n = 0;
  for (let k = 0; k < DYSZ; k++) {
    // Kierunek bez blachy w pobliżu: krawędź dorysowana na promieniu rozdarcia, trzyma się najbliższej blachy.
    const o = _o[k], jest = o >= 0 && _b[k] < 1.7 * r + 6, kat = (k + 0.5) / DYSZ * 2 * Math.PI - Math.PI, c = 0.72 * r * Math.cos(kat), s = 0.72 * r * Math.sin(kat);
    kotwy[n] = jest ? o : najblizsza;
    lok[n * 3] = jest ? _q[k * 3] : x + ax * c + bx * s; lok[n * 3 + 1] = jest ? _q[k * 3 + 1] : y + ay * c + by * s; lok[n * 3 + 2] = jest ? _q[k * 3 + 2] : z + az * c + bz * s;
    n++;
  }
  return n;
}
