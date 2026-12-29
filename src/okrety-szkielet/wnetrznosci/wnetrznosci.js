// NOWA GRA — „WNĘTRZNOŚCI” OKRĘTU W RDZENIU (moduł czysty: bez three, DOM i okna; liczony w workerze fizyki razem
// z `ScenaSzkieletu` — `sc.wnetrznosci`). Słowa użytkownika (2026-12-14): „»wnętrzności« statków — rdzeń, silniki oraz
// dym (ten co był wcześniej, jak statek ginął)”, „tak z urwanym stanowiskiem broni, ale bez prądu z rdzenia”.
//
// OKRĘT ŻYWY = gracz niezniszczony albo NPC działający (`zywy`). Rdzeń, wyrwy i stanowiska dotyczą tylko żywych: okręt
// ginie RAZ (wrak po rozpadzie nie wybucha już reaktorem — rozstrzygnięcie sesji prowadzącej 12-14), wrak z trybu „wraki”
// albo rozbity przed włączeniem przełącznika też nie.
//
// KADŁUB: utrata wytrzymałości belek i płyt może wyłączyć okręt z walki także z całym reaktorem (`ocenKadlub`).
// RDZEŃ REAKTORA: komora w środku kadłuba (`dane.js`: miejsce, promień, wytrzymałość na model). Środek komory to środek
// BIEŻĄCYCH belek komory (rama M); komora, której belki w większości nie należą do ciała głównego (kadłub pękł, reaktor
// w odpływającej części), jest nietrafialna — okręt i tak ginie przez rozpad. Niszczy ją to, co naprawdę do niej dochodzi:
//  - pocisk / wiązka: energia, która przeszła przez trafioną płytę I przez belki szkieletu na torze PRZED komorą
//    (`belkiStrzalu` z `tRdzen` — ta sama pamięć HP belek), gdy tor przecina kulę komory;
//  - wybuch (rakieta): obrażenia wybuchu × `wybuchUdzial` z zanikiem odległości punkt trafienia → brzeg komory, MINUS HP
//    belek szkieletu na odcinku punkt trafienia → środek komory (`_przezSzkielet` — bez cięcia, tylko droga); liczone
//    RAZ: większe z energii toru i energii wybuchu. Cruise ma tylko falę osłabioną przez `falaWewnatrz`.
//  - taran i cięcie szkieletu: zerwane ≥ `komoraZerwane` belek komory.
// Zniszczony rdzeń = okręt ginie OD RAZU (wrak, powód „rdzeń reaktora”) + WYBUCH REAKTORA: FALA w `falaKroki` krokach od
// środka (belki w promieniu max(3,2 r, pół szerokości) pękają z zanikiem, płyty i części w × `plytyPromien` odlatują od
// komory jako płyty, węzły — pchnięcie promieniste w pierwszym kroku). Rozłożenie na kroki dzieli koszt zerwania setek
// belek i rozpadu ciał (`processSplits`) zamiast jednego kroku 10–15 ms.
//
// SILNIKI: część `czesc__silnik` oderwana, rozbita albo na odciętej części = jej ciąg znika. Ciąg główny, wsteczny
// i hamulec okrętu × udział żywych (waga — masa części), moment z niesymetrii (ramię w Y) z sufitem poniżej mocy sterów
// (`lot.js`), obrót sterami × (`obrotZSilnikow` + reszta × udział). Udział < `progNapedu` — automat napędu gracza nie
// startuje skoku ani hipercruise'u (`wpiecie.js`). Gracz i NPC (pilot AI ten sam model lotu).
//
// ŚMIERĆ OKRĘTU (każdy powód): zdarzenie kroku dla obrazu — `RDZEN` albo `SMIERC` (rozpad). Gracz też ginie:
// `ok.zniszczony` — scena gasi jego lot, dysze i napęd, broń zablokowana, AI go nie celuje. Wrak milknie i dryfuje.
//
// ZDARZENIA kroku (Float64Array, `ZD_WN` liczb, świat fizyki) idą migawką (`zbierzWnetrznosci` — tylko przy zmianie stanu
// albo zdarzeniach); obraz nie zmienia wyniku. Bez alokacji w kroku (tablice per okręt raz; impulsy na maskach belek).
// Wyłączone (`wl` = false, domyślnie w rdzeniu — testy, demo, narzędzia bez rozkazu): jak przed wnętrznościami.
import { wnetrznosciModelu } from './dane.js';
import { PRZEDZIALY, PowietrzeOkretu, przedzialyModelu } from './przedzialy.js';
import { DT } from '../stale.js';
import { POWROT } from '../plyty/powrotFali.js';
import { hpBelki, STROJ_BELEK_BRONI } from '../plyty/bronBelki.js';
import { PRZYCZYNA, MAX_MOC } from '../plyty/mocowania.js';
import { POZA_FLOAT } from '../plyty/plyty.js';
export { wnetrznosciModelu, RDZENIE_MODELI } from './dane.js';

export const WNETRZNOSCI = Object.freeze({
  // Granice samodzielne. Uszkodzenia obu warstw zużywają ten sam zapas nośności.
  utrataSzkieletu: 0.20,     // ubytek wytrzymałości widocznych belek przy całym poszyciu
  utrataPoszycia: 2 / 3,    // ubytek wytrzymałości płyt przy całym szkielecie
  komoraZerwane: 0.5,       // udział zerwanych belek komory → rdzeń zniszczony (taran, cięcie szkieletu)
  wybuchUdzial: 0.6,        // część obrażeń wybuchu rakiety, która dochodzi do komory (z zanikiem, minus szkielet)
  // wybuch reaktora (symulacja)
  wybuchPromien: 3.2,       // × r komory — belki pękają z zanikiem (1 − d / R)²
  wybuchSzerokosc: 1.0,     // × pół szerokości kadłuba (większe z dwóch)
  wybuchEnergia: 30000,     // energia wybuchu belek w środku (× twardość okrętu; zanik (1 − d / R)²)
  plytyPromien: 0.65,       // × promień wybuchu — płyty i części odrywają się (dalej zostają na szkielecie)
  plytyV: Object.freeze([45, 160]),   // [j/s] kopnięcie płyty przy brzegu i przy komorze
  wezlyDv: 140,             // [j/s] pchnięcie węzłów przy komorze (zanik f²)
  rdzenZwloka: 1.8,         // [s] łamanie okrętów: przebity rdzeń iskrzy tyle, zanim wybuchnie (po cięciu — od jego końca)
  rdzenNajpozniej: 5,       // [s] najdłużej od przebicia
  mocPoCieciu: 0.22,        // część energii wybuchu, gdy okręt już przecięto: odrzuca połówki zamiast je mielić
  falaKroki: 3,             // wybuch reaktora jako fala od środka: pasma promienia w kolejnych krokach
  odlamkiZderzeniaS: 6,     // [s] płyty w locie zderzają się tyle od ostatniego zdarzenia lotu, potem leci sam obraz (koszt)
  // silniki
  obrotZSilnikow: 0.4,      // część zdolności obrotu, którą niosą silniki główne (wektorowanie dysz)
  momentK: 2.5,             // moment z niesymetrii: α = a · ramię / (L² / 12) × momentK
  momentMaks: 0.8,          // α ≤ min(tyle, 0,9 · mnożnik obrotu) × przyspieszenie obrotu tabeli — stery zawsze przeważają
  znosK: 0.6,               // znos w bok: ułamek ciągu = ramię / pół szerokości kadłuba × znosK
  progNapedu: 0.3,          // udział ciągu poniżej — bez skoku i hipercruise'u (gracz; rozstrzygnięcie prowadzącej 12-14)
  // zdarzenia
  maksZdarzen: 256,
  silnikOdstep: 0.25,       // [s] najmniej między zdarzeniami silnika jednego okrętu (wiele części jednej dyszy)
  // ROZSZCZELNIENIE (etap 2): płyta oderwana nad wnętrzem kadłuba → upust powietrza z wyrwy (obraz). Bez modelu
  // ciśnienia i przedziałów: zapas powietrza okrętu (1) maleje o `wyrwaKoszt` na wyrwę; limity na okręt i na czas.
  wyrwaKoszt: 0.15,         // zapas powietrza na jedną wyrwę (≈ 6–7 wyrw do pustego okrętu)
  wyrwyNaraz: 2,            // najwięcej czynnych wyrw okrętu (upust trwa ~`wyrwaCzas` s)
  wyrwyRazem: 6,            // najwięcej czynnych wyrw wszystkich okrętów (bitwa nie zamienia się w mgłę)
  wyrwaCzas: 7,             // [s] czas upustu (zgodny z obrazem: `DAMAGE_LOOK.ventTime` ≈ 6,5 s × wielkość)
  wyrwaOdstep: 1.5,         // [s] najmniej między wyrwami jednego okrętu
  wyrwyNaKrok: 2,           // najwięcej wyrw w jednym kroku (wszystkie okręty)
  wyrwaWnetrze: 14,         // [j.] grubość kadłuba pod płytą (mapa wysokości), od której płyta zamyka wnętrze
  // URWANE STANOWISKO (etap 2): wieża zniszczona albo oderwana z gniazdem → wtórny wybuch zawartości (obraz) i mały impuls
  // w symulacji (płyty i belki w promieniu wokół gniazda)
  stanowiskoOdstep: 0.4,    // [s] najmniej między stanowiskami jednego okrętu
  stanowiskoPromien: 22,    // [j.] promień impulsu przy skali wieży 1 (× skala, ≥ 12)
  stanowiskoEnergia: 900,   // energia belek w środku (× twardość)
  stanowiskoV: Object.freeze([20, 70]),   // [j/s] kopnięcie płyt
  // ROZBICIE O GRUNT w zderzeniach „kruchych” (`ScenaSzkieletu.zderzenia`): reaktor nie wybucha w chwili, gdy dziób dotknie
  // gruntu (środek kadłuba bywa wtedy kilkaset metrów nad ziemią), tylko gdy komora do niego DOJDZIE — albo pęknie
  // (≥ `komoraZerwane` belek), albo minie czas dolotu z prędkości uderzenia × `gruntDolot` + `gruntZapas`
  gruntDolot: 1.2,          // × (wysokość komory nad gruntem w chwili uderzenia / prędkość uderzenia)
  gruntZapas: 0.15,         // [s]
  gruntNajpozniej: 2.5,     // [s] sufit oczekiwania na wybuch
  // udar pierwszego styku przy rozbiciu „kruchym”: promień [m] = min(sufit, podstawa + k · prędkość), sufit energii belek
  gruntUdar: Object.freeze([110, 220, 0.5, 12000])
});

