// OGRANICZENIE PRĘDKOŚCI W STOCZNI WOJSKOWEJ (moduł czysty rdzenia: bez three i strony; woła go scena w kroku lotu okrętu gracza).
//
// Od gniazda przez basen do bramy zwykły ciąg trzyma do 300 m/s, żeby fregata na samym W zdążyła skręcić za złotą linią. Dopalacz to przełamuje: decyduje gracz.
// Kto wlatuje szybciej, zwalnia łagodnie. Za brzegiem strefy limit rośnie z drogą aż do zwykłej prędkości okrętu, więc nic nie szarpie. Dalej moduł nic nie liczy i lot jest bez zmian.
// Automat napędu, kolej ringu, dok i skoki prowadzą okręt po swojemu: scena pyta o limit tylko wtedy, gdy steruje gracz. AI, wraki i pociski tędy nie przechodzą.
import { STOCZNIA_W } from '../../game/ringSzeroki/stocznia.js';

export const PREDKOSC_STOCZNI = Object.freeze({
  maks: 300,               // [m/s] na zwykłym ciągu
  hamuje: 200,             // [m/s²] zwalnianie okrętu, który wleciał szybciej (fregata sama hamuje 2000)
  brzeg: 1500,             // [m] na tej drodze limit przechodzi w zwykłą prędkość okrętu
  gora: 500, dol: STOCZNIA_W.basen.dno,      // [m] wyżej lecą okręty za duże na basen i bramę
  zaGniazdem: -6700, korytarz: 450           // [m] tylny kraniec strefy i pół szerokości drogi z basenu do bramy
});
const P = PREDKOSC_STOCZNI, B = STOCZNIA_W.basen, G = STOCZNIA_W.brama, C = Math.SQRT1_2, TAU = 2 * Math.PI;
/** Droga z basenu do bramy: odcinek na złotej linii, który z zaokrąglonym końcem sięga 100 m za bramę. */
const KON_X = G.x - (P.korytarz - 100) * C, KON_B = G.b + (P.korytarz - 100) * C, DL = 1400, POC_X = KON_X - DL * C, POC_B = KON_B + DL * C;
const poza = (v, a, b) => (v < a ? a - v : v > b ? v - b : 0);

/** Metry od strefy w osiach stoczni (x, b, z); 0 — w środku. */
export function odStrefyStoczni(x, b, z) {
  const px = poza(x, P.zaGniazdem, B.do), pb = poza(b, B.b0, B.b1), pz = poza(z, P.dol, P.gora);
  const t = Math.max(0, Math.min(DL, (x - POC_X) * C - (b - POC_B) * C)), dx = x - POC_X - t * C, db = b - POC_B + t * C, k = Math.max(0, Math.sqrt(dx * dx + db * db) - P.korytarz);
  const d = Math.min(Math.sqrt(px * px + pb * pb), k); return Math.sqrt(d * d + pz * pz);
}

/** Limit [m/s] dla okrętu w `pos` (układ fizyki) o zwykłej prędkości `pelna`; 0 — bez limitu. `ring` — ściany ringu w scenie (`RingRdzenia`) albo null. */
export function limitStoczni(ring, pos, pelna) {
  if (ring === null || !ring.orbita?.ladRingu || !(pelna > P.maks) || pos.z > P.gora + P.brzeg || pos.z < P.dol - P.brzeg) return 0;
  const dx = pos.x - ring.x, dy = pos.y - ring.y, b = Math.sqrt(dx * dx + dy * dy) - ring.r; if (b < 0 || b > B.b1 + P.brzeg) return 0;
  let a = ring.kat - Math.atan2(dy, dx) - STOCZNIA_W.s / ring.r; a -= TAU * Math.round(a / TAU);
  const d = odStrefyStoczni(a * ring.r, b, pos.z) / P.brzeg; if (d >= 1) return 0;
  return P.maks + (pelna - P.maks) * d * d * (3 - 2 * d);
}

/** Po kroku lotu: `s` — stan lotu (vx, vy), `v0` — prędkość pozioma sprzed kroku. Ciąg nie wynosi okrętu ponad limit, a nadmiar gaśnie tempem `hamuje`; mocniejszy hamulec gracza zostaje. */
export function trzymajLimit(s, v0, limit, dt) {
  const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy), wolno = Math.max(limit, v0 - P.hamuje * dt); if (v <= wolno) return;
  const k = wolno / v; s.vx *= k; s.vy *= k; s.predkosc = wolno;
}
