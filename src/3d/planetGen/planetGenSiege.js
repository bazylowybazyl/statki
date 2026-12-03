// src/3d/planetGen/planetGenSiege.js
//
// OBLĘŻENIE MIASTA z orbity (planeta generatora): CELE na powierzchni i TRAFIENIA — stan na CPU, z którego grafy
// wypieku (planetGenCity.tsl.js) rysują budowle obrony, kratery, zgliszcza i zgaszone światła. Plan rozgrywki
// (użytkownik, 2026-11-30): ostrzał z orbity niszczy armaty, działa i osłony chroniące punkty krytyczne i wojskowe →
// desant → RTS na powierzchni, cel — PRZEJĘCIE kapitolu (kapitolu się nie niszczy), bez rozbudowy bazy.
//
// Cele miasta (jawne obiekty z ziarna miasta — program wie, gdzie są i czy stoją):
//   'bateria'  — działo obrony orbitalnej (w grze strzela do okrętów),
//   'oslona'   — generator osłony: póki stoi, trafienia w promieniu `shieldKm` są POCHŁANIANE (bez krateru i szkód);
//                sam emiter jest odsłonięty — trafienie w niego dochodzi,
//   'baza'     — baza wojskowa (lądowiska, hangary),
//   'kapitol'  — cel desantu; nie do zniszczenia (trafienie zostawia krater obok i jest zgłaszane).
// Desant na miasto jest otwarty, gdy nie stoi żadna bateria ani generator osłony.
// Moduł czysty (bez three, bez Math.random — zasada żelazna 9).
import { mix32 } from './planetGenRng.js';
import { tangentFrame } from './planetGenCities.js';

/** Najwięcej celów na planecie i najwięcej trafień pamiętanych naraz (tyle rekordów mają uniformy grafów wypieku). */
export const TARGET_MAX = 16;
export const HIT_MAX = 24;
/** Rodzaje celów: numer w rekordzie uniformów = pozycja + 1. */
export const TARGET_KINDS = Object.freeze(['bateria', 'oslona', 'baza', 'kapitol']);
/** Promień budowli [km] i wytrzymałość (liczba trafień o sile 1). */
export const TARGET_SPEC = Object.freeze({
  bateria: { radiusKm: 0.26, hp: 1 }, oslona: { radiusKm: 0.34, hp: 2 }, baza: { radiusKm: 0.55, hp: 2 }, kapitol: { radiusKm: 0.6, hp: Infinity }
});
/** Promień osłony generatora w promieniach zabudowy miasta. */
export const SHIELD_REACH = 0.2;
/** Domyślne trafienie: promień krateru [km]; szkody sięgają `HIT_DAMAGE_REACH` promieni krateru od środka. */
export const HIT_RADIUS_KM = 0.3;
export const HIT_DAMAGE_REACH = 1.6;

const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (p) => { const l = Math.sqrt(dot3(p, p)) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
/** Odległość po powierzchni [km] między kierunkami jednostkowymi (z cięciwy — dokładna także dla metrów). */
export function surfaceKm(a, b, rKm) {
  const dx = a[0] - b[0]; const dy = a[1] - b[1]; const dz = a[2] - b[2];
  return 2 * Math.asin(Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / 2)) * rKm;
}

// Układ celów stolicy w promieniach zabudowy: [rodzaj, ρ, kąt φ od kierunku W GŁĄB LĄDU (°; 180° = ku morzu)].
// Kapitol w środku pod osłoną 1; baza 1 z baterią pod osłoną 2; baza 2 i trzy baterie odsłonięte (jedna nadbrzeżna).
const CAPITAL_LAYOUT = [
  ['kapitol', 0, 0], ['oslona', 0.12, 35], ['baza', 0.5, 68], ['oslona', 0.6, 80], ['bateria', 0.5, 92],
  ['baza', 0.52, -62], ['bateria', 0.78, -108], ['bateria', 0.8, 18], ['bateria', 0.56, 148]
];
// pozostałe miasta: generator przy centrum i bateria na skraju
const TOWN_LAYOUT = [['oslona', 0.16, 20], ['bateria', 0.62, -85]];

