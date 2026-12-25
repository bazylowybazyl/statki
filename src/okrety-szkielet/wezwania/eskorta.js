// ============================================================
// WEZWANIA — ESKORTA (moduł czysty rdzenia): okręt z AI, który nie ma celu, trzyma swoje miejsce w szyku przy graczu.
//
// Rozkaz `ai('eskorta', id, { x, y })` wpisuje `A.eskorta`: miejsce środka masy w ramie kursu gracza (przed dziobem, w lewą burtę) [j.]; null — okręt
// zostaje tam, gdzie jest. Mózg (`ai/mozg.js`) pyta o nie TYLKO bez celu: z wrogiem w zasięgu wzroku okręt walczy jak każdy. Pilot jest ten sam, dostaje
// punkt jadący z graczem. W skoku, w hipercruise, na platformie kolei, w doku i nisko nad planetą gracza nie da się dogonić: eskorta stoi, okręt obok okrętu.
// ODSTĘPY przy samym miejscu w szyku liczą się z kształtów kadłubów: strefy unikania taranu w mózgu (`separacja`) są szersze niż szyk i rozpychałyby go.
// OMIJANIE KADŁUBÓW: wezwany okręt rusza do walki spod burty gracza, a fregata z dopalaczem ma po sekundzie prawie 3 km/s. Droga do celu przez czyjś kadłub
// zmienia się w najbliższą wolną (`ominKadluby`), w walce i w drodze do szyku. Okrętów spoza wezwań to nie dotyczy.
// ============================================================
import { LOT_LOKALNY } from '../../game/planeta21/uklad.js';
import { wKolumnie } from './kolumna.js';
import { ODSTEP, kola, ksztaltOkretu, odOdcinka2, promienKola, zachodzi } from './szyk.js';

/** daleko — dalej eskorta nie goni gracza; dopalacz — dalej od miejsca leci z dopalaczem; blisko — od tylu liczą się odstępy szyku; przybycie — promień miejsca [j.]. */
export const ESKORTA = Object.freeze({ daleko: 100000, dopalacz: 2500, blisko: 900, przybycie: 30 });
/** Wolne miejsce między kadłubami w szyku [j.] (mniej niż `ODSTEP` rozstawienia, więc stojący szyk się nie rusza), udział limitu bojowego na odsunięcie. */
const WOLNE = ODSTEP * 0.75, SILA = 0.5;
/** Tyle szybciej od gracza okręt wchodzi na swoje miejsce w szyku [j./s]. */
const DOLOT = 160;

/** Gracz, za którym da się lecieć, albo null. */
function prowadzacy(sc) {
  const g = sc.gracz, p = sc.planeta21;
  if (!g || g.zniszczony || g.model.bodies[0].dead || sc.naped?.wyj?.duch || sc.tor?.trzyma || sc.tor?.prowadzi || sc.dok?.faza) return null;
  return p?.aktywna && p.stan.h < LOT_LOKALNY ? null : g;
}
const hamulec = (A) => A.lot?.spec?.decel || 300;

/** Miejsce postoju tam, gdzie okręt wyhamuje (dolot pilota — połowa hamulca). */
function postoj(ok, A) {
  const b = ok.model.bodies[0], v = b.vel, t = Math.sqrt(v.x * v.x + v.y * v.y) / hamulec(A);
  A.m.stoiX = b.pos.x + v.x * t; A.m.stoiY = b.pos.y + v.y * t;
}
/** Rozkaz `eskorta`: miejsce w szyku albo null (zostań). → czy okręt ma AI. `wezwany` — sam omija kadłuby, a trasa podróży gracza nie omija jego (`naped/wpiecie.js`). */
export function ustawEskorte(ok, miejsce) {
  const A = ok?.ai; if (!A) return false;
  A.eskorta = miejsce ? { x: +miejsce.x || 0, y: +miejsce.y || 0 } : null; A.wSzyku = false; A.wezwany = true;
  postoj(ok, A);
  return true;
}

