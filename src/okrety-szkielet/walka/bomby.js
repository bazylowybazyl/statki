// NOWA GRA — BOMBY W RDZENIU: atomowa i plazmowa z dema lotu Bellatorem nad miastem (`dema/miasto-lot/bomby.js`,
// `bombyFala.js`), przeniesione do gry w kosmosie (prośba użytkownika 2026-12-15: „tak przenieś do gry, daj mi je pod
// klawisz 5 i 6”). Moduł czysty: bez three, DOM i okna; liczony w workerze fizyki razem z `ScenaSzkieletu` (`sc.bomby`).
//
// DOSTARCZENIE (jak demo): bomba spada z luku pod kadłubem (prędkość okrętu + opad w dół ramy okrętu), silnik ślizgu
// prowadzi ją łukiem Hermite'a do punktu celu (wejście z góry). Cel: punkt świata albo punkt w ramie M okrętu (jedzie
// z nim — łuk dogina się co krok do bieżącego punktu). Wybuch na końcu toru (w próżni nie ma gruntu: atomowa nie wybucha
// „170 m nad celem”, wszystkie wybuchają w punkcie celu). Zasięg zrzutu `zasiegZrzutu`, przeładowanie na rodzaj i okręt.
//
// WYBUCH (stałe `BOMBY`, front fali r(t) jak demo):
//  - ATOMOWA: front fali idzie od punktu wybuchu; okręt, do którego dochodzi, dostaje go PASMAMI ODLEGŁOŚCI (co krok
//    pasmo, które front przeszedł, najmniej `BOMBY_LIMIT.pasmo` j. — koszt): belki pękają z zanikiem (energia
//    (1 − d / zasięg)² — bez mnożnika twardości celu: wytrzymałość jest w HP belek), płyty w kuli ognia (`para`)
//    wyparowują (ukryte), dalej do `plyty` odrywają się i odlatują od wybuchu. Przy pierwszym styku frontu: TARCZA (pole
//    bierze obrażenia `tarcza` × siła fali; to, czego nie pochłonęło, idzie dalej jako udział `przejscie` — całe pole
//    zatrzymuje całą falę), RDZEŃ REAKTORA (`wnetrznosci.poTrafieniu` — wybuch z zanikiem minus szkielet na drodze) i
//    PCHNIĘCIE węzłów (fala odpycha okręt).
//  - PLAZMOWA: po implozji kula plazmy rośnie (`kula`, `rosnie`) i WYCINA wszystko w swoim promieniu (czyste cięcie:
//    belki pękają bez względu na HP, płyty wyparowują — okręt na brzegu zostaje z wyciętym kawałkiem); fala krótsza
//    i słabsza niż atomowej.
//  - SUPERNOVA: po zapadnięciu gwiazdy jedna fala przechodzi przez całą formację, jak w atomowej, bez wycinania.
// Okręt, który zrzucił bombę, fali nie dostaje (zapalnik z kodem swój-obcy — bomba z bliska nie rozbija zrzucającego);
// gracz-duch (skok, hipercruise) też nie. Wraki — tak (fala rozrzuca szczątki).
//
// ZDARZENIA kroku (wybuch: rodzaj, punkt świata, id, strzelec, cel) i bomby w locie idą migawką (`zbierzBomby`); obraz
// (`src/gra/bomby/`) liczy z nich kule ognia, kłęby i łuki — nie zmienia wyniku gry. Bez losowości (przebieg
// deterministyczny), bez alokacji w kroku poza zrzutem i pierwszym stykiem frontu z okrętem (rzadkie).
import { DT } from '../stale.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { KLASA_TARCZY } from '../tarcze/tarcza.js';
import { RODZAJ } from './bronie.js';
import { hpBelki } from '../plyty/bronBelki.js';
import { PRZYCZYNA } from '../plyty/mocowania.js';
import { POZA_FLOAT } from '../plyty/plyty.js';
import { POWROT } from '../plyty/powrotFali.js';

/** Rodzaje bomb (numer w migawce = indeks). */
export const RODZAJE_BOMB = Object.freeze(['atom', 'plazma', 'supernova']);