/** Rodzaje zdarzeń (pole 0 rekordu). */
export const TYP_WN = Object.freeze({ RDZEN: 1, SMIERC: 2, SILNIK: 3, WYRWA: 4, STANOWISKO: 5, OTWOR: 6, PEKNIECIE: 7 });
/** Rekord zdarzenia: typ, okręt, punkt (3), prędkość okrętu (3), rozmiar, kierunek (3) — świat fizyki; ciśnienie za otworem, numer
 * przedziału (−1 — okręt bez przedziałów) i obiektu płyt, zapas. OTWOR — stłuczona szyba albo oderwana blacha przedziału. PEKNIECIE — kadłub
 * pęka albo wybucha w środku podczas spadania na planetę (`../spadanie.js`), rozmiar to promień wybuchu. */
export const ZD_WN = 16;
/** Stan okrętu w migawce: hp rdzenia (ułamek), rdzeń zniszczony, udział ciągu, żywe silniki, wszystkie, powietrze, zniszczony, kadłub. */
export const STAN_WN = 8;

const _p = [0, 0, 0], _c = [0, 0, 0];
const _wynik = { belki: 0, plyty: 0 };

/**
 * Rodzaj zawartości stanowiska (obraz urwanego stanowiska — `HP_KIND` efektów zniszczeń): 0 — naboje (KINETIC), 1 — ogniwa
 * (ENERGY), 2 — rakiety (ROCKET). Kategorie karty: rakiety → 2; plazma, wiązki → 1; szyny (Tempest: pociski z magazynu),
 * działka, CIWS i reszta → 0 (decyzja sesji wnętrzności 12-14: szyna strzela nabojami — w grze są wszystkie trzy odmiany).
 */
export function rodzajStanowiska(B) {
  const k = B && B.kategoria;
  if (k === 'rocket' || k === 'torpedo' || k === 'missile') return 2;
  if (k === 'plasma' || k === 'beam' || k === 'superweapon') return 1;
  return 0;
}

/** Okręt żywy: gracz niezniszczony albo NPC działający (wrak — nie). */
export function zywy(sc, ok) { return ok === sc.gracz ? !ok.zniszczony : (ok.dzialajacy && !ok.zniszczony); }

/** Stan wnętrzności okrętu (raz na okręt, leniwie — tablice bez alokacji w kroku). */
function stanOkretu(ok) {
  const W = wnetrznosciModelu(ok.d, ok.sz, ok.model.P0);
  const n = W.silniki.n, m = ok.sz.a.length;
  return {
    W, hp: W.rdzen.hp * 1, hpMax: W.rdzen.hp * 1, rdzenZniszczony: false,
    trafiona: W,                 // komora ostatniego trafienia (okręt z dwoma reaktorami): z niej wychodzi wybuch
    kadlub: 1, kadlubBrudny: true, zerwane: 0, oderwane: 0, wersjaCial: -1,
    silZyje: new Uint8Array(n).fill(1), silZywe: n, udzial: 1, ramie: 0, znos: 0, silnikT: -1e9,
    powietrze: 1, przedzialy: przedzialyModelu(ok.d) ? new PowietrzeOkretu(przedzialyModelu(ok.d)) : null,
    // wyrwy: chwile końca czynnych upustów (najwięcej `wyrwyNaraz`), ostatnia wyrwa; ostatnie stanowisko
    wyrwyDo: new Float64Array(WNETRZNOSCI.wyrwyNaraz), wyrwaT: -1e9, stanowiskoT: -1e9, wyrwy: 0, stanowiska: 0,
    // impulsy bez alokacji: maska belek do zerwania (szkielet okrętu)
    maska: new Uint8Array(m),
    // fala wybuchu reaktora: następne pasmo (−1 — brak), środek, promienie, energia
    falaK: -1, falaC: new Float64Array(3), falaR: 0, falaRp: 0,
    // rozbicie o grunt („kruche”): chwila, do której reaktor wybuchnie najpóźniej (−1 — nie czeka)
    gruntDo: -1,
    // przebity rdzeń albo śmierć w trakcie cięcia: chwila wybuchu (−1 — nic nie czeka), początek, czy pękła komora, moc fali
    krytDo: -1, krytOd: 0, rdzenPekl: false, falaMoc: 1
  };
}

/** Obiekt płyt przypięty i w ciele głównym (jak wieża: `walka.js` `_zyje`). */
export function obiektWKadlubie(ok, o) {
  if (ok.stan.stan[o] !== 0) return false;
  const M = ok.d.M, m = ok.model;
  let gl = 0, wsz = 0;
  for (let j = 0, nr = M.nRozne[o]; j < nr; j++) { const k = M.rozne[o * MAX_MOC + j]; const c = m.indeksCiala(k); if (c < 0) continue; wsz++; if (c === 0) gl++; }
  return wsz > 0 && gl * 2 >= wsz;
}

