// NOWA GRA — „WNĘTRZNOŚCI” OKRĘTU W RDZENIU (moduł czysty: bez three, DOM i okna; liczony w workerze fizyki razem
// z `ScenaSzkieletu` — `sc.wnetrznosci`). Słowa użytkownika (2026-12-14): „»wnętrzności« statków — rdzeń, silniki oraz
// dym (ten co był wcześniej, jak statek ginął)”, „tak z urwanym stanowiskiem broni, ale bez prądu z rdzenia”.
//
// RDZEŃ REAKTORA: komora w środku kadłuba (`dane.js`: miejsce, promień, wytrzymałość na model) w ramie M. Niszczy go to,
// co naprawdę do niego dochodzi:
//  - pocisk / wiązka: energia, która przeszła przez trafioną płytę I przez belki szkieletu na torze PRZED komorą
//    (`belkiStrzalu` z `tRdzen` — ta sama pamięć HP belek), gdy tor przecina kulę komory;
//  - wybuch (rakieta): obrażenia wybuchu × `wybuchUdzial` z zanikiem (1 − odległość od brzegu komory / promień wybuchu)²;
//  - taran i cięcie szkieletu: zerwane ≥ `komoraZerwane` belek komory (szkielet wokół reaktora).
// Zniszczony rdzeń = okręt ginie OD RAZU (wrak, powód „rdzeń reaktora”) + WYBUCH REAKTORA: belki w promieniu
// `wybuchPromien` × r komory pękają z zanikiem, płyty i części w promieniu × `plytyPromien` odrywają się i odlatują od
// komory jako płyty (kopnięcie z zanikiem), węzły dostają pchnięcie promieniste (rozpad szkieletu rozpycha części).
//
// SILNIKI: część `czesc__silnik` oderwana, rozbita albo na odciętej części = jej ciąg znika. Ciąg główny okrętu ×
// udział żywych (waga — masa części), moment z niesymetrii (ramię w Y) obraca okręt przy ciągu (`lot.js`: `s.ciag`,
// `s.momentCiagu`), obrót sterami × (`obrotZSilnikow` + reszta × udział). Bez silników głównych — dryf (RCS zostaje:
// boki, pion, obrót słabszy). Gracz i NPC (pilot AI ten sam model lotu — znosi go, poprawia kurs sterami, ile umie).
//
// ŚMIERĆ OKRĘTU (każdy powód): zdarzenie kroku dla obrazu — `RDZEN` (duży wybuch reaktora) albo `SMIERC` (rozpad
// konstrukcji: mniejsze wybuchy wtórne i dym). Gracz też ginie (rdzeń albo rozpad): `ok.zniszczony` — bez lotu, broń
// zablokowana, AI go nie celuje. Wrak milknie i dryfuje jak dotąd.
//
// ZDARZENIA kroku (Float64Array, `ZD_WN` liczb, świat fizyki) idą migawką (`zbierzWnetrznosci`); obraz nie zmienia wyniku.
// Bez alokacji w kroku (tablice per okręt raz, zdarzenia w buforze stałym). Wyłączone (`wl` = false, domyślnie w rdzeniu
// — testy, demo, narzędzia bez rozkazu): ani rdzenia, ani utraty ciągu, ani zdarzeń — jak przed wnętrznościami.
import { wnetrznosciModelu } from './dane.js';
export { wnetrznosciModelu, RDZENIE_MODELI } from './dane.js';
import { belkiStrzalu, STROJ_BELEK_BRONI } from '../plyty/bronBelki.js';
import { PRZYCZYNA, MAX_MOC } from '../plyty/mocowania.js';
import { POZA_FLOAT } from '../plyty/plyty.js';