/**
 * Stałe bomb (jednostki gry = metry dema). Front: r(t) = R · (t / T)^wyk do T, dalej z prędkością z chwili T do 1,25 R.
 * Siła fali w odległości d: ((zasieg − d) / (zasieg − para))^silaWyk w [0, 1] (tarcza). Energia belek E(d) =
 * energia · (1 − d / zasieg)². Liczby obrażeń ustawione na okręty gry (HP belek: Atlas do ~10,7 tys., Bellator ~1,2 tys.,
 * frachtowiec ~190; rdzenie: Atlas 6000, Bellator 900): Bellator bliżej ~1 km od atomowej rozpada się, Atlas traci płyty
 * i część szkieletu, tarcza Atlasa (18 tys.) zatrzymuje falę z ~900 j. i dalej.
 */
export const BOMBY = Object.freeze({
  atom: Object.freeze({
    id: 'atom', nr: 0, nazwa: 'Bomba atomowa', skrot: 'A',
    front: Object.freeze({ R: 1600, T: 2.4, wyk: 0.55 }),
    zasieg: 1450,            // [j.] fala łamie belki i pcha (`rPrzewrot` dema)
    para: 240,               // [j.] płyty wyparowują (kula ognia — `rPara` dema)
    silaWyk: 0.8,
    kula: 0, implozja: 0, rosnie: 0,
    energia: 12000,          // energia belek w punkcie wybuchu (zanik f²)
    plyty: 700,              // [j.] płyty odrywają się i odlatują
    plytyV: Object.freeze([50, 240]),   // [j/s] przy brzegu i przy wybuchu
    pchniecie: 70,           // [j/s] węzły przy wybuchu (zanik f²)
    tarcza: 30000,           // obrażenia pola przy wybuchu (× siła fali)
    rdzen: Object.freeze({ obrazenia: 30000, wybuch: 800 }),
    lot: Object.freeze({ zrzut: 24, opad: 60, czasMin: 1.7, czasMax: 6, predkosc: 2600, nachylenie: 0.85 }),
    przeladowanie: 1.2, zasiegZrzutu: 15000
  }),
  plazma: Object.freeze({
    id: 'plazma', nr: 1, nazwa: 'Bomba plazmowa', skrot: 'P',
    front: Object.freeze({ R: 1050, T: 1.05, wyk: 0.7 }),
    zasieg: 950,
    para: 150,
    silaWyk: 0.9,
    kula: 250, implozja: 0.16, rosnie: 0.28,   // kula plazmy wycina wszystko w tym promieniu (rośnie po implozji)
    energia: 7000,
    plyty: 420,
    plytyV: Object.freeze([40, 180]),
    pchniecie: 50,
    tarcza: 22000,
    rdzen: Object.freeze({ obrazenia: 22000, wybuch: 450 }),
    lot: Object.freeze({ zrzut: 24, opad: 60, czasMin: 1.5, czasMax: 5, predkosc: 3000, nachylenie: 1.0 }),
    przeladowanie: 1.2, zasiegZrzutu: 15000
  }),
  supernova: Object.freeze({
    id: 'supernova', nr: 2, nazwa: 'Supernova', skrot: 'S',
    front: Object.freeze({ R: 9000, T: 2.8, wyk: 0.68 }),
    zasieg: 8700, para: 1500, silaWyk: 0.7,
    kula: 0, implozja: 0.8, rosnie: 0,
    energia: 100000, plyty: 6800, plytyV: Object.freeze([90, 390]),
    pchniecie: 120, tarcza: 140000,
    rdzen: Object.freeze({ obrazenia: 240000, wybuch: 8100 }),
    lot: Object.freeze({ zrzut: 24, opad: 60, czasMin: 1.9, czasMax: 6, predkosc: 3300, nachylenie: 1.04 }),
    przeladowanie: 45, zasiegZrzutu: 15000
  })
});

