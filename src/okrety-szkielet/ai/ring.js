// NOWA GRA — AI PRZY RINGU TERRA NOVY (moduł czysty rdzenia, takt decyzji mózgu 10 Hz). Reguła `kolizje-ringu`.
//
// Mózg nie zna mapy ringu: pyta to samo pole ścian, z którym zderza się kadłub (`ring/stan.js`). Raz na decyzję ogląda ściany wokół kadłuba i na
// drodze hamowania przed nim i zapisuje OGRANICZENIA prędkości: „w stronę tej ściany najwyżej tyle m/s”. Pilot nakłada je na prędkość zadaną
// w każdym kroku, więc okręt zwalnia, ślizga się wzdłuż ściany albo staje, zamiast w nią wjechać. Osobno: czy wolno jeszcze skręcić w lewo
// i w prawo (dziób długiego okrętu zamiata setki metrów) i czy ring zasłania cel.
//
// MIASTO jest dla AI jedną bryłą: w pogoni za graczem okręt zostaje nad kanałem albo po stronie kosmosu. Wyjątek to odkryty tor między miastami.
import { AI_OKRETOW } from '../../data/aiOkretow.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { PLECY } from '../../game/ringSzeroki/wymiary.js';
import { PASY_LADU } from '../naped/trasaRingu.js';

const MAKS = 8;
/** Punkty kadłuba w ułamkach pudła: dziób, rufa, burty i cztery ćwiartki. */
const PUNKTY = Object.freeze([1, 0, -1, 0, 0, 1, 0, -1, .6, .7, .6, -.7, -.6, .8, -.6, -.8]), ILE = PUNKTY.length / 2;

/** Stan na okręt: `n` ograniczeń po [nx, ny, nz, dozwolona prędkość zbliżania m/s]; `lewo` / `prawo` — czy wolno skręcać; `zaslania` — ring na linii do celu. */
export function nowyRingAi() { return { n: 0, W: new Float64Array(4 * MAKS), lewo: true, prawo: true, zaslania: false }; }

/** Pytanie do pola: [x, y, z] → metry i normalna (`RingRdzenia.odstepT`). */
const Q = new Float64Array(7);

/** Dopisuje ograniczenie; podobny kierunek zostaje jeden, ostrzejszy, a przy braku miejsca wypada najłagodniejszy. */
function dopisz(S, nx, ny, nz, wolno) {
  const W = S.W; let k = -1, naj = wolno;
  for (let i = 0; i < S.n; i++) {
    const o = 4 * i;
    if (W[o] * nx + W[o + 1] * ny + W[o + 2] * nz > .94) { if (wolno < W[o + 3]) { W[o] = nx; W[o + 1] = ny; W[o + 2] = nz; W[o + 3] = wolno; } return; }
    if (W[o + 3] > naj) { naj = W[o + 3]; k = i; }
  }
  if (S.n < MAKS) k = S.n++;
  if (k < 0) return;
  const o = 4 * k; W[o] = nx; W[o + 1] = ny; W[o + 2] = nz; W[o + 3] = wolno;
}
/** Prędkość, z której okręt zdąży stanąć na `d` metrach; z bliska ujemna, czyli odsuwanie. */
function zdazy(d, a, P) { return d > 0 ? Math.sqrt(2 * a * d) : Math.max(-P.odsuwa, d * .5); }

/** Miasto na przekroju ringu: czy (bok, z) w nim leży, z zapasem `m`. */
const wMiescie = (M, bok, z, m) => bok > M.bokOd - m && bok < M.bokDo + m && z > M.zOd - m && z < M.zDo + m;

