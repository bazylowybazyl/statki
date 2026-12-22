// dema/hologram-okretu/uszkodzenia.js — OSTRZAŁ ATLASA w demie: prawdziwe trafienia rdzenia gry (pole tarczy → płyty →
// belki szkieletu → rdzeń reaktora), bez udawanych liczb. Moduł czysty (bez three i DOM).
import { BRONIE } from '../../src/okrety-szkielet/plyty/bron.js';
import { KLASA_TARCZY } from '../../src/okrety-szkielet/tarcze/tarcza.js';

const KLASA = Object.freeze({ lekka: KLASA_TARCZY.main, ciezka: KLASA_TARCZY.special, rakieta: KLASA_TARCZY.special });
/** Obrażenia pola na pocisk w demie (tarcza Atlasa ma 18 000 HP — salwa ma ją zdjąć w kilkanaście sekund, nie minut). */
export const OBRAZENIA_POLA = Object.freeze({ lekka: 60, ciezka: 450, rakieta: 1000 });

/**
 * Bronie dema: prawo trafień gry, obrażenia kadłuba pomnożone — Atlas (twardość 4) po 190 zwykłych trafieniach ma jeszcze
 * 87% kadłuba, a stany do oceny mają być pod ręką po kilku salwach.
 */
export const MNOZNIK_DEMA = 7;
const BRONIE_DEMA = Object.freeze(Object.fromEntries(Object.entries(BRONIE).map(([k, b]) => [k, Object.freeze({ ...b,
  obrazenia: b.obrazenia * MNOZNIK_DEMA, promien: b.promien * 1.5, wybuch: b.wybuch * 1.6 })])));

/** [j.] droga pocisku dema od początku toru do celu. */
export const DROGA = 3000;
const _q = [0, 0, 0];

/**
 * Strzał w okręt `ok`: początek (o) i kierunek jednostkowy (d) w świecie fizyki; `omin` — z pominięciem pola tarczy (stany do
 * oceny). → { tarcza } | wynik trafienia | null.
 */
export function strzalSwiat(fiz, ok, bronId, o, d, omin = false) {
  const bron = BRONIE_DEMA[bronId], W = fiz.walka;
  const m = ok.model, R = m.ramaM.R;
  m.doRamy(o[0], o[1], o[2], _q);
  const dx = R[0] * d[0] + R[3] * d[1] + R[6] * d[2], dy = R[1] * d[0] + R[4] * d[1] + R[7] * d[2], dz = R[2] * d[0] + R[5] * d[1] + R[8] * d[2];
  const t0 = performance.now(), traf = fiz._promien(ok, _q[0], _q[1], _q[2], dx, dy, dz);
  const p = fiz.tarczeWl && !omin ? W.promienWPola([ok], o[0], o[1], o[2], d[0], d[1], d[2], traf ? traf.t : 1e5) : null;
  if (p && (!traf || p.t < traf.t)) {
    W.trafTarcze(ok, p.x, p.y, p.z, OBRAZENIA_POLA[bronId], KLASA[bronId], bron.wybuch > 0 ? 1 : 0, -1, o[0] + d[0] * p.t, o[1] + d[1] * p.t, o[2] + d[2] * p.t, -1);
    return { tarcza: true, x: p.x, y: p.y, z: p.z };
  }
  if (!traf) return null;
  return fiz._trafienie(ok, traf, bron, [dx, dy, dz], t0, performance.now());
}

/** Kierunki ostrzału w ramie okrętu: skąd leci pocisk (X — dziób, Y — lewa burta, Z — góra). */
export const STRONY = Object.freeze({
  lewa: Object.freeze({ nazwa: 'z lewej burty', k: [0.12, 1, 0.22] }), prawa: Object.freeze({ nazwa: 'z prawej burty', k: [0.12, -1, 0.22] }),
  dziob: Object.freeze({ nazwa: 'z dziobu', k: [1, 0.16, 0.2] }), rufa: Object.freeze({ nazwa: 'z rufy', k: [-1, -0.14, 0.24] })
});

/** Punkt celu salwy w ramie okrętu: `strona`, miejsce wzdłuż kadłuba 0…1 (rufa → dziób) i w poprzek −1…1. */
function celSalwy(ok, strona, wzdluz, wPoprzek) {
  const ob = ok.d.obrys, wzdl = strona === 'dziob' || strona === 'rufa', dx = ob.x1 - ob.x0;
  return [wzdl ? (strona === 'dziob' ? ob.x1 - 0.12 * dx : ob.x0 + 0.1 * dx) : ob.x0 + dx * wzdluz,
    (ob.y0 + ob.y1) / 2 + (ob.y1 - ob.y0) * (wzdl ? (wzdluz - 0.5) * 0.7 : 0.12 * wPoprzek), (ob.z0 + ob.z1) / 2 + (ob.z1 - ob.z0) * 0.22 * wPoprzek];
}

/** Tor strzału w punkt ramy okrętu (cx, cy, cz) z kierunku `k` (rama okrętu: skąd leci), z rozrzutem. → { o, d } (świat fizyki). */
export function torWPunkt(ok, cx, cy, cz, k, los) {
  const m = ok.model, R = m.ramaM.R;
  let dx = -k[0] + (los() - 0.5) * 0.12, dy = -k[1] + (los() - 0.5) * 0.12, dz = -k[2] + (los() - 0.5) * 0.12;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l;
  const c = [0, 0, 0]; m.zRamy(cx, cy, cz, c);
  const d = [R[0] * dx + R[1] * dy + R[2] * dz, R[3] * dx + R[4] * dy + R[5] * dz, R[6] * dx + R[7] * dy + R[8] * dz];
  return { o: [c[0] - d[0] * DROGA, c[1] - d[1] * DROGA, c[2] - d[2] * DROGA], d };
}

