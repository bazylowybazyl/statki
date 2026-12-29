// City builder — LINIE ENERGETYCZNE I RURY: stan, przyciąganie końców, sprawdzanie trasy, koszt. Czysty JS, bez three, DOM i Math.random.
//
// Zlecenie użytkownika 2026-12-28: „rury - tez trzeba moc budowac / ulice domyslnie maja rury i prad. / ale gdybym chcial wybudowac osiedle dalej
// od cytadeli to musze pociagnac i prad i rury”.
//  - Każda ulica niesie prąd i wodę, więc miasto połączone drogami niczego nie potrzebuje. Połączenie spina dwie OSOBNE części sieci dróg albo
//    źródło (elektrownia, farma, ujęcie) z siecią. Linia niesie tylko prąd, rury wodę i ścieki.
//  - Trasa idzie przez las, wzgórza i rzekę. W strefach i pod drogami schodzi pod ziemię, więc z niczym nie koliduje.
//  - ZAPIS: `stan.polaczenia = [{ id, rodzaj: 'linia' | 'rury', p: [[x, y], …] }]` (pole tylko, gdy coś jest). Co łączą końce, wynika z miejsca,
//    nie z zapisu: po zburzeniu drogi przy końcu połączenie zostaje i czeka urwane.
// Przepływy i braki — `gospodarkaPrzeplywy.js`.
import { polSzerokosci } from './katalogBudowy.js';
import { BUDOWLE, doDzialki, naSwiat, wBudowli, wymiaryBudowli } from './budowleBudowy.js';

const z = Object.freeze;
export const POLACZENIA = z({
  /** `przepustowosc`: prąd [kW] albo woda [m³ na dobę]; koszt [kr/m], utrzymanie [kr/km na miesiąc]. Ulica kosztuje 110 kr/m i 1100 kr/km. */
  linia: z({ nazwa: 'Linia energetyczna', co: 'prad', przepustowosc: 8000, zaMetr: 25, utrzymanieKm: 200 }),
  rury: z({ nazwa: 'Rury', co: 'woda', przepustowosc: 2000, zaMetr: 30, utrzymanieKm: 300 }),
});
export const RODZAJE_POLACZEN = z(Object.keys(POLACZENIA));
export const TRASA = z({
  /** Najkrótsze połączenie, przyciąganie kursora do drogi albo budowli, najdalej koniec od krawędzi drogi, trafienie buldożera [m]; punktów w trasie. */
  najkrocej: 30, przyciagaj: 45, odDrogi: 6, trafienie: 10, punktow: 64, zakres: 12_000
});

const r2 = (v) => Math.round(v * 100) / 100;
const odl = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
/** Punkt odcinka najbliższy (x, y): [odległość, qx, qy]. */
function naOdcinku(x, y, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy, t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)) : 0, qx = ax + vx * t, qy = ay + vy * t;
  return [Math.sqrt((x - qx) ** 2 + (y - qy) ** 2), qx, qy];
}
export const dlugoscPolaczenia = (p) => { let d = 0; for (let i = 1; i < p.length; i++) d += odl(p[i - 1], p[i]); return d; };
/** Cena trasy [kr], w setkach. */
export const kosztPolaczenia = (rodzaj, p) => Math.round((dlugoscPolaczenia(p) * POLACZENIA[rodzaj].zaMetr) / 100) * 100;
export function wartoscPolaczen(stan) { let v = 0; for (const q of stan.polaczenia || []) if (POLACZENIA[q.rodzaj]) v += kosztPolaczenia(q.rodzaj, q.p); return v; }
/** Utrzymanie wszystkich połączeń [kr na miesiąc]. */
export function utrzymaniePolaczen(stan) { let v = 0; for (const q of stan.polaczenia || []) if (POLACZENIA[q.rodzaj]) v += (dlugoscPolaczenia(q.p) / 1000) * POLACZENIA[q.rodzaj].utrzymanieKm; return Math.round(v); }

// ------------------------------------------------------------------------------------------------ końce