// Szybki NPC zaczyna hamowanie daleko poza polem portu. Ogranicz tylko składową w stronę
// najbliższej ściany każdego pasa. Wzdłuż walca i poza krawędzią okręt może lecieć dalej.
function omijajLad(k, ok, A, p, P) {
  const z = p.z - (k.z || 0);
  const x = p.x - k.x, y = p.y - k.y, rho = Math.sqrt(x*x+y*y) || 1, bok = rho - k.ladRingu.r;
  const sp = A.lot?.spec, a = (sp?.decel || 300) * AI_OKRETOW.pilot.hamowanie;
  const vmax = Math.max(sp?.travelSpeed || 0, (sp?.maxSpeed || 500)*2);
  if (Math.abs(bok) > 16000 + P.zasieg + vmax*vmax/(2*a)) return;
  const ob = ok.d.obrys, pol = Math.max(Math.abs(ob.x0), Math.abs(ob.x1), Math.abs(ob.y0), Math.abs(ob.y1));
  const wys = Math.max(Math.abs(ob.z0), Math.abs(ob.z1));
  for (let i = 0; i < PASY_LADU.length; i++) {
    const q = PASY_LADU[i], naZewn = bok - PLECY > q.od - bok, nad = z - q.gora > q.dol - z;
    const dx = (naZewn ? bok - PLECY : q.od - bok) - pol;
    const dz = (nad ? z - q.gora : q.dol - z) - wys;
    const d = Math.max(dx, dz) - P.luz;
    if (d >= P.zasieg + vmax*vmax/(2*a)) continue;
    const v = zdazy(d, a, P);
    if (dx >= dz) {
      const znak = (naZewn ? 1 : -1)/rho;
      dopisz(A.ring, znak*x, znak*y, 0, v);
    } else dopisz(A.ring, 0, 0, nad ? 1 : -1, v);
  }
}

/**
 * Raz na decyzję, po `separacja`: ograniczenia prędkości i skrętu okrętu `ok` do `A.ring`, punkt zamiaru poza miastem.
 * `cel` — ciało celu, w które okręt chce strzelać, albo null.
 */
