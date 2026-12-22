// MOMENT Z DYSZ MANEWROWYCH (moduł czysty: bez three, DOM i okna). Prośba użytkownika (2026-12-21): „czy to skręcanie
// strzałkami jest fizyczne — silnikowe? mam wrażenie, że hardcoded i fake, a nie wychodzi z fizyki i silników
// manewrowych”. Obrót kadłuba gracza strzałkami (i trzymanie ustawienia przez stabilizację) bierze się stąd:
//
// - DYSZE: pionowe i boczne z rozstawu okrętu (`DYSZE_MODELI` albo `rozstawDysz` — ten sam co w obrazie dysz). Siła dyszy
//   z modelu lotu: dysze jednego kierunku razem dają masa × przyspieszenie (pion `PION.przysp`, bok `strafeAccel`), czyli
//   te same dysze, które przesuwają okręt (R / F, Q / E), obracają go. Masa — z ciała okrętu przy pierwszym liczeniu.
// - SKOS (prośba użytkownika 2026-12-22: „dorób opcję skośnych dysz”): dysza ma w tabeli pełny kierunek wydechu (`nx`, `ny`,
//   `nz` — zwykle normalna poszycia pod nią); siła idzie przeciwnie do strugi. Ciąg wzdłuż osi zostaje z modelu lotu: siła
//   dyszy = masa × przyspieszenie / suma składowych osi dysz kierunku (bez skosu — ich liczba).
// - MOMENT: τ = r × F, r — miejsce dyszy względem środka masy (rama P0). Budżet osi kadłuba (X — dziób / beczka,
//   Y — lewa burta / pochylenie, Z — dach / zwrot) w każdą stronę = suma momentów dysz, które w tę stronę POMAGAJĄ
//   (składowa ≥ `PROG_POMOCY` najlepszej dyszy tej osi — drobne ramiona się nie liczą).
// - BEZWŁADNOŚĆ: tensor ciała z mas węzłów szkieletu (`invInertiaLocal` silnika belek — po rozpadzie przeliczany),
//   przyspieszenie kątowe osi = budżet × (I⁻¹)ₖₖ.
// - USZKODZENIA: dysza żyje, gdy płyta pod nią jest przypięta i leży w ciele głównym (odcięta część kadłuba nie ma
//   prądu z rdzenia — jak wieże i silniki we wnętrznościach). Zasilanie całego okrętu (`powerAllowsEngines`) i tryb
//   TARCZE (mnożnik) podaje scena.
//
// Obraz dysz (`src/3d/okretySzkielet/dysze3D.js`) zapala dysze tą samą regułą (`udzialDyszy`), z udziału momentu osi
// w migawce (`sterDysz.beczka`, `sterDysz.pochyl`, `sterDysz.obrot`). Bez alokacji w kroku (tablice raz na okręt).
import { DYSZE_MODELI } from './modele.js';
import { rozstawDysz } from './obraz/rozstawDysz.js';
import { MAX_MOC } from './plyty/mocowania.js';
import { PION } from './lot.js';

/** Dysza pomaga osi, gdy jej moment w tej osi ≥ tyle × moment najlepszej dyszy tej osi (ta sama siła). */
export const PROG_POMOCY = 0.15;

/** Rozstaw dysz okrętu (układ MODELU): rejestr albo automat z mapy wysokości — jak w obrazie. */
export function dyszeModelu(d) { return DYSZE_MODELI[d.klucz] || rozstawDysz(d); }

/**
 * KIERUNEK WYDECHU dyszy rozstawu (jednostkowy, układ modelu) → out. Dysza w osi kadłuba ma w tabeli jedną składową (pion
 * `nz` ±1, bok `ny` ±1), skośna dwie albo trzy. Ten sam wektor bierze obraz (struga, obudowa) i fizyka.
 */
export function kierunekDyszy(w, out) {
  const x = w.nx || 0, y = w.ny || 0, z = w.nz || 0, l = Math.sqrt(x * x + y * y + z * z) || 1;
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
  return out;
}
/** Czy dysza stoi skośnie do osi kadłuba (więcej niż jedna składowa kierunku). */
export function skosna(w) { return (w.nx ? 1 : 0) + (w.ny ? 1 : 0) + (w.nz ? 1 : 0) > 1; }

