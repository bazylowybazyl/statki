// ============================================================
// NOWA GRA — MENU CZĘŚCI NAD HOLOGRAMEM CELU (użytkownik 2026-12-27: „pokaż kategorie, takie menu, w którym można kliknąć też bronie, bo dużo
// kropek jest trochę nieczytelne; fajnie, gdybyśmy mogli sortować / filtrować — spójrz na UI z Nexusa”).
//
// Zakładka = kategoria: na hologramie zostają kropki tylko z niej i tylko je łapie kursor (silniki i reaktor świecą same, więc zawsze). Kafel = typ
// broni z liczbą sztuk i paskiem, w którym każda sztuka ma swój klocek. Najechany albo wybrany kafel zostawia kropki tylko swojego typu. Klik w kafel: ogień w ten typ sztuka po sztuce, aż padną wszystkie;
// drugi klik zdejmuje. Jedną wybraną sztukę dalej wskazuje klik w kropkę. Napis z prawej przełącza kolejność kafli.
//
// Czysty: bez three, DOM i okna (kanwę dostaje w `rysuj`). Współrzędne w jednostkach pasa od lewego górnego rogu menu.
// ============================================================
import { B, C, OBW, ZLOTO } from './barwy.js';
import { BARWY_CZESCI, CZESC, KATEGORIE, indeksCzesci, stopienCzesci } from './czesciCelu.js';
import { K, skos, szerTekstu, tekst } from './rysik.js';

/** Kolejność kafli: napis i miara typu (większa — wcześniej). Zniszczone typy zawsze na końcu. */
export const KOLEJNOSC = Object.freeze([
  Object.freeze({ napis: 'Najpierw: najgroźniejsze', miara: (T) => T.sila }),
  Object.freeze({ napis: 'Najpierw: uszkodzone', miara: (T) => 1 - T.stan }),
  Object.freeze({ napis: 'Najpierw: odsłonięte', miara: (T) => T.odsloniete / T.L.length })
]);
const ZAKL = Object.freeze({ w: 78, h: 26, co: 84 }), KAFEL = Object.freeze({ w: 170, h: 38, coX: 178, coY: 44, y: 32, kolumn: 3 });
const NAPIS = Object.freeze({ x: 352, w: 188 });
/** Tyle sztuk mieści się jeszcze jako osobne klocki; więcej — jeden pasek całego typu. */
const KLOCKOW = 14;
/** [s] co ile kafle mogą się przestawić (nie pod kursorem) i co ile ogień w typ szuka sztuki, której kadłub nie zasłania. */
const PRZESTAW = 1, SZUKAJ = 1.5;

export class MenuCelu {
  constructor() {
    this.kat = 0; this.porzadek = 0;
    /** Wysokość [jednostki]; stała dla okrętu, żeby zakładki nie uciekały spod kursora przy zmianie kategorii. */
    this.h = 0;
    /** Co jest pod kursorem: '' — nic, 'kat', 'typ' (nr — numer typu), 'porzadek', 'tlo' — przerwa między nimi. */
    this.co = ''; this.nr = -1;
    this.kolej = []; this._t = 0; this._tz = 0; this._ile = [0, 0, 0, 0];
  }

  /** Nowy cel. Kategoria i kolejność zostają takie, jak je gracz ustawił; kategoria, której okręt nie ma, przechodzi na pierwszą niepustą. */
  ustaw(cz) {
    const N = this._ile; N.fill(0); for (const T of cz.typy) N[T.kat]++;
    if (!N[this.kat]) this.kat = Math.max(0, N.findIndex((n) => n > 0));
    this.h = KAFEL.y + Math.ceil(Math.max(1, ...N) / KAFEL.kolumn) * KAFEL.coY;
    this.co = ''; this.nr = -1; this._tz = SZUKAJ; this._ustaw(cz);
  }
  _ustaw(cz) {
    const m = KOLEJNOSC[this.porzadek].miara, L = this.kolej; L.length = 0; this._t = PRZESTAW;
    for (let i = 0; i < cz.typy.length; i++) if (cz.typy[i].kat === this.kat) L.push(i);
    L.sort((a, b) => { const p = cz.typy[a], q = cz.typy[b]; return (q.zywe > 0) - (p.zywe > 0) || m(q) - m(p) || q.sila - p.sila || a - b; });
  }

