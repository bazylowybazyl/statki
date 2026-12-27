// ============================================================
// NOWA GRA — KULE I CELE PODRÓŻY DLA AUTOMATU NAPĘDU (krok 2; moduł czysty strony: bez three, DOM i okna).
//
// Automat napędu w rdzeniu (`src/okrety-szkielet/naped/`) dostaje od strony KULE świata w układzie FIZYKI: Słońce
// i planety z mapy układu (`kuleSwiata` — te same promienie co obraz jednego świata) z promieniem OMIJANIA
// `rOmin` = max(R + atmosfera, zewnętrzna krawędź płyty ringu „Halo”) + zapas — trasa podróży nie wchodzi ani w kulę,
// ani w płytę ringu (decyzja użytkownika 2026-12-13: „trzymamy się 3D — taki przelot zainicjuje lądowanie”), oraz
// PIERŚCIEŃ PASA asteroid (strefa warpa × 0,8). Cele podróży: planety (punkt dolotu liczy rdzeń — `punktPrzyCiele`)
// i pas asteroid (punkt w środku pasa najbliżej okrętu). Księżyce (ruchome — orbity 220–1016 s) trasa dziś pomija.
// ============================================================
import { kuleSwiata } from '../cialaNiebieskie.js';
import { KRES, bezGruntu } from '../../game/planeta21/uklad.js';
import { computeHaloRingLayout } from '../../3d/haloRing/haloRingLayout.js';
import { RING_PLANET_WORLD_RADII, normalizeRingPlanetKey } from '../../3d/ringScale.js';
import { BELT_DEFINITIONS } from '../../data/asteroidTypes.js';
import { graNaFizyke, fizykaNaGre } from '../uklad.js';
import { PIERSCIENIE } from '../../data/pierscienie.js';
import { plytaTN } from '../wezwania/teren.js';
import { punktNadDyskiem } from '../../okrety-szkielet/naped/dysk.js';
import { przylotRingu } from './probaRingu.js';
import { kierunekRingu } from '../../game/ringSzeroki/wymiary.js';

/** Polskie nazwy ciał (mapa układu ma nazwy angielskie). */
export const NAZWY_CIAL = Object.freeze({ sun: 'Słońce', mercury: 'Merkury', venus: 'Wenus', earth: 'Ziemia', mars: 'Mars', jupiter: 'Jowisz',
  saturn: 'Saturn', uranus: 'Uran', neptune: 'Neptun', luna: 'Luna' });
const nazwaCiala = (id, zapas) => NAZWY_CIAL[id] || zapas || id;

/** Zapas omijania ponad atmosferę / płytę ringu [j.]: planety (start gry stoi 2400 j. za ringiem Ziemi — poza strefą), Słońce (korona i żar). */
export const ZAPAS_KUL = Object.freeze({ planeta: 2000, slonce: 20000 });

/** Zewnętrzny promień płyty ringu „Halo” planety [j.] albo 0 (planeta bez ringu). */
export function promienRingu(p) {
  if (!p || p.ladowanie || !RING_PLANET_WORLD_RADII[normalizeRingPlanetKey(p)]) return 0;
  try { return Number(computeHaloRingLayout(p)?.outerRadius) || 0; } catch { return 0; }
}

/** Pierścienie planety (`p.pierscienie`, układ sceny) w układzie fizyki; `odBryl` — promień, od którego krążą w nich bryły, nie sam pył. */
export function dyskFizyki(P, u) {
  const w = PIERSCIENIE[P.id], km = w ? Math.min(...w.strefy.filter((s) => s.bryly > 0).map((s) => s.od)) : 0;
  return { ...P, x: P.x - u.X, y: P.y - u.Y, odBryl: w ? P.R * km / w.promienKm : P.od };
}

/** Osie i Słońce, z których liczy się koniec podróży nad chmurami olbrzyma (`punktNadChmurami`): z pierścieni albo z płaszczyzny gry. */
function dzienOlbrzyma(k, P, SUN) {
  if (P) return { e1: P.e1, e2: P.e2, n: P.n, L: P.L };
  const x = SUN.x - k.x, y = k.y - SUN.y, r = Math.sqrt(x * x + y * y) || 1;
  return { e1: [1, 0, 0], e2: [0, 1, 0], n: [0, 0, 1], L: [x / r, y / r, 0], szer: 0 };
}

