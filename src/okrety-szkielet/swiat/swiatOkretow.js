// NOWA GRA (krok 3) — ŚWIAT OKRĘTÓW: okręty dodawane i usuwane w biegu, pary styku z siatki (moduł czysty: bez three,
// DOM i okna). `ScenaSzkieletu` woła stąd tylko funkcje (reset, krok, rozkazy) — logika świata mieszka tutaj.
//
// TOŻSAMOŚĆ: każdy okręt ma `id` (liczba, rośnie; reset numeruje od 1: gracz, potem kukły w kolejności). Kolejność
// `sc.okrety` = kolejność id — migawka i lustro idą po indeksach, a dodanie / usunięcie to rozkaz wykonywany PO KOLEI
// w workerze i (te same argumenty) w lustrze strony — oba mają tę samą listę.
// DODANIE (`dodajOkret(sc, klucz, miejsce)`): okręt z danych modelu w bieżącym wariancie szkieletu, ziarno z id (okręty
// resetu zachowują dawne ziarna — bez zmian zachowania dema), poza i prędkość z `miejsce`, tryb kukły sceny; dopisany do
// brył odłamków. Pary styku z nim powstają, gdy podejdzie (niżej). Lustro (`sc.lustro`) buduje okręt bez punktów styku
// (styk liczy tylko worker — o ~2 ms taniej na stronie).
// STRONA I AI (krok 5): `miejsce.strona` ('tn' | 'piraci' | 'neutralny'; bez — strona modelu), `miejsce.ai` (true — okręt
// z pilotem i mózgiem od razu). Mózgi celujące w usunięty okręt tracą cel przy najbliższej decyzji (cel po id).
// USUNIĘCIE (`usunOkret(sc, id)`): gracz zostaje; okręt znika z list, par, brył odłamków i kolejki rozpadów silnika.
// PARY STYKU (`aktualizujPary`, raz na krok, przed krokiem silnika): siatka w rzucie XY (komórka `SWIAT_OKRETOW.komorka`)
// z pudłami okrętów (wszystkie żywe ciała: pos ± promień — odcięte części też), para powstaje, gdy pudła z zapasem
// `zapas` się nakładają, znika, gdy odstęp przekroczy `zapasUsun` (histereza). Lista par posortowana kluczem (id A < id B)
// — kolejność kroku styku deterministyczna. Para daleko i tak nic nie robi w kroku (kule ciał głównych i części poza
// zasięgiem), więc wynik jak przy „każda para z każdą”; koszt rośnie z liczbą BLISKICH par, nie z kwadratem okrętów.
import { OkretSzkieletu } from '../scena.js';
import { StykOkretow } from '../fizyka/stykOkretow.js';
import { createDriveTransmission } from '../../game/flight/driveTransmission.js';
import { stabilizatorModelu, MODELE_SZKIELETU } from '../modele.js';
import { miejscePrzyRingu } from '../ring/miejsce.js';

export const SWIAT_OKRETOW = Object.freeze({ komorka: 2048, zapas: 1200, zapasUsun: 2000, maksKomorek: 1024 });

const kluczPary = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a);

/** Pudło okrętu w świecie (wszystkie żywe ciała) → B[6]. */
export function pudloOkretu(ok, B) {
  B[0] = B[1] = B[2] = Infinity; B[3] = B[4] = B[5] = -Infinity;
  const L = ok.model.bodies;
  for (let i = 0; i < L.length; i++) {
    const b = L[i];
    if (b.dead) continue;
    const r = b.radius || 50, p = b.pos;
    if (p.x - r < B[0]) B[0] = p.x - r; if (p.y - r < B[1]) B[1] = p.y - r; if (p.z - r < B[2]) B[2] = p.z - r;
    if (p.x + r > B[3]) B[3] = p.x + r; if (p.y + r > B[4]) B[4] = p.y + r; if (p.z + r > B[5]) B[5] = p.z + r;
  }
  return B;
}

