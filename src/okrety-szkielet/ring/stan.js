// ============================================================
// RING W FIZYCE (moduł czysty): okręty, ich odłamy, płyty w locie i pociski uderzają w ściany ringu.
//
// Gdzie stoi ściana, mówi POLE RINGU (umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md). Bez ringu `sc.ring` = null i nic się nie liczy.
// Ring jest nieruchomy i się nie niszczy. Reszta wygląda jak styk dwóch okrętów (`fizyka/stykOkretow.js`): impuls na sztywny kadłub,
// zgniot węzłów, pękanie belek i odpadanie płyt z odkształcenia. Iskry idą tą samą drogą co iskry okrętów.
//
//  1. KTO JEST BLISKO. Kadłub to kulki pod poszyciem w drzewie kul (`punkty.js`). Pole odpowiada „ile metrów do ściany”, więc jedna
//     odpowiedź dla dużej kuli skreśla setki punktów. Okręt na środku kanału kończy na kulach grup.
//  2. ŚCIANA CIEŃSZA OD KROKU. Przy 1000 m/s okręt przelatuje w kroku 17 m. Każdy punkt idzie po odcinku swojego ruchu, a w styku
//     pamięta KOTWICĘ: miejsce na powierzchni po tej stronie, od której wszedł. Kotwica ślizga się po ścianie za punktem i nigdy nie
//     przechodzi na drugą stronę, choćby kadłub zdążył wejść głębiej, niż ściana jest gruba.
//  3. ILE BOLI (`kontakt.js`). Do `RING.bezSzkody` ściana zatrzymuje sztywny kadłub bez śladu. Szybciej: kadłub traci zbliżanie
//     stopniowo, a to, czego nie stracił, bierze zgniot przedniej części.
//  4. WYPROWADZANIE. Okręt puszczony w bryle (koniec skoku, włączone kolizje, narzędzia) nie zderza się z nią, dopóki cały z niej nie wyjdzie:
//     `pozy.js` szuka najbliższego miejsca, w którym kadłub jest wolny, a ściana przesuwa go tam w kilka sekund. Przesuwa miejsce, nie prędkość,
//     bo prędkość gasi model lotu. Punkt, który dopiero teraz wchodzi w ścianę, zatrzymuje okręt miękko, bez szkody.
//  5. PRZEPUSTKA jednego punktu: zgniot potrafi wcisnąć kawałek poszycia głęboko za ścianę. Taki punkt nie zderza się, dopóki nie wyjdzie.
//  6. NISKI PRÓG (`ROG`). Ściana kanału ma żebra. Kadłub, który sunie wzdłuż niej, wsuwa się o parę metrów w lukę między nimi i trafiałby czołem
//     w bok następnego żebra. Gdy ten próg jest niski, punkt opiera się od razu o jego wierzch, a kadłub zsuwa się w bok jak po ukosie.
//  7. GŁADKA ŚCIANA MAŁEGO OKRĘTU (`GLADKA`). Okręt do rozmiaru Bellatora mieści się w luce między filarami, więc każde otarcie kończyło się czołem w następnym
//     filarze. Taki okręt lecący szybko wzdłuż ringu opiera się o lica filarów, jakby luk nie było. Wolno, bokiem albo pod większym kątem wlatuje w lukę
//     jak dawniej, a przeszkoda, która wystaje dalej niż lica, zatrzymuje go czołem.
//
// Liczby idą tablicami, nie argumentami: niewklejone wywołanie z ułamkiem zostawia śmieci na stercie.
// ============================================================
import { DT } from '../stale.js';
import { activeRegion } from '../../game/beamActiveRegion3D.js';
import { SLAD, zapiszSlad } from '../obraz/iskryFizyka.js';
import { PRZYCZYNA } from '../plyty/mocowania.js';
import { promienWObiekty } from '../plyty/bron.js';
import { W_GRUPIE, W_KLASTRZE, kule, punktyRingu } from './punkty.js';
import { Kontakt } from './kontakt.js';
import { PozyRingu, noweSzukanie } from './pozy.js';

export const RING = Object.freeze({
  /** pas przekroju ringu, gdy pole nie poda własnego [m] */
  pas: Object.freeze({ bokOd: -23000, bokDo: 13000, zOd: -6500, zDo: 4500 }),
  /** o tyle pole może zawyżyć odległość [m] */
  blad: 8,
  /** styk zaczyna się tyle przed ścianą [m]: szum pola nie gubi kontaktu z kroku na krok */
  skora: 0.25,
  /** normalna styku skręca za ścianą na tylu metrach poślizgu, chyba że cosinus kąta spadł poniżej `naroznik` */
  gladko: 40, naroznik: 0.85,
  /** punkt, którego kotwica jest dalej niż tyle [m], ściana puszcza */
  zgubiony: 400,
  /** [m] punkt, który na początku kroku był głębiej, dostaje przepustkę zamiast kontaktu */
  wBryle: 30,
  /** wyprowadzanie z bryły: luz na końcu drogi [m], przyspieszenie = droga / `czas`² w granicach `a` [m/s²], najszybszy lot w tym czasie [m/s] i jak szybko do niego hamuje [s], pytań do pola na krok przy szukaniu */
  wyprowadza: Object.freeze({ luz: 5, czas: 3.5, a: Object.freeze([40, 700]), lot: 150, hamuje: 0.15, obrot: 0.3, porcja: 6000 }),
  /** [kroków] tyle okręt może stać z punktami w ścianie, zanim zostanie wyprowadzony */
  tkwi: 150,
  /** wypychanie wciśniętych punktów: przyspieszenie [m/s²], prędkość = podstawa + k · głębokość, najwyżej tyle [m/s] */
  wypycha: Object.freeze({ a: 60, podstawa: 4, k: 0.8, maks: 45 }),
  /** okręt przesunięty w kroku o tyle [m] więcej, niż leciał, ktoś przestawił: zaczyna jak po puszczeniu */
  przestawiony: 25,
  /** odłam z mniejszą liczbą węzłów odbija się jak kulka i nie gniecie się dalej */
  odlam: 6,
  /** odłamy i płyty: sprężystość i tarcie odbicia */
  odbicie: 0.22, tarcieOdlamu: 0.3,
  /** zadrapania: płyt na krok, prędkość poślizgu bez śladu [m/s], ubytek wytrzymałości płyty na sekundę szorowania z 500 m/s */
  rysy: 2, rysyOd: 60, rysyNaS: 0.22,
  /** odstęp zdarzeń dla obrazu [s] i najmniejsza prędkość, o której warto powiedzieć [m/s] */
  co: 0.1, cicho: 4
});

/** Rodzaje zdarzeń ringu. */
export const TYP_RINGU = Object.freeze({ UDAR: 1, TARCIE: 2, ZGNIOT: 3, POCISK: 4 });
/** Rekord zdarzenia: numer, rodzaj, okręt (−1 — pocisk), punkt (3), normalna ściany (3), prędkość kadłuba w punkcie (3), zbliżanie, poślizg. */
export const ZD_RINGU = 14;
/** Niski próg na drodze punktu: od tej prędkości [m/s], najwyższy próg = `h0` + `h` rozstawów punktów [m], tak daleko w bok musi być wolno [m], na takiej drodze [m] wierzch rośnie najwyżej o `wzrost` na metr, punkt trzyma się wierzchu na tylu metrach drogi; za sobą, najdalej `zaSoba` m, ta sama ściana jest bliżej niż `wierzchBlisko`. */
export const ROG = Object.freeze({ v: 40, czolo: 0.3, h0: 8, h: 0.8, obok: 60, wierzch: 120, wzrost: 0.28, droga: 150, zaSoba: 1000, wierzchBlisko: 45 });
/**
 * Gładka ściana: dla okrętu o promieniu do `promien` [m], szybszego wzdłuż ringu niż `v` [m/s], gdy ku ścianie leci najwyżej `kat` tej prędkości. Ściana w danym miejscu
 * jest wtedy tam, gdzie wystaje najdalej w oknie ± `okno` m wzdłuż ringu (filary stoją co 473 m), próbowanym co `co` m. Kto jest za nią głębiej niż `gleboko` m,
 * jest już w luce i nic go nie wypycha. Gdy prawdziwa ściana jest tam dalej o ponad `filar` m, kontakt wisi nad luką i sam poślizg po nim nie iskrzy. Tylko w kanale (`bok` do ± tyle, `z` poniżej): nad miastem okręt schodzi między domy jak dawniej.
 */
export const GLADKA = Object.freeze({ promien: 400, bok: 1400, z: -600, v: 90, kat: 0.36, okno: 240, co: 48, gleboko: 18, filar: 6 });
const PROB = 2 * Math.round(GLADKA.okno / GLADKA.co) + 1;
const MAKS_ZD = 32, SLADOW = 40, MAKS_ODCINEK = 96;

const TAU = 2 * Math.PI;
let _P = new Float64Array(3 * 4096), _D = new Float64Array(4096), _N = new Float64Array(3 * 4096), _I = new Int32Array(4096), _J = new Int32Array(4096), _T = new Float64Array(4096), _dl = new Float64Array(4096);
function miejsce(n) {
  if (_D.length >= n) return;
  const m = Math.max(n, _D.length * 2);
  _P = new Float64Array(3 * m); _D = new Float64Array(m); _N = new Float64Array(3 * m); _I = new Int32Array(m); _J = new Int32Array(m); _T = new Float64Array(m); _dl = new Float64Array(m);
}