/** Kule w układzie fizyki: { id, nazwa, x, y, z: 0, R, atm, ring, rOmin }; planeta z pierścieniami ma też `dysk`, olbrzym `dzien`. */
export function kuleFizyki(uklad, u) {
  const out = [];
  const g = [0, 0];
  for (const k of kuleSwiata(uklad)) {
    const p = uklad.planets.find((q) => q.id === k.id) || null;
    const ring = promienRingu(p);
    const zapas = k.id === 'sun' ? ZAPAS_KUL.slonce : ZAPAS_KUL.planeta;
    graNaFizyke(u, k.x, k.y, g);
    out.push({ id: k.id, nazwa: nazwaCiala(k.id, k.nazwa), x: g[0], y: g[1], z: 0, R: k.R, atm: k.atm, ring, rOmin: Math.max(k.R + k.atm, ring) + zapas });
    if (p?.ladowanie) out[out.length-1].ladowanie = true;
    if (p?.ringTN) {
      const { proba, port, plan, zew, nad } = p.ringTN, Z = out[out.length-1];
      Z.ringZew = zew; Z.nadRingiem = nad;
      if (!kierunekRingu(proba)) Z.plyta = plytaTN(plan.orbita.r);
      if (proba) Z.probaRingu = proba;
      if (proba?.ksztalt === 'plaski') {
        graNaFizyke(u, port.x, port.y, g);
        Z.bramaRingu = { x: g[0], y: g[1], z: 0, kurs: port.kurs };
      }
    }
    // Sam pył nie zatrzymuje okrętu, więc trasa go nie omija.
    if (p?.pierscienie && !p.pierscienie.pyl) out[out.length-1].dysk = dyskFizyki(p.pierscienie, u);
    if (p?.ladowanie && bezGruntu(k)) out[out.length-1].dzien = dzienOlbrzyma(k, p.pierscienie, uklad.SUN);
  }
  return out;
}

/** Główny pas asteroid (pierścień wokół Słońca) w układzie fizyki: { x, y, r0, r1, rSr } [j.]. */
export function pasFizyki(uklad, u) {
  const def = BELT_DEFINITIONS.find((b) => b.id === 'main') || BELT_DEFINITIONS[0];
  const au = uklad.auInWorldUnits;
  const g = graNaFizyke(u, uklad.SUN.x, uklad.SUN.y, [0, 0]);
  const r0 = def.innerAU * au, r1 = def.outerAU * au;
  return { x: g[0], y: g[1], r0, r1, rSr: (r0 + r1) / 2 };
}

/** Punkt pasa (fizyka) najbliżej okrętu w (x, y): środek szerokości pasa na promieniu ku okrętowi. */
export function punktPasa(pas, x, y) {
  let dx = x - pas.x, dy = y - pas.y;
  const l = Math.sqrt(dx * dx + dy * dy);
  if (l > 1e-6) { dx /= l; dy /= l; } else { dx = 1; dy = 0; }
  return { x: pas.x + dx * pas.rSr, y: pas.y + dy * pas.rSr, z: 0 };
}

/**
 * Najbliższe GĘSTE pole pasa (fizyka): szczyty pól pasa głównego z modelu pola (`AsteroidBeltField.familyPeaks` —
 * układ gry) najbliżej okrętu w (x, y) fizyki; bez szczytów — `punktPasa`. Gęstość pasa jest nierówna: punkt środka
 * szerokości bywa pustą przestrzenią.
 */
export function polePasa(pas, szczyty, u, x, y) {
  if (!Array.isArray(szczyty) || !szczyty.length) return punktPasa(pas, x, y);
  let best = null, bd = Infinity;
  const g = [0, 0];
  for (const q of szczyty) {
    graNaFizyke(u, q.x, q.y, g);
    const d = (g[0] - x) * (g[0] - x) + (g[1] - y) * (g[1] - y);
    if (d < bd) { bd = d; best = { x: g[0], y: g[1], z: 0 }; }
  }
  return best;
}

/** [j.] punkt celu „Start (kukły)” na południe od pierwszej kukły (początku fizyki). */
export const ODSTEP_STARTU = 6000;