/** Limity: bomby naraz, zdarzenia na krok, najmniejsze pasmo fali na okręt [j.], koniec bomby po wybuchu [s]. */
export const BOMBY_LIMIT = Object.freeze({ maks: 24, maksZdarzen: 24, pasmo: 40, poWybuchu: 0.5 });

/** Wynik zrzutu (`wynikKod`): 1 — poszła, 0 — przeładowanie, −1 — broń zablokowana (skok, okręt zniszczony), −2 — poza zasięgiem, −3 — brak okrętu / rodzaju. */
export const WYNIK_BOMBY = Object.freeze({ POSZLA: 1, PRZELADOWANIE: 0, BLOKADA: -1, POZA: -2, BRAK: -3 });

/** Rekord zdarzenia wybuchu (Float64Array): rodzaj, punkt świata 3, id bomby, strzelec, cel (id okrętu albo −1), czas sceny. */
export const ZD_BOMBA = 8;
/** Rekord bomby w locie: punkt 3, prędkość 3, rodzaj, id, t, T (czas toru). */
export const LOT_BOMBY = 10;

/** Promień frontu fali [j.] w chwili t [s] po wybuchu (jak demo). */
export function promienFrontu(t, F) {
  if (!(t > 0)) return 0;
  if (t <= F.T) return F.R * Math.pow(t / F.T, F.wyk);
  const v = (F.wyk * F.R) / F.T;
  return Math.min(F.R * 1.25, F.R + v * (t - F.T));
}

/** Siła fali w odległości d (0…1): 1 przy kuli ognia (`para`), 0 na granicy zasięgu. */
export function silaFali(d, B) {
  const u = (B.zasieg - d) / Math.max(1, B.zasieg - B.para);
  if (!(u > 0)) return 0;
  return Math.pow(Math.min(1, u), B.silaWyk);
}

/** Promień kuli tnącej plazmy [j.] w chwili t po wybuchu (0 przed końcem implozji; atom — 0). */
export function promienKuliTnacej(t, B) {
  if (!(B.kula > 0)) return 0;
  const tb = t - B.implozja;
  if (!(tb > 0)) return 0;
  const u = Math.min(1, tb / B.rosnie);
  return B.kula * (1 - (1 - u) * (1 - u) * (1 - u));
}

/**
 * Tor bomby w chwili t: krzywa Hermite'a od p0 (prędkość v0) do BIEŻĄCEGO p1 — wektor końcowy z góry pod kątem
 * `nachylenie` (tg) w kierunku lotu, długość = średnia prędkość toru × 1,3 (jak `torBomby` dema). out = [x, y, z, vx, vy, vz].
 */
export function punktToru(p0, v0, p1, T, nachylenie, t, out) {
  const s = Math.min(1, Math.max(0, t / T));
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const dh = Math.sqrt(dx * dx + dy * dy);
  const ex = dh > 1e-3 ? dx / dh : 0, ey = dh > 1e-3 ? dy / dh : 0;
  const vk = (dl / T) * 1.3, n = Math.sqrt(1 + nachylenie * nachylenie);
  const v1x = (ex / n) * vk, v1y = (ey / n) * vk, v1z = -(nachylenie / n) * vk;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const d00 = 6 * s2 - 6 * s, d10 = 3 * s2 - 4 * s + 1, d01 = -6 * s2 + 6 * s, d11 = 3 * s2 - 2 * s;
  out[0] = h00 * p0[0] + h10 * T * v0[0] + h01 * p1[0] + h11 * T * v1x;
  out[1] = h00 * p0[1] + h10 * T * v0[1] + h01 * p1[1] + h11 * T * v1y;
  out[2] = h00 * p0[2] + h10 * T * v0[2] + h01 * p1[2] + h11 * T * v1z;
  out[3] = (d00 * p0[0] + d10 * T * v0[0] + d01 * p1[0] + d11 * T * v1x) / T;
  out[4] = (d00 * p0[1] + d10 * T * v0[1] + d01 * p1[1] + d11 * T * v1y) / T;
  out[5] = (d00 * p0[2] + d10 * T * v0[2] + d01 * p1[2] + d11 * T * v1z) / T;
  return out;
}