/** Nowa para styku z bieżącymi ustawieniami sceny (wgryzanie, sprężystość). */
export function nowaPara(sc, A, B) {
  if (A.id > B.id) { const t = A; A = B; B = t; }
  const p = { A, B, klucz: kluczPary(A.id, B.id), styk: new StykOkretow(A.styk, B.styk, A.d.objetosc, B.d.objetosc) };
  sc._ustawPare(p);
  return p;
}

/** Reset: id od 1 w kolejności `sc.okrety`, pary — od zera (powstaną w pierwszym kroku). */
export function resetSwiata(sc) {
  let id = 1;
  for (const ok of sc.okrety) ok.id = id++;
  sc._nastId = id;
  sc._paryMapa = new Map();
  sc.pary = [];
  sc._pudla = new Map();
  if (!sc.lustro) aktualizujPary(sc);
}

const _siatka = new Map(), _pula = [], _wielkie = [];

/** Nowa para, gdy pudła z zapasem się nakładają → true. */
function zblizone(sc, A, B) {
  const M = sc._paryMapa, key = kluczPary(A.id, B.id);
  if (M.has(key)) return false;
  const Z = SWIAT_OKRETOW.zapas, pa = sc._pudla.get(A), pb = sc._pudla.get(B);
  if (pa[0] - Z > pb[3] || pb[0] - Z > pa[3] || pa[1] - Z > pb[4] || pb[1] - Z > pa[4] || pa[2] - Z > pb[5] || pb[2] - Z > pa[5]) return false;
  M.set(key, nowaPara(sc, A, B));
  return true;
}

/** Pary styku z siatki (przed krokiem silnika; worker). */
export function aktualizujPary(sc) {
  if (sc.lustro) return;
  const L = sc.okrety, C = SWIAT_OKRETOW.komorka, Z = SWIAT_OKRETOW.zapas;
  const P = sc._pudla;
  for (const ok of L) { let B = P.get(ok); if (!B) P.set(ok, B = new Float64Array(6)); pudloOkretu(ok, B); }
  // siatka: okręt w komórkach swojego pudła (+ zapas)
  for (const v of _siatka.values()) { v.length = 0; _pula.push(v); }
  _siatka.clear(); _wielkie.length = 0;
  for (let k = 0; k < L.length; k++) {
    const B = P.get(L[k]);
    if (!(B[3] >= B[0])) continue;
    const i0 = Math.floor((B[0] - Z) / C), i1 = Math.floor((B[3] + Z) / C), j0 = Math.floor((B[1] - Z) / C), j1 = Math.floor((B[4] + Z) / C);
    // Część oderwana w biegu po torze leci 30 km/s, więc pudło okrętu rośnie bez końca, a siatka z jego kwadratem
    // (po minucie setki tysięcy komórek na krok). Taki okręt idzie w pary z każdym, bez siatki.
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > SWIAT_OKRETOW.maksKomorek) { _wielkie.push(k); continue; }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i * 1048576 + j;
      let v = _siatka.get(key);
      if (!v) { v = _pula.pop() || []; _siatka.set(key, v); }
      v.push(k);
    }
  }
  const M = sc._paryMapa;
  let zmiana = false;
  for (const v of _siatka.values()) {
    for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) {
      if (zblizone(sc, L[v[a]], L[v[b]])) zmiana = true;
    }
  }
  for (const k of _wielkie) for (let b = 0; b < L.length; b++) if (b !== k && zblizone(sc, L[k], L[b])) zmiana = true;
  // pary rozjechane poza histerezę
  const U = SWIAT_OKRETOW.zapasUsun;
  for (const [key, p] of M) {
    const pa = P.get(p.A), pb = P.get(p.B);
    if (!pa || !pb) { M.delete(key); zmiana = true; continue; }
    if (pa[0] - U > pb[3] || pb[0] - U > pa[3] || pa[1] - U > pb[4] || pb[1] - U > pa[4] || pa[2] - U > pb[5] || pb[2] - U > pa[5]) { M.delete(key); zmiana = true; }
  }
  if (zmiana) sc.pary = [...M.values()].sort((x, y) => x.klucz - y.klucz);
}