/** Stan jednego okrętu przy ringu. Punkty należą do ciał (`cialo`), a kotwice do punktów, więc rozpad kadłuba ich nie gubi. */
class OkretRingu {
  constructor(ok) {
    const W = this.W = punktyRingu(ok.sz, ok.pk, ok.d.obrys), n = W.n;
    this.L = new Float64Array(3 * n);              // punkt w układzie swojego ciała
    this.cialo = new Int32Array(n).fill(-1);
    this.stan = new Uint8Array(n);                 // 0 — wolny, 1 — w styku (ma kotwicę), 2 — przepustka
    this.G = new Float64Array(3 * n);              // osie ringu (łuk, bok, wysokość): w styku kotwica, inaczej miejsce punktu z kroku `widziany`
    this.widziany = new Int32Array(n).fill(-9);    // krok, w którym punkt był blisko ściany
    this.krok = 0;
    this.dotykal = new Int32Array(n).fill(-999);   // krok ostatniego styku punktu
    this.N = new Float32Array(3 * n);              // normalna ściany w kotwicy (wzdłuż, w poprzek, w górę)
    this.rog = new Int32Array(n).fill(-1);         // do tego kroku punkt trzyma się wierzchu niskiego progu (`ROG`)
    this.idx = new Int32Array(n);                  // punkty ciał po kolei, w kolejności drzewa
    this.ciala = [];                               // { bi, od, n, kul }
    this.ileCial = 0;
    this.ruch = new Uint8Array(64);                // ciało gięło się w poprzednim kroku
    this.znane = new Uint8Array(64);               // ciało było już w poprzednim kroku
    this.wersja = -1;
    this.aktywny = false;                          // zderzenia trwają od poprzedniego kroku
    this.jest = false;                             // jest zapisana rama poprzedniego kroku
    this.o = new Float64Array(3); this.R = new Float64Array(9);       // rama M ciała głównego z końca poprzedniego kroku
    this.luk = 0;                                  // łuk środka masy w poprzednim kroku
    this.sh = new Float64Array(3);                 // przesunięcie magazynu ciała głównego wobec ramy M w tym kroku
    this.tor = new Float64Array(6 * 64);           // odcinki ruchu punktów przy ścianie: początek i kierunek
    // płyty w locie: chwila, do której płyta na pewno nie dotknie ściany, jej ostatnie sprawdzone miejsce i chwila sprawdzenia
    this.plytaT = null; this.plytaP = null; this.plytaC = null;
    this.przepustki = 0; this.pchnal = 0;          // ile prędkości nadało wypychanie z bryły [m/s]
    // wyprowadzanie z bryły: 0 — nie trwa, 1 — szuka miejsca, 2 — przesuwa; zostało w osiach ringu [m], prędkość, przyspieszenie, krok następnego szukania
    this.wy = { stan: 0, x: 0, y: 0, z: 0, v: 0, a: 0, od: 0, T: null }; this.tkwi = 0;
    this.slady = new Float64Array(SLAD * SLADOW); this.nSladow = 0;
    this.zdT = -1e9; this.zdV = 0;                 // ostatnie zdarzenie okrętu
    this.gladkie = 0;                              // kontakty z gładką ścianą nad lukami w tym kroku: pierwsze w `kontakt`, bez iskier od poślizgu
    this.rys = 0;                                  // od którego styku zaczyna się następne zadrapanie
    this.styk = { n: 0, zblizanie: 0, poslizg: 0, zgniot: 0, impuls: 0 };
  }

  /** Przydział punktów do ciał i ich miejsca: tylko po rozpadzie i dopóki kadłub się gnie. */
  odswiez(ok) {
    const m = ok.model, W = this.W, n = W.n, K = W.K, B = m.bodies;
    const nowe = this.wersja !== m.wersjaCial;
    if (nowe) {
      this.wersja = m.wersjaCial;
      if (this.ruch.length < B.length) { const z = this.znane; this.ruch = new Uint8Array(B.length + 64); this.znane = new Uint8Array(B.length + 64); this.znane.set(z); }
      const C = this.cialo;
      for (let i = 0; i < n; i++) {
        // punkt zostaje przy ciele, które trzyma co najmniej pół jego wagi; rozdarty między odłamy nie ma już swojego miejsca
        let bi = -1, naj = 0.5;
        for (let k = 0; k < K; k++) {
          const w = W.wez[i * K + k], c = w >= 0 && W.wag[i * K + k] > 0 ? m.indeksCiala(w) : -1;
          if (c < 0 || c === bi) continue;
          let s = 0;
          for (let j = k; j < K; j++) { const u = W.wez[i * K + j]; if (u >= 0 && m.indeksCiala(u) === c) s += W.wag[i * K + j]; }
          if (s >= naj) { naj = s; bi = c; }
        }
        C[i] = bi;
      }
      let o = 0; this.ileCial = 0;
      for (let bi = 0; bi < B.length; bi++) {
        if (B[bi].dead || B[bi].activeNodes <= 0) continue;
        const od = o;
        for (let i = 0; i < n; i++) if (C[i] === bi) this.idx[o++] = i;
        const c = this.ciala[this.ileCial] || (this.ciala[this.ileCial] = { bi: 0, od: 0, n: 0, kul: { nk: 0, ng: 0, K: new Float64Array(0), G: new Float64Array(0) } });
        c.bi = bi; c.od = od; c.n = o - od; this.ileCial++;
      }
    }
    for (let q = 0; q < this.ileCial; q++) {
      const c = this.ciala[q], b = B[c.bi], aktywne = activeRegion(b).list.length > 0;
      if (nowe || aktywne || this.ruch[c.bi]) this._miejsca(m, b, c);
      this.ruch[c.bi] = aktywne ? 1 : 0;
    }
  }

  _miejsca(m, b, c) {
    const W = this.W, K = W.K, L = this.L, s = b.nodeStore, x = s.x, y = s.y, z = s.z, gB = m._gdzieB, gI = m._gdzieI, bi = c.bi;
    for (let q = c.od; q < c.od + c.n; q++) {
      const i = this.idx[q];
      let X = 0, Y = 0, Z = 0, sw = 0;
      for (let k = i * K; k < i * K + K; k++) {
        const w = W.wez[k];
        if (w < 0 || gB[w] !== bi) continue;
        const j = gI[w], a = W.wag[k];
        X += a * x[j]; Y += a * y[j]; Z += a * z[j]; sw += a;
      }
      const o = i * 3;
      if (!(sw > 0)) { L[o] = L[o + 1] = L[o + 2] = 0; continue; }
      L[o] = X / sw + W.off[o]; L[o + 1] = Y / sw + W.off[o + 1]; L[o + 2] = Z / sw + W.off[o + 2];
    }
    if (c.n) kule(L, KAWALEK(this.idx, c), c.n, c.kul);
  }

  /** Okręt, którego trzyma dok, tor albo skok: żadnych kotwic, po puszczeniu zaczyna od nowa. */
  odepnij() {
    if (!this.aktywny && !this.jest) return;
    this.aktywny = this.jest = false; this.stan.fill(0); this.widziany.fill(-9); this.dotykal.fill(-999); this.przepustki = this.pchnal = 0; this.znane.fill(1); this.nSladow = 0; this.styk.n = 0;
    this.wy.stan = 0; this.tkwi = 0; this.rog.fill(-1);
  }
  /** Okręt wychodzi z bryły, w której go puszczono: nic go wtedy nie uderza. */
  get wychodzi() { return this.wy.stan !== 0; }
}

/** Widok punktów ciała: jeden na zapis, tworzony tylko przy przeliczaniu kul (rozpad, gięcie). */
function KAWALEK(idx, c) { if (c.wid === undefined || c.wid.buffer !== idx.buffer || c.wid.byteOffset !== c.od * 4 || c.wid.length !== c.n) c.wid = idx.subarray(c.od, c.od + c.n); return c.wid; }

