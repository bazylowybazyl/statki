// NOWA GRA — KONTRAKT MAŁYCH CELÓW ŚWIATA (moduł czysty rdzenia: bez three, DOM i okna; liczony w workerze fizyki).
//
// Jedno miejsce, w którym obrona punktowa (`obronaPunktowa.js`) i pociski PD widzą wszystko, co jest za małe, żeby być
// okrętem na szkielecie: RAKIETY (wpięte — `walka.js`), MYŚLIWCE i BOMBY (wejście gotowe; myśliwce dopina ich sesja).
// Rejestr to pula slotów na tablicach typowanych (`MALE_CELE.maks`), bez alokacji w kroku.
//
// KONTRAKT DLA WŁAŚCICIELA CELU (rakiety, myśliwce, bomby):
//   1. RAZ przy starcie modułu: `M.obsluga(RODZAJ_MALEGO.X, fn)` — fn(slot, wlasciciel, sprawca, M) woła rejestr, gdy cel
//      zginie od obrażeń (`zadaj`): właściciel gasi swój byt (rakieta — wybuch w locie bez obrażeń dla celu; myśliwiec —
//      wrak / wybuch). Funkcja stała (nie domknięcie tworzone w kroku). Bez obsługi cel tylko znika z rejestru.
//   2. Przy pojawieniu się bytu: `slot = M.dodaj(rodzaj, wlasciciel, strona, promien, hp, x, y, z, vx, vy, vz, okret, cel)`
//      — `wlasciciel` (liczba całkowita) to klucz właściciela (rakieta: indeks w puli `Walka.rakiety`; myśliwiec — jego
//      indeks / id), `strona` — napis strony (`ai/strony.js`: 'gracz' | 'tn' | 'piraci' | 'neutralny'), `promien` [j.] —
//      kula trafienia, `hp` — punkty życia PD, `okret` — id okrętu, który go wysłał (−1 brak), `cel` — id okrętu, w który
//      leci (−1 brak; obrona punktowa celu bierze go pierwszy). Wynik −1 — pula pełna (byt leci bez obrony przed nim).
//      Właściciel zapamiętuje też WCIELENIE slotu `gen = M.gen[slot]` i podaje je przy każdym `przesun` / `usun` /
//      `ustawHp`: slot zwolniony śmiercią w `zadaj` może w tym samym kroku dostać inny byt (rakieta) — wywołanie ze starym
//      wcieleniem nic nie robi (nie przesuwa ani nie kasuje cudzego celu).
//   3. W KAŻDYM kroku 60 Hz po ruchu bytu: `M.przesun(slot, gen, x, y, z, vx, vy, vz)` — pozycja z KOŃCA ruchu tego kroku
//      i prędkość [j./s]. Rejestr pamięta pozycję sprzed ruchu (początek kroku), więc pocisk PD liczy trafienie odcinkiem
//      w RUCHU WZGLĘDNYM (`trafienieOdcinka`). Cel nieprzesunięty w tym kroku (jego ruch przyjdzie później w tym samym kroku
//      — rakiety w pętli pocisków) — rejestr przedłuża ruch prędkością (x + v · DT).
//   4. Przy zniknięciu bytu z innej przyczyny (trafił, zgasł, despawn): `M.usun(slot, gen)`. Slot ginie też sam w `zadaj`
//      (wtedy właściciel dostaje wywołanie obsługi i zapomina slot; spóźnione `usun` / `przesun` ze starym `gen` nic nie robi,
//      nawet gdy slot ma już nowy byt).
//   5. (opcjonalnie) TRAFIENIA, które nie zabiły: `M.obslugaTrafienia(rodzaj, fn)` — fn(slot, wlasciciel, obrazenia, sprawca,
//      M) przy KAŻDYM trafieniu (także śmiertelnym — przed obsługą śmierci); właściciel z własnymi punktami życia (myśliwiec
//      trafiany też innymi broniami) odejmuje je u siebie. Punkty życia w slocie ustawia `M.ustawHp(slot, hp, hpMax?)` (np. po
//      trafieniu inną bronią; `M.ustawHp(slot, gen, hp, hpMax?)`) — rejestr zabija cel, gdy jego `hp` spadnie do zera w `zadaj`.
//   6. Obsługi (`obsluga`, `obslugaTrafienia`) rejestruje się po KAŻDYM resecie sceny — `sc.reset` tworzy nową `Walka`
//      i nowy rejestr (`sc.walka.male`). `zadaj` odejmuje `hp` PRZED obsługą trafienia.
//   Licznik kroków: `M.nowyKrok()` woła scena na początku KAŻDEGO kroku (`ScenaSzkieletu.krok`) — przed ruchem wszystkich
//   bytów, więc kolejność modułów w kroku nie zmienia prawa trafienia.
// KONTRAKT DLA STRZELAJĄCEGO (obrona punktowa, przyszłe działka myśliwców):
//   - przegląd: pętla `for (let s = 0; s < M.hi; s++) if (M.zyje[s]) …` (pola: `x y z`, `vx vy vz`, `promien`, `strona`
//     — indeks `indeksStrony`, `hp`, `hpMax`, `rodzaj`, `okret`, `cel`, `gen` — numer wcielenia slotu);
//   - wroga strona: `M.wrogi(slot, stronaIndeks)` (indeks `indeksStrony` — to samo kodowanie co `Walka.stronaP` pocisku); cel dalej ten sam: `M.zyje[s] && M.gen[s] === genZapamietany`;
//   - trafienie pociskiem: `u = M.trafienieOdcinka(s, ax, ay, az, bx, by, bz, zapas)` (odcinek pocisku w kroku; u ∈ [0, 1]
//     albo −1; w gorącej pętli `trafienieOdcinkaT(s, SEG, zapas)` z odcinkiem w Float64Array(6)), obrażenia: `M.zadaj(s, obrazenia, sprawca)` (true — cel zginął w tym trafieniu).
// ZAPALNIK ZBLIŻENIOWY CIWS (decyzja użytkownika 2026-12-03, gra 2D): pocisk CIWS mijający MYŚLIWCA bliżej niż `promien` +
// `ZAPALNIK_CIWS` rani go — strzelający podaje `zapas` = `zapalnikDla(rodzaj, kategoria)` (rakiety i bomby — 0: trafienie
// w kulę celu). Liczby punktów życia rakiet i mnożniki obrażeń broni PD — `obronaPunktowa.js` (`PD`).
import { STRONY, wrogie } from '../ai/strony.js';
import { DT } from '../stale.js';