/**
 * Cele miast planety. `cities` — z `planetCities`, `rKm` — promień planety. Stolica dostaje pełny układ (kapitol,
 * dwa generatory osłon, dwie bazy, cztery baterie), pozostałe miasta po generatorze i baterii — do TARGET_MAX.
 * Wynik: [{ id, city (numer miasta), kind, local: [wschód, północ] km od środka miasta, dir (jednostkowy), radiusKm,
 * rot (kąt budowli [rad]), shieldKm (promień osłony; 0 — nie generator), hp, alive }].
 */
export function cityTargets(cities, rKm) {
  const out = [];
  if (!cities || !(rKm > 0)) return out;
  cities.forEach((c, ci) => {
    const layout = c.capital ? CAPITAL_LAYOUT : TOWN_LAYOUT;
    const { e, n } = tangentFrame(c.dir);
    const salt = mix32(Math.round(c.seed * 100) >>> 0, 0x51e6e);
    const h01 = (j, k) => mix32(mix32(salt, j + 1), k + 1) / 4294967296;
    layout.forEach(([kind, rho, phiDeg], j) => {
      if (out.length >= TARGET_MAX) return;
      const S = TARGET_SPEC[kind];
      // układ sztywny (osłony mają obejmować to, co chronią), różny między miastami: odbicie i obrót całości z haszu
      const rr = rho;
      const phi = ((h01(99, 0) < 0.5 ? -1 : 1) * phiDeg + (h01(99, 1) - 0.5) * 30) * Math.PI / 180;
      // (s — ku morzu, a — wzdłuż brzegu): φ liczone od kierunku w głąb lądu
      const s = -Math.cos(phi) * rr * c.radiusKm;
      const a = Math.sin(phi) * rr * c.radiusKm;
      const x = c.sea[0] * s - c.sea[1] * a;
      const y = c.sea[1] * s + c.sea[0] * a;
      const dir = norm([0, 1, 2].map((i) => c.dir[i] + (e[i] * x + n[i] * y) / rKm));
      out.push({
        id: out.length, city: ci, kind, local: [round(x, 4), round(y, 4)], dir: dir.map((v) => round(v, 8)),
        radiusKm: S.radiusKm, rot: round(h01(j, 2) * Math.PI * 2, 4),
        shieldKm: kind === 'oslona' ? round(SHIELD_REACH * c.radiusKm, 3) : 0, hp: S.hp, alive: true
      });
    });
  });
  return out;
}

/** Stan oblężenia planety: { rKm, targets, hits: [{ dir, radiusKm }], rev (rośnie przy każdej zmianie obrazu) }. */
export function createSiege(cities, rKm) {
  return { rKm, targets: cityTargets(cities, rKm), hits: [], rev: 0 };
}

/** Generator osłony, który pochłonie trafienie w punkt `dir` (stoi, punkt w zasięgu, nie sam emiter) — albo null. */
export function shieldOver(siege, dir) {
  for (const t of siege.targets) {
    if (t.kind !== 'oslona' || !t.alive) continue;
    const d = surfaceKm(t.dir, dir, siege.rKm);
    if (d <= t.shieldKm && d > t.radiusKm * 1.5) return t;
  }
  return null;
}

/**
 * Trafienie z orbity w punkt `dir`. Pod osłoną — pochłonięte (bez krateru). Inaczej: krater (`radiusKm`), szkody
 * celom w zasięgu (siła `power`), kapitol nie pada. Wynik: { absorbed, by (id generatora), hit, damaged: [id],
 * destroyed: [id], capitol (czy trafienie objęło kapitol) }. Pamiętanych jest HIT_MAX ostatnich trafień.
 */