const zrodlo = (b) => BUDOWLE[b.rodzaj]?.rola === 'media';
const wGruncie = (A, B) => Math.abs(A.z || 0) < 0.5 && Math.abs(B.z || 0) < 0.5;
/** Najbliższa droga w gruncie: { e, d (od krawędzi jezdni z chodnikiem, 0 — na drodze), x, y (punkt przy krawędzi od strony kursora) } albo null. */
function drogaPrzy(stan, x, y, zasieg) {
  let naj = null, dn = zasieg;
  const W = stan.wezly;
  stan.krawedzie.forEach((k, e) => {
    const A = W[k.a], B = W[k.b];
    if (!A || !B || !wGruncie(A, B)) return;
    const pol = polSzerokosci(k.klasa);
    if (x < Math.min(A.x, B.x) - pol - zasieg || x > Math.max(A.x, B.x) + pol + zasieg || y < Math.min(A.y, B.y) - pol - zasieg || y > Math.max(A.y, B.y) + pol + zasieg) return;
    const [d, qx, qy] = naOdcinku(x, y, A.x, A.y, B.x, B.y), od = Math.max(0, d - pol);
    if (od > dn || (naj && od === dn)) return;
    const L = Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2) || 1, nx = d > 0.01 ? (x - qx) / d : -(B.y - A.y) / L, ny = d > 0.01 ? (y - qy) / d : (B.x - A.x) / L;
    dn = od; naj = { e, d: od, x: r2(qx + nx * (pol + 1)), y: r2(qy + ny * (pol + 1)) };
  });
  return naj;
}
/** Połączenie rodzaju `rodzaj` najbliższe punktowi: { q, d, s (metry od początku trasy), x, y } albo null; `bez` — id pomijane. */
function polaczeniePrzy(stan, x, y, rodzaj, zasieg, bez = null) {
  let naj = null, dn = zasieg;
  for (const q of stan.polaczenia || []) {
    if (q.rodzaj !== rodzaj || q.id === bez) continue;
    let s = 0;
    for (let i = 1; i < q.p.length; i++) {
      const [d, qx, qy] = naOdcinku(x, y, q.p[i - 1][0], q.p[i - 1][1], q.p[i][0], q.p[i][1]);
      if (d <= dn && !(naj && d === dn)) { dn = d; naj = { q, d, s: s + odl(q.p[i - 1], [qx, qy]), x: r2(qx), y: r2(qy) }; }
      s += odl(q.p[i - 1], q.p[i]);
    }
  }
  return naj;
}
/**
 * Co jest na końcu połączenia: { typ: 'budowla', id } (źródło mediów) | { typ: 'droga', e (numer krawędzi) } | { typ: 'polaczenie', id, s } (rozgałęzienie
 * od linii tego samego rodzaju, `s` — metry od jej początku; tylko z podanym `rodzaj`) albo null — koniec urwany. `bez` — id samego połączenia.
 */
export function koniecPolaczenia(stan, [x, y], rodzaj = null, bez = null) {
  for (const b of stan.budowle || []) if (zrodlo(b) && wBudowli(b, x, y, 2)) return { typ: 'budowla', id: b.id };
  const d = drogaPrzy(stan, x, y, TRASA.odDrogi);
  if (d) return { typ: 'droga', e: d.e };
  const l = rodzaj && polaczeniePrzy(stan, x, y, rodzaj, 2, bez);
  return l ? { typ: 'polaczenie', id: l.q.id, s: l.s } : null;
}
/** Koniec pod kursorem: { x, y, typ, id?, opis } — brzeg działki źródła, krawędź drogi albo (z podanym `rodzaj`) linia tego samego rodzaju; null — nie ma do czego podłączyć. */
export function dopasujKoniec(stan, x, y, rodzaj = null) {
  for (const b of stan.budowle || []) {
    if (!zrodlo(b) || !wBudowli(b, x, y, 8)) continue;
    const { dl, gl } = wymiaryBudowli(b), q = doDzialki(b, x, y), X = Math.max(-dl / 2, Math.min(dl / 2, q[0])), Y = Math.max(-gl / 2, Math.min(gl / 2, q[1]));
    const naX = dl / 2 - Math.abs(X) < gl / 2 - Math.abs(Y), P = naSwiat(b, naX ? (Math.sign(X) || 1) * dl / 2 : X, naX ? Y : (Math.sign(Y) || 1) * gl / 2);
    return { x: r2(P[0]), y: r2(P[1]), typ: 'budowla', id: b.id, opis: BUDOWLE[b.rodzaj].nazwa };
  }
  const d = drogaPrzy(stan, x, y, TRASA.przyciagaj), l = rodzaj && !(d && d.d <= TRASA.odDrogi) && polaczeniePrzy(stan, x, y, rodzaj, d ? Math.min(d.d, TRASA.przyciagaj / 2) : TRASA.przyciagaj / 2);
  if (l) return { x: l.x, y: l.y, typ: 'polaczenie', id: l.q.id, opis: POLACZENIA[rodzaj].nazwa };
  return d && { x: d.x, y: d.y, typ: 'droga', opis: 'ulica' };
}