/** Odległość punktu (rama M) od pudła obrysu okrętu (0 wewnątrz) i od jego najdalszego narożnika → out = [min, max]. */
export function odlegloscOdObrysu(ob, x, y, z, out) {
  const qx = x < ob.x0 ? ob.x0 - x : x > ob.x1 ? x - ob.x1 : 0;
  const qy = y < ob.y0 ? ob.y0 - y : y > ob.y1 ? y - ob.y1 : 0;
  const qz = z < ob.z0 ? ob.z0 - z : z > ob.z1 ? z - ob.z1 : 0;
  const fx = Math.max(Math.abs(x - ob.x0), Math.abs(x - ob.x1));
  const fy = Math.max(Math.abs(y - ob.y0), Math.abs(y - ob.y1));
  const fz = Math.max(Math.abs(z - ob.z0), Math.abs(z - ob.z1));
  out[0] = Math.sqrt(qx * qx + qy * qy + qz * qz);
  out[1] = Math.sqrt(fx * fx + fy * fy + fz * fz);
  return out;
}

const _c = new Float64Array(3), _w = new Float64Array(3), _d = new Float64Array(2), _p = new Float64Array(6);
const _bronRdzenia = { wybuch: 0, obrazenia: 0 };
const _wynik = { belki: 0, plyty: 0, para: 0 };

export class Bomby {
  constructor(sc) {
    this.sc = sc;
    this.lista = [];                          // bomby w locie i wybuchy w toku (obiekty — alokacja przy zrzucie)
    this.zd = new Float64Array(BOMBY_LIMIT.maksZdarzen * ZD_BOMBA); this.nZd = 0;
    this.nastId = 1;
    // ostatni zrzut (gracz): numer, kod `WYNIK_BOMBY`, rodzaj
    this.wynikNr = 0; this.wynikKod = 0; this.wynikRodzaj = -1;
    this.licz = { zrzucone: 0, wybuchy: 0, belki: 0, plyty: 0, para: 0, tarcze: 0, rdzen: 0, kontakty: 0, pasma: 0 };
    this.lustro = null;                       // lustro strony: ostatni pakiet migawki (`zastosujBomby`)
  }

  /** Reset sceny: bomby, wybuchy i przeładowania od nowa (okręty z nowymi id). */
  wyczysc() {
    this.lista.length = 0; this.nZd = 0; this.nastId = 1;
    this.wynikNr = 0; this.wynikKod = 0; this.wynikRodzaj = -1;
    this.lustro = null;
  }

