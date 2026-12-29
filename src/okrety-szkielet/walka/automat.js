// NOWA GRA (kierowanie ogniem, decyzja użytkownika 2026-12-14) — AUTOMAT WIEŻ I CELE WSKAZANE (moduł czysty rdzenia: bez
// three, DOM i okna; liczony w workerze fizyki razem z `Walka`).
//
// Słowa użytkownika: „brakuje mi automatycznego strzelania — miałem tak wcześniej, że tempesty biły samodzielnie, ja waliłem
// z yamato. […] trzymając lewy ctrl mógłbym przejść w tryb namierzania celów (klikanie cele LPM) […] rakiety wywoływane —
// klikam rakiety = puszcza się salwa w targety. Nie ma targetów — to we wrogów w pobliżu.”
//
// GRUPA NA AUTOMACIE (`W.auto[grupa]`, rozkaz `autoGrup`): każda wieża sama wybiera cel (`celWiezy`) i strzela, gdy lufa
// w niego patrzy — ta sama wieża co spust ręczny i NPC (`Walka._wieze`: celowanie z wyprzedzeniem z prędkości względnej,
// zasięg po mnożniku `walka.lot(B)`, bramka zasięgu, linia ognia przez własny kadłub, blokada napędu, wrak milczy).
// WYBÓR CELU WIEŻY (co `AUTOMAT.odswiezS` i po zmianie listy; cel nieważny albo poza zasięgiem — od razu):
//   1. cele WSKAZANE (`W.wsk`, rozkaz `celeWskazane` — lista strony: namiar T / Tab pierwszy, potem kliknięte w trybie
//      namierzania) w KOLEJNOŚCI listy: pierwszy, który ta wieża sięga (zasięg po mnożniku, pochylenie w zakresie modelu,
//      linia ognia wolna) — ogień skupia się na pierwszym celu, wieże, które go nie sięgają, biorą następny;
//   2. bez wskazanych w zasięgu wieży — NAJBLIŻSZY WRÓG (`wrogAutomatu`: wroga strona z `strony.js`, okręt działa, AI
//      włączone — bierne kukły i neutralni tylko jako wskazani).
// SKUPIENIE OGNIA (`Walka.skupienie`, hologram celu): na wskazanym okręcie wieże i rakiety biją w jedną część (`czesci.js`), aż padnie.
// Punkt na kadłubie celu: losowy w środkowej części kadłuba (`punktSrodkaKadluba` — ten sam wzór co cel NPC w `mozg.js`),
// nowy przy każdym wyborze (ogień nie wybija jednej dziury).
// SALWA RAKIET (`salwaRakiet`, klawisz 3): gotowe wyrzutnie grupy RAKIETY dzielone po kolei (po jednej, w kółko) między cele
// wskazane w zasięgu rakiet po mnożniku, a bez nich — między wrogów w tym zasięgu (najbliżsi pierwsi); bez celów — nic.
// Wynik w `W.salwaNr` / `salwaCele` / `salwaWyrz` (migawka — strona pokazuje napis „brak celów”).
import { wrogie } from '../ai/strony.js';
import { liniaOgniaZajeta } from './celowanie.js';
import { RODZINY_WIEZ } from './bronie.js';

export const AUTOMAT = Object.freeze({
  maksWskazanych: 8,
  odswiezS: 0.5            // [s] wieża automatu wybiera cel od nowa (kolejność listy, bliższy wróg)
});

/** Wróg dla automatu i salwy bez wskazanych: wroga strona, okręt działa, AI włączone (bierne kukły — tylko wskazane). */
export function wrogAutomatu(sc, ok, o, duch) {
  if (o === ok || o === duch || !wrogie(ok.strona, o.strona)) return false;
  if (o !== sc.gracz && !o.dzialajacy) return false;
  if (o !== sc.gracz && !(o.ai && o.ai.wl)) return false;
  return !o.model.bodies[0].dead;
}

/** Cel wskazany ważny: okręt jest, działa (wrak spada z listy strony) i jego ciało główne żyje. */
export function wskazanyWazny(sc, o, duch) {
  if (!o || o === duch) return false;
  if (o !== sc.gracz && !o.dzialajacy) return false;
  return !o.model.bodies[0].dead;
}

/**
 * Punkt w środkowej części kadłuba celu (rama M ≈ P0 mapy: ± 30% długości, ± 20% szerokości, pół wysokości) + błąd
 * (`blad` j. — cel NPC: celność × odległość; automat gracza: 0). Kolejność losowań stała (NPC — bit w bit jak dawniej).
 */
