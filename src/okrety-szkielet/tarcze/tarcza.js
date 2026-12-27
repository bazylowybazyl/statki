// NOWA GRA — TARCZA OKRĘTU (moduł czysty: bez three, DOM i okna; worker fizyki, lustro strony czyta migawkę).
//
// Mechanika jak w starej grze (`shieldSystem.js`, pętle `index.html` tagu `checkpoint-stara-gra-2026-12-13`):
//  • HP (`val` / `max`), odbudowa `odbudowa` [HP/s] po przerwie w ostrzale `opoznienie` [s] (każde trafienie zeruje zegar);
//  • STANY: WYŁ (0) → ROZRUCH (1, postęp +1,8/s) → AKTYWNA (2); HP ≤ 0 → PĘKANIE (3, 0,28 s, postęp −3,8/s) → WYŁ;
//    wyłączenie (przełącznik „Tarcze”, wrak) → GASZENIE (4, postęp −2,4/s) → WYŁ. Ponowny rozruch, gdy HP ≥ 20% max;
//  • BLOKUJE tylko ostrzał (pociski, rakiety, wiązki) i tylko w ROZRUCHU / AKTYWNEJ z postępem ≥ 0,2 — kadłuby przez pole
//    przechodzą (styk okrętów nie wie o tarczy). Trafienie zabiera min(HP, obrażenia), pocisk ginie na polu (nadmiar
//    przepada — jak pętla pocisków starej gry);
//  • PRZEBICIE (dawniej odczyt mapy dziur z GPU — tu liczy rdzeń): energia trafienia (klasa `shieldImpactClass` × obrażenia,
//    liczby `SHIELD_HIT_CLASS` dawnej puli) nagrzewa biny pola (`ksztalt.js`) w promieniu klasy; energia stygnie
//    (`chlodzenie`), ponad progiem × twardość narasta przebicie B (tempo ÷ √twardość); B = 1 — DZIURA (pocisk w dziurze
//    przelatuje do kadłuba), po ostygnięciu B opada i dziura zamyka się przy B = 0. Twardość z katalogu (Atlas 2,5).
//  • WRAK nie ma tarczy (pole gaśnie); słabe pole (< 35% HP) — obraz czerwienieje i drga (`TARCZE.slabe`).
// Bez alokacji w kroku: tablice typowane, lista gorących binów.
import { ksztaltTarczy, binPunktu } from './ksztalt.js';
import { SHIP_STANCE_TUNE } from '../../game/shipModes.js';
import { shipPowerOn } from '../../game/shipPower.js';

export const STAN_TARCZY = Object.freeze({ WYL: 0, ROZRUCH: 1, AKTYWNA: 2, PEKANIE: 3, GASZENIE: 4 });
const S = STAN_TARCZY;

/** Klasy trafienia (`shieldImpactClass`): indeks w zdarzeniach i migawce. */
export const KLASA_TARCZY = Object.freeze({ pd: 0, main: 1, special: 2 });
export const NAZWY_KLAS_TARCZY = Object.freeze(['pd', 'main', 'special']);

/**
 * TRYB TARCZE gracza (dawna postawa „TARCZE” — `SHIP_STANCE_TUNE.shield` w `src/game/shipModes.js`, liczby 1:1): pole
 * 3× twardsze na przebicie i widoczne, odbudowa 2,5× szybsza i 2× wcześniej, przyjmuje 65% obrażeń; okręt wolniejszy
 * (limit lotu × 0,4, ciąg × 0,5) i mniej zwrotny (przyspieszenie obrotu × 0,45, największa prędkość obrotu × 0,55).
 */
const _P = SHIP_STANCE_TUNE.shield;
export const POSTAWA_TARCZ = Object.freeze({
  twardosc: _P.shieldHardness, odbudowa: _P.shieldRegen, opoznienie: _P.shieldDelay, przyjmuje: _P.shieldTaken,
  lot: _P.speed, ciag: _P.thrust, obrot: _P.turn, obrotMaks: _P.turnRate
});