/** Rodzaje małych celów (indeks tablicy obsług — stały). */
export const RODZAJ_MALEGO = Object.freeze({ RAKIETA: 1, MYSLIWIEC: 2, BOMBA: 3 });
export const MALE_CELE = Object.freeze({ maks: 1024 });
/** Zapalnik zbliżeniowy pocisku CIWS przeciw myśliwcom [j.] (gra 2D: `ciwsFuse` 20 j.). */
export const ZAPALNIK_CIWS = 20;
/** Zapas kuli trafienia pocisku broni kategorii `kategoria` (karta gry) w cel rodzaju `rodzaj`. */
export function zapalnikDla(rodzaj, kategoria) {
  return rodzaj === RODZAJ_MALEGO.MYSLIWIEC && kategoria === 'ciws' ? ZAPALNIK_CIWS : 0;
}

// wrogość stron po indeksach (tablica 4 × 4 — bez napisów w pętli)
const NS = STRONY.length;
const WROG = new Uint8Array(NS * NS);
for (let a = 0; a < NS; a++) for (let b = 0; b < NS; b++) WROG[a * NS + b] = wrogie(STRONY[a], STRONY[b]) ? 1 : 0;
const INDEKS_STRONY = new Map(STRONY.map((s, i) => [s, i]));
/** Czy strony o indeksach a i b są wrogie. */
export const wrogieI = (a, b) => WROG[(a | 0) * NS + (b | 0)] === 1;

