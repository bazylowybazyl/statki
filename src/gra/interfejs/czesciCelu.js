// ============================================================
// NOWA GRA — CZĘŚCI NA HOLOGRAMIE CELU (moduł czysty: bez three, DOM i okna). Obraz i mysz: `hologramCelu.js`, rdzeń: `walka/czesci.js`.
//
// Co z części namierzonego okrętu widać i da się wskazać: czy jeszcze jest, ile jej zostało, czy z miejsca gracza nie zasłania jej własny
// kadłub celu. Do tego kierunek, z którego hologram patrzy (od strony gracza, trochę z góry), i obrys pola siłowego w rzucie.
// ============================================================
import { bronOkretu, GRUPY } from '../../okrety-szkielet/walka/bronie.js';
import { liniaOgniaZajeta } from '../../okrety-szkielet/walka/celowanie.js';
import { CZESC, czesciOkretu, indeksCzesci } from '../../okrety-szkielet/walka/czesci.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { STREF } from '../../okrety-szkielet/wnetrznosci/strefy.js';
import { krotkaNazwa } from './stanPasa.js';

export { CZESC, indeksCzesci };

/** Znak części: 0 — bez znaku (silnik i reaktor świecą same), 1 — obrona punktowa, 2 — działo, wyrzutnia, 3 — bateria główna, działo osiowe. */
const WAGA_GRUPY = Object.freeze({ [GRUPY.DZIALA]: 2, [GRUPY.BATERIA]: 3, [GRUPY.RAKIETY]: 2, [GRUPY.OBRONA]: 1 });
/** Kategorie menu nad hologramem (`menuCelu.js`) i grupy broni, które do nich idą; działa osiowe to działa, silniki i reaktor to napęd. */
export const KATEGORIE = Object.freeze(['Działa', 'Rakiety', 'Obrona', 'Napęd']);
const KATEGORIA_GRUPY = Object.freeze({ [GRUPY.DZIALA]: 0, [GRUPY.BATERIA]: 0, [GRUPY.RAKIETY]: 1, [GRUPY.OBRONA]: 2 });
/** Barwa części: cała, ranna, ciężko ranna. */
export const BARWY_CZESCI = Object.freeze(['#fff0e6', '#ffb84a', '#ff5145']);
export const stopienCzesci = (v) => (v > 0.8 ? 0 : v > 0.4 ? 1 : 2);
/** Ile części sprawdza jedna klatka hologramu, czy zasłania je kadłub (rachunek po mapie wysokości, kilkanaście µs na część). */
const NA_RAZ = 10;

const _a = new Float64Array(3), _b = new Float64Array(3);

/** Części jednego okrętu lustra. `C` — `czesciOkretu`, tablice po numerze części. */
export class CzesciCelu {
  constructor(ok) {
    this.ok = ok; const C = this.C = czesciOkretu(ok), n = C.n;
    this.zyje = new Uint8Array(n); this.stan = new Float32Array(n).fill(1); this.zaslania = new Uint8Array(n); this.waga = new Uint8Array(n);
    this.nazwa = new Array(n); this._k = 0;
    /** Typy do menu: { nazwa, rodzaj, kat, sila (obrażenia salwy sztuki), L — numery części, zywe, odsloniete, stan (średni żywych), suma }; kat, typ — na część. */
    this.typy = []; this.kat = new Uint8Array(n); this.typ = new Int16Array(n);
    const W = wiezeNaOkrecie(ok); let silnikow = 0; for (let i = 0; i < n; i++) if (C.rodzaj[i] === CZESC.SILNIK) silnikow++;
    for (let i = 0; i < n; i++) {
      const r = C.rodzaj[i], nr = C.nr[i];
      if (r === CZESC.BRON) { this.waga[i] = WAGA_GRUPY[W[nr].grupa] ?? 2; this.nazwa[i] = krotkaNazwa(bronOkretu(W[nr].bron).nazwa); }
      else if (r === CZESC.DZIALO) { const c = nr ? ok.superlaser.cfg : ok.deimos.cfg; this.waga[i] = 3; this.nazwa[i] = c.nazwa[0] + c.nazwa.slice(1).toLowerCase(); }
      else this.nazwa[i] = r === CZESC.RDZEN ? 'Reaktor' : silnikow > 1 ? `Silnik ${nr + 1}` : 'Silnik';
      const b = r === CZESC.BRON ? bronOkretu(W[nr].bron) : null, kat = b ? KATEGORIA_GRUPY[W[nr].grupa] ?? 0 : r === CZESC.DZIALO ? 0 : 3, nazwa = r === CZESC.SILNIK && silnikow > 1 ? 'Silniki' : this.nazwa[i];
      let t = this.typy.findIndex((T) => T.kat === kat && T.nazwa === nazwa);
      if (t < 0) t = this.typy.push({ nazwa, rodzaj: r, kat, sila: b ? b.obrazenia * b.lufy * b.salwa : r === CZESC.DZIALO ? 1e6 * (nr + 1) : r === CZESC.SILNIK ? 2 : 1, L: [], zywe: 0, odsloniete: 0, stan: 1, suma: 0 }) - 1;
      this.typy[t].L.push(i); this.kat[i] = kat; this.typ[i] = t;
    }
  }