/**
 * Moment dyszy dla JEDNOSTKOWEJ siły (τ̂ = r × f, f = −kierunek wydechu) → out[o..o+2]. p — miejsce względem środka
 * masy, (ex, ey, ez) — kierunek WYDECHU.
 */
export function momentJednostkowy(px, py, pz, ex, ey, ez, out, o = 0) {
  const fx = -ex, fy = -ey, fz = -ez;
  out[o] = py * fz - pz * fy;
  out[o + 1] = pz * fx - px * fz;
  out[o + 2] = px * fy - py * fx;
  return out;
}

/**
 * Moment jednostkowy dyszy rozstawu (p — miejsce względem środka masy, e — `kierunekDyszy`) → out[o..o+2]. SKOŚNA daje
 * moment w każdej osi, ale służy tylko osiom swojej grupy (pion — beczka i pochylenie, bok — zwrot): w pozostałych pchałaby
 * głównie obok (dysza pokładowa o skosie 15° oddaje zwrotowi 1/4 ciągu, resztą wypycha okręt w pionie).
 */
export function momentDyszy(p, e, skos, pion, out, o = 0) {
  momentJednostkowy(p[0], p[1], p[2], e[0], e[1], e[2], out, o);
  if (skos) { if (pion) out[o + 2] = 0; else out[o] = out[o + 1] = 0; }
  return out;
}

/** Największy moment jednostkowy osi k w stronę + i − ze wszystkich dysz → maks[2k], maks[2k + 1] (≥ 0). */
export function maksMomentow(tau, n, maks) {
  maks.fill(0);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const t = tau[i * 3 + k];
    if (t > maks[2 * k]) maks[2 * k] = t;
    if (-t > maks[2 * k + 1]) maks[2 * k + 1] = -t;
  }
  return maks;
}

/** Czy dysza (moment jednostkowy t osi k) pomaga osi k w stronę znaku s (±1). */
export function pomaga(t, maks, k, s) {
  const m = maks[2 * k + (s > 0 ? 0 : 1)];
  return m > 0 && s * t >= PROG_POMOCY * m;
}

/**
 * Otwarcie dyszy (0…1) z udziałów momentu osi kadłuba u = (ux, uy, uz) ∈ [−1, 1] (X — beczka, Y — pochylenie,
 * Z — zwrot): dysza, która pomaga osi w żądaną stronę, pracuje z udziałem tej osi (największy z osi).
 */
export function udzialDyszy(tau, o, maks, ux, uy, uz) {
  let u = 0;
  if (ux && pomaga(tau[o], maks, 0, ux) && Math.abs(ux) > u) u = Math.abs(ux);
  if (uy && pomaga(tau[o + 1], maks, 1, uy) && Math.abs(uy) > u) u = Math.abs(uy);
  if (uz && pomaga(tau[o + 2], maks, 2, uz) && Math.abs(uz) > u) u = Math.abs(uz);
  return u > 1 ? 1 : u;
}

/** Stan momentu dysz gracza (jeden na scenę; tablice per okręt tworzone przy zmianie okrętu). */
export function utworzMoment() {
  return {
    ok: null, n: 0, masa: 0,
    plyta: null, sila: null, tau: null, zywa: null,
    maks: new Float64Array(6),
    // przyspieszenie kątowe osi kadłuba [rad/s²]: [X+, X−, Y+, Y−, Z+, Z−] — z żywych dysz, bezwładności i mnożnika
    alfa: new Float64Array(6),
    // pełne (wszystkie dysze żywe) — odniesienie dla narzędzi i raportu
    alfaPelne: new Float64Array(6),
    zywe: 0
  };
}