export class MaleCele {
  constructor(maks = MALE_CELE.maks) {
    const N = this.maks = maks;
    this.x = new Float64Array(N); this.y = new Float64Array(N); this.z = new Float64Array(N);
    this.px = new Float64Array(N); this.py = new Float64Array(N); this.pz = new Float64Array(N);   // początek ruchu kroku
    this.vx = new Float64Array(N); this.vy = new Float64Array(N); this.vz = new Float64Array(N);
    this.ax = new Float64Array(N); this.ay = new Float64Array(N); this.az = new Float64Array(N);
    this.krokRuchu = new Int32Array(N).fill(-1);
    this.promien = new Float32Array(N); this.hp = new Float32Array(N); this.hpMax = new Float32Array(N);
    this.zyje = new Uint8Array(N); this.rodzaj = new Uint8Array(N); this.strona = new Uint8Array(N);
    this.wlasciciel = new Int32Array(N); this.okret = new Int32Array(N); this.cel = new Int32Array(N);
    this.gen = new Uint32Array(N);
    this.wolne = new Int32Array(N); this.nWolnych = 0;
    this.hi = 0;            // sloty [0, hi) były kiedyś zajęte — pętla przeglądu
    this.ile = 0;           // żywe
    this.krokNr = 0;
    this._obsluga = [null, null, null, null];
    this._trafienie = [null, null, null, null];
    this.licz = { dodane: 0, zabite: 0, usuniete: 0, pelna: 0 };
    this._seg = new Float64Array(6);
  }

  /** Obsługa śmierci celu rodzaju `rodzaj` od obrażeń: fn(slot, wlasciciel, sprawca, rejestr). Raz przy starcie. */
  obsluga(rodzaj, fn) { this._obsluga[rodzaj] = fn; }
  /** Obsługa każdego trafienia celu rodzaju `rodzaj`: fn(slot, wlasciciel, obrazenia, sprawca, rejestr). Raz przy starcie. */
  obslugaTrafienia(rodzaj, fn) { this._trafienie[rodzaj] = fn; }
  /** Punkty życia PD celu (wcielenie `gen`; właściciel z własnymi punktami życia); hpMax pominięty — bez zmian. hp ≤ 0 nie zabija sam. */
  ustawHp(s, gen, hp, hpMax) {
    if (s < 0 || s >= this.hi || !this.zyje[s] || this.gen[s] !== gen) return;
    this.hp[s] = hp;
    if (hpMax !== undefined) this.hpMax[s] = hpMax;
  }
  /** Początek kroku sceny (przed ruchem bytów). */
  nowyKrok() { this.krokNr++; }

  dodaj(rodzaj, wlasciciel, strona, promien, hp, x, y, z, vx, vy, vz, okret, cel) {
    let s;
    if (this.nWolnych > 0) s = this.wolne[--this.nWolnych];
    else if (this.hi < this.maks) s = this.hi++;
    else { this.licz.pelna++; return -1; }
    this.zyje[s] = 1; this.rodzaj[s] = rodzaj; this.wlasciciel[s] = wlasciciel | 0;
    this.strona[s] = typeof strona === 'number' ? strona : (INDEKS_STRONY.get(strona) ?? 0);
    this.promien[s] = promien; this.hp[s] = hp; this.hpMax[s] = hp;
    this.x[s] = this.px[s] = x; this.y[s] = this.py[s] = y; this.z[s] = this.pz[s] = z;
    this.vx[s] = vx; this.vy[s] = vy; this.vz[s] = vz;
    this.ax[s] = this.ay[s] = this.az[s] = 0;
    this.krokRuchu[s] = -1;
    this.okret[s] = okret ?? -1; this.cel[s] = cel ?? -1;
    this.gen[s]++;
    this.ile++; this.licz.dodane++;
    return s;
  }

  /** Pozycja z końca ruchu tego kroku i prędkość [j./s] (raz na krok, po ruchu); `gen` — wcielenie slotu właściciela. */
  przesun(s, gen, x, y, z, vx, vy, vz) {
    if (s < 0 || !this.zyje[s] || this.gen[s] !== gen) return;
    if (this.krokRuchu[s] !== this.krokNr) {
      // Jedna obserwacja na rakietę dla wszystkich luf. Po przerwie potrzebujemy dwóch nowych próbek.
      if (this.rodzaj[s] === RODZAJ_MALEGO.RAKIETA) {
        if (this.krokRuchu[s] >= 0 && this.krokRuchu[s] === this.krokNr - 1) {
          this.ax[s] = (vx - this.vx[s]) / DT; this.ay[s] = (vy - this.vy[s]) / DT; this.az[s] = (vz - this.vz[s]) / DT;
        } else this.ax[s] = this.ay[s] = this.az[s] = 0;
      }
      this.px[s] = this.x[s]; this.py[s] = this.y[s]; this.pz[s] = this.z[s]; this.krokRuchu[s] = this.krokNr;
    }
    this.x[s] = x; this.y[s] = y; this.z[s] = z;
    this.vx[s] = vx; this.vy[s] = vy; this.vz[s] = vz;
  }