  /** Stan z lustra: `wKadlubie(o)` — obiekt siedzi na głównym kawałku okrętu, `gracz` — miejsce gracza w ramie M celu. */
  odswiez(wKadlubie, gracz) {
    const { ok, C } = this, u = ok.uszkodzenia, Z = ok.walka?.zyje, wn = ok.wnStan, bity = u && u.length > STREF + ok.stan.n ? u[STREF + ok.stan.n] : 0;
    for (let i = 0; i < C.n; i++) {
      const r = C.rodzaj[i], nr = C.nr[i], o = C.o[i];
      if (r === CZESC.RDZEN) { this.zyje[i] = !wn?.rdzenZniszczony && (bity >> nr) & 1 ? 1 : 0; this.stan[i] = wn ? wn.rdzen : 1; continue; }
      this.zyje[i] = (r !== CZESC.BRON || !Z || Z[nr]) && wKadlubie(o) ? 1 : 0;
      this.stan[i] = u ? 1 - u[STREF + o] / 255 : 1;
    }
    this._zaslony(gracz);
    for (const T of this.typy) {
      let z = 0, o = 0, s = 0;
      for (let k = 0; k < T.L.length; k++) { const i = T.L[k]; if (this.zyje[i]) { z++; s += this.stan[i]; if (!this.zaslania[i]) o++; } }
      T.zywe = z; T.odsloniete = o; T.suma = s; T.stan = z ? s / z : 0;
    }
  }
  _zaslony(gracz) {
    const { ok, C } = this, M = ok.d.mapa, p = C.p;
    if (!M || !C.n) return;
    for (let k = 0; k < NA_RAZ && k < C.n; k++) {
      const i = this._k++ % C.n;
      // od środka części ku graczowi, pierwsze jednostki pomija: część sama wystaje z kadłuba
      _a[0] = p[i * 3]; _a[1] = p[i * 3 + 1]; _a[2] = p[i * 3 + 2]; _b[0] = gracz[0]; _b[1] = gracz[1]; _b[2] = gracz[2];
      this.zaslania[i] = C.rodzaj[i] !== CZESC.RDZEN && liniaOgniaZajeta(M, _a, _b, 6, 0, C.r[i] * 1.4 + 6) ? 1 : 0;
    }
  }