export const WNETRZNOSCI = Object.freeze({
  komoraZerwane: 0.5,       // udział zerwanych belek komory → rdzeń zniszczony (taran, cięcie szkieletu)
  wybuchUdzial: 0.6,        // część obrażeń wybuchu rakiety, która dochodzi do komory (z zanikiem)
  // wybuch reaktora (symulacja)
  wybuchPromien: 3.2,       // × r komory — belki pękają z zanikiem (1 − d / R)²
  wybuchSzerokosc: 1.0,     // × pół szerokości kadłuba (większe z dwóch)
  wybuchEnergia: 30000,     // energia wybuchu belek w środku (× twardość okrętu; zanik (1 − d / R)² — `belkiStrzalu`)
  plytyPromien: 0.65,       // × promień wybuchu — płyty i części odrywają się (dalej zostają na szkielecie)
  plytyV: Object.freeze([45, 160]),   // [j/s] kopnięcie płyty przy brzegu i przy komorze
  wezlyDv: 140,             // [j/s] pchnięcie węzłów przy komorze (zanik f²)
  // silniki
  obrotZSilnikow: 0.4,      // część zdolności obrotu, którą niosą silniki główne (wektorowanie dysz)
  momentK: 2.5,             // moment z niesymetrii: α = a · ramię / (L² / 12) × momentK
  momentMaks: 0.8,          // α ≤ tyle × przyspieszenie obrotu tabeli (stery jeszcze przeważają)
  znosK: 0.6,               // znos w bok: ułamek ciągu = ramię / pół szerokości kadłuba × znosK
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
  stanowiskoV: Object.freeze([20, 70])   // [j/s] kopnięcie płyt
});

/** Rodzaje zdarzeń (pole 0 rekordu). */
export const TYP_WN = Object.freeze({ RDZEN: 1, SMIERC: 2, SILNIK: 3, WYRWA: 4, STANOWISKO: 5 });
/** Rekord zdarzenia: typ, okręt, punkt (3), prędkość okrętu (3), rozmiar, kierunek (3) — świat fizyki. */
export const ZD_WN = 12;
/** Stan okrętu w migawce: hp rdzenia (ułamek), rdzeń zniszczony, udział ciągu, żywe silniki, wszystkie, powietrze, zniszczony. */
export const STAN_WN = 7;

const _p = [0, 0, 0];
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
const _bronWyb = { promien: 0, wybuch: 0, obrazenia: 0 };

/** Stan wnętrzności okrętu (raz na okręt, leniwie — tablice bez alokacji w kroku). */
function stanOkretu(ok) {
  const W = wnetrznosciModelu(ok.d, ok.sz, ok.model.P0);
  const n = W.silniki.n;
  return {
    W, hp: W.rdzen.hp * 1, hpMax: W.rdzen.hp * 1, rdzenZniszczony: false,
    silZyje: new Uint8Array(n).fill(1), silZywe: n, udzial: 1, ramie: 0, znos: 0, silnikT: -1e9,
    powietrze: 1,
    // wyrwy: chwile końca czynnych upustów (najwięcej `wyrwyNaraz`), ostatnia wyrwa; ostatnie stanowisko
    wyrwyDo: new Float64Array(WNETRZNOSCI.wyrwyNaraz), wyrwaT: -1e9, stanowiskoT: -1e9, wyrwy: 0, stanowiska: 0
  };
}

/** Obiekt płyt przypięty i w ciele głównym (jak wieża: `walka.js` `_zyje`). */
function obiektWKadlubie(ok, o) {
  if (ok.stan.stan[o] !== 0) return false;
  const M = ok.d.M, m = ok.model;
  let gl = 0, wsz = 0;
  for (let j = 0, nr = M.nRozne[o]; j < nr; j++) { const k = M.rozne[o * MAX_MOC + j]; const c = m.indeksCiala(k); if (c < 0) continue; wsz++; if (c === 0) gl++; }
  return wsz > 0 && gl * 2 >= wsz;
}

export class Wnetrznosci {
  constructor(sc) {
    this.sc = sc;
    this.wl = false;
    this.zd = new Float64Array(WNETRZNOSCI.maksZdarzen * ZD_WN); this.nZd = 0;
    this.licz = { rdzenTrafienia: 0, rdzenEnergia: 0, rdzenZniszczone: 0, smierci: 0, silnikiStracone: 0, wyrwy: 0, wyrwyOdrzucone: 0, stanowiska: 0 };
    this._wyrwyKroku = 0;
  }

  /** Wnętrzności wł. / wył. (rozkaz `wnetrznosci`; przeżywa reset). */
  ustaw(wl) { this.wl = !!wl; return this.wl; }