export function ogladajRing(sc, ok, A, cel = null) {
  const S = A.ring, G = sc.ring, b = ok.model.bodies[0], p = b.pos, P = AI_OKRETOW.ring;
  S.n = 0; S.lewo = S.prawo = true; S.zaslania = false;
  if (b.dead) return;
  const kule = sc.naped?.kule;
  if (kule) for (let i = 0; i < kule.length; i++) if (kule[i].ladRingu) omijajLad(kule[i], ok, A, p, P);
  if (!G) return;
  const blizejRingu = G._wPasie(p, P.zasieg);
  if (cel !== null && (blizejRingu || G._wPasie(cel.pos, 400))) S.zaslania = zaslonaRingu(G, p, cel.pos);      // z daleka też: cel w kanale chowa się za nabrzeżem
  if (!blizejRingu) return;
  const Z = A.zam, R = ok.model.D._refreshRot(b), ob = ok.d.obrys, v = b.vel, sp = A.lot?.spec, a = (sp?.decel || 300) * AI_OKRETOW.pilot.hamowanie;
  const hx = (ob.x1 - ob.x0) / 2, hy = (ob.y1 - ob.y0) / 2, hz = (ob.z1 - ob.z0) / 2, cx = (ob.x0 + ob.x1) / 2, cy = (ob.y0 + ob.y1) / 2, luz = P.luz + hz;
  const dx = p.x - G.x, dy = p.y - G.y, rr = Math.sqrt(dx * dx + dy * dy) || 1, ex = dx / rr, ey = dy / rr, bok = rr - G.r;

  // 1. miasto
  const M = P.miasto, luk = (G.kat - Math.atan2(dy, dx)) * G.r, otwarte = !!G.orbita && wPrzerwie21(G.orbita, luk);
  if (!otwarte && !wMiescie(M, bok, p.z, 0)) {
    const poza = hx * Math.abs(R[0] * ex + R[3] * ey) + hy * Math.abs(R[1] * ex + R[4] * ey);
    if (p.z > M.zOd - hz && p.z < M.zDo + hz) { const odKanalu = bok >= M.bokDo, d = (odKanalu ? bok - M.bokDo : M.bokOd - bok) - poza, zn = odKanalu ? 1 : -1; if (d < P.zasieg) dopisz(S, zn * ex, zn * ey, 0, zdazy(d, a, P)); }
    const qx = Z.px - G.x, qy = Z.py - G.y, rq = Math.sqrt(qx * qx + qy * qy) || 1;
    if (Z.aktywny && wMiescie(M, rq - G.r, p.z, P.przedMiastem)) {
      const nowy = G.r + (bok >= M.bokDo ? Math.max(0, M.bokDo + poza + P.przedMiastem) : M.bokOd - poza - P.przedMiastem);
      Z.px = G.x + qx / rq * nowy; Z.py = G.y + qy / rq * nowy;
      const vn = (Z.mvx * qx + Z.mvy * qy) / rq; Z.mvx -= vn * qx / rq; Z.mvy -= vn * qy / rq;      // punkt jedzie za graczem wzdłuż ringu, nie w głąb miasta
    }
  }

  // 2. ściany wokół kadłuba i na drodze hamowania
  const V = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z), droga = V > 20 ? Math.min(P.zasieg, V * V / (2 * a) + V * .4) : 0, ux = V > 20 ? v.x / V : 0, uy = V > 20 ? v.y / V : 0, uz = V > 20 ? v.z / V : 0;
  let blisko = false;
  for (let i = 0; i < ILE; i++) {
    const lx = cx + PUNKTY[2 * i] * hx, ly = cy + PUNKTY[2 * i + 1] * hy, rx = R[0] * lx + R[1] * ly, ry = R[3] * lx + R[4] * ly, rz = R[6] * lx + R[7] * ly, x = p.x + rx, y = p.y + ry, z = p.z + rz;
    Q[0] = x; Q[1] = y; Q[2] = z; G.odstepT(Q, true); let d = Q[3];
    if (d < 399) { blisko = true; dopisz(S, Q[4], Q[5], Q[6], zdazy(d - luz, a, P)); }
    if (droga === 0 || rx * ux + ry * uy + rz * uz < 0) continue;      // droga tylko przed punktami, które idą przodem
    for (let t = Math.max(60, d - luz), k = 0, przy = false; t < droga + luz && k < 14; k++) {
      Q[0] = x + ux * t; Q[1] = y + uy * t; Q[2] = z + uz * t; G.odstepT(Q, true); d = Q[3];
      // Przy krawędzi albo cienkiej belce normalna patrzy w bok, a punkt i tak trafi w bryłę: prawdziwe trafienie na drodze każe hamować wprost, a nie tylko ześliznąć się po ścianie.
      if (d < 4) { dopisz(S, -ux, -uy, -uz, zdazy(t - luz, a, P)); break; }
      if (d < luz && !przy) { przy = true; const ku = -(ux * Q[4] + uy * Q[5] + uz * Q[6]); if (ku > .05) dopisz(S, Q[4], Q[5], Q[6], zdazy(t * ku + d - luz, a, P)); }
      t += przy ? Math.max(25, d) : Math.max(60, d - luz);
    }
  }

  // 3. skręt: dziób i rufa po obrocie o drogę hamowania obrotu i jeszcze `obrot` rad
  if (!blisko) return;
  const om = b.angVel.z, acc = (sp?.turnAccel || 30) * Math.PI / 180, stop = om * om / (2 * acc);
  for (let zn = -1; zn <= 1; zn += 2) {
    const kat = zn * (P.obrot + (om * zn > 0 ? stop : 0)); let wolno = true;
    for (let q = 1; q <= 2 && wolno; q++) {
      const c = Math.cos(kat * q / 2), s = Math.sin(kat * q / 2);
      for (let k = -1; k <= 1 && wolno; k += 2) {
        const lx = cx + k * hx, X = R[0] * lx + R[1] * cy, Y = R[3] * lx + R[4] * cy;
        Q[0] = p.x + X; Q[1] = p.y + Y; Q[2] = p.z + R[6] * lx; G.odstepT(Q, false); const teraz = Q[3];
        Q[0] = p.x + c * X - s * Y; Q[1] = p.y + s * X + c * Y; G.odstepT(Q, false);
        if (Q[3] < luz && Q[3] < teraz) wolno = false;      // skręt, który oddala od ściany, jest zawsze dozwolony
      }
    }
    if (!wolno) { if (zn > 0) S.lewo = false; else S.prawo = false; }
  }
}

/** Czy między punktami świata stoi ring: krokami o odległość do ściany, bez dokładnego miejsca trafienia. Linia, która kilometrami idzie tuż przy ścianach, też jest zasłonięta. */
export function zaslonaRingu(G, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  for (let t = 0, k = 0; t < L; k++) {
    if (k === 140) return true;
    const u = t / L; Q[0] = a.x + dx * u; Q[1] = a.y + dy * u; Q[2] = a.z + dz * u; G.odstepT(Q, false); const d = Q[3];
    if (d < 0 && t > 60) return true;
    t += Math.max(35, d);
  }
  return false;
}

/** Pilot, co krok: prędkość zadana `V` = [x, y, z] po ograniczeniach. Dwa przejścia, bo w narożniku druga ściana cofa to, co zmieniła pierwsza. */
export function ograniczPredkosc(S, V) {
  const W = S.W;
  for (let r = 0; r < 2; r++) for (let i = 0; i < S.n; i++) {
    const o = 4 * i, vn = V[0] * W[o] + V[1] * W[o + 1] + V[2] * W[o + 2], d = -W[o + 3] - vn;
    if (d > 0) { V[0] += d * W[o]; V[1] += d * W[o + 1]; V[2] += d * W[o + 2]; }
  }
}