/**
 * Lista celów podróży (kolejność listy w HUD): planety od Słońca, pas asteroid między Marsem a Jowiszem i START przy
 * Ziemi: początek fizyki, tam stoją kukły (powrót z dalekiej podróży do miejsca walki), a w układzie dużych planet miejsce
 * przed bramą ringu Terra Novy, po przylocie dziobem do niej (`kurs`). `u` — układ współrzędnych fizyki; bez niego ring nie dostaje `punkt`.
 */
export function celePodrozy(uklad, u = null) {
  const pl = uklad.planets.slice().sort((a, b) => (a.orbitRadius || 0) - (b.orbitRadius || 0));
  const out = [];
  for (const p of pl) {
    out.push({ id: p.id, nazwa: nazwaCiala(p.id, p.label || p.name), rodzaj: 'planeta' });
    if (p.id === 'earth') {
      const port = p.ringTN?.proba ? przylotRingu(p.ringTN) : p.ringTN?.port;
      const g = port && u ? graNaFizyke(u, port.x, port.y, [0, 0]) : [0, -ODSTEP_STARTU];
      out.push({ id: 'start', nazwa: port ? 'Ring Terra Novy' : 'Start (kukły)', rodzaj: 'punkt', punkt: { x: g[0], y: g[1], z: port?.z ?? 0, kurs: port?.kurs } });
    }
    // Pierścienie jako osobny cel tylko tam, gdzie jest po co lecieć: gęste, z bryłami. Punkt od strony Słońca, nad oświetloną stroną.
    if (p.pierscienie && u && PIERSCIENIE[p.id]?.strefy.some((s) => s.bryly > 0 && s.tau[0] > 0.3)) {
      const D = dyskFizyki(p.pierscienie, u), g = graNaFizyke(u, uklad.SUN.x, uklad.SUN.y, [0, 0]);
      out.push({ id: 'pierscienie:' + p.id, nazwa: 'Pierścienie Saturna', rodzaj: 'punkt', punkt: punktNadDyskiem({ x: D.x, y: D.y, z: 0, R: D.R, dysk: D }, { x: g[0], y: g[1], z: 0 }) });
    }
    if (p.id === 'mars') out.push({ id: 'pas', nazwa: 'Pas asteroid', rodzaj: 'pas' });
  }
  if (uklad.planeta21) out.push({ id: uklad.planeta21.id, nazwa: uklad.planeta21.nazwa, rodzaj: 'planeta' });
  if (!out.some((c) => c.id === 'pas')) out.push({ id: 'pas', nazwa: 'Pas asteroid', rodzaj: 'pas' });
  return out;
}

/** Dystans w HUD. Na Planecie 21 liczymy do poziomu morza, tak jak wysokościomierz.
 * Strefa omijania to granica trasy warpa. Dla ciał bez lądowania pozostaje celem. */
export function odlegloscCelu(c, kule, pas, x, y, z = 0) {
  if (c.punkt) return Math.hypot(x - c.punkt.x, y - c.punkt.y, z - (c.punkt.z || 0));
  if (c.id === 'pas') {
    const d = Math.hypot(x - pas.x, y - pas.y);
    return Math.max(0, Math.abs(d - pas.rSr) - (pas.r1 - pas.r0) / 2);
  }
  const k = kule.find((q) => q.id === c.id);
  if (!k) return NaN;
  const dx=x-k.x, dy=y-k.y, dz=z-(k.z||0);
  return Math.max(0, Math.sqrt(dx*dx+dy*dy+dz*dz) - (k.id==='planeta21' || k.ladowanie ? k.R : k.rOmin));
}

/** Odległość [j.] → tekst HUD (km / tys. km / mln km; 1 j. = 1 m). */
export function tekstOdleglosci(d, id) {
  if (!Number.isFinite(d)) return '—';
  if (d < 1000) return `${Math.round(d)} m`;
  const L = (v, m) => v.toFixed(m).replace('.', ',');
  if (d < 1e6) return `${L(d / 1000, d < 1e4 || (id === 'planeta21' && d < KRES) ? 1 : 0)} km`;
  if (d < 1e9) return `${L(d / 1e6, d < 1e8 ? 2 : 0)} tys. km`;
  return `${L(d / 1e9, 2)} mln km`;
}

export { fizykaNaGre };