export function punktSrodkaKadluba(ob, L, blad, out) {
  const cx = (ob.x0 + ob.x1) / 2, cy = (ob.y0 + ob.y1) / 2, cz = (ob.z0 + ob.z1) / 2;
  out[0] = cx + (L() * 2 - 1) * 0.3 * (ob.x1 - ob.x0) + (L() * 2 - 1) * blad;
  out[1] = cy + (L() * 2 - 1) * 0.2 * (ob.y1 - ob.y0) + (L() * 2 - 1) * blad;
  out[2] = cz + (L() * 2 - 1) * 0.5 * blad;
  return out;
}

/**
 * PUNKT CELU RAKIETY W KADŁUBIE: punkt A[o..o+2] (rama M celu ≈ P0 mapy) → out[0..2] w KOLUMNIE KADŁUBA: x, y bez zmian, gdy
 * pod nim jest kadłub (mapa wysokości `d.mapa`), inaczej przesunięte ku środkowi obrysu (½, ¼, 0); z — pół drogi między dnem
 * a pokładem tej kolumny. Rakieta ma zapalnik na punkcie celu (`_parRakiety`, 2 j.): punkt na pół wysokości OBRYSU
 * (`punktSrodkaKadluba`) leżał nad pokładem tam, gdzie kadłub jest niższy niż nadbudówki (Atlas: ~35% punktów) — rakieta
 * dolatywała do punktu w powietrzu i wybuchała obok kadłuba. Wieże i NPC celują dalej w punkt z `punktSrodkaKadluba`
 * (pocisk leci przez punkt dalej). Bez mapy — punkt bez zmian.
 */
export function punktWKolumnie(ob, mapa, A, o, out) {
  out[0] = A[o]; out[1] = A[o + 1]; out[2] = A[o + 2];
  if (!mapa) return out;
  const cx = (ob.x0 + ob.x1) / 2, cy = (ob.y0 + ob.y1) / 2;
  for (let k = 0; k < 4; k++) {
    const s = k === 3 ? 0 : 1 / (1 << k);
    const x = cx + (A[o] - cx) * s, y = cy + (A[o + 1] - cy) * s;
    const ix = Math.round((x - mapa.x0) / mapa.cell), iy = Math.round((y - mapa.y0) / mapa.cell);
    if (ix < 0 || iy < 0 || ix >= mapa.W || iy >= mapa.H) continue;
    const p = iy * mapa.W + ix;
    if (mapa.top[p] > -1e30) { out[0] = x; out[1] = y; out[2] = (mapa.top[p] + mapa.bot[p]) / 2; return out; }
  }
  return out;
}

const _c = new Float64Array(3), _q = new Float64Array(3), _s = new Float64Array(3), _w = new Float64Array(3), _o = new Float64Array(3);

/**
 * Czy wieża (czop P, osie M — `ramaWiezy`) sięga punktu świata T [3]: odległość ≤ zasięg po mnożniku, pochylenie
 * w zakresie modelu, linia od wylotu (czop + wysokość lufy w osi „góra” wieży) do punktu nie idzie przez własny kadłub.
 * Punkty w tablicach (bez liczb w argumentach — gorąca pętla).
 */
export function wiezaSiega(ok, w, zasieg, P, M, T) {
  const ex = T[0] - P[0], ey = T[1] - P[1], ez = T[2] - P[2];
  if (ex * ex + ey * ey + ez * ez > zasieg * zasieg) return false;
  const R = w.rodzina ? RODZINY_WIEZ[w.rodzina] : null;
  let hz = 4;
  if (R) {
    const lx = M[0] * ex + M[3] * ey + M[6] * ez, ly = M[1] * ex + M[4] * ey + M[7] * ez, lz = M[2] * ex + M[5] * ey + M[8] * ez;
    const h = Math.max(1, Math.sqrt(lx * lx + ly * ly) - R.t[0] * w.skala);
    const p = Math.atan2(lz - R.t[1] * w.skala, h);
    if (p < R.katMin || p > R.katMax) return false;
    hz = R.t[1] * w.skala + 4;
  }
  // wylot: czop + hz w osi „góra” wieży (kolumna 2 M)
  _w[0] = P[0] + M[2] * hz; _w[1] = P[1] + M[5] * hz; _w[2] = P[2] + M[8] * hz;
  ok.model.doRamyT(_w, 0, _o); ok.model.doRamyT(T, 0, _q);
  return !(ok.d.mapa && liniaOgniaZajeta(ok.d.mapa, _o, _q));
}