export const TARCZE = Object.freeze({
  postawa: POSTAWA_TARCZ,
  // F2 → Tarcze → wzmocnione. Lżejsze okręty zachowują czas ładowania, duże ładują się do pełna w minutę od końca przerwy.
  wzmocnienie: Object.freeze({ pojemnosc: 2, czasLadowaniaMaks: 60, nagrzewanie: 0.5, tempoPrzebicia: 0.5 }),
  progAktywacji: 0.2,       // HP / max — ponowny rozruch (SHIELD_REACTIVATION_HP_THRESHOLD)
  progBlokowania: 0.2,      // postęp rozruchu, od którego pole blokuje (SHIELD_BLOCKING_ACTIVATION_THRESHOLD)
  aktywacja: 1.8,           // 1/s — postęp rozruchu (ACTIVATION_SPEED)
  gaszenie: 2.4,            // 1/s (DEACTIVATION_SPEED)
  pekanie: 0.28,            // s — pękanie (BREAK_DURATION)
  pekanieTempo: 3.8,        // 1/s — postęp przy pękaniu
  slabe: 0.35,              // HP / max — słabe pole (obraz)
  // przebicie (SHIELD_TUNING dawnej puli: coolTime, threshold, breachRate; zamykanie = breachDown)
  chlodzenie: 2.6,          // s — stała stygnięcia energii binu
  prog: 1.4,                // próg energii (× twardość)
  tempoPrzebicia: 1 / 0.7,  // 1/s przy twardości 1 (÷ √twardość)
  zamykanie: 1 / 2.5,       // 1/s — opadanie przebicia poniżej progu
  // energia i promień trafienia na klasę (SHIELD_HIT_CLASS: radius, energy, energyPerDmg)
  klasy: Object.freeze([
    Object.freeze({ r: 20, e: 0.04, eNaObr: 0.004 }),
    Object.freeze({ r: 42, e: 0.10, eNaObr: 0.0024 }),
    Object.freeze({ r: 115, e: 0.45, eNaObr: 0.0009 })
  ])
});

/**
 * Tarcze okrętów — liczby z dawnych tabel (sprawdza `tests/tarczeRdzen.test.mjs`):
 * Atlas — encja gracza starej gry (`src/game/shipEntity.js`: 18 000 HP, 150 HP/s po 2,5 s) i twardość z katalogu
 * kadłubów (`src/data/playerHullCatalog.js`: 2,5); pancernik TN, Bellator i Iron Skull — szablony pancerników
 * (`SUPPORT_SHIP_TEMPLATES.battleship` / `.pirate_battleship` w `src/data/ships.js`: 7 200 HP, 320 HP/s po 5,2 s).
 * Fregaty i niszczyciele TN oraz Złomiarzy biorą parametry z `.frigate_pd` i `.destroyer`. Pancernik, niszczyciel M-07 i fregata M-14 Marsa —
 * odpowiednik TN tej klasy × ~1,2 (odbudowa i opóźnienie bez zmian). Frachtowiec — statki ruchu v2 tarcz nie
 * miały (null — bez tarczy).
 */
const PANCERNIK = Object.freeze({ max: 7200, odbudowa: 320, opoznienie: 5.2, twardosc: 1 });
const NISZCZYCIEL = Object.freeze({ max: 2200, odbudowa: 200, opoznienie: 4.5, twardosc: 1 });
const FREGATA = Object.freeze({ max: 650, odbudowa: 130, opoznienie: 3.6, twardosc: 1 });
export const TARCZE_MODELI = Object.freeze({
  atlas: Object.freeze({ max: 18000, odbudowa: 150, opoznienie: 2.5, twardosc: 2.5 }),
  'supercapital-mars': Object.freeze({ max: 16000, odbudowa: 150, opoznienie: 2.5, twardosc: 2.5 }),
  'supercapital-tn': Object.freeze({ max: 17000, odbudowa: 150, opoznienie: 2.5, twardosc: 2.5 }),
  'augusta-tn': Object.freeze({ max: 62000, odbudowa: 480, opoznienie: 2.5, twardosc: 3 }),
  'olimp-mars': Object.freeze({ max: 58000, odbudowa: 440, opoznienie: 2.5, twardosc: 3 }),
  'pancernik-mars': Object.freeze({ max: 8600, odbudowa: 320, opoznienie: 5.2, twardosc: 1 }),
  'niszczyciel-mars': Object.freeze({ max: 2600, odbudowa: 200, opoznienie: 4.5, twardosc: 1 }),
  'fregata-mars': Object.freeze({ max: 800, odbudowa: 130, opoznienie: 3.6, twardosc: 1 }),
  'pancernik-tn': PANCERNIK, 'niszczyciel-tn': NISZCZYCIEL, 'fregata-tn': FREGATA,
  bellator: PANCERNIK, hasta: NISZCZYCIEL, custos: FREGATA,
  'iron-skull': PANCERNIK,
  // jacht turystyczny: lekkie pole osłonowe, żeby pierwsza seria nie szła od razu w szyby
  'jacht-tn': Object.freeze({ max: 1200, odbudowa: 160, opoznienie: 4.5, twardosc: 1 }),
  frachtowiec: null
});