/** Część sieci dróg każdego węzła (bramy cytadeli to jedna część): numery reprezentantów. */
function czesciDrog(stan) {
  const n = stan.wezly.length, r = Int32Array.from({ length: n }, (_, i) => i), kor = (i) => { while (r[i] !== i) { r[i] = r[r[i]]; i = r[i]; } return i; };
  let brama = -1;
  stan.wezly.forEach((w, i) => { if (!w.brama) return; if (brama < 0) brama = i; else r[kor(i)] = kor(brama); });
  for (const k of stan.krawedzie) r[kor(k.a)] = kor(k.b);
  return kor;
}
/** Krawędź, przy której stoi budowla (dojazd od frontu), albo −1. */
function drogaBudowli(stan, id) {
  const b = (stan.budowle || []).find((q) => q.id === id), w = b && wymiaryBudowli(b);
  if (!w) return -1;
  const [x, y] = naSwiat(b, 0, -w.gl / 2);
  return drogaPrzy(stan, x, y, 30)?.e ?? -1;
}

/** Dlaczego nie da się tego zbudować — zdanie dla gracza albo null. */
export function problemPolaczenia(stan, rodzaj, p) {
  if (!POLACZENIA[rodzaj]) return `nieznany rodzaj połączenia „${rodzaj}”`;
  if (!Array.isArray(p) || p.length < 2 || p.length > TRASA.punktow || !p.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => Number.isFinite(v) && Math.abs(v) <= TRASA.zakres))) return 'zła trasa połączenia';
  const A = koniecPolaczenia(stan, p[0], rodzaj), B = koniecPolaczenia(stan, p[p.length - 1], rodzaj);
  if (!A) return 'zacznij przy ulicy albo przy źródle (elektrownia, farma, ujęcie wody)';
  if (!B) return 'doprowadź do ulicy albo do źródła';
  if (dlugoscPolaczenia(p) < TRASA.najkrocej || (A.typ === 'budowla' && A.id === B.id)) return 'za krótkie połączenie';
  if (A.typ === 'polaczenie' && A.id === B.id) return 'oba końce są na tej samej linii';
  const kor = czesciDrog(stan), wezel = (q) => { const e = q.typ === 'polaczenie' ? -1 : q.typ === 'droga' ? q.e : drogaBudowli(stan, q.id); return e < 0 ? -1 : kor(stan.krawedzie[e].a); }, a = wezel(A), b = wezel(B);
  if (a >= 0 && a === b) return 'te miejsca łączą już ulice, a one niosą prąd i wodę';
  return null;
}
/** Połączenie pod kursorem (do buldożera) albo null. */
export function polaczeniePod(stan, x, y, zasieg = TRASA.trafienie) {
  let naj = null, dn = zasieg;
  for (const q of stan.polaczenia || []) for (let i = 1; i < q.p.length; i++) { const [d] = naOdcinku(x, y, q.p[i - 1][0], q.p[i - 1][1], q.p[i][0], q.p[i][1]); if (d <= dn) { dn = d; naj = q; } }
  return naj;
}
/** Nowe połączenie z numerem z licznika albo { blad }. */
export function nowePolaczenie(stan, { rodzaj, p } = {}) {
  const blad = problemPolaczenia(stan, rodzaj, p);
  if (blad) return { blad };
  const licznik = (stan.licznikPolaczen || 0) + 1;
  return { polaczenie: { id: `${rodzaj}-${licznik}`, rodzaj, p: p.map(([x, y]) => [r2(x), r2(y)]) }, licznik };
}
/** Różnica list po poleceniu: { dodane, usuniete }. */
export function zmianyPolaczen(przed = [], po = []) {
  if (przed === po) return { dodane: [], usuniete: [] };
  const a = new Set(przed), b = new Set(po);
  return { dodane: po.filter((q) => !a.has(q)), usuniete: przed.filter((q) => !b.has(q)) };
}