  /** Rytm hologramu. Ogień w typ przenosi się ze sztuki schowanej za kadłubem na odsłoniętą. */
  krok(cz, skup, gracz, dt) {
    this._t -= dt; if (this._t <= 0 && !this.co) this._ustaw(cz);
    this._tz -= dt; if (this._tz > 0) return;
    this._tz = SZUKAJ;
    if (!skup.jest || skup.typ < 0) return;
    const i = indeksCzesci(cz.C, skup.rodzaj, skup.nr); if (i < 0 || !cz.zaslania[i]) return;
    const j = cz.najlepsza(skup.typ, gracz, i); if (j >= 0 && !cz.zaslania[j]) wskaz(cz, skup, j, skup.typ);
  }

  /** Co jest pod (x, y); false — menu tu nie ma i mysz należy do gry. */
  pod(x, y) {
    this.co = ''; this.nr = -1;
    if (y < 0 || y >= this.h) return false;
    if (y < ZAKL.h) {
      const q = x - K * (ZAKL.h - y), i = Math.floor(q / ZAKL.co);
      if (x >= NAPIS.x && x <= NAPIS.x + NAPIS.w) { this.co = this.kolej.length > 1 ? 'porzadek' : 'tlo'; return true; }
      if (q < 0 || i >= KATEGORIE.length) return false;
      this.co = q - i * ZAKL.co < ZAKL.w && this._ile[i] ? 'kat' : 'tlo'; if (this.co === 'kat') this.nr = i;
      return true;
    }
    const w = Math.floor((y - KAFEL.y) / KAFEL.coY), dy = y - KAFEL.y - w * KAFEL.coY, q = x - K * (KAFEL.h - dy), k = Math.floor(q / KAFEL.coX), i = w * KAFEL.kolumn + k;
    if (w < 0 || dy >= KAFEL.h) { if (x < 0 || x > KAFEL.kolumn * KAFEL.coX) return false; this.co = 'tlo'; return true; }
    if (q < 0 || k >= KAFEL.kolumn || i >= this.kolej.length) return false;
    if (q - k * KAFEL.coX < KAFEL.w) { this.co = 'typ'; this.nr = this.kolej[i]; } else this.co = 'tlo';
    return true;
  }

  /** Typ, do którego zawężone są kropki: najechany kafel, bez niego typ wybrany przez gracza, jeśli jest w tej kategorii; −1 — cała kategoria. */
  zawezenie(cz, skup) { return this.co === 'typ' ? this.nr : skup.jest && skup.typ >= 0 && cz.typy[skup.typ].kat === this.kat ? skup.typ : -1; }

  /** Klik w to, co jest pod kursorem → komunikat dla gracza albo ''. `skup` — wskazanie hologramu, zmieniane na miejscu. */
  klik(cz, skup, gracz) {
    if (this.co === 'kat') { this.kat = this.nr; this._ustaw(cz); return ''; }
    if (this.co === 'porzadek') { this.porzadek = (this.porzadek + 1) % KOLEJNOSC.length; this._ustaw(cz); return ''; }
    if (this.co !== 'typ') return '';
    const t = this.nr, T = cz.typy[t];
    if (skup.jest && skup.typ === t) { skup.jest = false; skup.typ = -1; return 'Ogień w cały okręt'; }
    const i = cz.najlepsza(t, gracz, -1);
    if (i < 0) return T.rodzaj === CZESC.RDZEN ? 'Reaktor jest za poszyciem, najpierw je rozbij' : `${T.nazwa}: wszystko zniszczone`;
    wskaz(cz, skup, i, t); this._tz = SZUKAJ;
    return T.L.length > 1 ? `Ogień w: ${T.nazwa}, sztuka po sztuce` : `Ogień w część: ${T.nazwa}`;
  }

  /** Wskazana część padła: następna sztuka tego samego typu, jeśli gracz wybrał typ. → komunikat. */
  kolejna(cz, skup, gracz) {
    const t = skup.typ; skup.typ = -1;
    if (t < 0) return 'Część zniszczona, ogień w cały okręt';
    const T = cz.typy[t], padla = indeksCzesci(cz.C, skup.rodzaj, skup.nr), i = cz.najlepsza(t, gracz, padla);
    if (i < 0) return `${T.nazwa}: wszystko zniszczone, ogień w cały okręt`;
    wskaz(cz, skup, i, t); this._tz = SZUKAJ;
    let n = 0; for (const j of T.L) if (j !== padla && cz.zyje[j]) n++;
    return `${T.nazwa}: jeszcze ${n}`;
  }