// AGENT: Zapas nośności kadłuba wynika z fizycznych uszkodzeń. Gruba wręga waży więcej niż
// cienki łącznik. Odcięty fragment nie podtrzymuje okrętu, a dalszy ostrzał tego fragmentu
// nie odbiera mu wytrzymałości drugi raz. Pomijamy osprzęt i niewidoczne stężenia płyt.
function ocenKadlub(ok, s) {
  const { model, sz, stan: st, hpBelek, zerw } = ok;
  if (!s.kadlubBrudny && !ok.wymusBelki && s.zerwane === ok.zerwLicz &&
      s.oderwane === st.licz.oderwane && s.wersjaCial === model.wersjaCial) return;
  s.kadlubBrudny = false;
  s.zerwane = ok.zerwLicz;
  s.oderwane = st.licz.oderwane;
  s.wersjaCial = model.wersjaCial;
  const podzielony = model.bodies.length > 1, tw = ok.d.twardosc || 1;
  let belki = 0, ubytekBelek = 0, plyty = 0, ubytekPlyt = 0;
  for (let e = 0; e < sz.a.length; e++) {
    if (sz.niewid && sz.niewid[e]) continue;
    const hp = hpBelki(sz, e, tw);
    belki += hp;
    if (zerw[e] || (podzielony && model.indeksCiala(sz.a[e]) !== 0)) ubytekBelek += hp;
    else if (hpBelek && Number.isFinite(hpBelek[e])) ubytekBelek += Math.max(0, hp - hpBelek[e]);
  }
  for (let o = 0; o < st.n; o++) {
    if (st.M.typ[o] !== 0) continue;
    const hp = st.hpMax[o];
    plyty += hp;
    if (st.stan[o] !== 0 || (podzielony && !obiektWKadlubie(ok, o))) ubytekPlyt += hp;
    else ubytekPlyt += hp - st.hp[o];
  }
  const uszkodzenia = (belki ? ubytekBelek / belki / WNETRZNOSCI.utrataSzkieletu : 0)
    + (plyty ? ubytekPlyt / plyty / WNETRZNOSCI.utrataPoszycia : 0);
  s.kadlub = Math.max(0, 1 - uszkodzenia);
}

/** Najmniejsza odległość² odcinka a–b od odcinka p–q (parametr na p–q do out[1]). */
export function odcinekOdcinek(ax, ay, az, bx, by, bz, px, py, pz, qx, qy, qz, out) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = qx - px, vy = qy - py, vz = qz - pz, wx = ax - px, wy = ay - py, wz = az - pz;
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz, den = a * c - b * b;
  let s = den > 1e-9 ? (b * e - c * d) / den : 0;
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  let t = c > 1e-12 ? (b * s + e) / c : 0;
  if (t < 0) { t = 0; s = a > 1e-12 ? Math.min(1, Math.max(0, -d / a)) : 0; } else if (t > 1) { t = 1; s = a > 1e-12 ? Math.min(1, Math.max(0, (b - d) / a)) : 0; }
  const dx = ax + ux * s - (px + vx * t), dy = ay + uy * s - (py + vy * t), dz = az + uz * s - (pz + vz * t);
  out[0] = dx * dx + dy * dy + dz * dz; out[1] = t;
  return out;
}
const _oo = [0, 0];

export class Wnetrznosci {
  constructor(sc) {
    this.sc = sc;
    this.wl = false;
    this.zd = new Float64Array(WNETRZNOSCI.maksZdarzen * ZD_WN); this.nZd = 0;
    this.licz = { rdzenTrafienia: 0, rdzenEnergia: 0, rdzenZniszczone: 0, smierci: 0, silnikiStracone: 0, wyrwy: 0, wyrwyOdrzucone: 0, stanowiska: 0, otwory: 0 };
    this._wyrwyKroku = 0;
    this._otwOk = null;
    this._naOtwarcie = (o, i, p) => this._otworz(o, i, p);
    // migawka: ostatni wysłany stan (wysyłka tylko przy zmianie)
    this._wyslaneWl = null; this._podpis = NaN; this._liczWyslane = -1;
  }

  /** Wnętrzności wł. / wył. (rozkaz `wnetrznosci`; przeżywa reset). */
  ustaw(wl) {
    this.wl = !!wl;
    for (const ok of this.sc.okrety) {
      if (!this.wl) ok.stan.zderzeniaDoS = Infinity;
      if (ok.wn) ok.wn.kadlubBrudny = true;
    }
    return this.wl;
  }

  stan(ok) { return ok.wn || (ok.wn = stanOkretu(ok)); }

  _zdarzenie(typ, ok, x, y, z, rozmiar, dx = 0, dy = 0, dz = 0, cisnienie = 1, przedzial = -1, obiekt = -1) {
    if (this.nZd >= WNETRZNOSCI.maksZdarzen) return;
    const Z = this.zd, o = this.nZd++ * ZD_WN, v = ok.model.bodies[0].vel;
    Z[o] = typ; Z[o + 1] = ok.id; Z[o + 2] = x; Z[o + 3] = y; Z[o + 4] = z; Z[o + 5] = v.x; Z[o + 6] = v.y; Z[o + 7] = v.z;
    Z[o + 8] = rozmiar; Z[o + 9] = dx; Z[o + 10] = dy; Z[o + 11] = dz; Z[o + 12] = cisnienie; Z[o + 13] = przedzial; Z[o + 14] = obiekt; Z[o + 15] = 0;
  }

  /** Początek kroku sceny (i reset): zdarzenia od nowa (trafienia z walki dopisują się w tym kroku). */
  poczatekKroku() { this.nZd = 0; this._wyrwyKroku = 0; }

  // ------------------------------------------------------------------------------------------- komora

  /**
   * Środek komory (rama M) z BIEŻĄCYCH belek komory → out; false — komora poza ciałem głównym (kadłub pękł) albo bez belek.
   * `W` — która komora: `s.W` albo `s.W.druga` (okręt z dwoma reaktorami ma wspólną wytrzymałość rdzenia).
   */
  _srodekKomory(ok, s, out, W = s.W) {
    const K = W.komora, sz = ok.sz, X = ok.X, m = ok.model;
    let n = 0, gl = 0, x = 0, y = 0, z = 0;
    for (let k = 0; k < K.length; k++) {
      const a = sz.a[K[k]], b = sz.b[K[k]], ax = X[a * 3], bx = X[b * 3];
      if (!(ax === ax) || !(bx === bx)) continue;
      n++;
      if (m.indeksCiala(a) === 0 && m.indeksCiala(b) === 0) gl++;
      x += ax + bx; y += X[a * 3 + 1] + X[b * 3 + 1]; z += X[a * 3 + 2] + X[b * 3 + 2];
    }
    if (!n || gl * 2 < n) return false;
    // przesunięcie środka belek względem miejsca z tabeli (spoczynek) — komora jedzie z szkieletem, kształt zostaje
    const R = W.rdzen, c0 = W.srodekBelek;
    out[0] = R.x + (x / (2 * n) - c0[0]); out[1] = R.y + (y / (2 * n) - c0[1]); out[2] = R.z + (z / (2 * n) - c0[2]);
    return true;
  }

  // ------------------------------------------------------------------------------------------- trafienie

  /**
   * Parametr wejścia toru (ro + t · rd, rama M) w kulę komory albo NaN. Tor z trafienia — pocisk, który przeszedł przez
   * poszycie, idzie dalej w głąb (rd jednostkowy).
   */
  tRdzenia(ok, ro, rd) {
    if (!this.wl || !zywy(this.sc, ok)) return NaN;
    const s = this.stan(ok);
    if (s.rdzenZniszczony) return NaN;
    let t = NaN;
    for (let W = s.W; W; W = W.druga) { const u = this._wejscie(ok, s, W, ro, rd); if (!(u >= t)) t = u === u ? u : t; }
    return t;
  }

  /** Wejście toru w kulę jednej komory albo NaN. */
  _wejscie(ok, s, W, ro, rd) {
    if (!this._srodekKomory(ok, s, _c, W)) return NaN;
    const r = W.rdzen.r;
    const ox = ro[0] - _c[0], oy = ro[1] - _c[1], oz = ro[2] - _c[2];
    const b = ox * rd[0] + oy * rd[1] + oz * rd[2], c = ox * ox + oy * oy + oz * oz - r * r;
    const disc = b * b - c;
    if (disc < 0) return NaN;
    const t1 = -b + Math.sqrt(disc);
    if (t1 < 0) return NaN;                   // komora za strzelcem
    return Math.max(0, -b - Math.sqrt(disc));
  }