  stan(ok) { return ok.wn || (ok.wn = stanOkretu(ok)); }

  _zdarzenie(typ, ok, x, y, z, rozmiar, dx = 0, dy = 0, dz = 0) {
    if (this.nZd >= WNETRZNOSCI.maksZdarzen) return;
    const Z = this.zd, o = this.nZd++ * ZD_WN, v = ok.model.bodies[0].vel;
    Z[o] = typ; Z[o + 1] = ok.id; Z[o + 2] = x; Z[o + 3] = y; Z[o + 4] = z; Z[o + 5] = v.x; Z[o + 6] = v.y; Z[o + 7] = v.z;
    Z[o + 8] = rozmiar; Z[o + 9] = dx; Z[o + 10] = dy; Z[o + 11] = dz;
  }

  /** Początek kroku sceny: zdarzenia od nowa (trafienia z walki dopisują się w tym kroku). */
  poczatekKroku() { this.nZd = 0; this._wyrwyKroku = 0; }

  // ------------------------------------------------------------------------------------------- trafienie

  /**
   * Parametr wejścia toru (ro + t · rd, rama M) w kulę komory albo NaN. Tor z trafienia — pocisk, który przeszedł przez
   * poszycie, idzie dalej w głąb (rd jednostkowy).
   */
  tRdzenia(ok, ro, rd) {
    if (!this.wl) return NaN;
    const s = this.stan(ok);
    if (s.rdzenZniszczony) return NaN;
    const R = s.W.rdzen;
    const ox = ro[0] - R.x, oy = ro[1] - R.y, oz = ro[2] - R.z;
    const b = ox * rd[0] + oy * rd[1] + oz * rd[2], c = ox * ox + oy * oy + oz * oz - R.r * R.r;
    const disc = b * b - c;
    if (disc < 0) return NaN;
    const t1 = -b + Math.sqrt(disc);
    if (t1 < 0) return NaN;                   // komora za strzelcem
    return Math.max(0, -b - Math.sqrt(disc));
  }