  _okret(id) { const L = this.sc.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

  _wynik(kod, rodzaj) { this.wynikNr++; this.wynikKod = kod; this.wynikRodzaj = rodzaj; return kod; }

  /** Przeładowanie [s] rodzaju `nr` okrętu (0 — gotowa). */
  przeladowanie(ok, nr) {
    const g = ok && ok.bombyGotowe;
    return g ? Math.max(0, g[nr] - this.sc.czas) : 0;
  }

  /**
   * Zrzut bomby `rodzaj` z RODZAJE_BOMB z okrętu `okretId` w cel: `{ punkt: [x, y, z] }` (świat fizyki) albo
   * `{ okret: id, lokalny: [x, y, z] }` (rama M celu). → kod `WYNIK_BOMBY` (też w migawce: `wynikNr`, `wynikKod`).
   */
  zrzuc(okretId, rodzaj, cel) {
    const B = BOMBY[rodzaj], nr = B ? B.nr : -1;
    const ok = this._okret(okretId);
    if (!B || !ok || !cel) return this._wynik(WYNIK_BOMBY.BRAK, nr);
    const sc = this.sc, nap = sc.naped;
    const blokada = ok === sc.gracz
      ? (ok.zniszczony || !!(nap && nap.wyj && nap.wyj.duch) || !!(nap && nap.warp && nap.warp.state && nap.warp.state !== 'idle'))
      : !ok.dzialajacy;
    if (blokada || !shipPowerOn(ok)) return this._wynik(WYNIK_BOMBY.BLOKADA, nr);
    const g = ok.bombyGotowe || (ok.bombyGotowe = new Float64Array(RODZAJE_BOMB.length));
    if (g[nr] > sc.czas + 1e-9) return this._wynik(WYNIK_BOMBY.PRZELADOWANIE, nr);
    if (this.lista.length >= BOMBY_LIMIT.maks) return this._wynik(WYNIK_BOMBY.PRZELADOWANIE, nr);
    // cel → punkt świata (okręt: punkt w jego ramie M)
    const p1 = new Float64Array(3), celL = new Float64Array(3);
    let celId = -1;
    if (cel.okret != null && cel.lokalny) {
      const t = this._okret(cel.okret);
      if (!t) return this._wynik(WYNIK_BOMBY.BRAK, nr);
      celId = t.id; celL[0] = +cel.lokalny[0] || 0; celL[1] = +cel.lokalny[1] || 0; celL[2] = +cel.lokalny[2] || 0;
      t.model.zRamy(celL[0], celL[1], celL[2], _w); p1[0] = _w[0]; p1[1] = _w[1]; p1[2] = _w[2];
    } else if (cel.punkt) {
      p1[0] = +cel.punkt[0] || 0; p1[1] = +cel.punkt[1] || 0; p1[2] = +cel.punkt[2] || 0;
    } else return this._wynik(WYNIK_BOMBY.BRAK, nr);
    // luk pod kadłubem: środek obrysu, `zrzut` j. pod dnem (rama M) → świat; prędkość okrętu + opad w dół ramy
    const ob = ok.d.obrys, m = ok.model, R = m.ramaM.R, v = m.bodies[0].vel, L = B.lot;
    m.zRamy(0.5 * (ob.x0 + ob.x1), 0.5 * (ob.y0 + ob.y1), ob.z0 - L.zrzut, _w);
    const p0 = Float64Array.of(_w[0], _w[1], _w[2]);
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dl > B.zasiegZrzutu) return this._wynik(WYNIK_BOMBY.POZA, nr);
    const v0 = Float64Array.of(v.x - R[2] * L.opad, v.y - R[5] * L.opad, v.z - R[8] * L.opad);
    const T = Math.min(L.czasMax, Math.max(L.czasMin, dl / L.predkosc));
    g[nr] = sc.czas + B.przeladowanie;
    const b = {
      id: this.nastId++, B, nr, strzelec: ok.id, celId, celL, p0, v0, p1, T, t: 0,
      p: Float64Array.of(p0[0], p0[1], p0[2], v0[0], v0[1], v0[2]),
      faza: 0, tw: 0, x: 0, y: 0, z: 0, kont: null, koniec: false
    };
    this.lista.push(b);
    this.licz.zrzucone++;
    return this._wynik(WYNIK_BOMBY.POSZLA, nr);
  }

  /** Krok 60 Hz (po walce, przed wnętrznościami — rdzeń trafiony falą ginie w tym samym kroku). */
  krok() {
    this.nZd = 0;
    const L = this.lista;
    let i = 0;
    while (i < L.length) {
      const b = L[i];
      if (b.faza === 0) {
        b.t += DT;
        if (b.celId >= 0) {
          const t = this._okret(b.celId);
          if (t) { t.model.zRamy(b.celL[0], b.celL[1], b.celL[2], _w); b.p1[0] = _w[0]; b.p1[1] = _w[1]; b.p1[2] = _w[2]; }
          else b.celId = -1;                   // cel usunięty — bomba leci w ostatni punkt
        }
        punktToru(b.p0, b.v0, b.p1, b.T, b.B.lot.nachylenie, b.t, b.p);
        // ściana ringu na torze lotu: bomba wybucha na niej (krok lotu jest krótszy niż najcieńsza ściana w polu)
        if (b.t >= b.T - 1e-9 || (this.sc.ring && this.sc.ring.odstepSwiat(b.p[0], b.p[1], b.p[2]) <= 0)) this._wybuch(b);
        i++;
        continue;
      }
      b.tw += DT;
      this._fala(b);
      if (b.koniec) { L[i] = L[L.length - 1]; L.pop(); continue; }
      i++;
    }
  }