/** Tor pocisku salwy (punkt celu wewnątrz obrysu, początek `DROGA` j. przed nim). */
export function torSalwy(ok, strona, wzdluz, wPoprzek, los) {
  const c = celSalwy(ok, strona, wzdluz, wPoprzek);
  return torWPunkt(ok, c[0], c[1], c[2], STRONY[strona].k, los);
}

/** Pocisk salwy od razu (stany do oceny). */
export function pociskSalwy(fiz, ok, bronId, strona, wzdluz, wPoprzek, los, omin = false) {
  const t = torSalwy(ok, strona, wzdluz, wPoprzek, los);
  return strzalSwiat(fiz, ok, bronId, t.o, t.d, omin);
}

/** Strzał w punkt ramy okrętu od razu. */
export function strzalWPunkt(fiz, ok, bronId, cx, cy, cz, k, los, omin = false) {
  const t = torWPunkt(ok, cx, cy, cz, k, los);
  return strzalSwiat(fiz, ok, bronId, t.o, t.d, omin);
}

/**
 * STANY DO OCENY: ostrzał prawdziwym prawem trafień, aż okręt dojdzie do zadanego stanu (tarcza ustawiona liczbą, odbudowa
 * wstrzymana do następnego trafienia). `serie` — [broń, strona] po kolei w kółko, `silniki` — ile stracić, `rdzen` — ułamek HP.
 */
export const STANY = Object.freeze({
  caly: Object.freeze({ nazwa: 'Cały', kadlub: 1, tarcza: 1, silniki: 0, rdzen: 1, serie: Object.freeze([]) }),
  wymiana: Object.freeze({ nazwa: 'Po wymianie ognia', kadlub: 0.86, tarcza: 0.45, silniki: 0, rdzen: 1,
    serie: Object.freeze([['ciezka', 'prawa'], ['rakieta', 'prawa'], ['ciezka', 'prawa'], ['ciezka', 'dziob']]) }),
  boj: Object.freeze({ nazwa: 'Ciężki bój', kadlub: 0.47, tarcza: 0, silniki: 3, rdzen: 0.8,
    serie: Object.freeze([['rakieta', 'prawa'], ['ciezka', 'prawa'], ['rakieta', 'dziob'], ['ciezka', 'lewa'], ['rakieta', 'prawa'], ['rakieta', 'rufa']]) }),
  krytyczny: Object.freeze({ nazwa: 'Krytyczny', kadlub: 0.14, tarcza: 0, silniki: 9, rdzen: 0.4,
    serie: Object.freeze([['rakieta', 'prawa'], ['rakieta', 'lewa'], ['ciezka', 'prawa'], ['rakieta', 'dziob'], ['ciezka', 'lewa'], ['rakieta', 'rufa']]) })
});

/** Dochodzenie do stanu krok po kroku: `krok()` przed każdym krokiem fizyki; false — gotowe. */
export class DoStanu {
  constructor(fiz, id, los) {
    this.fiz = fiz; this.cel = STANY[id]; this.los = los; this.n = 0; this.proby = 0; this.cisza = 0; this.silnik = 0;
    const T = fiz.gracz.tarcza;
    if (T) { T.val = T.max * this.cel.tarcza; T.zegar = WSTRZYMAJ; }
  }
  krok() {
    const { fiz, cel, los } = this, ok = fiz.gracz, wn = fiz.wnetrznosci.stan(ok), T = ok.tarcza;
    if (T) T.zegar = WSTRZYMAJ;
    if (ok.zniszczony) return false;
    this.n++;
    if (this.n % 3) return true;
    const S = wn.W.silniki;
    if (S.n - wn.silZywe < cel.silniki && this.proby < 400) {
      // silniki po kolei od prawej burty: strzał w dyszę od rufy
      this.proby++;
      const kol = this._kolejnosc || (this._kolejnosc = Array.from({ length: S.n }, (_, i) => i).sort((a, b) => S.y[a] - S.y[b]));
      while (this.silnik < S.n && !wn.silZyje[kol[this.silnik]]) this.silnik++;
      if (this.silnik < S.n) { const i = kol[this.silnik]; this.ostatni = strzalWPunkt(fiz, ok, 'ciezka', S.x[i], S.y[i], S.z[i], [-1, -0.05, 0.12], los, true); return true; }
    }
    if (wn.hp / wn.hpMax > cel.rdzen + 0.02 && this.proby < 700) {
      this.proby++;
      const R = wn.W.rdzen, k = los() < 0.5 ? [-0.3, -1, 0.5] : [-0.2, -0.3, 1];
      this.ostatni = strzalWPunkt(fiz, ok, wn.hp / wn.hpMax > cel.rdzen + 0.3 ? 'ciezka' : 'lekka', R.x, R.y, R.z, k, los, true);
      return true;
    }
    if (wn.kadlub > cel.kadlub && this.n < 6000) {
      const [bron, strona] = cel.serie[(this.n / 3 | 0) % cel.serie.length];
      this.ostatni = pociskSalwy(fiz, ok, bron, strona, 0.08 + 0.84 * los(), los() * 2 - 1, los, true);
      return true;
    }
    return ++this.cisza < 8;
  }
}
/** [s] przerwa odbudowy pola — do następnego trafienia (każde ustawia zegar od nowa). */
const WSTRZYMAJ = 1e6;