  rysuj(g, cz, skup) {
    const { co, nr } = this;
    for (let i = 0; i < KATEGORIE.length; i++) {
      const x = i * ZAKL.co, jest = this._ile[i] > 0, wyb = jest && i === this.kat, naj = co === 'kat' && nr === i;
      tafla(g, x, 0, ZAKL.w, ZAKL.h, wyb ? (naj ? '#ffa04a' : '#f8761c') : naj ? '#4a1220' : '#1d080f', wyb ? null : naj ? B.zar : C(jest ? '#c93a55' : 'rgba(150,40,62,.5)'));
      tekst(g, KATEGORIE[i], x + ZAKL.w / 2 + K * 13, 19, 17, wyb ? B.naZarze : jest ? B.kosc : B.cien, 600, 'center');
    }
    if (this.kolej.length > 1) {
      const c = co === 'porzadek' ? '#fff' : B.drugi, x = NAPIS.x + NAPIS.w; tekst(g, KOLEJNOSC[this.porzadek].napis, x - 15, 19, 16, c, 600, 'right', 2.4, 5);
      g.beginPath(); g.moveTo(x - 10, 10.5); g.lineTo(x, 10.5); g.lineTo(x - 5, 17); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4.5; g.strokeStyle = OBW; g.stroke(); g.fillStyle = c; g.fill();
    }
    for (let j = 0; j < this.kolej.length; j++) {
      const t = this.kolej[j], T = cz.typy[t], x = (j % KAFEL.kolumn) * KAFEL.coX, y = KAFEL.y + Math.floor(j / KAFEL.kolumn) * KAFEL.coY, { w, h } = KAFEL;
      const naj = co === 'typ' && nr === t, wyb = skup.jest && (skup.typ === t || (skup.rodzaj !== CZESC.PUNKT && cz.typ[indeksCzesci(cz.C, skup.rodzaj, skup.nr)] === t));
      tafla(g, x, y, w, h, naj && T.zywe ? '#4a1220' : '#1d080f', wyb ? ZLOTO : !T.zywe ? C('rgba(150,40,62,.5)') : naj ? B.zar : C('#c93a55'), wyb ? 2.4 : 1.4);
      const n = T.L.length, ile = T.rodzaj === CZESC.RDZEN && !T.zywe ? 'osłonięty' : n > 1 ? `${T.zywe}/${n}` : T.zywe ? '' : 'zniszczone', xp = x + w + K * (h - 17) - 8, xl = x + K * (h - 17) + 8;
      const wi = ile ? tekst(g, ile, xp, y + 17, 15, T.zywe ? B.drugi : B.cien, 600, 'right') + 8 : 0, miejsce = xp - xl - wi, sz = szerTekstu(g, T.nazwa, 16.5);
      tekst(g, T.nazwa, xl, y + 17, sz > miejsce ? 16.5 * miejsce / sz : 16.5, !T.zywe ? B.cien : wyb ? ZLOTO : B.kosc);
      this._pasek(g, cz, T, x + 9, y + 24, w - 18, 8);
    }
  }
  /** Stan typu: klocek na sztukę (zasłonięta kadłubem przygaszona, stracona pusta) albo przy wielu sztukach jeden pasek z sumy. */
  _pasek(g, cz, T, x, y, w, h) {
    const n = T.L.length, m = n > KLOCKOW ? 1 : n, s = (w + 2) / m, a0 = g.globalAlpha;
    for (let i = 0; i < m; i++) {
      const c = T.L[i], jeden = m === n, v = jeden ? (cz.zyje[c] || T.rodzaj === CZESC.RDZEN ? cz.stan[c] : 0) : T.suma / n;
      g.fillStyle = C('rgba(255,240,230,.14)'); skos(g, x + i * s, y, s - 2, h); g.fill();
      if (!(v > 0)) continue;
      g.globalAlpha = a0 * (jeden && (cz.zaslania[c] || !cz.zyje[c]) ? 0.45 : 1);
      g.fillStyle = BARWY_CZESCI[stopienCzesci(jeden ? v : T.stan)]; skos(g, x + i * s, y, Math.max(1.5, (s - 2) * v), h); g.fill(); g.globalAlpha = a0;
    }
  }
}

/** Wskazanie części `i` na hologramie; `typ` ≥ 0 — gracz wybrał cały typ. */
export function wskaz(cz, skup, i, typ) {
  const { C: Q } = cz; skup.jest = true; skup.typ = typ; skup.rodzaj = Q.rodzaj[i]; skup.nr = Q.nr[i];
  for (let q = 0; q < 3; q++) skup.p[q] = Q.p[i * 3 + q];
}
function tafla(g, x, y, w, h, pelna, brzeg, gr = 1.4) {
  g.fillStyle = OBW; skos(g, x - 2 - K * 2, y - 2, w + 4, h + 4); g.fill();
  g.fillStyle = C(pelna); skos(g, x, y, w, h); g.fill();
  if (brzeg) { g.lineWidth = gr; g.strokeStyle = brzeg; skos(g, x + 0.7, y + 0.7, w - 1.4, h - 1.4); g.stroke(); }
}