/**
 * Okręt w biegu: klucz modelu, miejsce { x, y, z (początek modelu, układ fizyki), kurs [rad], vx, vy, vz, dzialajacy }.
 * Zwraca id albo null (brak modelu).
 */
export function dodajOkret(sc, klucz, m = {}) {
  if (!sc.modele[klucz]) return null;
  const d = sc.dane(klucz);
  // przy ringu miejsce z rozkazu bywa w ścianie albo w mieście: worker bierze najbliższe wolne, lustro dostaje pozę z migawki
  if (!sc.lustro && sc.ring) m = miejscePrzyRingu(sc.ring, d, m, sc.okrety.map((o) => { const p = o.model.bodies[0].pos; return { x: p.x, y: p.y, z: p.z, r: o.d.promien }; }));
  const id = sc._nastId++;
  const ok = new OkretSzkieletu(d, sc.stezenia, sc.cfg, 0x5eed + id * 7919, { lustro: !!sc.lustro, sufitBelek: sc.sufitBelek ? sc.sufitBelek() : 0 });
  ok.id = id;
  ok.ustawPoze(+m.x || 0, +m.y || 0, +m.z || 0, +m.kurs || 0, +m.vx || 0, +m.vy || 0, +m.vz || 0);
  ok.spec = createDriveTransmission({ hullClass: MODELE_SZKIELETU[klucz]?.naped || 'battleship' }).flightSpec;
  ok.mnoznikStab = stabilizatorModelu(klucz);
  const dz = m.dzialajacy !== undefined ? !!m.dzialajacy : sc.trybKukiel === 'dzialajace';
  ok.dzialajacy = dz; ok.wrakPowod = dz ? null : 'tryb: wraki';
  sc.kukly.push(ok);
  sc.okrety.push(ok);
  // strona (jawna albo z modelu) i AI okrętu (krok 5 — `ai/ai.js`); lustro robi to samo z tymi samymi argumentami
  if (sc.ai) { sc.ai.nadajStrone(ok, m.strona); if (m.ai) sc.ai.wlacz(ok, true); }
  if (!sc.lustro) sc.ring?.przygotuj(ok);
  if (sc.bryly?.dodaj) sc.bryly.dodaj({ model: ok.model, mapa: d.mapa, V: d.objetosc, obrys: d.obrys, stan: ok.stan, trafienia: d.glb.trafienia });
  return id;
}

/** Usunięcie okrętu (nie gracza) → true / false. */
export function usunOkret(sc, id) {
  const ok = sc.okrety.find((o) => o.id === id);
  if (!ok || ok === sc.gracz) return false;
  sc.okrety.splice(sc.okrety.indexOf(ok), 1);
  const k = sc.kukly.indexOf(ok); if (k >= 0) sc.kukly.splice(k, 1);
  odepnijOkret(sc, ok);
  return true;
}

/** Usunięcie powiązań także przy wymianie kadłuba gracza pod tym samym id. */
export function odepnijOkret(sc, ok) {
  if (sc._paryMapa) for (const [key, p] of sc._paryMapa) if (p.A === ok || p.B === ok) sc._paryMapa.delete(key);
  sc.pary = sc.pary.filter((p) => p.A !== ok && p.B !== ok);
  sc._pudla?.delete(ok);
  if (sc.bryly?.usun) sc.bryly.usun(ok.model);
  // kolejka rozpadów silnika (wspólna) — bez ciał usuniętego okrętu
  const q = ok.model.D.splitQueue;
  for (let i = q.length - 1; i >= 0; i--) if (ok.model.bodies.includes(q[i])) q.splice(i, 1);
  sc.walka?.usunietoOkret(ok);
}