/** Okręt gracza (nowy lub po resecie): dysze, płyty pod nimi, siły i momenty jednostkowe. */
export function przygotujMoment(m, ok, spec) {
  const d = ok.d, com = d.com, R = dyszeModelu(d);
  const pion = R.pion || [], bok = R.bok || [], n = pion.length + bok.length;
  const b = ok.model.bodies[0];
  m.ok = ok; m.n = n; m.masa = b.mass;
  m.plyta = new Int32Array(n); m.sila = new Float64Array(n); m.tau = new Float64Array(n * 3); m.zywa = new Uint8Array(n);
  const M = ok.stan.M;
  // suma składowych osi na kierunek siły (dysze w osi — ich liczba): pion w górę / w dół, bok w lewo / w prawo
  const e = [0, 0, 0];
  let gora = 0, dol = 0, lewo = 0, prawo = 0;
  for (const w of pion) { const c = Math.abs(kierunekDyszy(w, e)[2]); if (w.nz < 0) gora += c; else dol += c; }
  for (const w of bok) { const c = Math.abs(kierunekDyszy(w, e)[1]); if (w.ny < 0) lewo += c; else prawo += c; }
  const strafe = spec?.strafeAccel > 0 ? spec.strafeAccel : 0;
  let i = 0;
  const dodaj = (w, wPionie, sila) => {
    const px = w.x - com[0], py = w.y - com[1], pz = w.z - com[2];
    // płyta pod dyszą: najbliższy środek obiektu płyt (rama P0) — ta sama reguła co obraz dysz
    let o = -1, bd = Infinity;
    for (let j = 0; j < M.n; j++) {
      const qx = M.srodek[j * 3] - px, qy = M.srodek[j * 3 + 1] - py, qz = M.srodek[j * 3 + 2] - pz;
      const q = qx * qx + qy * qy + qz * qz;
      if (q < bd) { bd = q; o = j; }
    }
    m.plyta[i] = o; m.sila[i] = sila;
    momentDyszy([px, py, pz], kierunekDyszy(w, e), skosna(w), wPionie, m.tau, i * 3);
    i++;
  };
  // wydech w dół (nz < 0) pcha w górę; siła dyszy = masa × przyspieszenie pionu / suma składowych pionu tego kierunku
  for (const w of pion) dodaj(w, true, m.masa * PION.przysp / ((w.nz < 0 ? gora : dol) || 1));
  for (const w of bok) dodaj(w, false, m.masa * strafe / ((w.ny < 0 ? lewo : prawo) || 1));
  maksMomentow(m.tau, n, m.maks);
  m.zywa.fill(1);
  budzet(m, ok.model.bodies[0], 1, m.alfaPelne);
  return m;
}

/** Płyta dyszy przypięta i w ciele głównym (część odcięta — bez prądu z rdzenia; jak `obiektWKadlubie` wnętrzności). */
function plytaWKadlubie(ok, o) {
  if (o < 0) return true;
  if (ok.stan.stan[o] !== 0) return false;
  const M = ok.d.M, mod = ok.model;
  let gl = 0, wsz = 0;
  for (let j = 0, nr = M.nRozne[o]; j < nr; j++) {
    const c = mod.indeksCiala(M.rozne[o * MAX_MOC + j]);
    if (c < 0) continue;
    wsz++; if (c === 0) gl++;
  }
  return wsz === 0 || gl * 2 >= wsz;
}

/** Budżet osi z żywych dysz → out (przyspieszenie kątowe [rad/s²], 6 liczb). */
function budzet(m, b, mnoznik, out) {
  out.fill(0);
  const T = m.tau, S = m.sila, mx = m.maks;
  for (let i = 0; i < m.n; i++) {
    if (!m.zywa[i]) continue;
    for (let k = 0; k < 3; k++) {
      const t = T[i * 3 + k];
      if (t > 0 && pomaga(t, mx, k, 1)) out[2 * k] += S[i] * t;
      else if (t < 0 && pomaga(t, mx, k, -1)) out[2 * k + 1] -= S[i] * t;
    }
  }
  const I = b.invInertiaLocal;
  for (let k = 0; k < 3; k++) {
    const ii = I ? I[k * 4] : 0;      // (I⁻¹)ₖₖ — przekątna tensora odwrotnego (rama ciała)
    out[2 * k] *= ii * mnoznik; out[2 * k + 1] *= ii * mnoznik;
  }
  return out;
}

/**
 * Krok: żywe dysze i budżet osi okrętu `ok` (gracz). mnoznik — tryb TARCZE (moc przekierowana do pola) itp.
 * Okręt inny niż przygotowany — przygotowanie od nowa (reset sceny, nowy gracz).
 */
export function liczMoment(m, ok, spec, mnoznik = 1) {
  if (m.ok !== ok) przygotujMoment(m, ok, spec);
  let zywe = 0;
  for (let i = 0; i < m.n; i++) { const z = plytaWKadlubie(ok, m.plyta[i]) ? 1 : 0; m.zywa[i] = z; zywe += z; }
  m.zywe = zywe;
  budzet(m, ok.model.bodies[0], mnoznik, m.alfa);
  return m.alfa;
}