  /**
   * Energia `E` po drodze p → q przez szkielet (rama M): każda niezerwana belka przecinająca odcinek (kapsuła z przekrojem)
   * zużywa swoje HP (z pamięci `hpBelek` — bez zmian w niej: to tylko droga fali wybuchu, cięcie robi `belkiStrzalu`).
   */
  _przezSzkielet(ok, E, px, py, pz, qx, qy, qz) {
    const sz = ok.sz, X = ok.X, zerw = ok.zerw, nw = sz.niewid, hpTab = ok.hpBelek, tw = ok.d.twardosc || 1;
    for (let e = 0; e < sz.a.length && E > 0; e++) {
      if (zerw[e] || (nw && nw[e])) continue;
      const a = sz.a[e] * 3, b = sz.b[e] * 3, ax = X[a], bx = X[b];
      if (!(ax === ax) || !(bx === bx)) continue;
      const r = 0.5 * Math.sqrt(sz.przekroj[e]) + STROJ_BELEK_BRONI.zapasTrafienia;
      odcinekOdcinek(ax, X[a + 1], X[a + 2], bx, X[b + 1], X[b + 2], px, py, pz, qx, qy, qz, _oo);
      if (_oo[0] > r * r || _oo[1] <= 0 || _oo[1] >= 1) continue;
      const h = hpTab && hpTab[e] === hpTab[e] ? hpTab[e] : hpBelki(sz, e, tw);
      E -= h;
    }
    return E > 0 ? E : 0;
  }