  /** Żywa sztuka typu `t`, w którą najlepiej strzelać: odsłonięta przed schowaną, potem najbardziej ranna, potem najbliższa. `bez` — numer pomijany. −1 — nie ma. */
  najlepsza(t, gracz, bez) {
    const p = this.C.p, L = this.typy[t].L; let naj = -1, w = Infinity;
    for (let k = 0; k < L.length; k++) {
      const i = L[k]; if (!this.zyje[i] || i === bez) continue;
      const x = p[i * 3] - gracz[0], y = p[i * 3 + 1] - gracz[1], z = p[i * 3 + 2] - gracz[2];
      const v = (this.zaslania[i] ? 1e6 : 0) + Math.round(this.stan[i] * 20) * 1e4 + Math.min(9999, Math.sqrt(x * x + y * y + z * z) * 0.1);
      if (v < w) { w = v; naj = i; }
    }
    return naj;
  }

  /**
   * Część pod punktem (x, y) na ekranie albo −1. `px` — rzuty części [x, y…], `r` — promień chwytu [px], `kat` — kategoria, której broń widać
   * (bez niej każda; silniki i reaktor świecą zawsze), `typ` ≥ 0 — widać tylko ten typ. Zasłonięta przegrywa z widoczną.
   */
  pod(x, y, px, r, kat, typ) {
    let naj = -1, w = 1;
    for (let i = 0; i < this.C.n; i++) {
      if (!this.zyje[i] || (this.waga[i] && ((kat >= 0 && this.kat[i] !== kat) || (typ >= 0 && this.typ[i] !== typ)))) continue;
      const dx = px[i * 2] - x, dy = px[i * 2 + 1] - y, od = Math.sqrt(dx * dx + dy * dy) / r * (this.zaslania[i] ? 1.6 : 1) * (this.waga[i] === 1 ? 1.15 : 1);
      if (od < w) { w = od; naj = i; }
    }
    return naj;
  }
}

const TAU = 2 * Math.PI;
/**
 * Skąd patrzy hologram (rama M celu): od strony gracza, `Z_GORY` wyżej. Gracz wyraźnie pod celem widzi go od spodu.
 * st = { az, el, dol, jest, reczny } (stan trwały), (x, y, z) — gracz względem środka celu, dt [s], tempo — ułamek zwykłej szybkości. → `out` [3], jednostkowy.
 * `reczny` — gracz obrócił hologram sam: widok stoi względem okrętu, dopóki go nie odda.
 */
const Z_GORY = 0.6, NAJWYZEJ = 1.2;
export function kierunekWidoku(st, x, y, z, dt, tempo, out) {
  const p = Math.sqrt(x * x + y * y), el0 = Math.atan2(z, p);
  st.dol = el0 < (st.dol ? -0.22 : -0.34);
  const el = Math.max(-NAJWYZEJ, Math.min(NAJWYZEJ, st.dol ? el0 - 0.3 : el0 + Z_GORY)), az = p > 1 ? Math.atan2(y, x) : st.az;
  const k = st.reczny ? 0 : st.jest ? 1 - Math.exp(-dt * 3 * tempo) : 1; st.jest = true;
  let d = (az - st.az) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  st.az += d * k; st.el += (el - st.el) * k;
  const c = Math.cos(st.el); out[0] = c * Math.cos(st.az); out[1] = c * Math.sin(st.az); out[2] = Math.sin(st.el);
  return out;
}

/** Obrót ręką: przeciągnięcie o (dx, dy) w jednostkach interfejsu, bliższa strona okrętu idzie za kursorem. Dookoła bez końca, w pionie prawie do zenitu. */
const RAD_NA_JEDNOSTKE = 0.0085, ZENIT = 1.5;
export function obrocWidok(st, dx, dy) {
  st.reczny = true;
  st.az = (st.az - dx * RAD_NA_JEDNOSTKE) % TAU;
  st.el = Math.max(-ZENIT, Math.min(ZENIT, st.el + dy * RAD_NA_JEDNOSTKE));
}