  /**
   * Po trafieniu (`ScenaSzkieletu._trafienie`): energia przy komorze (`przyRdzeniu` z `belkiStrzalu`, NaN — tor jej nie
   * przecina), wybuch broni w punkcie trafienia (rama M). Zwraca obrażenia rdzenia w tym trafieniu.
   */
  poTrafieniu(ok, bron, przyRdzeniu, px, py, pz) {
    if (!this.wl) return 0;
    const s = this.stan(ok);
    if (s.rdzenZniszczony) return 0;
    let dmg = przyRdzeniu > 0 ? przyRdzeniu : 0;
    if (bron.wybuch > 0) {
      const R = s.W.rdzen, dx = px - R.x, dy = py - R.y, dz = pz - R.z;
      const d = Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - R.r);
      if (d < bron.wybuch) { const f = 1 - d / bron.wybuch; dmg += bron.obrazenia * WNETRZNOSCI.wybuchUdzial * f * f; }
    }
    if (dmg <= 0) return 0;
    s.hp -= dmg;
    this.licz.rdzenTrafienia++; this.licz.rdzenEnergia += dmg;
    return dmg;
  }

  // ------------------------------------------------------------------------------------------- krok

  /**
   * Po kroku okrętów (płyty i belki z końca kroku), przed walką: rdzenie (trafienia z poprzedniego kroku walki i taran),
   * silniki, śmierć od rdzenia. Śmierć przez rozpad zgłasza scena (`smierc`).
   */
  krok() {
    if (!this.wl) return;
    const L = this.sc.okrety;
    for (let i = 0; i < L.length; i++) {
      const ok = L[i];
      const s = this.stan(ok);
      if (ok.zniszczony && s.rdzenZniszczony) { this._silniki(ok, s); continue; }
      if (!s.rdzenZniszczony) {
        // komora: zerwane belki szkieletu wokół reaktora
        const K = s.W.komora, zerw = ok.zerw;
        let z = 0;
        for (let k = 0; k < K.length; k++) z += zerw[K[k]];
        if (K.length && z >= WNETRZNOSCI.komoraZerwane * K.length) s.hp = Math.min(s.hp, 0);
        if (s.hp <= 0) this._zniszczRdzen(ok, s);
      }
      this._silniki(ok, s);
      if (!ok.zniszczony && ok.stan.zdarzenia.length) this._wyrwy(ok, s);
    }
  }

  /** Okręt zginął przez rozpad konstrukcji (scena: `ocenRozbicie`) — zdarzenie śmierci dla obrazu. */
  smierc(ok, powod) {
    if (!this.wl) return;
    if (ok.zniszczony) return;
    ok.zniszczony = true;
    ok.dzialajacy = false; ok.wrakPowod = powod;
    const b = ok.model.bodies[0];
    this.licz.smierci++;
    this._zdarzenie(TYP_WN.SMIERC, ok, b.pos.x, b.pos.y, b.pos.z, ok.d.promien || 300);
  }

  _zniszczRdzen(ok, s) {
    s.rdzenZniszczony = true; s.hp = 0;
    ok.zniszczony = true; ok.dzialajacy = false; ok.wrakPowod = 'rdzeń reaktora';
    this.licz.rdzenZniszczone++;
    const R = s.W.rdzen, m = ok.model;
    this._wybuch(ok, R.x, R.y, R.z, R.r);
    m.zRamy(R.x, R.y, R.z, _p);
    this._zdarzenie(TYP_WN.RDZEN, ok, _p[0], _p[1], _p[2], R.r);
  }

  /**
   * WYBUCH REAKTORA w ramie M (c — środek komory, r — promień): belki, płyty, węzły. Bez alokacji poza listą belek
   * z `belkiStrzalu` (raz na śmierć okrętu).
   */
  _wybuch(ok, cx, cy, cz, r, T = WNETRZNOSCI) {
    // promień: większe z (× r komory, × pół szerokości kadłuba) — wybuch reaktora przecina kadłub w poprzek
    const ob = ok.d.obrys, Rw = Math.max(r * T.wybuchPromien, T.wybuchSzerokosc * 0.5 * (ob.y1 - ob.y0));
    const w = this._impuls(ok, cx, cy, cz, Rw, T.wybuchEnergia, Rw * T.plytyPromien, T.plytyV[0], T.plytyV[1], T.wezlyDv);
    ok.wybuchBelki = w.belki; ok.wybuchPlyty = w.plyty;
  }

  /**
   * IMPULS ROZRYWAJĄCY w ramie M (c — środek): belki w promieniu Rw pękają z zanikiem (energia E × twardość w środku),
   * płyty i części w promieniu Rp odrywają się i odlatują od środka jako płyty (v0 przy brzegu … v1 przy środku), węzły
   * w promieniu Rw dostają pchnięcie promieniste dv (zanik f²). Zwraca { belki, plyty } (obiekt trwały).
   */
  _impuls(ok, cx, cy, cz, Rw, E, Rp, v0, v1, dvW) {
    const m = ok.model, st = ok.stan, X = ok.X, Rm = m.ramaM.R;
    // belki w promieniu (część wybuchowa `belkiStrzalu`; tor zerowy — bez cięcia wzdłuż toru)
    _bronWyb.wybuch = Rw; _bronWyb.obrazenia = E * (ok.d.twardosc || 1) / STROJ_BELEK_BRONI.wybuchUdzial; _bronWyb.promien = 0;
    const hpTab = ok.hpBelek || (ok.hpBelek = new Float32Array(ok.sz.a.length).fill(NaN));
    const wb = belkiStrzalu(ok.sz, X, ok.zerw, ok.d.twardosc || 1, _bronWyb, 0, cx, cy, cz, 1, 0, 0, 0, cx, cy, cz, hpTab);
    if (wb.belki.length) { m.zerwijBelki(wb.belki); for (const e of wb.belki) ok.zerw[e] = 1; }
    _wynik.belki = wb.belki.length;
    // płyty i części: odrywają się i odlatują od komory (jako płyty — lot analityczny `StanPlyt`)
    const M = st.M, P = st.poza;
    let nPl = 0;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, sx = M.srodek[o * 3], sy = M.srodek[o * 3 + 1], sz = M.srodek[o * 3 + 2];
      const mx = P[b] * sx + P[b + 1] * sy + P[b + 2] * sz + P[b + 3] - cx;
      const my = P[b + 4] * sx + P[b + 5] * sy + P[b + 6] * sz + P[b + 7] - cy;
      const mz = P[b + 8] * sx + P[b + 9] * sy + P[b + 10] * sz + P[b + 11] - cz;
      const d = Math.sqrt(mx * mx + my * my + mz * mz);
      if (d >= Rp) continue;
      const f = 1 - d / Rp;
      const v = (v0 + (v1 - v0) * f) * (0.75 + 0.5 * st.los());
      const l = d > 1e-6 ? d : 1, ux = d > 1e-6 ? mx / l : 0, uy = d > 1e-6 ? my / l : 0, uz = d > 1e-6 ? mz / l : 1;
      const kx = Rm[0] * ux + Rm[1] * uy + Rm[2] * uz, ky = Rm[3] * ux + Rm[4] * uy + Rm[5] * uz, kz = Rm[6] * ux + Rm[7] * uy + Rm[8] * uz;
      st.hp[o] = 0;
      if (st.oderwij(m, o, PRZYCZYNA.BRON, kx * v, ky * v, kz * v, this.sc.czas)) nPl++;
    }
    _wynik.plyty = nPl;
    // węzły: pchnięcie promieniste od komory (ruch względny — szkielet rozpycha rozerwane części)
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
    ok.wymusBelki = true; ok.liniaBrudna = true; ok.brylyBrudne = true;
    return _wynik;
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
      if (M.typ[o] !== 0) continue;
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
      s.wyrwyDo[wolny] = czas + T.wyrwaCzas; s.wyrwaT = czas; s.powietrze = Math.max(0, s.powietrze - T.wyrwaKoszt); s.wyrwy++;
      this._wyrwyKroku++; this.licz.wyrwy++;
      const m = ok.model, R = m.ramaM.R;
      m.zRamy(x, y, z, _p);
      const r = Math.min(45, Math.max(10, 0.45 * M.rozmiar[o]));
      this._zdarzenie(TYP_WN.WYRWA, ok, _p[0], _p[1], _p[2], r, R[1] * ny + R[2] * nz, R[4] * ny + R[5] * nz, R[7] * ny + R[8] * nz);
    }
  }

  /** Czynne wyrwy wszystkich okrętów (upust w toku). */
  _czynneWyrwy() {
    const L = this.sc.okrety, czas = this.sc.czas;
    let n = 0;
    for (let i = 0; i < L.length; i++) { const w = L[i].wn; if (!w) continue; for (let k = 0; k < w.wyrwyDo.length; k++) if (w.wyrwyDo[k] > czas) n++; }
    return n;
  }

  /**
   * URWANE STANOWISKO (walka: wieża `i` okrętu przestała żyć — obiekt oderwany, rozbity albo na odciętej części): wtórny
   * wybuch zawartości (zdarzenie dla obrazu: rodzaj z broni, wielkość ze skali wieży) i mały impuls rozrywający sąsiednie
   * płyty. Okręt zniszczony (wybuch reaktora, rozpad) — bez zdarzeń: setki wież naraz giną w wybuchu okrętu.
   * Rekord: rozmiar = rodzaj × 1000 + promień obrazu [j.].
   */
  stanowisko(ok, w, B) {
    if (!this.wl || ok.zniszczony) return;
    const s = this.stan(ok), T = WNETRZNOSCI, czas = this.sc.czas;
    if (czas - s.stanowiskoT < T.stanowiskoOdstep) return;
    s.stanowiskoT = czas; s.stanowiska++; this.licz.stanowiska++;
    const p = w.p, sk = Math.max(0.3, w.skala || 1);
    // czop w spoczynku (poza obiektu w P0 = tożsamość) — gniazdo w kadłubie, nie wieża, która odlatuje z płytą
    const R = Math.max(12, T.stanowiskoPromien * sk);
    this._impuls(ok, p[0], p[1], p[2], R, T.stanowiskoEnergia * sk, R, T.stanowiskoV[0], T.stanowiskoV[1], 30);
    const m = ok.model, Rm = m.ramaM.R, g = w.gora || 1;
    m.zRamy(p[0], p[1], p[2], _p);
    // kierunek „na zewnątrz”: góra gniazda (wieża dolna — w dół) z domieszką burty
    const ly = p[1] >= 0 ? 0.35 : -0.35;
    const rodzaj = rodzajStanowiska(B);
    this._zdarzenie(TYP_WN.STANOWISKO, ok, _p[0], _p[1], _p[2], rodzaj * 1000 + Math.round(15 + 14 * sk), Rm[1] * ly + Rm[2] * g, Rm[4] * ly + Rm[5] * g, Rm[7] * ly + Rm[8] * g);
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
          if (this.sc.czas - s.silnikT >= WNETRZNOSCI.silnikOdstep && !ok.zniszczony) {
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
    // ramię: Σ w·y żywych / Σ w wszystkich [j.] → α = a · ramię / (L² / 12) × momentK (lot.js mnoży przez a)
    const ob = ok.d.obrys, L = Math.max(50, ob.x1 - ob.x0);
    const ram = S.wSuma > 0 ? (wy - S.wySuma) / S.wSuma : 0;     // względem kompletu (model prawie symetryczny) [j.]
    s.ramie = ram / (L * L / 12) * WNETRZNOSCI.momentK;
    // znos: ułamek ciągu w bok (/ udział — lot.js mnoży przez ciąg po udziale)
    s.znos = s.udzial > 1e-6 ? ram / Math.max(20, 0.5 * (ob.y1 - ob.y0)) * WNETRZNOSCI.znosK / s.udzial : 0;
  }

  /**
   * Ciąg okrętu do modelu lotu (`lot.js`): `s.ciag` (udział), `s.momentCiagu` [rad/s² na j/s² ciągu], `s.obrotK` (mnożnik
   * zdolności obrotu), `s.momentMaks`. Wyłączone — pełny ciąg.
   */
  ciagLotu(ok, s) {
    if (!this.wl || !ok.wn) { s.ciag = 1; s.momentCiagu = 0; s.znosCiagu = 0; s.obrotK = 1; return; }
    const w = ok.wn, T = WNETRZNOSCI;
    s.ciag = w.udzial;
    s.momentCiagu = w.ramie; s.znosCiagu = w.znos;
    s.obrotK = (1 - T.obrotZSilnikow) + T.obrotZSilnikow * w.udzial;
    s.momentMaks = T.momentMaks;
  }
}