/**
 * Cel wieży i automatu: okręt (cel wskazany w kolejności listy albo najbliższy wróg), który ta wieża sięga; punkt na
 * kadłubie → `W.celL[i*3..]`, id → `W.celA[i]`. Zwraca okręt albo null. `walka` — `Walka` (okręty, lot broni, los).
 */
export function wybierzCelWiezy(walka, ok, W, i, B, P, M, duch) {
  const sc = walka.sc, w = W.def[i], zas = walka.lot(B).zasieg;
  const lok = W.celL, o3 = i * 3;
  // 1. wskazane w kolejności listy (punkt — środek kadłuba: sprawdzenie; strzał — losowy punkt środkowej części)
  for (let k = 0; k < W.nWsk; k++) {
    const t = walka.okretId(W.wsk[k]);
    if (!t || t === ok || !wskazanyWazny(sc, t, duch)) continue;
    // skupienie ognia: wieża, która sięga wskazanej części, bije dokładnie w nią, reszta w kadłub jak dotąd
    if (t.id === W.skupCel) {
      t.model.zRamyT(W.skupP, 0, _s);
      if (wiezaSiega(ok, w, zas, P, M, _s)) {
        lok[o3] = W.skupP[0]; lok[o3 + 1] = W.skupP[1]; lok[o3 + 2] = W.skupP[2];
        W.celA[i] = t.id; W.celNowy[i] = 1;
        return t;
      }
    }
    if (!siegaKadluba(ok, w, zas, P, M, t)) continue;
    return ustawCel(walka, W, i, t, lok, o3);
  }
  // 2. najbliższy wróg w zasięgu wieży
  const L = sc.okrety;
  let best = null, bestD = Infinity;
  for (let k = 0; k < L.length; k++) {
    const t = L[k];
    if (!wrogAutomatu(sc, ok, t, duch)) continue;
    const q = t.model.bodies[0].pos, dx = q.x - P[0], dy = q.y - P[1], dz = q.z - P[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= bestD) continue;
    if (!siegaKadluba(ok, w, zas, P, M, t)) continue;
    best = t; bestD = d2;
  }
  if (best) return ustawCel(walka, W, i, best, lok, o3);
  W.celA[i] = -1;
  return null;
}

// środek kadłuba celu (rama M) w świecie — sprawdzenie zasięgu, pochylenia i linii ognia
function siegaKadluba(ok, w, zas, P, M, t) {
  const ob = t.d.obrys;
  _c[0] = (ob.x0 + ob.x1) / 2; _c[1] = (ob.y0 + ob.y1) / 2; _c[2] = (ob.z0 + ob.z1) / 2;
  t.model.zRamyT(_c, 0, _s);
  return wiezaSiega(ok, w, zas, P, M, _s);
}

function ustawCel(walka, W, i, t, lok, o3) {
  if (W.celA[i] !== t.id || W.celNowy[i]) {
    punktSrodkaKadluba(t.d.obrys, walka.los, 0, _q);
    lok[o3] = _q[0]; lok[o3 + 1] = _q[1]; lok[o3 + 2] = _q[2];
    W.celNowy[i] = 0;
  }
  W.celA[i] = t.id;
  return t;
}

/**
 * Cele salwy rakiet okrętu → `out` (id, kolejność przydziału): wskazane w zasięgu `zasieg` (kolejność listy), bez nich —
 * wrogowie w tym zasięgu (bliżsi pierwsi). Zwraca liczbę celów. Bez alokacji (out — Int32Array).
 */
export function celeSalwy(walka, ok, W, zasieg, duch, out, _d) {
  const sc = walka.sc, p = ok.model.bodies[0].pos, R2 = zasieg * zasieg;
  let n = 0;
  for (let k = 0; k < W.nWsk && n < out.length; k++) {
    const t = walka.okretId(W.wsk[k]);
    if (!t || t === ok || !wskazanyWazny(sc, t, duch)) continue;
    const q = t.model.bodies[0].pos, dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
    if (dx * dx + dy * dy + dz * dz <= R2) out[n++] = t.id;
  }
  if (n) return n;
  const L = sc.okrety;
  for (let k = 0; k < L.length; k++) {
    const t = L[k];
    if (!wrogAutomatu(sc, ok, t, duch)) continue;
    const q = t.model.bodies[0].pos, dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > R2) continue;
    // wstawianie posortowane po odległości (kilka okrętów)
    let j;
    if (n < out.length) j = n++;
    else { j = n - 1; if (d2 >= _d[j]) continue; }
    while (j > 0 && _d[j - 1] > d2) { out[j] = out[j - 1]; _d[j] = _d[j - 1]; j--; }
    out[j] = t.id; _d[j] = d2;
  }
  return n;
}