  /**
   * Po trafieniu (`ScenaSzkieletu._trafienie`): energia przy komorze (`przyRdzeniu` z `belkiStrzalu`, NaN — tor jej nie
   * przecina), wybuch broni w punkcie trafienia (rama M) — droga przez szkielet, liczony RAZ (większe z dwóch). Zwraca
   * obrażenia rdzenia w tym trafieniu.
   */
  poTrafieniu(ok, bron, przyRdzeniu, px, py, pz) {
    if (!this.wl || !zywy(this.sc, ok)) return 0;
    const s = this.stan(ok);
    s.kadlubBrudny = true;   // także nadcięcie bez zerwania i strzał między krokami
    if (s.rdzenZniszczony) return 0;
    const W = this._najblizszaKomora(ok, s, px, py, pz);
    if (!W) return 0;
    let dmg = przyRdzeniu > 0 ? przyRdzeniu : 0;
    if (bron.wybuch > 0) {
      const dx = px - _c[0], dy = py - _c[1], dz = pz - _c[2];
      const d = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - W.rdzen.r);
      if (d < bron.wybuch) {
        const f = 1 - d / bron.wybuch;
        const w = this._przezSzkielet(ok, bron.obrazenia * WNETRZNOSCI.wybuchUdzial * (bron.falaWewnatrz ?? 1) * f * f, px, py, pz, _c[0], _c[1], _c[2]);
        if (w > dmg) dmg = w;
      }
    }
    if (dmg <= 0) return 0;
    s.trafiona = W;
    s.hp -= dmg;
    this.licz.rdzenTrafienia++; this.licz.rdzenEnergia += dmg;
    return dmg;
  }

  /** Komora najbliżej punktu (rama M); jej środek zostaje w `_c`. null — żadna nie jest w ciele głównym. */
  _najblizszaKomora(ok, s, x, y, z) {
    if (!s.W.druga) return this._srodekKomory(ok, s, _c) ? s.W : null;
    let naj = null, dn = Infinity;
    for (let W = s.W; W; W = W.druga) {
      if (!this._srodekKomory(ok, s, _c, W)) continue;
      const d = (x - _c[0]) ** 2 + (y - _c[1]) ** 2 + (z - _c[2]) ** 2;
      if (d < dn) { dn = d; naj = W; }
    }
    if (naj) this._srodekKomory(ok, s, _c, naj);
    return naj;
  }

  /** Komora, której szkielet pękł (`komoraZerwane` belek), albo null. */
  _pekniete(ok, s) {
    const zerw = ok.zerw;
    for (let W = s.W; W; W = W.druga) {
      const K = W.komora;
      let z = 0;
      for (let k = 0; k < K.length; k++) z += zerw[K[k]];
      if (K.length && z >= WNETRZNOSCI.komoraZerwane * K.length) return W;
    }
    return null;
  }

  // ------------------------------------------------------------------------------------------- krok

  /**
   * Po kroku walki: fale wybuchów reaktora w toku, rdzenie żywych okrętów (trafienia tego kroku i taran), silniki, śmierć
   * od rdzenia, utrata nośności, wyrwy. Przełamanie kadłuba zgłasza też scena (`smierc`).
   */
  krok() {
    if (!this.wl) return;
    const L = this.sc.okrety;
    for (let i = 0; i < L.length; i++) {
      const ok = L[i];
      const s = this.stan(ok);
      ok.stan.zderzeniaDoS = WNETRZNOSCI.odlamkiZderzeniaS;
      if (s.falaK >= 0) this._fala(ok, s);
      if (s.gruntDo >= 0) this._rdzenPrzyGruncie(ok, s);
      if (s.krytDo >= 0) this._iskrzy(ok, s);
      if (s.przedzialy !== null) this._powietrze(ok, s);     // wrak też traci resztę powietrza
      if (!zywy(this.sc, ok)) { this._rdzenWraku(ok, s); continue; }
      if (!s.rdzenZniszczony) {
        // komora: zerwane belki szkieletu wokół reaktora
        const pekla = this._pekniete(ok, s);
        if (pekla) { s.trafiona = pekla; s.hp = Math.min(s.hp, 0); }
        if (s.hp <= 0) {
          if (this.sc.lamanie === 'jak2d') { ok.zniszczony = true; ok.dzialajacy = false; ok.wrakPowod = 'rdzeń reaktora'; s.kadlub = 0; this._przebity(ok, s); }
          else this._zniszczRdzen(ok, s);
          continue;
        }
      }
      ocenKadlub(ok, s);
      if (s.kadlub <= 0) { this.smierc(ok, 'utrata nośności kadłuba'); continue; }
      this._silniki(ok, s);
      if (ok.stan.zdarzenia.length) this._wyrwy(ok, s);
    }
  }

  /** Wiązka albo pocisk przecina komorę okrętu, który przed chwilą stracił nośność: reaktor i tak wybucha (`walka/lamanie.js`). */
  _rdzenWraku(ok, s) {
    if (this.sc.lamanie !== 'jak2d' || !ok.zniszczony || s.rdzenZniszczony || s.rdzenPekl || s.gruntDo >= 0 || ok.wrakPowod === 'uderzenie w powierzchnię') return;
    if (!(this.sc.czas - ok.ostatnieTrafienie < 0.5)) return;
    const W = this._pekniete(ok, s);
    if (W) { s.trafiona = W; this._przebity(ok, s); }
  }

  /** Rdzeń przebity: okręt już nie działa, komora sypie wyładowaniami, a wybuch przychodzi po `rdzenZwloka` (`_iskrzy`). */
  _przebity(ok, s) {
    s.rdzenPekl = true; s.hp = 0;
    this._czekaj(s);
    this._srodekGdziekolwiek(ok, s, _c);
    ok.model.zRamy(_c[0], _c[1], _c[2], _p);
    const R = ok.model.ramaM.R;
    this._zdarzenie(TYP_WN.STANOWISKO, ok, _p[0], _p[1], _p[2], 1000 + Math.round(Math.min(60, Math.max(20, s.trafiona.rdzen.r))), R[2], R[5], R[8]);
  }

  _czekaj(s) {
    if (s.krytDo >= 0) return;
    s.krytOd = this.sc.czas; s.krytDo = s.krytOd + WNETRZNOSCI.rdzenZwloka;
  }

  /** Środek komory z żywych węzłów wszystkich części: po rozcięciu leży między połówkami. */
  _srodekGdziekolwiek(ok, s, out) {
    if (this._srodekKomory(ok, s, out, s.trafiona)) return;
    const K = s.trafiona.komora, X = ok.X, R = s.trafiona.rdzen;
    let n = 0, x = 0, y = 0, z = 0;
    for (let k = 0; k < 2 * K.length; k++) {
      const w = 3 * (k & 1 ? ok.sz.b : ok.sz.a)[K[k >> 1]];
      if (X[w] === X[w]) { x += X[w]; y += X[w + 1]; z += X[w + 2]; n++; }
    }
    if (n) { out[0] = x / n; out[1] = y / n; out[2] = z / n; } else { out[0] = R.x; out[1] = R.y; out[2] = R.z; }
  }

  /** Oczekiwanie na wybuch: iskry z komory (migawka belek), dłużej, dopóki wiązka tnie. Potem reaktor albo zwykły wybuch śmierci. */
  _iskrzy(ok, s) {
    const T = WNETRZNOSCI, t = this.sc.czas, p = ok.przekroje;
    if (p !== null && p.ciecieT > s.krytOd) s.krytDo = Math.min(s.krytOd + T.rdzenNajpozniej, Math.max(s.krytDo, p.ciecieT + T.rdzenZwloka));
    if (t < s.krytDo) {
      if (!s.rdzenPekl || this.sc.stat.kroki % 3) return;
      this._srodekGdziekolwiek(ok, s, _c);
      const los = ok.stan, r = s.trafiona.rdzen.r, v = ok.model.bodies[0].vel;
      ok.model.zRamy(_c[0] + (los.los() - 0.5) * r, _c[1] + (los.los() - 0.5) * r, _c[2] + (los.los() - 0.5) * r, _p);
      ok.zerwane.push(_p[0], _p[1], _p[2], v.x, v.y, v.z, (los.los() - 0.5) * 260, (los.los() - 0.5) * 260, (los.los() - 0.5) * 260);
      return;
    }
    s.krytDo = -1;
    s.falaMoc = this.sc.lam.swiezeCiecie(ok) || (p !== null && p.ciecieT > s.krytOd - 1) ? T.mocPoCieciu : 1;
    if (s.rdzenPekl) this._zniszczRdzen(ok, s);
    else { const b = ok.model.bodies[0]; this._zdarzenie(TYP_WN.SMIERC, ok, b.pos.x, b.pos.y, b.pos.z, ok.d.promien || 300); }
  }

  /** Udar w miejscu styku z planetą, w ramie kadłuba. Ta sama pamięć
   * belek i płyt co przy ostrzale. Katastrofa gasi sterowanie także
   * przy wyłączonej symulacji wnętrzności. */
  uderzenieWGrunt(ok, a, styk) {
    if (ok.zniszczony || (!a.rozbity && !a.twardo)) return;
    if (!this.wl) {
      if (a.rozbity) {
        ok.zniszczony = true; ok.dzialajacy = false; ok.wrakPowod = 'uderzenie w powierzchnię';
      }
      return;
    }
    const s = this.stan(ok);
    const v = Math.sqrt(a.uderzenie**2 + 0.18*a.poslizg**2);
    // „kruche” rozbicie: udar pierwszego styku tylko miejscowy (`gruntUdar`) — resztę kadłuba kruszy grunt krok po kroku;
    // dawna kula do 490 m zrywała przy pierwszym dotknięciu do 40% belek okrętu (i komorę reaktora) naraz
    // (wolne rozbicie, v ≤ 110, zostaje przy dawnym udarze: grunt nie gniecie poniżej progu zgniotu silnika belek)
    const kruche = a.rozbity && v > 110 && this.sc.zderzenia === 'kruche', G = WNETRZNOSCI.gruntUdar;
    // Zaryty okręt niszczy dalej sama ziemia (`osrodek/`), więc pierwszy styk rozrywa tylko poszycie w miejscu uderzenia.
    const zaryty = !!a.wbity;
    const r = zaryty ? Math.min(150, 60 + 0.7*v) : kruche ? Math.min(G[1], G[0] + G[2]*v) : Math.min(490, (a.rozbity ? 170 : 72) + 1.65*v);
    // Ugięte golenie przenoszą siłę na mocowanie w poszyciu.
    const z = styk.noga >= 0 ? ok.d.obrys.z0 + 26 : styk.z;
    // Uderzenie końcówką przenosi moment na gniazdo w burcie.
    const y = styk.noga === -3 ? Math.max(ok.d.obrys.y0+72,Math.min(ok.d.obrys.y1-72,styk.y)) : styk.y;
    this._impuls(ok, s, styk.x, y, z, r, zaryty ? 400 + 0.9*v*v : Math.min(kruche ? G[3] : 32000, 540 + 4*v*v),
      r * 0.68, 4, Math.min(145, 12 + v), Math.min(95, 0.45*v));
    if (a.rozbity) {
      if (v <= 110) this.smierc(ok, 'uderzenie w powierzchnię');
      else if (kruche) this._rdzenCzeka(ok, s, a);
      else this._zniszczRdzen(ok, s);
    }
  }

  /** Wysokość środka komory (najniższej) nad gruntem planety (po wodowaniu — nad lustrem wody) [m]; NaN — bez strefy planety. */
  _komoraNadGruntem(ok, s) {
    const p = this.sc.planeta21;
    if (!p) return NaN;
    let naj = Infinity;
    for (let W = s.W; W; W = W.druga) {
      const R = W.rdzen;
      if (!this._srodekKomory(ok, s, _c, W)) { _c[0] = R.x; _c[1] = R.y; _c[2] = R.z; }
      ok.model.zRamy(_c[0], _c[1], _c[2], _p);
      const x = _p[0] - p.k.x, y = _p[1] - p.k.y, z = _p[2], r = Math.sqrt(x * x + y * y + z * z);
      const grunt = p.wrak.radius(x / r, y / r, z / r), h = r - (p.stan.kontaktWoda ? Math.max(grunt, p.wrak.morze) : grunt);
      if (h < naj) { naj = h; if (s.gruntDo >= 0) s.trafiona = W; }
    }
    return naj;
  }

  /**
   * ROZBICIE „KRUCHE”: okręt ginie w chwili uderzenia (bez zdarzenia — wrak leci dalej z pędem i kruszy się o grunt),
   * reaktor wybucha, gdy komora dojdzie do gruntu (`_rdzenPrzyGruncie`).
   */
  _rdzenCzeka(ok, s, a) {
    const T = WNETRZNOSCI;
    ok.zniszczony = true; ok.dzialajacy = false; ok.wrakPowod = 'uderzenie w powierzchnię';
    s.kadlub = 0;
    const h = this._komoraNadGruntem(ok, s), v = Math.max(30, Math.sqrt(a.uderzenie * a.uderzenie + a.poslizg * a.poslizg));
    const czeka = h === h ? Math.min(T.gruntNajpozniej, T.gruntDolot * Math.max(0, h - s.W.rdzen.r) / v + T.gruntZapas) : 0;
    s.gruntDo = this.sc.czas + czeka;
  }

  /** Reaktor rozbitego okrętu: wybuch, gdy komora pękła, doszła do gruntu albo minął czas dolotu. */
  _rdzenPrzyGruncie(ok, s) {
    if (s.rdzenZniszczony) { s.gruntDo = -1; return; }
    const pekla = this._pekniete(ok, s);
    if (!pekla && this.sc.czas < s.gruntDo && !(this._komoraNadGruntem(ok, s) <= s.W.rdzen.r)) return;
    if (pekla) s.trafiona = pekla;
    s.gruntDo = -1;
    this._zniszczRdzen(ok, s);
  }

  /** Rozpad konstrukcji (`ocenRozbicie` lub `ocenKadlub`) — jedno zdarzenie śmierci dla obrazu. */
  smierc(ok, powod) {
    if (!this.wl || ok.zniszczony) return;
    ok.zniszczony = true;
    if (ok.wn) ok.wn.kadlub = 0;
    ok.dzialajacy = false; ok.wrakPowod = powod;
    if (this.sc.lamanie === 'jak2d' && powod !== 'uderzenie w powierzchnię') this.sc.lam.smierc(ok);
    const b = ok.model.bodies[0];
    this.licz.smierci++;
    // śmierć w trakcie cięcia: kula ognia zasłoniłaby rozchodzące się połówki
    if (ok.wn && this.sc.lamanie === 'jak2d' && this.sc.lam.swiezeCiecie(ok)) { this._czekaj(ok.wn); return; }
    this._zdarzenie(TYP_WN.SMIERC, ok, b.pos.x, b.pos.y, b.pos.z, ok.d.promien || 300);
  }

  _zniszczRdzen(ok, s) {
    s.rdzenZniszczony = true; s.hp = 0; s.kadlub = 0;
    ok.zniszczony = true; ok.dzialajacy = false; ok.wrakPowod = 'rdzeń reaktora';
    this.licz.rdzenZniszczone++;
    if (this.sc.lamanie === 'jak2d') this.sc.lam.oslabiony(ok);      // części po wybuchu dostają rozjazd
    const R = s.trafiona.rdzen;
    if (this.sc.lamanie === 'jak2d') this._srodekGdziekolwiek(ok, s, _c);
    else if (!this._srodekKomory(ok, s, _c, s.trafiona)) { _c[0] = R.x; _c[1] = R.y; _c[2] = R.z; }
    this._wybuch(ok, s, _c[0], _c[1], _c[2], R.r);
    ok.model.zRamy(_c[0], _c[1], _c[2], _p);
    const p = POWROT.reaktor, ob = ok.d.obrys;
    this.sc.powrotyFal?.dodaj(p, this.sc.czas, _p[0], _p[1], _p[2], Math.min(p.sizeMax, p.size * Math.max(100, ob.x1 - ob.x0)));
    this._zdarzenie(TYP_WN.RDZEN, ok, _p[0], _p[1], _p[2], R.r);
    const pl = this.sc.planeta21;                      // wybuch przy ziemi zostawia krater
    if (ok === this.sc.gracz && pl?.osrodek?.jest) pl.osrodek.wybuch(_p[0] - pl.k.x, _p[1] - pl.k.y, _p[2], s.falaR);
  }

  /** WYBUCH REAKTORA: fala od środka komory (rama M) — pierwsze pasmo teraz, kolejne w następnych krokach. */
  _wybuch(ok, s, cx, cy, cz, r, T = WNETRZNOSCI) {
    // promień: większe z (× r komory, × pół szerokości kadłuba) — wybuch reaktora przecina kadłub w poprzek
    const ob = ok.d.obrys, Rw = Math.max(r * T.wybuchPromien, T.wybuchSzerokosc * 0.5 * (ob.y1 - ob.y0));
    s.falaC[0] = cx; s.falaC[1] = cy; s.falaC[2] = cz; s.falaR = Rw; s.falaRp = Rw * T.plytyPromien; s.falaK = 0;
    ok.wybuchBelki = 0; ok.wybuchPlyty = 0;
    this._fala(ok, s);
  }

  /** Pasmo k fali wybuchu reaktora (pasma równej szerokości promienia; węzły pchnięte w pierwszym). */
  _fala(ok, s) {
    const T = WNETRZNOSCI, n = Math.max(1, T.falaKroki), k = s.falaK;
    const w = this._impuls(ok, s, s.falaC[0], s.falaC[1], s.falaC[2], s.falaR, T.wybuchEnergia * s.falaMoc, s.falaRp, T.plytyV[0], T.plytyV[1],
      k === 0 ? T.wezlyDv : 0, k / n, (k + 1) / n);
    ok.wybuchBelki += w.belki; ok.wybuchPlyty += w.plyty;
    s.falaK = k + 1 < n ? k + 1 : -1;
  }

  /**
   * IMPULS ROZRYWAJĄCY w ramie M (c — środek), w paśmie odległości [u0, u1) × promień: belki w promieniu Rw pękają
   * z zanikiem (energia E × twardość w środku, pamięć HP belek), płyty i części w promieniu Rp odrywają się i odlatują od
   * środka jako płyty (v0 przy brzegu … v1 przy środku), węzły w promieniu Rw dostają pchnięcie promieniste dvW (zanik f²).
   * Bez alokacji (maska belek okrętu, `zerwijBelkiMaska`). Zwraca { belki, plyty } (obiekt trwały).
   */
  _impuls(ok, s, cx, cy, cz, Rw, E, Rp, v0, v1, dvW, u0 = 0, u1 = 1) {
    const m = ok.model, st = ok.stan, X = ok.X, Rm = m.ramaM.R, sz = ok.sz, zerw = ok.zerw, nw = sz.niewid, tw = ok.d.twardosc || 1;
    const hpTab = ok.hpBelek || (ok.hpBelek = new Float32Array(sz.a.length).fill(NaN));
    // belki: najbliższy punkt belki w paśmie, obrażenia E·tw·f² wobec HP (nadcięte zostają nadcięte)
    const maska = s.maska, Ew = E * tw;
    let nb = 0;
    for (let e = 0; e < sz.a.length; e++) {
      if (zerw[e] || (nw && nw[e])) continue;
      const ia = sz.a[e] * 3, ib = sz.b[e] * 3, ax = X[ia], bx = X[ib];
      if (!(ax === ax) || !(bx === bx)) continue;
      const ux = bx - ax, uy = X[ib + 1] - X[ia + 1], uz = X[ib + 2] - X[ia + 2];
      const L2 = ux * ux + uy * uy + uz * uz || 1;
      let t = ((cx - ax) * ux + (cy - X[ia + 1]) * uy + (cz - X[ia + 2]) * uz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ux * t - cx, qy = X[ia + 1] + uy * t - cy, qz = X[ia + 2] + uz * t - cz;
      const d = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (d >= Rw || d < u0 * Rw || d >= u1 * Rw) continue;
      const f = 1 - d / Rw, dmg = Ew * f * f;
      const h = hpTab[e] === hpTab[e] ? hpTab[e] : hpBelki(sz, e, tw);
      if (dmg > h) { maska[e] = 1; nb++; } else hpTab[e] = h - dmg;
    }
    if (nb) {
      m.zerwijBelkiMaska(maska);
      for (let e = 0; e < maska.length; e++) if (maska[e]) { zerw[e] = 1; maska[e] = 0; }
    }
    _wynik.belki = nb;
    // płyty i części: odrywają się i odlatują od środka (jako płyty — lot analityczny `StanPlyt`)
    const M = st.M, P = st.poza;
    let nPl = 0;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, sx = M.srodek[o * 3], sy = M.srodek[o * 3 + 1], sz2 = M.srodek[o * 3 + 2];
      const mx = P[b] * sx + P[b + 1] * sy + P[b + 2] * sz2 + P[b + 3] - cx;
      const my = P[b + 4] * sx + P[b + 5] * sy + P[b + 6] * sz2 + P[b + 7] - cy;
      const mz = P[b + 8] * sx + P[b + 9] * sy + P[b + 10] * sz2 + P[b + 11] - cz;
      const d = Math.sqrt(mx * mx + my * my + mz * mz);
      if (d >= Rp || d < u0 * Rp || d >= u1 * Rp) continue;
      const f = 1 - d / Rp;
      const v = (v0 + (v1 - v0) * f) * (0.75 + 0.5 * st.los());
      const l = d > 1e-6 ? d : 1, ux = d > 1e-6 ? mx / l : 0, uy = d > 1e-6 ? my / l : 0, uz = d > 1e-6 ? mz / l : 1;
      const kx = Rm[0] * ux + Rm[1] * uy + Rm[2] * uz, ky = Rm[3] * ux + Rm[4] * uy + Rm[5] * uz, kz = Rm[6] * ux + Rm[7] * uy + Rm[8] * uz;
      st.hp[o] = 0;
      st.odgnij(o, cx, cy, cz, ux, uy, uz);
      if (st.oderwij(m, o, PRZYCZYNA.BRON, kx * v, ky * v, kz * v, this.sc.czas)) nPl++;
    }
    _wynik.plyty = nPl;
    // węzły: pchnięcie promieniste (ruch względny — szkielet rozpycha rozerwane części)
    if (dvW > 0) {
      const n = m.n;
      for (let k = 0; k < n; k++) {
        const x = X[k * 3]; if (!(x === x)) continue;
        const ex = x - cx, ey = X[k * 3 + 1] - cy, ez = X[k * 3 + 2] - cz;
        const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
        if (d >= Rw || d < 1e-6) continue;
        const f = 1 - d / Rw, dv = dvW * f * f / d;
        const lx = ex * dv, ly = ey * dv, lz = ez * dv;
        m.pchnij(k, Rm[0] * lx + Rm[1] * ly + Rm[2] * lz, Rm[3] * lx + Rm[4] * ly + Rm[5] * lz, Rm[6] * lx + Rm[7] * ly + Rm[8] * lz);
      }
    }
    if (nb || nPl || dvW > 0) { ok.wymusBelki = true; ok.liniaBrudna = true; ok.brylyBrudne = true; }
    return _wynik;
  }

  /**
   * POWIETRZE W PRZEDZIAŁACH: nowe otwory (szyby, blachy, ściany) → zdarzenie OTWOR z ciśnieniem za nimi, ciśnienie w dół,
   * pęknięte szyby pod ciśnieniem pękają dalej. Rekord lotu stłuczonej tafli dostaje ciśnienie — siłę wyrzutu odłamków.
   */
  _powietrze(ok, s) {
    const P = s.przedzialy, st = ok.stan, K = st.szklo;
    if (K !== null) K.pelzaj(st, ok.model, P.zaObiektem, DT, this.sc.czas);
    this._otwOk = ok;
    P.krok(st, this._naOtwarcie);
    s.powietrze = P.zostalo();
  }

  /** Nowy otwór przedziału `i` po obiekcie `o`: miejsce z pozy obiektu w chwili zerwania, normalna na zewnątrz okrętu. */
  _otworz(o, i, cisnienie) {
    const ok = this._otwOk, st = ok.stan, M = st.M, K = st.szklo, D = ok.wn.przedzialy.D, b = o * 3, R = ok.model.ramaM.R;
    if (K !== null && K.jest[o]) { K.cisnienie[o] = cisnienie; st._zapiszLot(o); }
    this.licz.otwory++;
    if (cisnienie < PRZEDZIALY.upustOd) return;
    let nx, ny, nz;
    if (K !== null && K.jest[o]) { nx = K.normalna[b]; ny = K.normalna[b + 1]; nz = K.normalna[b + 2]; }
    else {      // blacha: od środka pomieszczenia ku niej, wzdłuż najkrótszej drogi na zewnątrz
      const q = i * 6, B = D.pudla, hx = 0.5 * (B[q + 3] - B[q]) + 1, hy = 0.5 * (B[q + 4] - B[q + 1]) + 1, hz = 0.5 * (B[q + 5] - B[q + 2]) + 1;
      nx = 0.3 * (M.srodek[b] - 0.5 * (B[q] + B[q + 3])) / hx; ny = (M.srodek[b + 1] - 0.5 * (B[q + 1] + B[q + 4])) / hy; nz = (M.srodek[b + 2] - 0.5 * (B[q + 2] + B[q + 5])) / hz;
    }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= l; ny /= l; nz /= l;
    ok.model.zRamy(M.srodek[b], M.srodek[b + 1], M.srodek[b + 2], _p);
    this._zdarzenie(TYP_WN.OTWOR, ok, _p[0], _p[1], _p[2], Math.sqrt(D.pole[o] / Math.PI),
      R[0] * nx + R[1] * ny + R[2] * nz, R[3] * nx + R[4] * ny + R[5] * nz, R[6] * nx + R[7] * ny + R[8] * nz, cisnienie, i, o);
  }

  /** Czynne wyrwy wszystkich okrętów (upust w toku). */
  _czynneWyrwy() {
    const L = this.sc.okrety, czas = this.sc.czas;
    let n = 0;
    for (let i = 0; i < L.length; i++) { const w = L[i].wn; if (!w) continue; for (let k = 0; k < w.wyrwyDo.length; k++) if (w.wyrwyDo[k] > czas) n++; }
    return n;
  }

  /**
   * ROZSZCZELNIENIE: oderwane w tym kroku PŁYTY (nie części) nad wnętrzem kadłuba (mapa wysokości pod płytą grubsza niż
   * `wyrwaWnetrze`) → wyrwa z upustem powietrza, póki okręt ma powietrze i limity pozwalają. Normalna na zewnątrz: od osi
   * przekroju kadłuba (y = 0, środek wysokości) ku płycie, pion ważony proporcją przekroju (pokład — w górę, burta — w bok).
   */
  _wyrwy(ok, s) {
    const T = WNETRZNOSCI, Z = ok.stan.zdarzenia, M = ok.d.M, mapa = ok.d.mapa, czas = this.sc.czas;
    if (this._czynneWyrwy() >= T.wyrwyRazem) { this.licz.wyrwyOdrzucone++; return; }
    for (let i = 0; i < Z.length; i++) {
      if (this._wyrwyKroku >= T.wyrwyNaKrok) return;
      if (s.powietrze < T.wyrwaKoszt * 0.5) return;
      if (czas - s.wyrwaT < T.wyrwaOdstep) return;
      let wolny = -1;
      for (let k = 0; k < s.wyrwyDo.length; k++) if (s.wyrwyDo[k] <= czas) { wolny = k; break; }
      if (wolny < 0) { this.licz.wyrwyOdrzucone++; return; }
      const o = Z[i].o;
      if (M.typ[o] !== 0 || (s.przedzialy !== null && s.przedzialy.D.obiektow[o] >= 0)) continue;   // blacha przedziału ma własny otwór
      const x = M.srodek[o * 3], y = M.srodek[o * 3 + 1], z = M.srodek[o * 3 + 2];
      const ci = Math.floor((x - mapa.x0) / mapa.cell), cj = Math.floor((y * 0.7 - mapa.y0) / mapa.cell);   // komórka bliżej osi
      if (ci < 0 || cj < 0 || ci >= mapa.W || cj >= mapa.H) continue;
      const c = cj * mapa.W + ci, top = mapa.top[c], bot = mapa.bot[c];
      if (!(top - bot > T.wyrwaWnetrze)) continue;
      const ob = ok.d.obrys, hw = Math.max(10, 0.5 * (ob.y1 - ob.y0)), hh = Math.max(10, 0.5 * (top - bot)), zm = 0.5 * (top + bot);
      let ny = y / hw, nz = (z - zm) / hh;
      const nl = Math.sqrt(ny * ny + nz * nz);
      if (nl < 1e-6) continue;
      ny /= nl; nz /= nl;
      s.wyrwyDo[wolny] = czas + T.wyrwaCzas; s.wyrwaT = czas; s.wyrwy++;
      if (s.przedzialy === null) s.powietrze = Math.max(0, s.powietrze - T.wyrwaKoszt);
      this._wyrwyKroku++; this.licz.wyrwy++;
      const m = ok.model, R = m.ramaM.R;
      m.zRamy(x, y, z, _p);
      const r = Math.min(45, Math.max(10, 0.45 * M.rozmiar[o]));
      this._zdarzenie(TYP_WN.WYRWA, ok, _p[0], _p[1], _p[2], r, R[1] * ny + R[2] * nz, R[4] * ny + R[5] * nz, R[7] * ny + R[8] * nz);
    }
  }

  /**
   * URWANE STANOWISKO (walka: wieża okrętu przestała żyć — obiekt oderwany, rozbity albo na odciętej części): wtórny
   * wybuch zawartości (zdarzenie dla obrazu: rodzaj z broni, wielkość ze skali wieży) i mały impuls rozrywający sąsiednie
   * płyty. Okręt nieżywy (wybuch reaktora, rozpad, wrak) — bez: setki wież naraz giną w wybuchu okrętu.
   * Rekord: rozmiar = rodzaj × 1000 + promień obrazu [j.].
   */
  stanowisko(ok, w, B) {
    if (!this.wl || !zywy(this.sc, ok)) return;
    const s = this.stan(ok), T = WNETRZNOSCI, czas = this.sc.czas;
    if (czas - s.stanowiskoT < T.stanowiskoOdstep) return;
    s.stanowiskoT = czas; s.stanowiska++; this.licz.stanowiska++;
    const p = w.p, sk = Math.max(0.3, w.skala || 1);
    // czop w spoczynku (poza obiektu w P0 = tożsamość) — gniazdo w kadłubie, nie wieża, która odlatuje z płytą
    const R = Math.max(12, T.stanowiskoPromien * sk);
    this._impuls(ok, s, p[0], p[1], p[2], R, T.stanowiskoEnergia * sk, R, T.stanowiskoV[0], T.stanowiskoV[1], 30);
    const m = ok.model, Rm = m.ramaM.R, g = w.gora || 1, O = w.osie;
    m.zRamy(p[0], p[1], p[2], _p);
    // kierunek „na zewnątrz”: góra gniazda (wieża dolna — w dół, mocowanie pochylone — jego oś) z domieszką burty
    const ly = p[1] >= 0 ? 0.35 : -0.35;
    const rodzaj = rodzajStanowiska(B), roz = rodzaj * 1000 + Math.round(15 + 14 * sk);
    if (O) {
      const ux = O[2], uy = O[5] + ly, uz = O[8];
      this._zdarzenie(TYP_WN.STANOWISKO, ok, _p[0], _p[1], _p[2], roz, Rm[0] * ux + Rm[1] * uy + Rm[2] * uz, Rm[3] * ux + Rm[4] * uy + Rm[5] * uz, Rm[6] * ux + Rm[7] * uy + Rm[8] * uz);
    } else this._zdarzenie(TYP_WN.STANOWISKO, ok, _p[0], _p[1], _p[2], roz, Rm[1] * ly + Rm[2] * g, Rm[4] * ly + Rm[5] * g, Rm[7] * ly + Rm[8] * g);
  }

  /** Silniki okrętu: żywe części, udział ciągu, ramię momentu; zdarzenie przy utracie. */
  _silniki(ok, s) {
    const S = s.W.silniki;
    if (!S.n) { s.udzial = 1; s.ramie = 0; s.znos = 0; return; }
    let w = 0, wy = 0, zywe = 0;
    for (let i = 0; i < S.n; i++) {
      if (s.silZyje[i]) {
        if (!obiektWKadlubie(ok, S.o[i])) {
          s.silZyje[i] = 0;
          this.licz.silnikiStracone++;
          if (this.sc.czas - s.silnikT >= WNETRZNOSCI.silnikOdstep) {
            s.silnikT = this.sc.czas;
            ok.model.zRamy(S.x[i], S.y[i], S.z[i], _p);
            const R = ok.model.ramaM.R;   // wydech wzdłuż −X modelu
            this._zdarzenie(TYP_WN.SILNIK, ok, _p[0], _p[1], _p[2], S.r[i], -R[0], -R[3], -R[6]);
          }
        }
      }
      if (s.silZyje[i]) { zywe++; w += S.w[i]; wy += S.w[i] * S.y[i]; }
    }
    s.silZywe = zywe;
    s.udzial = S.wSuma > 0 ? w / S.wSuma : 1;
    const ob = ok.d.obrys, L = Math.max(50, ob.x1 - ob.x0);
    const ram = S.wSuma > 0 ? (wy - S.wySuma) / S.wSuma : 0;     // względem kompletu (model prawie symetryczny) [j.]
    s.ramie = ram / (L * L / 12) * WNETRZNOSCI.momentK;
    // znos: ułamek ciągu w bok (/ udział — lot.js mnoży przez ciąg po udziale)
    s.znos = s.udzial > 1e-6 ? ram / Math.max(20, 0.5 * (ob.y1 - ob.y0)) * WNETRZNOSCI.znosK / s.udzial : 0;
  }

  /**
   * Ciąg okrętu do modelu lotu (`lot.js`): `s.ciag` (udział — ciąg główny, wsteczny, hamulec), `s.momentCiagu`
   * [rad/s² na j/s² ciągu], `s.znosCiagu`, `s.obrotK` (mnożnik zdolności obrotu), `s.momentMaks` (≤ 0,9 · obrotK — stery
   * zawsze przeważają). Wyłączone — pełny ciąg.
   */
  ciagLotu(ok, s) {
    if (!this.wl || !ok.wn) { s.ciag = 1; s.momentCiagu = 0; s.znosCiagu = 0; s.obrotK = 1; return; }
    const w = ok.wn, T = WNETRZNOSCI;
    s.ciag = w.udzial;
    s.momentCiagu = w.ramie; s.znosCiagu = w.znos;
    s.obrotK = (1 - T.obrotZSilnikow) + T.obrotZSilnikow * w.udzial;
    s.momentMaks = Math.min(T.momentMaks, 0.9 * s.obrotK);
  }

  /** Napęd gracza (skok, hipercruise) zablokowany: silniki główne poniżej `progNapedu`. */
  napedZablokowany(ok) { return !!(this.wl && ok && ok.wn && ok.wn.udzial < WNETRZNOSCI.progNapedu); }
}

