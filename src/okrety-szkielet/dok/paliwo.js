// PALIWO OKRĘTU (moduł czysty rdzenia). Zbiornik ma każdy okręt gracza, a dok go napełnia. Co je zużywa, mówi `zuzycie`:
// 'brak' — nic (stan do decyzji użytkownika), 'podroz' — tylko warp i hipercruise, zwykły lot bez zużycia, żeby nikt nie utknął w próżni.
import { HC_IDLE } from '../../game/flight/hypercruise.js';

export const PALIWO = Object.freeze({
  naTone: .0052,           // [t na jednostkę masy] pojemność: Atlas 4160 t, jacht 187 t
  podpinanie: 4.2,         // [s] przewody dochodzą do wlewów, tyle samo wracają
  napelnianie: 42,         // [s] od zera do pełna, niezależnie od okrętu: większy ma grubsze przewody
  cena: 3,                 // [kr za t]
  warp: .11,               // [część zbiornika na sekundę skoku] pełny zbiornik to ok. 9 s skoku, czyli kilka planet
  hiper: .0045             // [część zbiornika na sekundę hipercruise'u]
});
const zaokr = (t) => Math.max(20, Math.round(t / 20) * 20);

export function nowyZbiornik(ok, czesc = 1) { const maks = zaokr((ok.d.masa || 1000) * PALIWO.naTone); return { maks, ile: maks * Math.max(0, Math.min(1, czesc)) }; }

/** Rozkaz `paliwo`: { ile } — część zbiornika (zapis gracza), { zuzycie } — zasada zużycia. */
export function stanPaliwa(sc, { ile, zuzycie } = {}) {
  if (zuzycie) sc.zuzyciePaliwa = zuzycie === 'podroz' ? 'podroz' : 'brak';
  if (Number.isFinite(ile)) { sc.paliwoStart = Math.max(0, Math.min(1, ile)); if (sc.gracz) sc.gracz.paliwo = nowyZbiornik(sc.gracz, sc.paliwoStart); }
  return { ok: true };
}

/** Zużycie w podróży. Pusty zbiornik nie przerywa skoku, który już trwa: następny po prostu nie ruszy. */
export function zuzywajPaliwo(sc, dt) {
  const g = sc.gracz, n = sc.naped;
  if (sc.zuzyciePaliwa !== 'podroz' || !g?.paliwo || !n) return;
  const P = g.paliwo, k = n.warp?.state === 'active' ? PALIWO.warp : n.przelot || (n.hc && n.hc.state !== HC_IDLE) ? PALIWO.hiper : 0;
  if (k) P.ile = Math.max(0, P.ile - P.maks * k * dt);
}
export const brakPaliwa = (sc, nazwa) => (sc.zuzyciePaliwa === 'podroz' && sc.gracz?.paliwo && sc.gracz.paliwo.ile < sc.gracz.paliwo.maks * .02 && ['lec', 'warp', 'hiper'].includes(nazwa) ? 'Brak paliwa do skoku. Zatankuj w doku' : '');

/** Krok tankowania. `q` { podpiete 0…1, leje }. Zwraca true, gdy przewody wróciły. */
export function krokPaliwa(q, P, dt) {
  if (q.leje) {
    if (q.podpiete < 1) { q.podpiete = Math.min(1, q.podpiete + dt / PALIWO.podpinanie); return false; }
    P.ile = Math.min(P.maks, P.ile + P.maks * dt / PALIWO.napelnianie);
    if (P.ile >= P.maks) q.leje = false;
    return false;
  }
  q.podpiete = Math.max(0, q.podpiete - dt / PALIWO.podpinanie);
  return q.podpiete === 0;
}
/** Dla panelu i obrazu: ile jest, ile brakuje, czas i cena do pełna. */
export function zapowiedzPaliwa(q, P) {
  if (!P) return { ile: 0, maks: 1, trwa: false, podpiete: 0, czas: 0, koszt: 0 };
  const brak = P.maks - P.ile;
  return { ile: P.ile, maks: P.maks, trwa: !!q?.leje, podpiete: q?.podpiete ?? 0, czas: brak / P.maks * PALIWO.napelnianie + (1 - (q?.podpiete ?? 0)) * PALIWO.podpinanie, koszt: Math.round(brak * PALIWO.cena / 100) * 100 };
}