/** Wezwany okręt bez celu, który nie ma za kim lecieć (rozkaz „Zostań”, gracz w skoku albo za daleko): stoi w swoim punkcie z tym samym ciasnym odstępem. */
function stoj(b, Z) { const dx = Z.px - b.pos.x, dy = Z.py - b.pos.y; return dx * dx + dy * dy < ESKORTA.blisko * ESKORTA.blisko; }

/** Zamiar lotu eskorty (okręt bez celu): punkt w szyku i prędkość gracza → `Z`. → true: przy swoim miejscu, odstępy liczy `odstepWSzyku`. */
export function eskortuj(sc, ok, A, Z) {
  const E = A.eskorta, b = ok.model.bodies[0], g = E && prowadzacy(sc); if (!g) return stoj(b, Z);
  if (wKolumnie(sc, ok, Z, ESKORTA.przybycie, ESKORTA.dopalacz)) { postoj(ok, A); return true; }
  const q = g.model.bodies[0], R = g.model.ramaM.R, l = Math.sqrt(R[0] * R[0] + R[3] * R[3]) || 1, c = R[0] / l, s = R[3] / l;
  const px = q.pos.x + c * E.x - s * E.y, py = q.pos.y + s * E.x + c * E.y, dx = px - b.pos.x, dy = py - b.pos.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d > ESKORTA.daleko) return stoj(b, Z);
  Z.px = px; Z.py = py; Z.mvx = q.vel.x; Z.mvy = q.vel.y; Z.face = Math.atan2(s, c); Z.zc = q.pos.z; Z.dopalacz = d > ESKORTA.dopalacz; Z.przybycie = ESKORTA.przybycie;
  Z.limit = Math.sqrt(q.vel.x * q.vel.x + q.vel.y * q.vel.y) + Math.max(DOLOT, d * 0.25);      // między kadłubami floty bez pędzenia: ciężki okręt nie zdążyłby wyhamować
  postoj(ok, A);      // gdy gracz zniknie w skoku, okręt staje tutaj, a nie tam, gdzie zaczął czuwać
  return d < ESKORTA.blisko;
}

const _k = new Float64Array(9), _b = new Float64Array(9), _a = { x: 0, y: 0, z: 0, kurs: 0, m: 0, szer: 0 }, _o = { x: 0, y: 0, z: 0, kurs: 0, m: 0, szer: 0 }, _kier = [0, 0];
/** Odsunięcie od kadłubów bliższych niż `WOLNE` (z drogą hamowania, gdy się zbliża) → dokłada do Z.sx, Z.sy. */
export function odstepWSzyku(sc, ok, A, Z) {
  const v = ok.model.bodies[0].vel, sila = SILA * (A.lot?.spec?.maxSpeed || 500), a2 = hamulec(A), L = sc.okrety;
  kola(ksztaltOkretu(ok, _a), _k);
  for (let i = 0; i < L.length; i++) {
    const o = L[i], q = o.model.bodies[0]; if (o === ok || q.dead) continue;
    ksztaltOkretu(o, _o); const x = _a.x - _o.x, y = _a.y - _o.y, dal = (_a.m + _o.m) / 2 + 1500;
    if (x * x + y * y > dal * dal || Math.abs(_a.z - _o.z) > (_a.szer + _o.szer) / 2) continue;
    const luka = -zachodzi(_k, kola(_o, _b), 0, _kier), vr = (v.x - q.vel.x) * _kier[0] + (v.y - q.vel.y) * _kier[1], brak = WOLNE + (vr < 0 ? vr * vr / a2 : 0) - luka;
    if (brak <= 0) continue;
    const f = Math.min(1, brak / WOLNE) * sila; Z.sx += _kier[0] * f; Z.sy += _kier[1] * f;
  }
}

