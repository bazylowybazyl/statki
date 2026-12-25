// ============================================================
// NOWA GRA — NAMIERZANIE CELU (moduł czysty: bez three, DOM i okna; docelowo do rdzenia — namiar to stan rozgrywki).
//
// Jeden cel namierzony (`n.cel`) — karta celu w kokpicie, znacznik przy celu w świecie, klamry na radarze, dane dla
// kierowania ogniem (krok 3 / 5). Klawisze (moduł `src/gra/interfejs/modul.js`): T — cel pod kursorem, a bez niego
// najbliższy wróg (T na tym samym celu — zwolnienie); Tab — następny kontakt w zasięgu namiaru (wrogowie pierwsi,
// potem bliżsi). Zasięg namiaru = `lockRange` czujników okrętu (`resolveShipSensors`); cel dalej niż ZAPAS × zasięg albo
// martwy — namiar spada sam (`pilnujCelu`). Odległości w 3D (prawdziwa wysokość).
// ============================================================
import { resolveShipSensors } from '../../game/scannerTargeting.js';

/** Namiar spada, gdy cel odleci dalej niż ZAPAS × zasięg namiaru (histereza). */
export const ZAPAS_NAMIARU = 1.15;

export function utworzNamiar() {
  return { cel: null, zablokowane: [], zmiana: 0, ostatniPowod: '' };
}

function odl3(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Największy zasięg broni gracza po mnożniku (moduł walki) — namiar sięga co najmniej 1,1 × tyle. */
let _zasiegBroni = 0;
export function ustawZasiegBroniNamiaru(z) { _zasiegBroni = Number.isFinite(z) && z > 0 ? z : 0; }
export const ZAPAS_BRONI_NAMIARU = 1.1;

/** Zasięg namiaru: czujniki okrętu (`lockRange`), ale nie mniej niż 1,1 × zasięg broni (rozstrzygnięcie 12-14). */
export function zasiegNamiaru(gracz) {
  return Math.max(resolveShipSensors(gracz || {}).lockRange, ZAPAS_BRONI_NAMIARU * _zasiegBroni);
}

/** Czy encję można namierzyć: żywa, nie gracz, nie część, w zasięgu, nie ukryta (mgła wojny). */
export function moznaNamierzyc(gracz, e, ukryty = null, zasieg = zasiegNamiaru(gracz)) {
  // namiar (T, Tab, klik) — tylko OKRĘTY: maszyny (myśliwce) są na radarze i w kwadratach IFF, nie w namiarze (decyzja
  // prowadzącego 2026-12-15); strażnik i na liście maszyn podanej przez pomyłkę
  if (!gracz || !e || e === gracz || e.dead || e.czesc || e.fighter) return false;
  if (ukryty && ukryty(e)) return false;
  return odl3(gracz, e) <= zasieg;
}

function ustaw(n, e, powod) {
  if (n.cel === e) return n.cel;
  n.cel = e || null;
  n.zablokowane.length = 0;
  if (n.cel) n.zablokowane.push(n.cel);
  n.zmiana++;
  n.ostatniPowod = powod;
  return n.cel;
}

/** Zwolnienie namiaru. */
export function zwolnij(n, powod = 'zwolniony') { return ustaw(n, null, powod); }

/** Namierz wskazaną encję (np. pod kursorem, klik w radar). false — poza zasięgiem / nie da się. */
export function namierz(n, gracz, e, ukryty = null) {
  if (!moznaNamierzyc(gracz, e, ukryty)) return false;
  ustaw(n, e, 'wskazany');
  return true;
}

/** Kolejność przeglądu: wrogowie pierwsi, potem neutralni, wraki na końcu; w grupie — bliżsi. */
function waga(e) { return e.isWreck ? 2 : e.strona === 'wrog' ? 0 : 1; }

/** Kandydaci namiaru posortowani (wrogowie, bliżsi) — `out` (bez nowej tablicy przy ponownym użyciu). */
export function kandydaciNamiaru(gracz, encje, ukryty = null, out = []) {
  out.length = 0;
  const zas = zasiegNamiaru(gracz);
  for (let i = 0; i < encje.length; i++) if (moznaNamierzyc(gracz, encje[i], ukryty, zas)) out.push(encje[i]);
  out.sort((a, b) => waga(a) - waga(b) || odl3(gracz, a) - odl3(gracz, b));
  return out;
}

/** Tab: następny kandydat po bieżącym celu (cyklicznie); bez kandydatów — namiar spada. */
export function namierzNastepny(n, gracz, encje, ukryty = null, _k = []) {
  const k = kandydaciNamiaru(gracz, encje, ukryty, _k);
  if (!k.length) return zwolnij(n, 'brak kontaktów');
  const i = n.cel ? k.indexOf(n.cel) : -1;
  return ustaw(n, k[(i + 1) % k.length], 'nastepny');
}

/**
 * T: cel pod kursorem (`podKursorem` — encja albo null); bez niego najbliższy wróg (a bez wrogów — najbliższy kontakt).
 * T na tym samym celu — zwolnienie.
 */
export function namierzT(n, gracz, encje, podKursorem = null, ukryty = null, _k = []) {
  if (podKursorem && moznaNamierzyc(gracz, podKursorem, ukryty)) {
    if (n.cel === podKursorem) return zwolnij(n, 'ponownie');
    return ustaw(n, podKursorem, 'kursor');
  }
  if (n.cel) return zwolnij(n, 'ponownie');
  const k = kandydaciNamiaru(gracz, encje, ukryty, _k);
  return k.length ? ustaw(n, k[0], 'najblizszy') : zwolnij(n, 'brak kontaktów');
}

/** Co krok: cel martwy, ukryty albo daleko poza zasięgiem — namiar spada. */
export function pilnujCelu(n, gracz, ukryty = null) {
  const e = n.cel;
  if (!e) return null;
  if (e.dead || e === gracz || (ukryty && ukryty(e)) || !gracz || odl3(gracz, e) > zasiegNamiaru(gracz) * ZAPAS_NAMIARU) zwolnij(n, 'utracony');
  return n.cel;
}

/**
 * Encja pod kursorem: najbliższy (w px) rzut środka encji w promieniu max(`minPx`, rzut kadłuba). `widok.project`
 * (z wysokością). Zwraca encję albo null.
 */
export function encjaPodKursorem(widok, encje, mx, my, minPx = 28, _p = { x: 0, y: 0, depth: 1 }) {
  let best = null, bestD = Infinity;
  for (let i = 0; i < encje.length; i++) {
    const e = encje[i];
    if (!e || e.dead || e.czesc || e.fighter || e.strona === 'gracz') continue;
    widok.project(e.x, e.y, _p, e.z || 0);
    if (!(_p.depth > 0)) continue;
    const dx = _p.x - mx, dy = _p.y - my, d = Math.sqrt(dx * dx + dy * dy);
    const s = widok.skalaPrzy ? widok.skalaPrzy(e.x, e.y, e.z || 0) : 0;
    const r = Math.max(minPx, 0.5 * (e.dlugosc || 0) * s);
    if (d <= r && d < bestD) { best = e; bestD = d; }
  }
  return best;
}