  _wybuch(b) {
    b.faza = 1; b.tw = 0;
    b.x = b.p[0]; b.y = b.p[1]; b.z = b.p[2];
    const p = POWROT[RODZAJE_BOMB[b.nr]];
    this.sc.powrotyFal?.dodaj(p, this.sc.czas + b.B.implozja, b.x, b.y, b.z, p.kula ?? b.B.kula);
    b.kont = new Map();
    this.licz.wybuchy++;
    if (this.nZd < BOMBY_LIMIT.maksZdarzen) {
      const Z = this.zd, o = this.nZd++ * ZD_BOMBA;
      Z[o] = b.nr; Z[o + 1] = b.x; Z[o + 2] = b.y; Z[o + 3] = b.z; Z[o + 4] = b.id; Z[o + 5] = b.strzelec; Z[o + 6] = b.celId; Z[o + 7] = this.sc.czas;
    }
    this._fala(b);                             // pierwszy krok frontu w chwili wybuchu (t = 0: tylko styk w punkcie)
  }

  /** Front fali (i kula tnąca plazmy) bomby b w tym kroku na wszystkie okręty w zasięgu. */
  _fala(b) {
    const B = b.B, sc = this.sc, L = sc.okrety;
    const tf = Math.max(0, b.tw - B.implozja);
    const rF = Math.min(promienFrontu(tf, B.front), B.zasieg);
    const rK = promienKuliTnacej(b.tw, B);
    const nap = sc.naped, duch = nap && nap.wyj && nap.wyj.duch ? sc.gracz : null;
    for (let k = 0; k < L.length; k++) {
      const ok = L[k];
      if (ok.id === b.strzelec || ok === duch) continue;
      ok.model.doRamy(b.x, b.y, b.z, _c);
      odlegloscOdObrysu(ok.d.obrys, _c[0], _c[1], _c[2], _d);
      const dmin = _d[0], dmax = _d[1];
      if (dmin >= B.zasieg) continue;
      let s = b.kont.get(ok.id);
      if (!s) {
        if (Math.max(rF, rK) < dmin || (rF <= 0 && rK <= 0)) continue;
        s = { r: 0, rK: 0, przejscie: 1 };
        b.kont.set(ok.id, s);
        this._styk(b, ok, s, dmin);
      }
      if (!(s.przejscie > 0)) continue;
      // kula tnąca plazmy: wszystko w kuli (przyrost promienia)
      if (rK > s.rK + 1) { this._pasmo(b, ok, s, s.rK, rK, true); s.rK = rK; }
      // front: pasmo, które przeszedł od ostatniego pasma okrętu (najmniej `pasmo` j. — koszt), do najdalszego narożnika
      const r1 = Math.min(rF, dmax, B.zasieg);
      if (r1 > s.r && (r1 - s.r >= BOMBY_LIMIT.pasmo || r1 >= dmax || rF >= B.zasieg)) { this._pasmo(b, ok, s, s.r, r1, false); s.r = r1; }
    }
    b.koniec = rF >= B.zasieg && b.tw >= B.implozja + B.rosnie + BOMBY_LIMIT.poWybuchu;
  }