  /** Cel znika (nie od obrażeń) — bez wołania obsługi; `gen` — wcielenie slotu właściciela (inne — nic). */
  usun(s, gen) {
    if (s < 0 || s >= this.hi || !this.zyje[s] || this.gen[s] !== gen) return;
    this.zyje[s] = 0; this.ile--; this.licz.usuniete++;
    this.wolne[this.nWolnych++] = s;
  }

  /** Czy cel slotu s jest wrogi stronie o indeksie `stronaI`. */
  wrogi(s, stronaI) { return WROG[(stronaI | 0) * NS + this.strona[s]] === 1; }

  /**
   * Obrażenia celu s (punkty życia PD); sprawca — id okrętu strzelającego. Przy zerze: cel ginie, obsługa rodzaju
   * dostaje (slot, wlasciciel, sprawca, rejestr). → true, gdy cel zginął w tym trafieniu.
   */
  zadaj(s, obrazenia, sprawca) {
    if (s < 0 || s >= this.hi || !this.zyje[s]) return false;
    this.hp[s] -= obrazenia;
    const ft = this._trafienie[this.rodzaj[s]];
    if (ft) ft(s, this.wlasciciel[s], obrazenia, sprawca, this);
    if (!this.zyje[s] || this.hp[s] > 0) return false;   // obsługa trafienia mogła usunąć cel albo dać mu punkty życia
    this.zyje[s] = 0; this.ile--; this.licz.zabite++;
    this.wolne[this.nWolnych++] = s;
    const fn = this._obsluga[this.rodzaj[s]];
    if (fn) fn(s, this.wlasciciel[s], sprawca, this);
    return true;
  }

  /**
   * Odcinek pocisku w kroku (a → b, świat) w RUCHU WZGLĘDNYM celu s: cel w tym kroku jedzie z początku ruchu (px) do
   * końca (x), a gdy jeszcze się nie ruszył — z x do x + v · DT. Najbliższe podejście < promień + zapas → ułamek odcinka
   * u ∈ [0, 1] (pierwsze wejście w kulę), inaczej −1.
   */
  trafienieOdcinka(s, ax, ay, az, bx, by, bz, zapas) {
    const S = this._seg;
    S[0] = ax; S[1] = ay; S[2] = az; S[3] = bx; S[4] = by; S[5] = bz;
    return this.trafienieOdcinkaT(s, S, zapas);
  }
  /** `trafienieOdcinka` z odcinkiem w tablicy SEG = [ax, ay, az, bx, by, bz] (gorące pętle — bez liczb w argumentach). */
  trafienieOdcinkaT(s, SEG, zapas) {
    const ax = SEG[0], ay = SEG[1], az = SEG[2], bx = SEG[3], by = SEG[4], bz = SEG[5];
    let c0x, c0y, c0z, c1x, c1y, c1z;
    if (this.krokRuchu[s] === this.krokNr) { c0x = this.px[s]; c0y = this.py[s]; c0z = this.pz[s]; c1x = this.x[s]; c1y = this.y[s]; c1z = this.z[s]; }
    else { c0x = this.x[s]; c0y = this.y[s]; c0z = this.z[s]; c1x = c0x + this.vx[s] * DT; c1y = c0y + this.vy[s] * DT; c1z = c0z + this.vz[s] * DT; }
    // względem celu: p(u) = (a − c0) + u · ((b − a) − (c1 − c0))
    const ox = ax - c0x, oy = ay - c0y, oz = az - c0z;
    const dx = bx - ax - (c1x - c0x), dy = by - ay - (c1y - c0y), dz = bz - az - (c1z - c0z);
    const r = this.promien[s] + zapas, r2 = r * r;
    const c = ox * ox + oy * oy + oz * oz - r2;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy + dz * dz;
    if (a < 1e-12) return -1;
    const b = ox * dx + oy * dy + oz * dz;
    if (b >= 0) return -1;
    const disk = b * b - a * c;
    if (disk < 0) return -1;
    const u = (-b - Math.sqrt(disk)) / a;
    return u <= 1 ? u : -1;
  }

  /** Wszystko od nowa (reset sceny). */
  wyczysc() {
    this.zyje.fill(0); this.hi = 0; this.ile = 0; this.nWolnych = 0;
  }
}