// ------------------------------------------------------------------------------------------- migawka

/** Worker: stan wnętrzności po kroku → pakiet (stan okrętów w kolejności `sc.okrety`, zdarzenia kroku). */
export function zbierzWnetrznosci(sc) {
  const W = sc.wnetrznosci;
  if (!W) return null;
  const L = sc.okrety, st = new Float64Array(L.length * STAN_WN);
  for (let i = 0; i < L.length; i++) {
    const ok = L[i], s = ok.wn, o = i * STAN_WN;
    st[o] = s ? Math.max(0, s.hp / s.hpMax) : 1; st[o + 1] = s && s.rdzenZniszczony ? 1 : 0; st[o + 2] = s ? s.udzial : 1;
    st[o + 3] = s ? s.silZywe : -1; st[o + 4] = s ? s.W.silniki.n : -1; st[o + 5] = s ? s.powietrze : 1; st[o + 6] = ok.zniszczony ? 1 : 0;
  }
  return { wl: W.wl, stan: st, zd: W.zd.slice(0, W.nZd * ZD_WN), licz: { ...W.licz } };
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
    const s = ok.wnStan || (ok.wnStan = { rdzen: 1, rdzenZniszczony: false, ciag: 1, silnikiZywe: -1, silniki: -1, powietrze: 1 });
    s.rdzen = k.stan[o]; s.rdzenZniszczony = k.stan[o + 1] > 0; s.ciag = k.stan[o + 2]; s.silnikiZywe = k.stan[o + 3]; s.silniki = k.stan[o + 4];
    s.powietrze = k.stan[o + 5];
    ok.zniszczony = k.stan[o + 6] > 0;
  }
}