/** Najdalej sprawdzana droga [j.], wolne miejsce obok mijanego kadłuba [j.], bliżej celu niż `przy` kierunku się nie zmienia, ruch mijanych kadłubów na tyle [s] w przód; odchylenia kursu [rad]. */
const OMIJANIE = Object.freeze({ daleko: 6000, zapas: 140, przy: 150, wPrzod: 1 }), ODCHYLENIA = Object.freeze([0.2, 0.4, 0.6, 0.8, 1, 1.25, 1.55, 1.95, 2.4]);
const _P = new Float64Array(64 * 5);        // kadłuby na drodze: początek i koniec osi, wymagany odstęp
/** Czy odcinek z (x, y) mija wszystkie kadłuby z `_P` w wymaganym odstępie. */
function wolna(n, x, y, kx, ky) {
  for (let i = 0; i < n; i += 5) {
    const ax = _P[i], ay = _P[i + 1], bx = _P[i + 2], by = _P[i + 3], r2 = _P[i + 4] * _P[i + 4];
    const ux = kx - x, uy = ky - y, wx = bx - ax, wy = by - ay, m = ux * wy - uy * wx, t = ((ax - x) * wy - (ay - y) * wx) / m, s = ((ax - x) * uy - (ay - y) * ux) / m;
    if (t > 0 && t < 1 && s > 0 && s < 1) return false;
    if (Math.min(odOdcinka2(ax, ay, x, y, kx, ky), odOdcinka2(bx, by, x, y, kx, ky), odOdcinka2(x, y, ax, ay, bx, by), odOdcinka2(kx, ky, ax, ay, bx, by)) < r2) return false;
  }
  return true;
}
/** Zamiar lotu przez czyjś kadłub → punkt w najbliższym wolnym kierunku, bez dopalacza. */
export function ominKadluby(sc, ok, A, Z) {
  ksztaltOkretu(ok, _a); const x = _a.x, y = _a.y, dx = Z.px - x, dy = Z.py - y, d = Math.sqrt(dx * dx + dy * dy); if (d < OMIJANIE.przy) return;
  const L = sc.okrety, w = ok.model.bodies[0].vel, v = Math.max(400, Math.sqrt(w.x * w.x + w.y * w.y)), r = promienKola(_a.m, _a.szer), dl = Math.min(d, OMIJANIE.daleko), kat = Math.atan2(dy, dx); let n = 0;
  for (let i = 0; i < L.length && n < _P.length; i++) {
    const o = L[i]; if (o === ok || o.model.bodies[0].dead) continue; ksztaltOkretu(o, _o); const R = promienKola(_o.m, _o.szer), k = Math.max(0, _o.m / 2 - R);
    if ((_o.x - x) ** 2 + (_o.y - y) ** 2 > (dl + _o.m + 500) ** 2 || Math.abs(_o.z - _a.z) > R + r) continue;
    // kadłub w ruchu: tam, gdzie będzie, gdy okręt do niego doleci
    const q = o.model.bodies[0].vel, t = Math.min(OMIJANIE.wPrzod, Math.sqrt((_o.x - x) ** 2 + (_o.y - y) ** 2) / v); _o.x += (q.x - Z.mvx) * t; _o.y += (q.y - Z.mvy) * t;
    const c = Math.cos(_o.kurs) * k, s = Math.sin(_o.kurs) * k; _P[n] = _o.x - c; _P[n + 1] = _o.y - s; _P[n + 2] = _o.x + c; _P[n + 3] = _o.y + s;
    // okręt, który już stoi blisko albo leci na miejsce blisko kadłuba, trzyma najwyżej ten odstęp, który tam jest
    _P[n + 4] = Math.max(1, Math.min(R + r + OMIJANIE.zapas, Math.sqrt(Math.min(odOdcinka2(x, y, _P[n], _P[n + 1], _P[n + 2], _P[n + 3]), odOdcinka2(Z.px, Z.py, _P[n], _P[n + 1], _P[n + 2], _P[n + 3]))) - 10)); n += 5;
  }
  if (!n || wolna(n, x, y, x + dx / d * dl, y + dy / d * dl)) return;
  Z.dopalacz = false;
  for (const o of ODCHYLENIA) for (let i = 0; i < 2; i++) {
    const bok = i ? -A.bok : A.bok, k = kat + o * bok, kx = x + Math.cos(k) * dl, ky = y + Math.sin(k) * dl; if (!wolna(n, x, y, kx, ky)) continue;
    A.bok = bok; Z.px = kx; Z.py = ky; return;
  }
}
