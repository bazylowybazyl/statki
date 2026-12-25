// RADAR W KOPULE — rachunek wspólny. Rzut to prawdziwy rzut radaru gry (`src/ui/radar3d/rzut.js`: pochylony dysk, nóżka = różnica wysokości),
// styl rysuje go po swojemu. Kontakty z kadru stoją na radarze tam, gdzie widać je na ekranie.
import { DYSK, elipsa, rzutuj, scisnijWysokosc, ustawRzut } from '/src/ui/radar3d/rzut.js';

export const KOPULA = Object.freeze({ szer: 236, wys: 130, srodekX: 118, srodekY: DYSK.srodek });   // jednostki projektu kopuły
/** Okręgi zasięgu [km]: krok jak w grze. */
export const krokOkregow = (zasieg) => [1, 2, 5, 10, 20, 50].find((k) => k >= zasieg / 4.2) ?? 50;

export class RadarPokazu {
  /** `zasieg` [km]. */
  constructor(S, zasieg = 10) { this.S = S; this.zasieg = zasieg; this._zasieg = zasieg; this.r = {}; this.lista = []; this.t = 0; this._zbierz(); }
  /** Kopuła szeroka na `szer` px, środek w poziomie `cx` px (na kanwie stylu). */
  kadr(szer, cx = szer / 2) { this.u = szer / KOPULA.szer; ustawRzut({ u: this.u, kolo: { x: cx } }, this.r); }
  kolko(d) { const L = [5, 10, 20, 40], i = L.indexOf(this._zasieg); this._zasieg = L[Math.max(0, Math.min(3, i + (d > 0 ? 1 : -1)))]; }
  _zbierz() {
    const S = this.S, w = this.lista, P = S.kontakty;
    let px = 0, m = 0; for (const k of P) { const d = Math.hypot(k.x - 2560, (720 - k.y) / .643); if (k.km && d) { px += d; m += k.km; } }
    const s = m ? px / m : 400;                                                   // [px kadru na km]
    for (const k of P) w.push({ kontakt: k, strona: k.strona, rodzaj: 'okret', klasa: k.okret.klasa, x: (k.x - 2560) / s, y: (720 - k.y) / .643 / s, dz: k.dz, nazwa: k.okret.nazwa });
    const m2 = (strona, x, y, dz) => w.push({ strona, rodzaj: 'mysliwiec', klasa: 'myśliwiec', x, y, dz, vx: strona === 'swoj' ? .11 : -.09, vy: .03 * (x > 0 ? 1 : -1), nazwa: 'Myśliwce' });
    for (let i = 0; i < 6; i++) m2('swoj', -1.2 + (i % 3) * .28, .7 + Math.floor(i / 3) * .3, 140 + i * 30);
    for (let i = 0; i < 5; i++) m2('wrog', 4.3 + (i % 3) * .26, 1.5 + Math.floor(i / 3) * .28, 220 - i * 40);
    w.push({ strona: 'neutralny', rodzaj: 'okret', klasa: 'frachtowiec', x: -6.8, y: 4.2, dz: -420, nazwa: 'Frachtowiec' }, { strona: 'neutralny', rodzaj: 'okret', klasa: 'frachtowiec', x: -7.6, y: 5.1, dz: -380, nazwa: 'Frachtowiec' },
      { strona: 'neutralny', rodzaj: 'stacja', klasa: 'stacja', x: -3.4, y: 7.4, dz: -900, nazwa: 'Ring' }, { strona: 'wrak', rodzaj: 'wrak', klasa: 'wrak', x: 3.6, y: -4.9, dz: -260, nazwa: 'Wrak' }, { strona: 'wrog', rodzaj: 'rakieta', klasa: 'rakieta', x: 3.1, y: .5, dz: 60, vx: -.35, vy: -.04, nazwa: 'Rakieta' });
  }
  krok(dt) {
    this.t += dt; this.zasieg += (this._zasieg - this.zasieg) * (1 - Math.exp(-dt * 9));
    for (const k of this.lista) if (k.vx) { const a = .22 * Math.sin(this.t * .5 + k.dz); k._x = k.x + a * Math.sign(k.vx); k._y = k.y + .16 * Math.cos(this.t * .7 + k.dz); if (k.rodzaj === 'rakieta') { const q = (this.t * .35) % 3; k._x = k.x - q; k._y = k.y - q * .15; } }
  }
  /** Kontakty na ekranie, od najdalszych: { …kontakt, x, y [px], sx, sy — stopa na dysku, s — skala, pod — poniżej okrętu, poza — za skrajem (stoi na brzegu), cel }. */
  punkty() {
    const w = [], a = {}, b = {};
    for (const k of this.lista) {
      let X = (k._x ?? k.x) / this.zasieg, Y = (k._y ?? k.y) / this.zasieg; const d = Math.hypot(X, Y), poza = d > .97; if (poza) { if (k.rodzaj === 'mysliwiec' || k.rodzaj === 'rakieta') continue; X *= .97 / d; Y *= .97 / d; }
      const h = scisnijWysokosc(k.dz); rzutuj(this.r, X, Y, h, a); rzutuj(this.r, X, Y, 0, b);
      w.push({ ...k, px: a.x, py: a.y, sx: b.x, sy: b.y, s: a.s, g: Y, pod: k.dz < 0, poza, kat: k.vx ? Math.atan2(-k.vy, k.vx) : 0, cel: !!k.kontakt && k.kontakt.nr === this.S.cel, km: Math.hypot(k.x, k.y) });
    }
    return w.sort((p, q) => q.g - p.g);
  }
  /** Okręgi zasięgu: [{ km, y, a, b }] elipsy na ekranie; ostatni to skraj dysku. */
  okregi() { const w = [], k = krokOkregow(this._zasieg); for (let i = k; i < this.zasieg * .97; i += k) w.push({ km: i, ...elipsa(this.r, i / this.zasieg, {}) }); w.push({ km: this.zasieg, skraj: true, ...elipsa(this.r, 1, {}) }); return w; }
  /** Punkt dysku (X w prawo, Y w głąb, w promieniach) i wysokość −1…1 → { x, y, s }. */
  rzut(X, Y, h = 0) { return rzutuj(this.r, X, Y, h, {}); }
  /** Kontakt pod punktem kanwy [px]. */
  trafienie(mx, my, prom = 14) { let n = null, d = prom; for (const k of this.punkty()) { if (!k.kontakt) continue; const q = Math.hypot(k.px - mx, k.py - my); if (q < d) { d = q; n = k.kontakt; } } return n; }
}