// ------------------------------------------------------------------------------------------- migawka

/**
 * Worker: stan wnętrzności po kroku → pakiet albo null (bez zmian: stan okrętów, przełącznik i liczniki te same,
 * brak zdarzeń — lustro trzyma ostatni). Stan okrętów w kolejności `sc.okrety`, zdarzenia kroku.
 */
export function zbierzWnetrznosci(sc) {
  const W = sc.wnetrznosci;
  if (!W) return null;
  const L = sc.okrety;
  // podpis stanu (bez alokacji): suma ważona pól — zmiana któregokolwiek okrętu albo listy okrętów
  let pod = L.length * 7919;
  for (let i = 0; i < L.length; i++) {
    const ok = L[i], s = ok.wn;
    pod += (i + 1) * ((s ? s.hp * 0.001 + s.udzial * 3 + s.silZywe * 7 + s.powietrze * 11 + (s.rdzenZniszczony ? 13 : 0) + s.kadlub * 23 : 0) + (ok.zniszczony ? 17 : 0) + ok.id * 19);
  }
  if (W._wyslaneWl === W.wl && W._podpis === pod && !W.nZd && W._liczWyslane === W.licz.wyrwy + W.licz.stanowiska) return null;
  W._wyslaneWl = W.wl; W._podpis = pod; W._liczWyslane = W.licz.wyrwy + W.licz.stanowiska;
  const st = new Float64Array(L.length * STAN_WN);
  for (let i = 0; i < L.length; i++) {
    const ok = L[i], s = ok.wn, o = i * STAN_WN;
    st[o] = s ? Math.max(0, s.hp / s.hpMax) : 1; st[o + 1] = s && s.rdzenZniszczony ? 1 : 0; st[o + 2] = s ? s.udzial : 1;
    st[o + 3] = s ? s.silZywe : -1; st[o + 4] = s ? s.W.silniki.n : -1; st[o + 5] = s ? s.powietrze : 1; st[o + 6] = ok.zniszczony ? 1 : 0;
    st[o + 7] = ok.zniszczony ? 0 : (s ? s.kadlub : 1);
  }
  // ciśnienia w przedziałach — tylko okręty, które właśnie tracą powietrze: [numer okrętu, ciśnienia]
  let powietrze = null;
  for (let i = 0; i < L.length; i++) {
    const P = L[i].wn?.przedzialy;
    if (!P || !P.zmiana) continue;
    P.zmiana = false;
    (powietrze ??= []).push([i, Float32Array.from(P.p)]);
  }
  return { wl: W.wl, stan: st, zd: W.zd.slice(0, W.nZd * ZD_WN), licz: { ...W.licz }, powietrze };
}