/** Dane tarczy modelu (klucz rejestru) albo null — bez tarczy. */
export function tarczaModelu(klucz) { return TARCZE_MODELI[klucz] || null; }

// siatka przestrzenna środków binów (nagrzewanie w promieniu trafienia) — raz na kształt
const _siatki = new WeakMap();
function siatkaBinow(K) {
  let G = _siatki.get(K);
  if (G) return G;
  const S3 = K.srodki, n = K.nBinow, kom = 48;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let b = 0; b < n; b++) {
    const x = S3[b * 3], y = S3[b * 3 + 1], z = S3[b * 3 + 2];
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
  }
  const nx = Math.max(1, Math.ceil((x1 - x0) / kom) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / kom) + 1), nz = Math.max(1, Math.ceil((z1 - z0) / kom) + 1);
  const kl = (b) => {
    const ix = Math.floor((S3[b * 3] - x0) / kom), iy = Math.floor((S3[b * 3 + 1] - y0) / kom), iz = Math.floor((S3[b * 3 + 2] - z0) / kom);
    return (iz * ny + iy) * nx + ix;
  };
  const start = new Int32Array(nx * ny * nz + 1);
  for (let b = 0; b < n; b++) start[kl(b) + 1]++;
  for (let k = 0; k < nx * ny * nz; k++) start[k + 1] += start[k];
  const fill = start.slice(0, nx * ny * nz), lista = new Int32Array(n);
  for (let b = 0; b < n; b++) lista[fill[kl(b)]++] = b;
  G = { x0, y0, z0, kom, nx, ny, nz, start, lista };
  _siatki.set(K, G);
  return G;
}

export class TarczaOkretu {
  /** ok — okręt sceny (dane `ok.d`), def — `TARCZE_MODELI[klucz]`. */
  constructor(ok, def, mocna = false) {
    this.ok = ok;
    this.K = ksztaltTarczy(ok.d);
    this.def = def;
    this.max = def.max; this.val = def.max;
    this.odbudowa = def.odbudowa; this.opoznienie = def.opoznienie; this.twardosc = def.twardosc || 1;
    this.mocna = false;
    this.zegar = 0;                     // przerwa w ostrzale do odbudowy [s]
    this.stan = S.ROZRUCH; this.postep = 0;   // start pola = rozruch (dawny stan 'activating' encji)
    this.pekanieT = 0;
    this.wl = true;                     // włączona (przełącznik „Tarcze” sceny, wrak — `krok`)
    this.postawa = false;               // tryb TARCZE gracza: odbudowa, obrażenia, twardość (`POSTAWA_TARCZ`; scena co krok)
    this.pokaz = false;                 // tryb TARCZE z żywym polem poza skokiem: pole pokazane (obraz), lot wolniejszy
    const n = this.K.nBinow;
    this.E = new Float32Array(n);       // energia binu
    this.B = new Float32Array(n);       // przebicie binu 0…1
    this.dziury = new Uint32Array(Math.ceil(n / 32));
    this.nDziur = 0;
    this.wersjaDziur = 0;               // rośnie przy każdej zmianie bitów (migawka wysyła bity po zmianie)
    this._gor = new Int32Array(n); this._nGor = 0; this._wGor = new Uint8Array(n);
    this.licz = { trafienia: 0, pochloniete: 0, przebicia: 0, pekniecia: 0 };
    if (mocna) this.ustawWzmocnienie(true);
  }