  /**
   * Pierwszy styk frontu z okrętem (odległość dmin od obrysu): tarcza bierze obrażenia (udział przejścia dalej), rdzeń
   * reaktora (wybuch z zanikiem minus szkielet), pchnięcie węzłów. Punkt wybuchu w ramie M — `_c`.
   */
  _styk(b, ok, s, dmin) {
    const B = b.B, sc = this.sc, W = sc.walka;
    this.licz.kontakty++;
    const T = W ? W.tarczaOkretu(ok) : null;
    if (T && T.blokuje()) {
      const dmg = B.tarcza * silaFali(dmin, B);
      if (dmg > 0) {
        // punkt pola: najbliższy punkt obrysu od strony wybuchu (rama M) — grzanie binów przy nim
        const ob = ok.d.obrys;
        const px = Math.min(ob.x1, Math.max(ob.x0, _c[0])), py = Math.min(ob.y1, Math.max(ob.y0, _c[1])), pz = Math.min(ob.z1, Math.max(ob.z0, _c[2]));
        ok.model.zRamy(px, py, pz, _w);
        const poch = W.trafTarcze(ok, px, py, pz, dmg, KLASA_TARCZY.special, RODZAJ.RAKIETA, -1, _w[0], _w[1], _w[2], b.strzelec);
        s.przejscie = Math.max(0, 1 - poch / dmg);
        this.licz.tarcze++;
      }
    }
    if (!(s.przejscie > 0)) return;
    // rdzeń reaktora (wnętrzności wł. i okręt żywy — inaczej 0)
    const wn = sc.wnetrznosci;
    if (wn) {
      _bronRdzenia.wybuch = B.rdzen.wybuch; _bronRdzenia.obrazenia = B.rdzen.obrazenia * s.przejscie;
      if (wn.poTrafieniu(ok, _bronRdzenia, NaN, _c[0], _c[1], _c[2]) > 0) this.licz.rdzen++;
    }
    // pchnięcie węzłów: promieniście od wybuchu, zanik f² (fala odpycha okręt i go wygina)
    const m = ok.model, X = ok.X, Rm = m.ramaM.R, n = m.n, dvW = B.pchniecie * s.przejscie, Z = B.zasieg;
    if (dvW > 0) {
      for (let k = 0; k < n; k++) {
        const x = X[k * 3]; if (!(x === x)) continue;
        const ex = x - _c[0], ey = X[k * 3 + 1] - _c[1], ez = X[k * 3 + 2] - _c[2];
        const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
        if (d >= Z || d < 1e-6) continue;
        const f = 1 - d / Z, dv = dvW * f * f / d;
        const lx = ex * dv, ly = ey * dv, lz = ez * dv;
        m.pchnij(k, Rm[0] * lx + Rm[1] * ly + Rm[2] * lz, Rm[3] * lx + Rm[4] * ly + Rm[5] * lz, Rm[6] * lx + Rm[7] * ly + Rm[8] * lz);
      }
      ok.wymusBelki = true;
    }
  }