export class RingRdzenia {
  /** `pole` z umowy, (`x`, `y`) — środek ringu w układzie fizyki, `r`, `kat`, `obwod` — z `planOrbity21`. */
  constructor({ pole, x, y, r, kat, obwod = TAU * r, przedKrokiem = null, orbita = null }) {
    /** Woła ją każdy krok sceny (ruchome części pola: iglica zwrotnicy toru, `budowa.js`). */
    this.przedKrokiem = przedKrokiem;
    /** Plan ringu (`planOrbity21` z przerwą i miastem) dla AI albo null. */
    this.orbita = orbita;
    this.pole = pole; this.x = x; this.y = y; this.r = r; this.kat = kat; this.obwod = obwod;
    this.pas = pole.pas || RING.pas; this.blad = pole.blad ?? RING.blad;
    this._zbior = typeof pole.odstepy === 'function'; this._zbiorN = typeof pole.odstepyN === 'function';
    this._out = { n: [0, 0, 0], rodzaj: 0 };
    this.kontakt = new Kontakt(); this.pozy = new PozyRingu(this);
    this.rg = new Float64Array(13);                // pytanie o niski próg (`_rog`): miejsce, kierunek ruchu, ramię od środka ciała → normalna wierzchu i jego wysokość
    this._pkt = { x: 0, y: 0, z: 0 }; this._traf = { u: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
    this._hit = { okret: -1, s: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, hx: 0, hy: 0, hz: 0 };
    this.F = new Float64Array(8);                  // osie w bieżącym miejscu: cos, sin, promień, łuk, bok, z, promień / r, krzywizna
    this.seg = new Float64Array(6);                // odcinek pocisku (świat)
    this._P1 = new Float64Array(3); this._D1 = new Float64Array(1); this._N1 = new Float64Array(3);
    this.zd = new Float64Array(MAKS_ZD * ZD_RINGU); this.nZd = 0;
    this.licz = { okrety: 0, pytan: 0, punkty: 0, styki: 0, zgniecione: 0, pekniete: 0, plyty: 0, pociski: 0, odlamy: 0 };
  }

  // ------------------------------------------------------------------------------------------------- pole i osie

  /** Osie ringu w miejscu (x, y, z) świata → `F`. */
  _osie(p) {
    const F = this.F, dx = p.x - this.x, dy = p.y - this.y, R = Math.sqrt(dx * dx + dy * dy) || 1;
    let a = this.kat - Math.atan2(dy, dx);
    a -= TAU * Math.floor(a / TAU + 0.5);
    F[0] = dx / R; F[1] = dy / R; F[2] = R; F[3] = a * this.r; F[4] = R - this.r; F[5] = p.z; F[6] = R / this.r; F[7] = 0.5 / R;
  }

  /** Kula o promieniu `r` wokół punktu dotyka pasa, w którym stoi ring. */
  _wPasie(p, r) {
    const P = this.pas, z = p.z;
    if (z - r > P.zDo || z + r < P.zOd) return false;
    const dx = p.x - this.x, dy = p.y - this.y, d2 = dx * dx + dy * dy, a = this.r + P.bokOd - r, b = this.r + P.bokDo + r;
    return d2 > a * a && d2 < b * b;
  }
  /** Punkt świata przy ringu. */
  wPoblizu(p) { if (!this._wPasie(p, 0)) return false; this._osie(p); return this.pole.wPoblizu(this.F[3], this.F[4], this.F[5]); }

  /** Metry od punktu świata do ściany; `out` = [x, y, z] normalnej w świecie albo null. */
  odstepSwiat(x, y, z, out = null) {
    const p = this._pkt, F = this.F; p.x = x; p.y = y; p.z = z;
    if (!this._wPasie(p, 400)) return 400;
    this._osie(p);
    const d = this.pole.odstep(F[3], F[4], F[5], out ? this._out : null);
    if (out) { const n = this._out.n; out[0] = F[1] * n[0] + F[0] * n[1]; out[1] = -F[0] * n[0] + F[1] * n[1]; out[2] = n[2]; }
    return d;
  }

  /** To samo dla gorących pętli (AI, myśliwce), bez śmieci na stercie: `Q` = [x, y, z] → Q[3] metry, a z `zNormalna` także Q[4…6]. */
  odstepT(Q, zNormalna) {
    const p = this._pkt, F = this.F, P = this._P1, D = this._D1, N = this._N1; p.x = Q[0]; p.y = Q[1]; p.z = Q[2];
    if (!this._wPasie(p, 400)) { Q[3] = 400; Q[4] = Q[5] = Q[6] = 0; return; }
    this._osie(p); P[0] = F[3]; P[1] = F[4]; P[2] = F[5];
    if (!zNormalna) { this._odstepy(P, 1, D); Q[3] = D[0]; return; }
    this._odstepyN(P, 1, D, N); Q[3] = D[0]; Q[4] = F[1] * N[0] + F[0] * N[1]; Q[5] = -F[0] * N[0] + F[1] * N[1]; Q[6] = N[2];
  }

  /** Narzędzia: punkt świata w osiach ringu i ściana, która jest najbliżej. */
  opis(x, y, z) {
    const p = this._pkt, F = this.F, o = { n: [0, 0, 0], rodzaj: 0 }; p.x = x; p.y = y; p.z = z; this._osie(p);
    const luk = F[3], bok = F[4], d = this.pole.odstep(luk, bok, z, o);
    return { odstep: d, rodzaj: o.rodzaj, n: [...o.n], luk, bok, z };
  }
  /** Metry od poszycia okrętu do najbliższej ściany (400 — daleko; ujemne — część kadłuba w bryle) i miejsce, w którym jest najciaśniej. Rzadkie: liczy wszystkie punkty. */
  przeswit(ok) {
    if (ok.ring === null) { if (!ok.pk) return null; this.przygotuj(ok); }
    const S = ok.ring, B = ok.model.bodies, w = { odstep: 400, luk: 0, bok: 0, z: 0 }, p = this._pkt;
    S.odswiez(ok);
    for (let q = 0; q < S.ileCial; q++) {
      const c = S.ciala[q], b = B[c.bi], R = ok.model.D._refreshRot(b);
      if (c.bi !== 0) continue;
      for (let i = c.od; i < c.od + c.n; i++) {
        const o = S.idx[i] * 3, x = S.L[o], y = S.L[o + 1], z = S.L[o + 2];
        p.x = b.pos.x + R[0] * x + R[1] * y + R[2] * z; p.y = b.pos.y + R[3] * x + R[4] * y + R[5] * z; p.z = b.pos.z + R[6] * x + R[7] * y + R[8] * z;
        this._osie(p); const d = this.pole.odstep(this.F[3], this.F[4], p.z, null) - S.W.kula;
        if (d < w.odstep) { w.odstep = d; w.luk = this.F[3]; w.bok = this.F[4]; w.z = p.z; }
      }
    }
    return w;
  }

  /** Odległości punktów `P` (łuk, bok, z) → `D`, z normalnymi → `N`. */
  _odstepy(P, n, D) {
    this.licz.pytan += n;
    if (this._zbior) { this.pole.odstepy(P, n, D); return; }
    const pole = this.pole;
    for (let i = 0; i < n; i++) D[i] = pole.odstep(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], null);
  }
  _odstepyN(P, n, D, N) {
    this.licz.pytan += n;
    if (this._zbiorN) { this.pole.odstepyN(P, n, D, N); return; }
    const pole = this.pole, o = this._out;
    for (let i = 0; i < n; i++) { D[i] = pole.odstep(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], o); N[i * 3] = o.n[0]; N[i * 3 + 1] = o.n[1]; N[i * 3 + 2] = o.n[2]; }
  }

  // ------------------------------------------------------------------------------------------------- krok

  poczatekKroku() { this.nZd = 0; }
  /** Punkty okrętu na zapas (~10 ms przy pierwszym egzemplarzu modelu), żeby nie liczyły się w locie. */
  przygotuj(ok) { if (ok.ring === null && ok.pk) ok.ring = new OkretRingu(ok); }

  /** Raz na krok, po stykach okrętów. `duch` — okręt, którego prowadzi tor, dok, skok albo hipercruise. */
  krok(sc, duch) {
    const L = sc.okrety;
    if (this.przedKrokiem !== null) this.przedKrokiem(sc);
    this.licz.okrety = 0; this.licz.pytan = 0; this.licz.punkty = 0; this.licz.styki = 0;
    for (let s = 0; s < L.length; s++) this._okret(sc, L[s], L[s] === duch);
  }

  _okret(sc, ok, duch) {
    const B = ok.model.bodies, b0 = B[0];
    if (duch) { if (ok.ring !== null) ok.ring.odepnij(); return; }
    let blisko = false;
    for (let i = 0; i < B.length && !blisko; i++) blisko = !B[i].dead && this._wPasie(B[i].pos, B[i].radius + 30);
    if (!blisko) { if (ok.ring !== null) ok.ring.odepnij(); return; }
    this.przygotuj(ok);
    const S = ok.ring, rama = ok.model.ramaM, v = b0.vel;
    S.krok++; S.nSladow = 0; S.styk.n = 0; S.styk.zblizanie = S.styk.poslizg = S.styk.impuls = 0; S.styk.zgniot = 0;
    this.licz.okrety++;
    S.odswiez(ok);
    const R = ok.model.D._refreshRot(b0), h = rama.sh;
    const ox = b0.pos.x + R[0] * h[0] + R[1] * h[1] + R[2] * h[2], oy = b0.pos.y + R[3] * h[0] + R[4] * h[1] + R[5] * h[2], oz = b0.pos.z + R[6] * h[0] + R[7] * h[1] + R[8] * h[2];
    S.sh[0] = h[0]; S.sh[1] = h[1]; S.sh[2] = h[2];
    if (S.jest) {
      // przestawiony okręt (narzędzia, start, taran pokazowy) nie „przeleciał” drogi między miejscami
      const dx = ox - S.o[0], dy = oy - S.o[1], dz = oz - S.o[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > RING.przestawiony + 1.5 * DT * Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)) S.odepnij();
    }
    // po drugiej stronie ringu łuk przeskakuje z końca na początek, więc kotwice zaczynają się od nowa
    this._osie(b0.pos);
    if (S.jest && Math.abs(this.F[3] - S.luk) > 0.5 * this.obwod) S.odepnij();
    S.luk = this.F[3];
    for (let q = 0; q < S.ileCial; q++) {
      const c = S.ciala[q], b = B[c.bi];
      if (b.dead || !this._wPasie(b.pos, b.radius + 30)) continue;
      if (c.n >= 3) this._cialo(sc, ok, S, c, b); else if (S.aktywny) { if (S.znane[c.bi] === 0) this._zaSciana(b, b0); this._kulka(b); }
    }
    for (let q = 0; q < S.ileCial; q++) S.znane[S.ciala[q].bi] = 1;
    S.aktywny = true;
    // rama po rozstawieniu od ściany: stąd zaczyna się odcinek ruchu w następnym kroku
    const Q = ok.model.D._refreshRot(b0);
    S.o[0] = b0.pos.x + Q[0] * h[0] + Q[1] * h[1] + Q[2] * h[2]; S.o[1] = b0.pos.y + Q[3] * h[0] + Q[4] * h[1] + Q[5] * h[2]; S.o[2] = b0.pos.z + Q[6] * h[0] + Q[7] * h[1] + Q[8] * h[2];
    for (let q = 0; q < 9; q++) S.R[q] = Q[q];
    S.jest = true;
  }

  /** Jedno ciało okrętu: drzewo kul → punkty przy ścianie → kotwice → impuls i zgniot. */
  _cialo(sc, ok, S, c, b) {
    const F = this.F, D = ok.model.D, W = S.W, L = S.L, G = S.G, SN = S.N, kula = W.kula, K = this.kontakt, M = K.M, V = K.V, O = K.O;
    this._osie(b.pos);
    const co = F[0], si = F[1], luk0 = F[3], bok0 = F[4], z0 = F[5], ka = F[6], krz = F[7], R = D._refreshRot(b), v = b.vel, w = b.angVel;
    // ciało w osiach ringu: wzdłuż (sin, −cos), w poprzek (cos, sin), w górę
    const m0 = M[0] = si * R[0] - co * R[3], m1 = M[1] = si * R[1] - co * R[4], m2 = M[2] = si * R[2] - co * R[5];
    const m3 = M[3] = co * R[0] + si * R[3], m4 = M[4] = co * R[1] + si * R[4], m5 = M[5] = co * R[2] + si * R[5];
    const m6 = M[6] = R[6], m7 = M[7] = R[7], m8 = M[8] = R[8];
    V[0] = si * v.x - co * v.y; V[1] = co * v.x + si * v.y; V[2] = v.z; O[0] = si * w.x - co * w.y; O[1] = co * w.x + si * w.y; O[2] = w.z;
    for (let q = 0; q < 3; q++) { K.Vp[q] = V[q]; K.Op[q] = O[q]; }
    K.n = 0;
    const droga = (Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]) + Math.sqrt(O[0] * O[0] + O[1] * O[1] + O[2] * O[2]) * b.radius) * DT * 1.2;
    const zapas = droga + this.blad + kula + 1, kul = c.kul, od = c.od, doo = od + c.n;
    miejsce(Math.max(kul.nk, c.n) + 8);
    const P = _P, Dd = _D, stan = S.stan, idx = S.idx;
    // 1. kule grup → kule klastrów → punkty
    for (let g = 0; g < kul.ng; g++) {
      const q = g * 4, x = kul.G[q], y = kul.G[q + 1], z = kul.G[q + 2], a = m0 * x + m1 * y + m2 * z;
      P[g * 3] = luk0 + a / ka; P[g * 3 + 1] = bok0 + m3 * x + m4 * y + m5 * z + a * a * krz; P[g * 3 + 2] = z0 + m6 * x + m7 * y + m8 * z;
    }
    this._odstepy(P, kul.ng, Dd);
    let nk = 0, n = 0;
    for (let g = 0; g < kul.ng; g++) if (Dd[g] <= kul.G[g * 4 + 3] + zapas) for (let k = g * W_GRUPIE, e = Math.min(kul.nk, k + W_GRUPIE); k < e; k++) _I[nk++] = k;
    for (let q = 0; q < nk; q++) {
      const k = _I[q] * 4, x = kul.K[k], y = kul.K[k + 1], z = kul.K[k + 2], a = m0 * x + m1 * y + m2 * z;
      P[q * 3] = luk0 + a / ka; P[q * 3 + 1] = bok0 + m3 * x + m4 * y + m5 * z + a * a * krz; P[q * 3 + 2] = z0 + m6 * x + m7 * y + m8 * z;
    }
    if (nk) this._odstepy(P, nk, Dd);
    for (let q = 0; q < nk; q++) if (Dd[q] <= kul.K[_I[q] * 4 + 3] + zapas) for (let i = od + _I[q] * W_KLASTRZE, e = Math.min(doo, i + W_KLASTRZE); i < e; i++) { const s = idx[i]; if (stan[s] !== 1) _J[n++] = s; }
    if (S.przepustki > 0 && c.bi === 0) {      // punkty z przepustką w kulach daleko od ściany wyszły na zewnątrz
      for (let i = 0; i < n; i++) if (stan[_J[i]] === 2) stan[_J[i]] = 3;
      for (let i = od; i < doo; i++) { const s = idx[i]; if (stan[s] === 2) stan[s] = 0; else if (stan[s] === 3) stan[s] = 2; }
      S.przepustki = 0;
    }
    this.licz.punkty += n;

    // 2. punkty wolne: odległość na końcu kroku, a bliżej ściany droga po odcinku ruchu. Odcinek zaczyna się tam, gdzie punkt był
    // naprawdę, bo w zgniocie sam szkielet przesuwa poszycie o kilkanaście metrów na krok, niezależnie od ruchu kadłuba.
    for (let q = 0; q < n; q++) {
      const s = _J[q] * 3, x = L[s], y = L[s + 1], z = L[s + 2], a = m0 * x + m1 * y + m2 * z;
      P[q * 3] = luk0 + a / ka; P[q * 3 + 1] = bok0 + m3 * x + m4 * y + m5 * z + a * a * krz; P[q * 3 + 2] = z0 + m6 * x + m7 * y + m8 * z;
    }
    if (n) this._odstepy(P, n, Dd);
    const glowne = c.bi === 0;
    if (glowne) {
      if (S.wy.stan === 0 && !S.aktywny) for (let q = 0; q < n; q++) if (Dd[q] < kula) { S.wy.stan = 1; S.wy.od = 0; break; }      // puszczony w bryle
      if (S.wy.stan !== 0) { this._wyprowadz(ok, S, c, b, n); return; }
    }
    let nt = 0, np = 0;
    for (let q = 0; q < n; q++) {
      const s = _J[q], o = s * 3, p = q * 3, f = Dd[q] - kula, swiezy = S.widziany[s] === S.krok - 1;
      S.widziany[s] = S.krok;
      let d2 = 0;
      if (swiezy) { const a = (P[p] - G[o]) * ka, c2 = P[p + 1] - G[o + 1], e = P[p + 2] - G[o + 2]; d2 = a * a + c2 * c2 + e * e; }
      const gdzie = stan[s];
      if (!S.aktywny) { stan[s] = f < 0 ? 2 : 0; if (f < 0) np++; }
      else if (gdzie === 2) { if (f >= 0) stan[s] = 0; else np++; }
      else if (f < 3 + this.blad + (swiezy ? Math.sqrt(d2) : droga)) { _I[nt++] = s; if (!swiezy) S.widziany[s] = -9; continue; }      // G czeka na początek odcinka
      G[o] = P[p]; G[o + 1] = P[p + 1]; G[o + 2] = P[p + 2];
    }
    if (glowne) {
      S.przepustki = np; S.tkwi = np > 2 && V[0] * V[0] + V[1] * V[1] + V[2] * V[2] < 625 ? S.tkwi + 1 : 0;
      if (S.tkwi > RING.tkwi) { S.tkwi = 0; S.wy.stan = 1; S.wy.od = 0; stan.fill(0); return; }
    }
    if (nt) this._odcinki(S, b, nt, glowne && S.jest);
    if (np > 0 && glowne) this._wypychaj(S, c, b);
    K.otarcie = glowne && np === 0 && b.radius <= GLADKA.promien && z0 < GLADKA.z && bok0 * bok0 < GLADKA.bok * GLADKA.bok && V[0] * V[0] > GLADKA.v * GLADKA.v && V[1] * V[1] + V[2] * V[2] < GLADKA.kat * GLADKA.kat * V[0] * V[0];
    S.gladkie = K.otarcie ? this._gladka(S, c, b, droga) : 0;

    // 3. kotwice punktów w styku ślizgają się za nimi
    let m = 0;
    for (let i = od; i < doo; i++) {
      const s = idx[i];
      if (stan[s] !== 1) continue;
      const o = s * 3, x = L[o], y = L[o + 1], z = L[o + 2], ex = m0 * x + m1 * y + m2 * z, ey = m3 * x + m4 * y + m5 * z + ex * ex * krz, ez = m6 * x + m7 * y + m8 * z;
      const nx = SN[o], ny = SN[o + 1], nz = SN[o + 2], h = ((G[o] - luk0) * ka - ex) * nx + (G[o + 1] - bok0 - ey) * ny + (G[o + 2] - z0 - ez) * nz;
      _J[m] = s; _T[m] = h;
      P[m * 3] = luk0 + (ex + nx * h) / ka; P[m * 3 + 1] = bok0 + ey + ny * h; P[m * 3 + 2] = z0 + ez + nz * h;
      m++;
    }
    if (!m && !K.n) return;
    const N = _N;
    if (m) this._odstepyN(P, m, Dd, N);
    for (let q = 0; q < m; q++) {
      const s = _J[q], o = s * 3, h = _T[q], f = Dd[q] - kula;
      let nx = N[q * 3], ny = N[q * 3 + 1], nz = N[q * 3 + 2];
      const x = L[o], y = L[o + 1], z = L[o + 2];
      const ex = m0 * x + m1 * y + m2 * z, ey = m3 * x + m4 * y + m5 * z, ez = m6 * x + m7 * y + m8 * z;
      if (h < -RING.skora || (f > 0 && f >= h - RING.skora)) {      // punkt odszedł albo ściana się skończyła
        stan[s] = 0; S.widziany[s] = S.krok; G[o] = luk0 + ex / ka; G[o + 1] = bok0 + ey + ex * ex * krz; G[o + 2] = z0 + ez;
        continue;
      }
      const sx = (P[q * 3] - G[o]) * ka, sy = P[q * 3 + 1] - G[o + 1], sz = P[q * 3 + 2] - G[o + 2];
      if (S.rog[s] >= S.krok && f > -3) { nx = SN[o]; ny = SN[o + 1]; nz = SN[o + 2]; G[o] = P[q * 3]; G[o + 1] = P[q * 3 + 1]; G[o + 2] = P[q * 3 + 2]; }      // na wierzchu niskiego progu
      else {
        S.rog[s] = -1; const l = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (l > ROG.v * DT && -(nx * sx + ny * sy + nz * sz) > ROG.czolo * l && nx * SN[o] + ny * SN[o + 1] + nz * SN[o + 2] < RING.naroznik) {
          const g = this.rg; g[0] = P[q * 3]; g[1] = P[q * 3 + 1]; g[2] = P[q * 3 + 2]; g[3] = sx / l; g[4] = sy / l; g[5] = sz / l; g[6] = ex; g[7] = ey; g[8] = ez;
          if (this._rog(S)) { S.rog[s] = S.krok + Math.ceil(ROG.droga / l); SN[o] = g[9]; SN[o + 1] = g[10]; SN[o + 2] = g[11]; nx = g[9]; ny = g[10]; nz = g[11]; }
        }
        if (S.rog[s] >= 0) { const g = this.rg; G[o] = P[q * 3] + nx * g[12] / ka; G[o + 1] = P[q * 3 + 1] + ny * g[12]; G[o + 2] = P[q * 3 + 2] + nz * g[12]; }
        else { G[o] = P[q * 3] - nx * f / ka; G[o + 1] = P[q * 3 + 1] - ny * f; G[o + 2] = P[q * 3 + 2] - nz * f; }
      }
      // Pole z wypieku ma drobne schodki. Przy 400 m/s każdy byłby uderzeniem, więc normalna skręca za punktem na drodze `gladko`
      // metrów, a od razu tylko przy prawdziwym narożniku.
      if (nx * SN[o] + ny * SN[o + 1] + nz * SN[o + 2] > RING.naroznik) {
        const w = Math.max(0.05, Math.min(1, Math.sqrt(sx * sx + sy * sy + sz * sz) / RING.gladko)), ax = SN[o] + (nx - SN[o]) * w, ay = SN[o + 1] + (ny - SN[o + 1]) * w, az = SN[o + 2] + (nz - SN[o + 2]) * w, l = 1 / Math.sqrt(ax * ax + ay * ay + az * az);
        nx = ax * l; ny = ay * l; nz = az * l;
      }
      S.dotykal[s] = S.krok;
      const gl = ((G[o] - luk0) * ka - ex) * nx + (G[o + 1] - bok0 - ey - ex * ex * krz) * ny + (G[o + 2] - z0 - ez) * nz;
      if (gl > RING.zgubiony) { stan[s] = 0; continue; }
      SN[o] = nx; SN[o + 1] = ny; SN[o + 2] = nz;
      const k = K.nowy(), k3 = k * 3;
      K.kto[k] = s; K.d[k] = gl; K.r[k3] = ex; K.r[k3 + 1] = ey; K.r[k3 + 2] = ez; K.nn[k3] = nx; K.nn[k3 + 1] = ny; K.nn[k3 + 2] = nz;
    }
    if (K.n === 0) return;
    this.licz.styki += K.n;
    this._skutki(sc, ok, S, c, b);
  }

  /**
   * Gładka ściana małego okrętu: kontakty punktów, które wyszły za lica filarów, z normalną w poprzek ringu. Szuka po drzewie kul, a w klastrze ściana jest płaska.
   * Kotwic nie potrzebuje: ściana stoi w tym samym miejscu co krok wcześniej, a okręt zbliża się do niej wolno. → ile kontaktów wisi nad luką.
   */
  _gladka(S, c, b, droga) {
    const F = this.F, K = this.kontakt, M = K.M, U = GLADKA, W = S.W, L = S.L, idx = S.idx, stan = S.stan, kul = c.kul, kula = W.kula;
    const luk0 = F[3], bok0 = F[4], z0 = F[5], ka = F[6], krz = F[7], zapas = droga + kula + 1; miejsce(PROB * (kul.nk + 1)); const P = _P, D = _D, T = _T;
    // środek kanału: najbliższy filar w oknie jest dalej niż kadłub
    P[0] = luk0; P[1] = bok0; P[2] = z0; this._odstepy(P, 1, D); if (D[0] > 0 && D[0] * D[0] > U.okno * U.okno + (b.radius + zapas) * (b.radius + zapas)) return 0;
    const X = kul.G, Y = kul.K, m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5], m6 = M[6], m7 = M[7], m8 = M[8];
    let ile = 0;
    for (let g = 0; g < kul.ng; g++) { const x = X[g * 4], y = X[g * 4 + 1], z = X[g * 4 + 2]; _w[0] = luk0 + (m0 * x + m1 * y + m2 * z) / ka; _w[1] = bok0 + m3 * x + m4 * y + m5 * z; _w[2] = z0 + m6 * x + m7 * y + m8 * z; this._okno(P, g); }
    this._odstepy(P, kul.ng * PROB, D);
    for (let g = 0; g < kul.ng; g++) { let e = 1e9; for (let i = g * PROB, d = i + PROB; i < d; i++) if (D[i] < e) e = D[i]; if (e <= X[g * 4 + 3] + zapas) for (let k = g * W_GRUPIE, d = Math.min(kul.nk, k + W_GRUPIE); k < d; k++) _I[ile++] = k; }
    if (!ile) return 0;
    for (let q = 0; q < ile; q++) { const k = _I[q] * 4, x = Y[k], y = Y[k + 1], z = Y[k + 2]; _w[0] = luk0 + (m0 * x + m1 * y + m2 * z) / ka; _w[1] = bok0 + m3 * x + m4 * y + m5 * z; _w[2] = z0 + m6 * x + m7 * y + m8 * z; this._okno(P, q); }
    this._odstepy(P, ile * PROB, D);
    let n = 0; for (let q = 0; q < ile; q++) { let e = 1e9, j = 0; for (let i = q * PROB, d = i + PROB; i < d; i++) if (D[i] < e) { e = D[i]; j = i; } const k = _I[q]; if (e > Y[k * 4 + 3] + kula) continue; T[n] = e; _dl[n] = D[q * PROB + (PROB >> 1)] - e; _I[n] = k; P[n * 3] = P[j * 3]; P[n * 3 + 1] = P[j * 3 + 1]; P[n * 3 + 2] = P[j * 3 + 2]; n++; }
    if (!n) return 0;
    this._odstepyN(P, n, D, _N);
    const n0 = K.n; let naj = 0, nadLuka = 0;
    // najpierw kontakty nad lukami, potem te, pod którymi filar naprawdę stoi: iskrzą tylko drugie, chyba że to uderzenie, a nie poślizg
    for (let r = 0; r < 2; r++) { if (r === 1) nadLuka = K.n - n0; for (let q = 0; q < n; q++) {
      if (_dl[q] > U.filar !== (r === 0)) continue;
      let ny = _N[q * 3 + 1], nz = _N[q * 3 + 2]; const l = Math.sqrt(ny * ny + nz * nz); if (l < 0.5) continue; ny /= l; nz /= l;
      const k = _I[q], x0 = Y[k * 4], y0 = Y[k * 4 + 1], w0 = Y[k * 4 + 2];
      for (let i = c.od + k * W_KLASTRZE, d = Math.min(c.od + c.n, i + W_KLASTRZE); i < d; i++) {
        const s = idx[i]; if (stan[s] !== 0) continue;
        const o = s * 3, x = L[o], y = L[o + 1], z = L[o + 2], ax = m0 * x + m1 * y + m2 * z, ey = m3 * x + m4 * y + m5 * z, ez = m6 * x + m7 * y + m8 * z;
        const gl = kula - T[q] - (ey + ax * ax * krz - (m3 * x0 + m4 * y0 + m5 * w0)) * ny - (ez - (m6 * x0 + m7 * y0 + m8 * w0)) * nz; if (!(gl > 0)) continue;
        if (gl > naj) naj = gl; const j = K.nowy(), j3 = j * 3; K.kto[j] = s; K.d[j] = gl; K.r[j3] = ax; K.r[j3 + 1] = ey; K.r[j3 + 2] = ez; K.nn[j3] = 0; K.nn[j3 + 1] = ny; K.nn[j3 + 2] = nz;
      }
    } }
    if (naj > U.gleboko) { K.n = n0; return 0; }
    return nadLuka;
  }
  /** `PROB` miejsc okna wokół `_w` (łuk, bok, wysokość) na pozycję `i` tablicy `P`. */
  _okno(P, i) { const ka = this.F[6]; for (let q = 0, o = i * PROB * 3; q < PROB; q++, o += 3) { P[o] = _w[0] + (q * GLADKA.co - GLADKA.okno) / ka; P[o + 1] = _w[1]; P[o + 2] = _w[2]; } }

  /** Punkty `_I[0 … nt)` przy ścianie: droga kulami po odcinku ruchu w kroku; pierwsze dotknięcie zakłada kotwicę. */
  _odcinki(S, b, nt, poprzednia) {
    const F = this.F, M = this.kontakt.M, V = this.kontakt.V, O = this.kontakt.O, co = F[0], si = F[1], luk0 = F[3], bok0 = F[4], z0 = F[5], ka = F[6], krz = F[7], L = S.L, stan = S.stan, G = S.G, kula = S.W.kula, P = _P, D = _D, T = _T, dl = _dl;
    if (S.tor.length < nt * 6) S.tor = new Float64Array(nt * 6 + 384);
    const A = S.tor, Q = S.R, h = S.sh;
    // rama poprzedniego kroku w dzisiejszych osiach
    const dx = S.o[0] - b.pos.x, dy = S.o[1] - b.pos.y, dz = S.o[2] - b.pos.z;
    const q0 = si * Q[0] - co * Q[3], q1 = si * Q[1] - co * Q[4], q2 = si * Q[2] - co * Q[5], q3 = co * Q[0] + si * Q[3], q4 = co * Q[1] + si * Q[4], q5 = co * Q[2] + si * Q[5], q6 = Q[6], q7 = Q[7], q8 = Q[8];
    const tx = si * dx - co * dy, ty = co * dx + si * dy;
    for (let q = 0; q < nt; q++) {
      const o = _I[q] * 3, x = L[o], y = L[o + 1], z = L[o + 2], ex = M[0] * x + M[1] * y + M[2] * z, ey = M[3] * x + M[4] * y + M[5] * z, ez = M[6] * x + M[7] * y + M[8] * z;
      let ax, ay, az;
      if (S.widziany[_I[q]] === S.krok) { ax = (G[o] - luk0) * ka; ay = G[o + 1] - bok0 - ax * ax * krz; az = G[o + 2] - z0; }
      else if (poprzednia) { const X = x - h[0], Y = y - h[1], Z = z - h[2]; ax = tx + q0 * X + q1 * Y + q2 * Z; ay = ty + q3 * X + q4 * Y + q5 * Z; az = dz + q6 * X + q7 * Y + q8 * Z; }
      else { ax = ex - (V[0] + O[1] * ez - O[2] * ey) * DT; ay = ey - (V[1] + O[2] * ex - O[0] * ez) * DT; az = ez - (V[2] + O[0] * ey - O[1] * ex) * DT; }
      const ux = ex - ax, uy = ey - ay, uz = ez - az, l = Math.sqrt(ux * ux + uy * uy + uz * uz), i = l > 1e-6 ? 1 / l : 0, a = q * 6;
      A[a] = ax; A[a + 1] = ay; A[a + 2] = az; A[a + 3] = ux * i; A[a + 4] = uy * i; A[a + 5] = uz * i;
      T[q] = 0; dl[q] = l; _J[q] = q;
    }
    let zywe = nt;
    for (let runda = 0; runda < 24 && zywe > 0; runda++) {
      for (let k = 0; k < zywe; k++) { const a = _J[k] * 6, t = T[_J[k]], ex = A[a] + A[a + 3] * t; P[k * 3] = luk0 + ex / ka; P[k * 3 + 1] = bok0 + A[a + 1] + A[a + 4] * t + ex * ex * krz; P[k * 3 + 2] = z0 + A[a + 2] + A[a + 5] * t; }
      this._odstepy(P, zywe, D);
      let z = 0;
      for (let k = 0; k < zywe; k++) {
        const q = _J[k], f = D[k] - kula, s = _I[q];
        if (f < RING.skora) {
          // głęboko w bryle już na początku kroku: nie styk, tylko miejsce, z którego trzeba wyjść
          if (T[q] === 0 && f < -RING.wBryle) { stan[s] = 2; if (S.cialo[s] === 0) S.przepustki++; continue; }
          G[s * 3] = P[k * 3]; G[s * 3 + 1] = P[k * 3 + 1]; G[s * 3 + 2] = P[k * 3 + 2];
          stan[s] = 4; continue;                                                                 // nowa kotwica, normalna niżej
        }
        if (T[q] >= dl[q]) { S.widziany[s] = S.krok; G[s * 3] = P[k * 3]; G[s * 3 + 1] = P[k * 3 + 1]; G[s * 3 + 2] = P[k * 3 + 2]; continue; }
        T[q] = Math.min(dl[q], T[q] + Math.max(0.5, 0.92 * f - 0.5 * this.blad)); _J[z++] = q;
      }
      zywe = z;
    }
    // droga niedokończona (długi ślizg tuż przy ścianie): następny krok zaczyna od miejsca, do którego doszła
    for (let k = 0; k < zywe; k++) { const q = _J[k], a = q * 6, t = T[q], ex = A[a] + A[a + 3] * t, o = _I[q] * 3; S.widziany[_I[q]] = S.krok; G[o] = luk0 + ex / ka; G[o + 1] = bok0 + A[a + 1] + A[a + 4] * t + ex * ex * krz; G[o + 2] = z0 + A[a + 2] + A[a + 5] * t; }
    // normalna w miejscu dotknięcia i kotwica dokładnie na powierzchni
    let m = 0;
    for (let q = 0; q < nt; q++) { const s = _I[q]; if (stan[s] !== 4) continue; _J[m] = s; T[m] = q; P[m * 3] = G[s * 3]; P[m * 3 + 1] = G[s * 3 + 1]; P[m * 3 + 2] = G[s * 3 + 2]; m++; }
    if (!m) return;
    this._odstepyN(P, m, D, _N);
    for (let q = 0; q < m; q++) {
      const s = _J[q], o = s * 3, f = D[q] - kula, nx = _N[q * 3], ny = _N[q * 3 + 1], nz = _N[q * 3 + 2];
      G[o] = P[q * 3] - nx * f / ka; G[o + 1] = P[q * 3 + 1] - ny * f; G[o + 2] = P[q * 3 + 2] - nz * f;
      stan[s] = 1; S.rog[s] = -1;
      { const j = T[q], a = j * 6, ux = A[a + 3], uy = A[a + 4], uz = A[a + 5];
        if (dl[j] > ROG.v * DT && -(nx * ux + ny * uy + nz * uz) > ROG.czolo) {
          const g = this.rg, x = L[o], y = L[o + 1], z = L[o + 2]; g[0] = G[o]; g[1] = G[o + 1]; g[2] = G[o + 2]; g[3] = ux; g[4] = uy; g[5] = uz;
          g[6] = M[0] * x + M[1] * y + M[2] * z; g[7] = M[3] * x + M[4] * y + M[5] * z; g[8] = M[6] * x + M[7] * y + M[8] * z;
          if (this._rog(S)) { const h = g[12]; S.rog[s] = S.krok + Math.ceil(ROG.droga / dl[j]); G[o] += g[9] * h / ka; G[o + 1] += g[10] * h; G[o + 2] += g[11] * h; S.N[o] = g[9]; S.N[o + 1] = g[10]; S.N[o + 2] = g[11]; continue; }
        } }
      // punkt, który przed chwilą odskoczył od tej samej ściany, zna już jej kierunek
      const N = S.N;
      if (S.krok - S.dotykal[s] < 60 && nx * N[o] + ny * N[o + 1] + nz * N[o + 2] > RING.naroznik) continue;
      N[o] = nx; N[o + 1] = ny; N[o + 2] = nz;
    }
  }

  /**
   * Czy ściana na drodze punktu to tylko niski próg. Pytanie w `rg`: miejsce tuż przed ścianą [łuk, bok, z], kierunek ruchu, ramię od środka ciała.
   * → true i normalna wierzchu progu w `rg[9…11]`, a jego wysokość nad punktem w `rg[12]`.
   */
  _rog(S) {
    const g = this.rg, ka = this.F[6], P = this._P1, D = this._D1, N = this._N1, kula = S.W.kula, H = ROG.h0 + ROG.h * S.W.rozstaw, ux = g[3], uy = g[4], uz = g[5];
    // w bok od ruchu, ku środkowi kadłuba: tam musi być wolno
    const c = g[6] * ux + g[7] * uy + g[8] * uz; let ax = c * ux - g[6], ay = c * uy - g[7], az = c * uz - g[8]; const l = Math.sqrt(ax * ax + ay * ay + az * az); if (l < 6) return false;
    ax /= l; ay /= l; az /= l; P[0] = g[0] + ax * ROG.obok / ka; P[1] = g[1] + ay * ROG.obok; P[2] = g[2] + az * ROG.obok; this._odstepyN(P, 1, D, N); if (D[0] < 0.4 * ROG.obok) return false;
    const t = N[0] * ux + N[1] * uy + N[2] * uz; let nx = N[0] - t * ux, ny = N[1] - t * uy, nz = N[2] - t * uz; const m = Math.sqrt(nx * nx + ny * ny + nz * nz); if (m < 0.4) return false;
    nx /= m; ny /= m; nz /= m; if (nx * ax + ny * ay + nz * az < 0.3) return false;
    // jak wysoko nad punktem jest wierzch: raz z góry, drugi raz z bliska, bo z daleka pole zaniża odległość
    let h = H, f = 0;
    for (let k = 0; k < 2; k++) { const w = k ? h + 2 : H, d = w + 8; P[0] = g[0] + (nx * w + ux * d) / ka; P[1] = g[1] + ny * w + uy * d; P[2] = g[2] + nz * w + uz * d; this._odstepy(P, 1, D); f = D[0] - kula; if (f < 0.5) { if (k) break; return false; } h = Math.max(0.5, w - f); }
    // Skośna ściana to nie próg: dalej wzdłuż ruchu wierzch rośnie najwyżej o `wzrost` na metr (kontakt jest dopiero od 17°, czyli 0,3).
    for (let d = 0.5 * ROG.wierzch; d <= ROG.wierzch; d += 0.5 * ROG.wierzch) { const w = h + 2 + ROG.wzrost * d; P[0] = g[0] + (nx * w + ux * d) / ka; P[1] = g[1] + ny * w + uy * d; P[2] = g[2] + nz * w + uz * d; this._odstepy(P, 1, D); if (D[0] < kula) return false; }
    // Próg należy do ściany, wzdłuż której okręt już sunie: jej wierzch musi być też z tyłu. Wieża, filar albo czoło budowli stoją same i w nie się uderza.
    let sunie = false; for (let d = 100; d <= ROG.zaSoba && !sunie; d += 100) { P[0] = g[0] + (nx * h - ux * d) / ka; P[1] = g[1] + ny * h - uy * d; P[2] = g[2] + nz * h - uz * d; this._odstepy(P, 1, D); sunie = D[0] - kula < ROG.wierzchBlisko; }
    if (!sunie) return false;
    g[9] = nx; g[10] = ny; g[11] = nz; g[12] = h; return true;
  }

  /**
   * Okręt puszczony w bryle: jego część główna nie zderza się ze ścianą, a `pozy.js` wskazuje najbliższe miejsce, w którym cały kadłub jest wolny. Ku niemu
   * przesuwa się samo ciało. Lot wzdłuż ściany zostaje pilotowi (najwyżej `lot` m/s), ruch w głąb ginie. `n` punktów `_J` ma już miejsca i odległości.
   */
  _wyprowadz(ok, S, c, b, n) {
    const K = this.kontakt, V = K.V, O = K.O, F = this.F, W = S.wy, U = RING.wyprowadza, P = _P, D = _D, kula = S.W.kula, stan = S.stan, co = F[0], si = F[1]; let np = 0, m = 0;
    for (let q = 0; q < n; q++) {
      const s = _J[q], wBryle = D[q] < kula; if (wBryle) { np++; if (stan[s] === 0 && S.widziany[s] === S.krok - 1 && m < 96) { const o = m++ * 3; _T[o] = P[q * 3]; _T[o + 1] = P[q * 3 + 1]; _T[o + 2] = P[q * 3 + 2]; } }
      stan[s] = wBryle ? 2 : 0; S.widziany[s] = S.krok;
    }
    S.przepustki = np; S.pchnal = 0; S.tkwi = 0;
    // prędkość: najwyżej `lot`, nic w głąb tego, w co wolna część kadłuba dopiero wchodzi, i nic przeciw drodze na zewnątrz
    const v = Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]); if (v > U.lot) { const f = Math.max(U.lot / v, Math.exp(-DT / U.hamuje)); V[0] *= f; V[1] *= f; V[2] *= f; }
    if (m) { this._odstepyN(_T, m, D, _N); for (let i = 0; i < m; i++) { const x = _N[i * 3], y = _N[i * 3 + 1], z = _N[i * 3 + 2], w = V[0] * x + V[1] * y + V[2] * z; if (w < 0) { V[0] -= w * x; V[1] -= w * y; V[2] -= w * z; } } }
    const g = Math.exp(-DT / (m ? 0.3 * U.obrot : U.obrot)); O[0] *= g; O[1] *= g; O[2] *= g;

    if (W.stan === 1 && S.krok >= W.od) {
      // okręt stoi w miejscu, dopóki szukanie trwa (zwykle kilka kroków); potem leci dalej ze swoją prędkością
      const p = this.pozy, c1 = p.cialo(ok), T = W.T ??= noweSzukanie(); b.pos.x -= b.vel.x * DT; b.pos.y -= b.vel.y * DT; b.pos.z -= b.vel.z * DT; b._hashTick = -1; O[0] = O[1] = O[2] = 0;
      const r = c1 === null ? 0 : p.wyjscie(ok, c1, p.dzisiaj(ok), T, U.luz, U.porcja);
      if (r >= 0) T[0] = -1;
      if (r > 0) { const d = p.W[3]; W.stan = 2; W.x = p.W[0]; W.y = p.W[1]; W.z = p.W[2]; W.v = 0; W.a = Math.max(U.a[0], Math.min(U.a[1], d / (U.czas * U.czas) * 4)); }
      else if (r === 0) W.od = S.krok + 60;      // nic w zasięgu: pilot wylatuje sam, a szukanie wraca co sekundę
    }
    let d = 0;
    if (W.stan === 2) {
      d = Math.sqrt(W.x * W.x + W.y * W.y + W.z * W.z);
      if (d > 1e-6) {
        const ex = W.x / d, ey = W.y / d, ez = W.z / d, w = V[0] * ex + V[1] * ey + V[2] * ez; if (w < 0) { V[0] -= w * ex; V[1] -= w * ey; V[2] -= w * ez; }
        W.v = Math.min(W.v + W.a * DT, Math.sqrt(2 * W.a * d) + 3); const k = Math.min(d, W.v * DT), x = ex * k, y = ey * k;
        b.pos.x += si * x + co * y; b.pos.y += -co * x + si * y; b.pos.z += ez * k; b._hashTick = -1; d -= k; W.x = ex * d; W.y = ey * d; W.z = ez * d;
      }
    }
    b.vel.x = si * V[0] + co * V[1]; b.vel.y = -co * V[0] + si * V[1]; b.vel.z = V[2];
    b.angVel.x = si * O[0] + co * O[1]; b.angVel.y = -co * O[0] + si * O[1]; b.angVel.z = O[2];
    ok.model.D.wake(b, ok.model.D.config.wakeHoldFrames);
    if (np > 0 && d > 0) return;
    // na miejscu albo wolny wcześniej: od następnego kroku ściana znów trzyma
    const p = this.pozy, c1 = p.cialo(ok);
    if (c1 === null || p.brakuje(ok, c1, p.dzisiaj(ok), 1) <= 0) { W.stan = 0; S.przepustki = 0; stan.fill(0); S.widziany.fill(-9); S.rog.fill(-1); }
    else if (d <= 0 && W.stan === 2) W.stan = 1;
  }

  /** Punkty wciśnięte zgniotem głęboko za ścianę: łagodnie na zewnątrz, dopóki przepustki się nie skończą. */
  _wypychaj(S, c, b) {
    const F = this.F, M = this.kontakt.M, V = this.kontakt.V, L = S.L, P = _P, co = Math.max(1, Math.floor(S.przepustki / 48));
    let n = 0, i2 = 0;
    for (let i = c.od; i < c.od + c.n; i++) {
      const s = S.idx[i];
      if (S.stan[s] !== 2 || i2++ % co) continue;
      const o = s * 3, x = L[o], y = L[o + 1], z = L[o + 2], a = M[0] * x + M[1] * y + M[2] * z;
      P[n * 3] = F[3] + a / F[6]; P[n * 3 + 1] = F[4] + M[3] * x + M[4] * y + M[5] * z + a * a * F[7]; P[n * 3 + 2] = F[5] + M[6] * x + M[7] * y + M[8] * z; n++;
    }
    if (!n) return;
    this._odstepyN(P, n, _D, _N);
    let nx = 0, ny = 0, nz = 0, gl = 0;
    for (let i = 0; i < n; i++) { const f = S.W.kula - _D[i]; if (f <= 0 || f > 395) continue; nx += _N[i * 3] * f; ny += _N[i * 3 + 1] * f; nz += _N[i * 3 + 2] * f; if (f > gl) gl = f; }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(l > 1e-6)) { S.pchnal = 0; return; }       // w samym środku grubej bryły nie wiadomo, którędy bliżej: okręt wylatuje sam
    nx /= l; ny /= l; nz /= l;
    // Blisko powierzchni ściana oddaje prędkość, którą sama nadała: okręt wychodzi powoli, a nie wylatuje na środek kanału.
    const W = RING.wypycha, cel = Math.min(W.maks, W.podstawa + W.k * gl) - (V[0] * nx + V[1] * ny + V[2] * nz);
    const dv = cel > 0 ? Math.min(W.a * DT, cel) : Math.max(-W.a * DT, cel, -S.pchnal);
    S.pchnal = Math.max(0, S.pchnal + dv);
    if (dv === 0) return;
    V[0] += nx * dv; V[1] += ny * dv; V[2] += nz * dv;
    b.vel.x = F[1] * V[0] + F[0] * V[1]; b.vel.y = -F[0] * V[0] + F[1] * V[1]; b.vel.z = V[2];
    for (let q = 0; q < 3; q++) this.kontakt.Vp[q] = V[q];
  }

  /** Impuls, zgniot, iskry, zadrapania i zdarzenie z kontaktów zebranych w `kontakt`. */
  _skutki(sc, ok, S, c, b) {
    const K = this.kontakt, D = ok.model.D, st = S.styk, glowne = c.bi === 0, si = this.F[1], co = this.F[0];
    K.rozwiaz(D, ok, b, S.W, S.L, DT, b.activeNodes >= RING.odlam, sc.zderzenia === 'kruche');
    // prędkości i odsunięcie od ściany wracają do świata
    const V = K.V, O = K.O, v = b.vel, w = b.angVel, X = K.X, Y = K.Y;
    v.x = si * V[0] + co * V[1]; v.y = -co * V[0] + si * V[1]; v.z = V[2];
    w.x = si * O[0] + co * O[1]; w.y = -co * O[0] + si * O[1]; w.z = O[2];
    if (X[0] !== 0 || X[1] !== 0 || X[2] !== 0) { b.pos.x += si * X[0] + co * X[1]; b.pos.y += -co * X[0] + si * X[1]; b.pos.z += X[2]; b._hashTick = -1; }
    if (Y[0] !== 0 || Y[1] !== 0 || Y[2] !== 0) obroc(b, si, co, Y);
    if (glowne) st.n += K.n;
    if (!(K.impuls > 0)) return;
    D.wake(b, D.config.wakeHoldFrames);
    if (K.zgniot > 0) { this.licz.zgniecione += K.zgniot; this.licz.pekniete += K.pekniete; ok.wymusBelki = true; }
    if (!glowne) { if (K.zblizanie > 60) this._slady(S); return; }
    if (sc.sprezystosc) {      // kadłub zadrży od uderzenia, jak w styku okrętów (tylko obraz)
      const c = K.srodek, n = K.normalna, j = K.impuls, F = this.F, nx = si * n[0] + co * n[1], ny = -co * n[0] + si * n[1];
      ok.impulsDrgan(this.x + F[2] * co + si * c[0] + co * c[1], this.y + F[2] * si - co * c[0] + si * c[1], F[5] + c[2], nx * j, ny * j, n[2] * j);
    }
    st.impuls = K.impuls; st.zgniot = K.zgniot; st.zblizanie = K.zblizanie; st.poslizg = K.poslizg;
    if (K.zblizanie > 1) ok.ostatniStyk = sc.czas;
    if (K.zblizanie > K.P.bezSzkody || K.poslizg > 40) this._slady(S);
    if (K.zblizanie > K.P.bezSzkody || K.poslizg > RING.rysyOd) this._zadrap(ok, S, sc.czas);
    this._zdarzenieOkretu(sc, ok, S);
  }

  /** Prędkość kadłuba przed stykiem w miejscu (x, y, z) osi ringu → `_v` (świat). */
  _predkosc(x, y, z) {
    const K = this.kontakt, V = K.Vp, O = K.Op, si = this.F[1], co = this.F[0], a = V[0] + O[1] * z - O[2] * y, c = V[1] + O[2] * x - O[0] * z;
    _v[0] = si * a + co * c; _v[1] = -co * a + si * c; _v[2] = V[2] + O[0] * y - O[1] * x;
  }

  /** Iskry: zapis jak w styku okrętów (`obraz/iskryFizyka.js`). Uderzona jest ściana, więc snop rusza z jej miejsca. */
  _slady(S) {
    const K = this.kontakt, F = this.F, si = F[1], co = F[0], od = K.zblizanie > K.P.bezSzkody ? 0 : S.gladkie, krok = Math.max(1, Math.ceil((K.n - od) / 24)), R = K.r, N = K.nn, X = F[2] * co + this.x, Y = F[2] * si + this.y;
    for (let i = od + (S.rys * 7) % krok; i < K.n && S.nSladow < SLADOW; i += krok) {
      const o = i * 3, x = R[o], y = R[o + 1], z = R[o + 2];
      this._predkosc(x, y, z);
      zapiszSlad(S.slady, S.nSladow++ * SLAD, X + si * x + co * y, Y - co * x + si * y, F[5] + z, si * N[o] + co * N[o + 1], -co * N[o] + si * N[o + 1], 0, 0, 0, _v[0], _v[1], _v[2], N[o + 2]);
    }
    S.rys++;
  }

  /**
   * Zadrapania i wgniecenia blach przy kontaktach: po kilka płyt na krok, na zmianę. Pod samym punktem bywa część (dziób Atlasa to
   * odlewy), więc płyta szuka się też obok. Która leży pod punktem, mówi promień, raz na punkt modelu.
   */
  _zadrap(ok, S, czas) {
    const K = this.kontakt, st = ok.stan, W = S.W, U = RING, si = this.F[1], co = this.F[0], sila = Math.min(1, Math.max(0, K.zblizanie - K.P.bezSzkody) / 90);
    // Samo szorowanie trwa sekundami, więc jedna płyta co cztery kroki: zagięcie dużej blachy Atlasa kosztuje ok. 0,1 ms.
    const ile = sila > 0 ? U.rysy : 1;
    if (sila === 0 && S.krok % 4 !== 0) return;
    const szor = Math.max(0, K.poslizg - U.rysyOd) / 440 * U.rysyNaS * DT * Math.max(1, K.n / ile) * (sila > 0 ? 1 : 4);
    let promieni = sila > 0 ? 3 : 1;
    for (let q = 0; q < ile; q++) {
      const i = (S.rys++ * 13) % K.n, s0 = K.kto[i], grupa = W_KLASTRZE * W_GRUPIE, g0 = s0 - s0 % grupa, blisko = 9 * W.rozstaw * W.rozstaw;
      let o = -1, o3 = 0;
      for (let t = 0; t < 16 && o < 0; t++) {
        const s = t === 0 ? s0 : g0 + (S.rys * 5 + t * 11) % grupa;
        if (s >= W.n) continue;
        o3 = s * 3;
        const dx = W.rest[o3] - W.rest[s0 * 3], dy = W.rest[o3 + 1] - W.rest[s0 * 3 + 1], dz = W.rest[o3 + 2] - W.rest[s0 * 3 + 2];
        if (dx * dx + dy * dy + dz * dz > blisko) continue;
        if (W.plyta[s] === -2) {
          if (promieni-- <= 0) break;
          const nx = W.nrm[o3], ny = W.nrm[o3 + 1], nz = W.nrm[o3 + 2];
          const r = promienWObiekty(st, ok.d.glb.trafienia, W.rest[o3] + nx * 30, W.rest[o3 + 1] + ny * 30, W.rest[o3 + 2] + nz * 30, -nx, -ny, -nz, null, 90, null, 0, _traf);
          W.plyta[s] = r && st.M.typ[r.o] === 0 ? r.o : -1;
        }
        const p = W.plyta[s];
        if (p >= 0 && st.stan[p] === 0) o = p;
      }
      if (o < 0) continue;
      // samo szorowanie zdziera poszycie do żywej blachy, ale płytę zrywa dopiero uderzenie
      const max = st.hpMax[o], ubytek = Math.min(max * (0.3 * sila + szor), Math.max(0, st.hp[o] - (sila > 0.4 ? 0 : 0.12 * max)));
      if (!(ubytek > 0)) continue;
      st.hp[o] -= ubytek;
      if (ok.wn) ok.wn.kadlubBrudny = true;
      st.odgnij(o, W.rest[o3], W.rest[o3 + 1], W.rest[o3 + 2], W.nrm[o3], W.nrm[o3 + 1], W.nrm[o3 + 2], Math.max(0.05, ubytek / max), null);
      if (st.hp[o] <= 1e-6) {
        const N = K.nn, n = i * 3, v = 12 + 0.12 * K.zblizanie;
        st.oderwij(ok.model, o, PRZYCZYNA.WEZLY, (si * N[n] + co * N[n + 1]) * v, (-co * N[n] + si * N[n + 1]) * v, N[n + 2] * v, czas);
      }
    }
  }

  // ------------------------------------------------------------------------------------------------- odłamy, płyty, pociski

  /** Świeży kawałek wnętrza (same belki) bywa już po drugiej stronie cienkiej ściany: wraca przed nią, na stronę kadłuba `b0`. */
  _zaSciana(b, b0) {
    if (!this._pierwszyStyk(b0.pos.x, b0.pos.y, b0.pos.z, b.pos.x, b.pos.y, b.pos.z, 6)) return;
    const T = this._traf, v = b.vel, vn = v.x * T.nx + v.y * T.ny + v.z * T.nz;
    b.pos.x = T.x; b.pos.y = T.y; b.pos.z = T.z; b._hashTick = -1;
    if (vn < 0) { v.x -= vn * T.nx; v.y -= vn * T.ny; v.z -= vn * T.nz; }
  }

  /** Drobna część bez punktów poszycia: kulka, która odbija się od ściany. */
  _kulka(b) {
    const F = this.F, P = _P, D = _D, r = 6, v = b.vel;
    this._osie(b.pos);
    P[0] = F[3]; P[1] = F[4]; P[2] = F[5];
    this._odstepy(P, 1, D);
    const vv = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z), L = vv * DT;
    if (D[0] - r > L + this.blad || vv < 0.01) return;
    if (!this._pierwszyStyk(b.pos.x - v.x * DT, b.pos.y - v.y * DT, b.pos.z - v.z * DT, b.pos.x, b.pos.y, b.pos.z, r)) return;
    const T = this._traf, vn = v.x * T.nx + v.y * T.ny + v.z * T.nz;
    b.pos.x = T.x; b.pos.y = T.y; b.pos.z = T.z; b._hashTick = -1;
    if (vn >= 0) return;
    const k = 1 - RING.tarcieOdlamu, e = -RING.odbicie * vn;
    v.x = (v.x - vn * T.nx) * k + T.nx * e; v.y = (v.y - vn * T.ny) * k + T.ny * e; v.z = (v.z - vn * T.nz) * k + T.nz * e;
    this.licz.odlamy++;
  }

  /**
   * Pierwsze dotknięcie ściany kulą `r` na odcinku świata a → b → `_traf` { u, x, y, z (środek kuli przy ścianie), nx, ny, nz } i true.
   * Początek w bryle: false, chyba że płytko (`RING.wBryle`).
   */
  _pierwszyStyk(ax, ay, az, bx, by, bz, r, maksRund = 40) {
    const T = this._traf, P = _P, D = _D, p = this._pkt, F = this.F;
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    let t = 0;
    for (let k = 0; k < maksRund; k++) {
      const u = L > 0 ? t / L : 0;
      p.x = ax + dx * u; p.y = ay + dy * u; p.z = az + dz * u;
      this._osie(p); P[0] = F[3]; P[1] = F[4]; P[2] = F[5];
      this._odstepy(P, 1, D);
      const f = D[0] - r;
      if (f < 0.5) {
        if (t === 0 && f < -RING.wBryle) return false;
        this._odstepyN(P, 1, D, _N);
        const n0 = _N[0], n1 = _N[1], n2 = _N[2], g = D[0] - r;
        T.u = u; T.nx = F[1] * n0 + F[0] * n1; T.ny = -F[0] * n0 + F[1] * n1; T.nz = n2;
        // Start przy samej ścianie i lot od niej to nie trafienie (lufa okrętu, który się o nią opiera).
        if (dx * T.nx + dy * T.ny + dz * T.nz >= 0) { if (t >= L) return false; t = Math.min(L, t + Math.max(1, -g)); continue; }
        T.x = p.x - T.nx * g; T.y = p.y - T.ny * g; T.z = p.z - T.nz * g;
        return true;
      }
      if (t >= L) return false;
      t = Math.min(L, t + Math.max(1, 0.92 * f - 0.5 * this.blad));
    }
    return false;
  }

  /**
   * Płyty w locie okrętów przy ringu: każda pyta pole dopiero wtedy, gdy zdążyłaby do ściany dolecieć (odległość / prędkość), więc
   * tysiąc płyt kosztuje kilkanaście pytań na krok. Uderzenie rozbija drobne i odbija duże tak samo jak o burtę okrętu.
   */
  krokPlyt(ok, t) {
    const S = ok.ring, st = ok.stan, L = st.wolne;
    if (S === null || !L.length || !S.jest) return;
    if (S.plytaT === null) { S.plytaT = new Float64Array(st.n); S.plytaP = new Float64Array(3 * st.n); S.plytaC = new Float64Array(st.n); }
    const kiedy = S.plytaT, G = S.plytaP, C = S.plytaC, V = st.wv, F = this.F, p = this._pkt, b0 = ok.model.bodies[0].pos;
    for (let i = 0; i < L.length; i++) {
      const o = L[i], o3 = o * 3;
      // burta okrętu, która trąciła płytę, zmienia jej tor (`lotT0`), więc zapowiedź przestaje obowiązywać
      if (st.stan[o] !== 1 || (kiedy[o] > t && st.lotT0[o] <= C[o]) || (st.montaz !== null && st.montaz[o])) continue;
      const vx = V[o3], vy = V[o3 + 1], vz = V[o3 + 2], vv = Math.sqrt(vx * vx + vy * vy + vz * vz), nowa = kiedy[o] < st.tOderwania[o];
      st._wChwili(o, t);
      const x = st.wp[o3], y = st.wp[o3 + 1], z = st.wp[o3 + 2];
      p.x = x; p.y = y; p.z = z;
      if (!this._wPasie(p, 400)) { kiedy[o] = t + Math.min(5, 200 / Math.max(1, vv)); C[o] = t; G[o3] = x; G[o3 + 1] = y; G[o3 + 2] = z; continue; }
      this._osie(p); _P[0] = F[3]; _P[1] = F[4]; _P[2] = F[5];
      this._odstepy(_P, 1, _D);
      const r = Math.min(20, 0.35 * st.M.rozmiar[o]), f = _D[0] - r, prosta = !nowa && st.lotT0[o] <= C[o];
      C[o] = t;
      kiedy[o] = f > vv * DT + this.blad + 20 ? t + (f - this.blad - 15) / Math.max(1, vv) * 0.95 : t;
      // Droga od ostatniego sprawdzonego miejsca. Płyta zerwana w zgniocie mogła wisieć już za cienką ścianą, więc jej droga zaczyna
      // się w kadłubie.
      const styk = nowa ? f < 390 - r && this._pierwszyStyk(b0.x, b0.y, b0.z, x, y, z, r) : !(prosta && kiedy[o] > t) && this._pierwszyStyk(G[o3], G[o3 + 1], G[o3 + 2], x, y, z, r);
      G[o3] = x; G[o3 + 1] = y; G[o3 + 2] = z;
      if (!styk) continue;
      kiedy[o] = t;
      const T = this._traf, H = this._hit;
      H.x = G[o3] = T.x; H.y = G[o3 + 1] = T.y; H.z = G[o3 + 2] = T.z; H.nx = T.nx; H.ny = T.ny; H.nz = T.nz; H.hx = H.hy = H.hz = 0;
      st._zderzenie(o, H, t);
      this.licz.plyty++;
    }
  }

  /**
   * Pocisk `i` walki na odcinku `seg` (świat): ściana bliżej niż `uMax` zabiera go → true (trafienie walki z iskrami i punkt końca
   * wiązki). Rakieta tak samo, więc wybucha na ścianie.
   */
  odcinek(walka, i, uMax) {
    const S = this.seg, P = this.pas, dx = S[3] - S[0], dy = S[4] - S[1], dz = S[5] - S[2];
    // wiązka ma dziesiątki kilometrów: liczy się tylko część między dnem a szczytem ringu, najwyżej do okrętu, w który trafia
    let u0 = 0, u1 = Math.min(1, uMax);
    if (Math.abs(dz) > 1e-9) { const a = (P.zOd - S[2]) / dz, b = (P.zDo - S[2]) / dz; u0 = Math.max(u0, Math.min(a, b)); u1 = Math.min(u1, Math.max(a, b)); } else if (S[2] > P.zDo || S[2] < P.zOd) return false;
    if (u0 >= u1) return false;
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz), mx = 0.5 * (u0 + u1), p = this._pkt;
    p.x = S[0] + dx * mx; p.y = S[1] + dy * mx; p.z = S[2] + dz * mx;
    if (L < 1e-6 || !this._wPasie(p, 0.5 * L * (u1 - u0))) return false;
    if (!this._pierwszyStyk(S[0] + dx * u0, S[1] + dy * u0, S[2] + dz * u0, S[0] + dx * u1, S[1] + dy * u1, S[2] + dz * u1, 0, MAKS_ODCINEK)) return false;
    const T = this._traf, vx = walka.vx[i], vy = walka.vy[i], vz = walka.vz[i];
    walka._pkt[0] = T.x; walka._pkt[1] = T.y; walka._pkt[2] = T.z;
    walka._zdTraf(T.x, T.y, T.z, T.nx, T.ny, T.nz, 0, 0, 0, walka.bron[i], -1, 0, walka.rodzaj[i], walka.strzelec[i]);
    this.licz.pociski++;
    this._zdarzenie(TYP_RINGU.POCISK, -1, T.x, T.y, T.z, T.nx, T.ny, T.nz, vx, vy, vz, -(vx * T.nx + vy * T.ny + vz * T.nz), walka.bron[i]);
    return true;
  }

  // ------------------------------------------------------------------------------------------------- zdarzenia i migawka

  _zdarzenieOkretu(sc, ok, S) {
    const K = this.kontakt, v = K.zblizanie, slizg = K.poslizg, minelo = sc.czas - S.zdT >= RING.co;
    if (!(v > RING.cicho && (minelo || v > 1.4 * S.zdV)) && !(slizg > 15 && minelo)) return;
    S.zdT = sc.czas; S.zdV = v;
    const F = this.F, si = F[1], co = F[0], c = K.srodek, n = K.normalna, x = c[0], y = c[1], z = c[2];
    this._predkosc(x, y, z);
    this._zdarzenie(K.zgniot > 0 && v > 90 ? TYP_RINGU.ZGNIOT : v > RING.cicho ? TYP_RINGU.UDAR : TYP_RINGU.TARCIE, ok.id,
      this.x + F[2] * co + si * x + co * y, this.y + F[2] * si - co * x + si * y, F[5] + z, si * n[0] + co * n[1], -co * n[0] + si * n[1], n[2], _v[0], _v[1], _v[2], v, slizg);
  }

  _zdarzenie(typ, id, x, y, z, nx, ny, nz, vx, vy, vz, zblizanie, poslizg) {
    if (this.nZd >= MAKS_ZD) return;
    const Z = this.zd, o = this.nZd++ * ZD_RINGU;
    Z[o] = ++NR; Z[o + 1] = typ; Z[o + 2] = id; Z[o + 3] = x; Z[o + 4] = y; Z[o + 5] = z; Z[o + 6] = nx; Z[o + 7] = ny; Z[o + 8] = nz;
    Z[o + 9] = vx; Z[o + 10] = vy; Z[o + 11] = vz; Z[o + 12] = zblizanie; Z[o + 13] = poslizg;
  }

  /** Worker: zdarzenia kroku albo null. */
  migawka() { return this.nZd ? this.zd.slice(0, this.nZd * ZD_RINGU) : null; }
}