  /** Zmiana w locie zachowuje procent HP, stan pola, zegar odbudowy i otwarte dziury. */
  ustawWzmocnienie(mocna) {
    if (this.mocna === mocna) return;
    const w = TARCZE.wzmocnienie, d = this.def;
    this.mocna = mocna;
    const max = d.max * (mocna ? w.pojemnosc : 1);
    this.val *= max / this.max;
    this.max = max;
    this.odbudowa = mocna ? Math.max(d.odbudowa * w.pojemnosc, max / w.czasLadowaniaMaks) : d.odbudowa;
  }

  /** Pole blokuje ostrzał. */
  blokuje() {
    return this.wl && this.val > 0 && (this.stan === S.ROZRUCH || this.stan === S.AKTYWNA) && this.postep >= TARCZE.progBlokowania;
  }
  /** Dziura w binie punktu ramy M. */
  dziuraW(x, y, z) {
    if (!this.nDziur) return false;
    const b = binPunktu(this.K, x, y, z);
    return (this.dziury[b >>> 5] & (1 << (b & 31))) !== 0;
  }

  /** Krok tarczy (dt [s]); wl — pole istnieje (przełącznik sceny i okręt nie jest wrakiem). */
  krok(dt, wl) {
    this.wl = wl;
    this._stygnij(dt);
    if (!wl) {
      if (this.stan === S.GASZENIE) {
        this.postep -= dt * TARCZE.gaszenie;
        if (this.postep <= 0.001) { this.stan = S.WYL; this.postep = 0; }
      } else if (this.stan !== S.WYL) {
        if (this.postep > 0.02 && this.stan !== S.PEKANIE) this.stan = S.GASZENIE;
        else { this.stan = S.WYL; this.postep = 0; }
      }
      if (shipPowerOn(this.ok)) this._odbudowa(dt);
      return;
    }
    this._odbudowa(dt);
    if (this.val <= 0) {
      if (this.stan !== S.WYL && this.stan !== S.PEKANIE) { this.stan = S.PEKANIE; this.pekanieT = TARCZE.pekanie; this.licz.pekniecia++; }
      if (this.stan === S.PEKANIE) {
        this.pekanieT -= dt;
        this.postep = Math.max(0, this.postep - dt * TARCZE.pekanieTempo);
        if (this.pekanieT <= 0) { this.stan = S.WYL; this.postep = 0; }
      } else this.postep = 0;
      return;
    }
    const naladowana = this.val >= Math.max(1, this.max * TARCZE.progAktywacji);
    if (this.stan === S.GASZENIE) {
      // przełącznik wrócił w trakcie gaszenia — pole wstaje z poziomu, na którym je złapano
      if (!naladowana) { this.stan = S.WYL; this.postep = 0; return; }
      this.stan = S.ROZRUCH;
    }
    if (this.stan === S.WYL || this.stan === S.PEKANIE) {
      if (!naladowana) { this.stan = S.WYL; this.postep = 0; return; }
      this.stan = S.ROZRUCH;
    }
    if (this.stan === S.ROZRUCH) {
      if (!naladowana) { this.stan = S.WYL; this.postep = 0; return; }
      this.postep = Math.min(1, this.postep + dt * TARCZE.aktywacja);
      if (this.postep >= 0.999) { this.stan = S.AKTYWNA; this.postep = 1; }
    } else this.postep = 1;
  }

  _odbudowa(dt) {
    if (this.zegar > 0) this.zegar = Math.max(0, this.zegar - dt);
    else if (this.val < this.max) this.val = Math.min(this.max, this.val + this.odbudowa * (this.postawa ? POSTAWA_TARCZ.odbudowa : 1) * dt);
  }

  /**
   * Trafienie w pole w punkcie (x, y, z) ramy M: obrażenia → HP (min), zegar odbudowy, energia binów (przebicie).
   * klasa — `KLASA_TARCZY`. Zwraca pochłonięte HP.
   */
  trafienie(x, y, z, obrazenia, klasa) {
    const dmg = Math.max(0, obrazenia || 0);
    const a = Math.min(this.val, dmg * (this.postawa ? POSTAWA_TARCZ.przyjmuje : 1));
    this.val -= a;
    this.zegar = this.opoznienie * (this.postawa ? POSTAWA_TARCZ.opoznienie : 1);
    this.licz.trafienia++; this.licz.pochloniete += a;
    this._nagrzej(x, y, z, dmg, klasa);
    return a;
  }