  /**
   * Pasmo odległości [r0, r1) od wybuchu (rama M — `_c`): belki (fala: zanik f² wobec HP; kula tnąca: każda), płyty
   * (para / kula: wyparowują; fala do `plyty`: odrywają się i odlatują od wybuchu). Bez alokacji (maska belek okrętu).
   */
  _pasmo(b, ok, s, r0, r1, kula) {
    const B = b.B, m = ok.model, st = ok.stan, X = ok.X, Rm = m.ramaM.R, sz = ok.sz, zerw = ok.zerw, nw = sz.niewid, tw = ok.d.twardosc || 1;
    const hpTab = ok.hpBelek || (ok.hpBelek = new Float32Array(sz.a.length).fill(NaN));
    const maska = ok.maskaBomb || (ok.maskaBomb = new Uint8Array(sz.a.length));
    const cx = _c[0], cy = _c[1], cz = _c[2], Z = B.zasieg, E = B.energia * s.przejscie, prz = Math.sqrt(s.przejscie);
    if (ok.wn) ok.wn.kadlubBrudny = true;   // fala może tylko nadciąć belki, bez zerwania
    this.licz.pasma++;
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
      if (d < r0 || d >= r1) continue;
      if (kula) { maska[e] = 1; nb++; continue; }
      if (d >= Z) continue;
      const f = 1 - d / Z, dmg = E * f * f;
      const h = hpTab[e] === hpTab[e] ? hpTab[e] : hpBelki(sz, e, tw);
      if (dmg > h) { maska[e] = 1; nb++; } else hpTab[e] = h - dmg;
    }
    if (nb) {
      m.zerwijBelkiMaska(maska);
      for (let e = 0; e < maska.length; e++) if (maska[e]) { zerw[e] = 1; maska[e] = 0; }
    }
    // płyty: środek obiektu (poza bieżąca, rama M)
    const M = st.M, P = st.poza, rPara = kula ? Infinity : B.para * prz, rPl = B.plyty * prz;
    let nPl = 0, nPa = 0;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      const q = o * POZA_FLOAT, sx = M.srodek[o * 3], sy = M.srodek[o * 3 + 1], sz2 = M.srodek[o * 3 + 2];
      const mx = P[q] * sx + P[q + 1] * sy + P[q + 2] * sz2 + P[q + 3] - cx;
      const my = P[q + 4] * sx + P[q + 5] * sy + P[q + 6] * sz2 + P[q + 7] - cy;
      const mz = P[q + 8] * sx + P[q + 9] * sy + P[q + 10] * sz2 + P[q + 11] - cz;
      const d = Math.sqrt(mx * mx + my * my + mz * mz);
      if (d < r0 || d >= r1) continue;
      if (d < rPara) { st.hp[o] = 0; st.ukryj(o); nPa++; continue; }
      if (d >= rPl) continue;
      const f = 1 - d / B.plyty;
      const v = B.plytyV[0] + (B.plytyV[1] - B.plytyV[0]) * f;
      const l = d > 1e-6 ? d : 1, ux = d > 1e-6 ? mx / l : 0, uy = d > 1e-6 ? my / l : 0, uz = d > 1e-6 ? mz / l : 1;
      const kx = Rm[0] * ux + Rm[1] * uy + Rm[2] * uz, ky = Rm[3] * ux + Rm[4] * uy + Rm[5] * uz, kz = Rm[6] * ux + Rm[7] * uy + Rm[8] * uz;
      st.hp[o] = 0;
      st.odgnij(o, cx, cy, cz, ux, uy, uz);
      if (st.oderwij(m, o, PRZYCZYNA.BRON, kx * v, ky * v, kz * v, this.sc.czas)) nPl++;
    }
    if (nb || nPl || nPa) { ok.wymusBelki = true; ok.liniaBrudna = true; ok.brylyBrudne = true; }
    this.licz.belki += nb; this.licz.plyty += nPl; this.licz.para += nPa;
    _wynik.belki = nb; _wynik.plyty = nPl; _wynik.para = nPa;
    return _wynik;
  }
}

// ------------------------------------------------------------------------------------------------- migawka

/**
 * Pakiet kroku (worker → strona): bomby w locie, wybuchy kroku, przeładowanie gracza, wynik ostatniego zrzutu.
 * Małe tablice — alokacja na krok jak reszta pakietu (`zbierzKrok`).
 */
export function zbierzBomby(sc) {
  const Bm = sc.bomby;
  if (!Bm) return null;
  let n = 0;
  for (const b of Bm.lista) if (b.faza === 0) n++;
  const lot = n ? new Float64Array(n * LOT_BOMBY) : null;
  if (n) {
    let o = 0;
    for (const b of Bm.lista) {
      if (b.faza !== 0) continue;
      const p = b.p;
      lot[o] = p[0]; lot[o + 1] = p[1]; lot[o + 2] = p[2]; lot[o + 3] = p[3]; lot[o + 4] = p[4]; lot[o + 5] = p[5];
      lot[o + 6] = b.nr; lot[o + 7] = b.id; lot[o + 8] = b.t; lot[o + 9] = b.T;
      o += LOT_BOMBY;
    }
  }
  const gotowe = new Array(RODZAJE_BOMB.length);
  for (let nr = 0; nr < gotowe.length; nr++) gotowe[nr] = Bm.przeladowanie(sc.gracz, nr);
  return {
    n, lot,
    nZd: Bm.nZd, zd: Bm.nZd ? Bm.zd.slice(0, Bm.nZd * ZD_BOMBA) : null,
    gotowe,
    wynik: [Bm.wynikNr, Bm.wynikKod, Bm.wynikRodzaj],
    aktywne: Bm.lista.length
  };
}

/** Lustro strony: ostatni pakiet bomb (obraz i HUD czytają `sc.bomby.lustro`). */
export function zastosujBomby(sc, k) {
  if (sc.bomby) sc.bomby.lustro = k || null;
}