export function siegeHit(siege, dir, { radiusKm = HIT_RADIUS_KM, power = 1 } = {}) {
  const d = norm(dir);
  const shield = shieldOver(siege, d);
  if (shield) return { absorbed: true, by: shield.id, hit: null, damaged: [], destroyed: [], capitol: false };
  const hit = { dir: d.map((v) => round(v, 8)), radiusKm };
  const res = { absorbed: false, by: -1, hit, damaged: [], destroyed: [], capitol: false };
  for (const t of siege.targets) {
    if (!t.alive) continue;
    if (surfaceKm(t.dir, d, siege.rKm) > radiusKm * HIT_DAMAGE_REACH + t.radiusKm * 0.6) continue;
    if (t.kind === 'kapitol') { res.capitol = true; continue; }
    t.hp -= power;
    if (t.hp <= 0) { t.alive = false; res.destroyed.push(t.id); } else res.damaged.push(t.id);
  }
  siege.hits.push(hit);
  if (siege.hits.length > HIT_MAX) siege.hits.splice(0, siege.hits.length - HIT_MAX);
  siege.rev++;
  return res;
}

/**
 * Stan obrony miasta `city`: { batteries: [stoi, razem], shields, bases, capitol (czy miasto ma kapitol),
 * landingOpen — desant otwarty (żadna bateria ani generator nie stoi) }.
 */
export function siegeStatus(siege, city = 0) {
  const cnt = (kind) => {
    const all = siege.targets.filter((t) => t.city === city && t.kind === kind);
    return [all.filter((t) => t.alive).length, all.length];
  };
  const batteries = cnt('bateria');
  const shields = cnt('oslona');
  return { batteries, shields, bases: cnt('baza'), capitol: cnt('kapitol')[1] > 0, landingOpen: batteries[0] === 0 && shields[0] === 0 };
}

/** Następny cel ostrzału miasta: odsłonięte baterie, potem generatory, potem reszta (bez kapitolu) — albo null. */
export function nextTarget(siege, city = 0) {
  const order = { bateria: 0, oslona: 1, baza: 2 };
  const open = siege.targets.filter((t) => t.city === city && t.alive && t.kind !== 'kapitol' && (t.kind === 'oslona' || !shieldOver(siege, t.dir)));
  open.sort((a, b) => order[a.kind] - order[b.kind] || a.id - b.id);
  return open[0] || null;
}

/**
 * Rekordy dla uniformów grafów wypieku: tg[j] = (x, y lokalne [km], promień [km]; 0 — brak, numer miasta),
 * tgb[j] = (rodzaj 1…4, stoi 1 / 0, kąt budowli, promień osłony [km]), hits[j] = (kierunek, promień krateru [km];
 * 0 — brak), bound = (kierunek, kąt [rad]) — stożek obejmujący wszystkie trafienia z zasięgiem śladów (w = 0 — brak
 * trafień). Puste miejsca zerowe, wszystko skończone.
 */
export function packSiege(siege) {
  const tg = [];
  const tgb = [];
  const hits = [];
  for (let j = 0; j < TARGET_MAX; j++) {
    const t = siege && siege.targets[j];
    if (!t) { tg.push([0, 0, 0, 0]); tgb.push([0, 0, 0, 0]); continue; }
    tg.push([t.local[0], t.local[1], t.radiusKm, t.city]);
    tgb.push([TARGET_KINDS.indexOf(t.kind) + 1, t.alive ? 1 : 0, t.rot, t.shieldKm]);
  }
  const list = siege ? siege.hits.slice(-HIT_MAX) : [];
  let bound = [0, 0, 0, 0];
  if (list.length) {
    const m = norm(list.reduce((a, h) => [a[0] + h.dir[0], a[1] + h.dir[1], a[2] + h.dir[2]], [0, 0, 0]));
    let ang = 0;
    for (const h of list) ang = Math.max(ang, Math.acos(Math.max(-1, Math.min(1, dot3(m, h.dir)))) + 7 * h.radiusKm / siege.rKm);
    bound = [m[0], m[1], m[2], Math.min(Math.PI, Math.max(0.004, ang))];
  }
  for (let j = 0; j < HIT_MAX; j++) {
    const h = list[j];
    hits.push(h ? [h.dir[0], h.dir[1], h.dir[2], h.radiusKm] : [0, 0, 0, 0]);
  }
  return { tg, tgb, hits, bound };
}