  _nagrzej(x, y, z, dmg, klasa) {
    const kl = TARCZE.klasy[klasa] || TARCZE.klasy[1];
    const e0 = (kl.e + kl.eNaObr * dmg) * (this.mocna ? TARCZE.wzmocnienie.nagrzewanie : 1);
    const r = kl.r, r2 = r * r, zas = r * 3;
    const K = this.K, G = siatkaBinow(K), S3 = K.srodki;
    const ix0 = Math.max(0, Math.floor((x - zas - G.x0) / G.kom)), ix1 = Math.min(G.nx - 1, Math.floor((x + zas - G.x0) / G.kom));
    const iy0 = Math.max(0, Math.floor((y - zas - G.y0) / G.kom)), iy1 = Math.min(G.ny - 1, Math.floor((y + zas - G.y0) / G.kom));
    const iz0 = Math.max(0, Math.floor((z - zas - G.z0) / G.kom)), iz1 = Math.min(G.nz - 1, Math.floor((z + zas - G.z0) / G.kom));
    let traf = false;
    for (let iz = iz0; iz <= iz1; iz++) for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const k = (iz * G.ny + iy) * G.nx + ix;
      for (let q = G.start[k]; q < G.start[k + 1]; q++) {
        const b = G.lista[q];
        const dx = S3[b * 3] - x, dy = S3[b * 3 + 1] - y, dz = S3[b * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > zas * zas) continue;
        // energia binu w miejscu (bez wywołania z liczbą — V8 pakowałby ją w obiekt)
        const E = this.E;
        E[b] = Math.min(12, E[b] + e0 * Math.exp(-d2 / r2));
        if (!this._wGor[b]) { this._wGor[b] = 1; this._gor[this._nGor++] = b; }
        traf = true;
      }
    }
    // trafienie dalej od środków binów niż 3 r (biny rzadsze niż promień klasy) — najbliższy bin dostaje energię
    if (!traf) this._dodajE(binPunktu(K, x, y, z), e0);
  }
  _dodajE(b, e) {
    this.E[b] = Math.min(12, this.E[b] + e);
    if (!this._wGor[b]) { this._wGor[b] = 1; this._gor[this._nGor++] = b; }
  }

  _stygnij(dt) {
    if (!this._nGor) return;
    const tw = this.twardosc * (this.postawa ? POSTAWA_TARCZ.twardosc : 1);
    const ch = Math.exp(-dt / TARCZE.chlodzenie), prog = TARCZE.prog * tw;
    const tempo = TARCZE.tempoPrzebicia * (this.mocna ? TARCZE.wzmocnienie.tempoPrzebicia : 1);
    const narast = tempo / Math.sqrt(tw) * dt, opad = TARCZE.zamykanie * dt;
    const E = this.E, B = this.B, L = this._gor;
    let i = 0;
    while (i < this._nGor) {
      const b = L[i];
      E[b] *= ch;
      const m = 1 << (b & 31), w = b >>> 5;
      if (E[b] > prog && this.wl) {
        B[b] = Math.min(1, B[b] + narast);
        if (B[b] >= 1 && !(this.dziury[w] & m)) { this.dziury[w] |= m; this.nDziur++; this.wersjaDziur++; this.licz.przebicia++; }
      } else if (B[b] > 0) {
        B[b] = Math.max(0, B[b] - opad);
        if (B[b] <= 0 && (this.dziury[w] & m)) { this.dziury[w] &= ~m; this.nDziur--; this.wersjaDziur++; }
      }
      if (E[b] < 0.004 && B[b] <= 0) { E[b] = 0; this._wGor[b] = 0; L[i] = L[--this._nGor]; continue; }
      i++;
    }
  }

  /** Udział HP (0…1). */
  udzial() { return this.max > 0 ? this.val / this.max : 0; }
}