/** Lustro strony: `sc.zdarzeniaRingu` = rekordy (`ZD_RINGU`) tego kroku albo null. Są numerowane, więc powtórka w wyniku rozkazu przepada. */
export function zastosujZdarzeniaRingu(sc, zd) {
  const nr = sc._nrRingu || 0;
  sc.zdarzeniaRingu = null;
  if (!zd || !(zd[zd.length - ZD_RINGU] > nr)) return;
  let od = 0;
  while (zd[od] <= nr) od += ZD_RINGU;
  sc._nrRingu = zd[zd.length - ZD_RINGU];
  sc.zdarzeniaRingu = od ? zd.slice(od) : zd;
}

let NR = 0;      // numer zdarzenia: rośnie przez całą pracę workera, także gdy ring stanie od nowa

const _v = new Float64Array(3), _w = new Float64Array(3), _traf = { o: 0, t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, x0: 0, y0: 0, z0: 0 };

/** Obrót ciała o mały wektor `Y` w osiach ringu. */
function obroc(b, si, co, Y) {
  const x = si * Y[0] + co * Y[1], y = -co * Y[0] + si * Y[1], z = Y[2], q = b.quat;
  const hx = 0.5 * (x * q.w + y * q.z - z * q.y), hy = 0.5 * (y * q.w + z * q.x - x * q.z), hz = 0.5 * (z * q.w + x * q.y - y * q.x), hw = 0.5 * (-x * q.x - y * q.y - z * q.z);
  q.x += hx; q.y += hy; q.z += hz; q.w += hw;
  const l = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w) || 1;
  q.x /= l; q.y /= l; q.z /= l; q.w /= l;
  b._rotTick = -1;
}

/** Rozkaz i lustro: ring w układzie fizyki → stan sceny; null albo brak pola — bez ringu. Kotwice okrętów zaczynają się od nowa. */
export function ustawRing(sc, D) {
  sc.ring = D && D.pole ? new RingRdzenia(D) : null;
  for (const ok of sc.okrety) { ok.ring = null; if (!sc.lustro) sc.ring?.przygotuj(ok); }
  return sc.ring !== null;
}