const _e1 = [0, 0, 0], _e2 = [0, 0, 0], _p0 = { x: 0, y: 0 }, _p1 = { x: 0, y: 0 }, _p2 = { x: 0, y: 0 };
/**
 * Linia narysowana na hologramie → kierunek cięcia Gungnira (rama M). Wiązka zamiata prostopadle do strzału, a hologram patrzy z innej strony niż
 * działo, więc szukamy takiego kierunku w poprzek strzału, który na hologramie leży dokładnie wzdłuż linii gracza. Kierunek wzięty wprost
 * z dwóch punktów kadłuba kładł skos prawie na płasko, bo w głąb kadłuba uciekała większa część linii.
 * c — środek cięcia, g — miejsce działa (rama M), rzut(x, y, z, out) — punkt na ekranie, (dx, dy) — linia na ekranie. → false, gdy hologram patrzy
 * w poprzek strzału i linii nie da się odtworzyć.
 */
export function kierunekZLinii(c, g, rzut, dx, dy, out) {
  const x = c[0] - g[0], y = c[1] - g[1], z = c[2] - g[2], l = Math.sqrt(x * x + y * y + z * z) || 1, dX = x / l, dY = y / l, dZ = z / l;
  let p = Math.sqrt(dX * dX + dY * dY); if (p < 1e-3) return false;
  _e1[0] = dY / p; _e1[1] = -dX / p; _e1[2] = 0;                                              // w bok od strzału
  _e2[0] = _e1[1] * dZ; _e2[1] = -_e1[0] * dZ; _e2[2] = _e1[0] * dY - _e1[1] * dX;           // i w górę
  const L = 4; rzut(c[0], c[1], c[2], _p0);
  rzut(c[0] + _e1[0] * L, c[1] + _e1[1] * L, c[2] + _e1[2] * L, _p1); rzut(c[0] + _e2[0] * L, c[1] + _e2[1] * L, c[2] + _e2[2] * L, _p2);
  const a = _p1.x - _p0.x, b = _p2.x - _p0.x, e = _p1.y - _p0.y, f = _p2.y - _p0.y, w = a * f - b * e, n = Math.max(a * a + e * e, b * b + f * f);
  if (!(Math.abs(w) > 0.12 * n)) return false;
  const u = (dx * f - dy * b) / w, v = (a * dy - e * dx) / w; p = Math.sqrt(u * u + v * v); if (!(p > 1e-9)) return false;
  for (let q = 0; q < 3; q++) out[q] = (_e1[q] * u + _e2[q] * v) / p;
  return true;
}

/** Punkty powierzchni pola (rama M) do obrysu i kadru: co najwyżej `ile`, równo z całej powłoki. */
export function punktyPola(K, ile = 420) {
  const S = K.srodki, n = S.length / 3, co = Math.max(1, Math.floor(n / ile)), out = new Float32Array(Math.ceil(n / co) * 3);
  for (let i = 0, j = 0; i < n; i += co) for (let q = 0; q < 3; q++) out[j++] = S[i * 3 + q];
  return out;
}

/** Kierunki, w których szukamy skrajnych punktów obrysu: od dołu ekranu dookoła. */
const KIERUNKI = Float32Array.from({ length: 128 }, (_, i) => { const k = (i >> 1) / 64 * TAU; return i & 1 ? Math.cos(k) : -Math.sin(k); });
/** Obrys (otoczka wypukła z 64 kierunków) punktów P = [x, y…], n sztuk → `out` [x, y…] od najniższego na ekranie, zwraca liczbę wierzchołków. Bez alokacji. */
export function obrysPunktow(P, n, out) {
  let ile = 0, ost = -1, pierwszy = -1;
  for (let k = 0; k < KIERUNKI.length; k += 2) {
    const cx = KIERUNKI[k], cy = KIERUNKI[k + 1]; let naj = -1e30, i = 0;
    for (let j = 0; j < n; j++) { const v = P[j * 2] * cx + P[j * 2 + 1] * cy; if (v > naj) { naj = v; i = j; } }
    if (i === ost || i === pierwszy) continue;
    if (pierwszy < 0) pierwszy = i;
    ost = i; out[ile * 2] = P[i * 2]; out[ile * 2 + 1] = P[i * 2 + 1]; ile++;
  }
  return ile;
}