/** Strona: pakiet → lustro (`sc.wnetrznosci.zdKroku` — zdarzenia kroku dla obrazu, `ok.wnStan` — stan okrętu). */
export function zastosujWnetrznosci(sc, k) {
  const W = sc.wnetrznosci;
  if (!W || !k) return;
  W.wl = k.wl;
  Object.assign(W.licz, k.licz);
  W.zdKroku = k.zd;
  const L = sc.okrety;
  for (let i = 0; i < L.length; i++) {
    const ok = L[i], o = i * STAN_WN;
    if (o + STAN_WN > k.stan.length) break;
    const s = ok.wnStan || (ok.wnStan = { rdzen: 1, rdzenZniszczony: false, ciag: 1, silnikiZywe: -1, silniki: -1, powietrze: 1, kadlub: null });
    s.rdzen = k.stan[o]; s.rdzenZniszczony = k.stan[o + 1] > 0; s.ciag = k.stan[o + 2]; s.silnikiZywe = k.stan[o + 3]; s.silniki = k.stan[o + 4];
    s.powietrze = k.stan[o + 5];
    ok.zniszczony = k.stan[o + 6] > 0;
    s.kadlub = k.wl ? k.stan[o + 7] : null;
  }
  if (k.powietrze) for (const [i, p] of k.powietrze) if (L[i]) L[i].cisnienia = p;
}
