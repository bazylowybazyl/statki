// PODGLĄD ŚWIATEŁ OKRĘTÓW: zamrożona kopia dawnych świateł nowej gry (commit 4e9c945b) do porównania „nowe / stare” w
// dema/swiatla-okretow.html. Gra tego nie ładuje. Nie poprawiać; znika razem z wyborem „stare” po decyzji użytkownika.
// ============================================================
// REFLEKTORY I ŚWIATŁA NAWIGACYJNE OKRĘTÓW NOWEJ GRY (życzenie użytkownika 2026-12-24: „źródłami światła powinny być lampy,
// neony, źródła światła”, „snopy światła, źródła światła zaprogramowane? statek widzę, że nie ma?”).
//
// Krok `Core3D.fx` „reflektory okrętów” (faza `lights`): para reflektorów na dziobie najbliższych okrętów, reflektor dziobowy
// gracza i sześć lamp nawigacyjnych idą do siatki świateł gry (`ctx.grid`). Snop każdego stożka rysuje `snopy3D.js`, soczewki
// i błyski — `poswiaty3D.js`. Miejsca lamp — `gniazdaLamp.js`, raz na model.
//
// POZA: płyta, na której lampa siedzi (pozy płyt z puli okrętu), i macierz grupy okrętu, czyli dokładnie to, co rysuje kadłub
// w tej klatce, z wysokością i przechyłem (droga `swiatlaWlasne.js`). Lampa gaśnie, gdy jej płyta odpadła, odjechała z odciętą
// częścią albo wygięła się ponad 35°.
// MOC: w Słońcu słabsza, w cieniu planety pełna (lustro CPU cienia ciał), razy prąd okrętu (`ZasilanieObrazu`), razy `wej.moc`
// strony (skok, dok). Wrak i okręt bez zasilania są ciemne.
// Snop zaczyna się przed kadłubem (`gniazdaSwiatel` sprawdza pole przed lampą), więc nie zalewa własnego pokładu.
// Bez `window` i stanu gry: świat okrętów daje `start`, resztę strona wpisuje do `wej` co klatkę (`src/gra/reflektory/`).
// ============================================================
import { Core3D } from '../../../src/3d/core3d.js';
import { shipLightsAdded, MODEL_LIGHT_OWNER, OMNI } from '../../../src/3d/fx/lightGrid.js';
import { POZA_FLOAT, LOT_FLOAT } from '../../../src/okrety-szkielet/plyty/plyty.js';
import { wiezeModelu } from '../../../src/okrety-szkielet/walka/gniazda.js';
import { STAN_CIENIA, luminancjaCpu, widocznoscSloncaCpu } from '../../../src/3d/slonce/cienCial.js';
import { NAV_LIGHT_STYLES, NAV_LIGHT_DEFAULT_STYLE, NAV_LIGHT_LOOK, navBlinkCode, navBlinkValue, navPhaseFromId } from '../../../src/data/shipNavLights.js';
import { Snopy3D, ensureSnopy3D } from './snopy3D.js';
import { Poswiaty3D } from './poswiaty3D.js';
import { gniazdaSwiatel } from './gniazdaLamp.js';

/** Para reflektorów na dziobie. Kąty w stopniach (`pol` — pół stożka), zasięg z długości kadłuba, moc jak w siatce świateł. */
export const REFLEKTORY = {
  okretow: 14,            // najbliższe oka
  parami: 5,              // tyle pierwszych ma dwa snopy, dalsze jeden wspólny
  minPx: 26,              // długość okrętu na ekranie [px CSS], od której świeci; pełna moc od dwukrotności
  pol: 11, wewn: 3, pochylenie: 3, rozchyl: 3.5,
  zasiegNaDl: 3.6, minZasieg: 900, maxZasieg: 6000,
  cien: 3.2, slonce: 1.2,
  barwa: [1, 0.94, 0.84], rozpraszanie: 0.8,
  soczewka: 0.0085, soczewkaMin: 1.1, soczewkaMoc: 1.5
};
/** Reflektor dziobowy gracza: dłuższy i węższy. */
export const DZIOBOWY = { pol: 6.5, wewn: 1.5, zasiegNaDl: 5.2, minZasieg: 2400, maxZasieg: 9000, cien: 10, slonce: 4.5, barwa: [1, 0.96, 0.88], rozpraszanie: 0.9 };
/** Lampy nawigacyjne: styl i rytm z `shipNavLights.js`, rozmiar z długości kadłuba. */
export const NAWIGACYJNE = {
  okretow: 48, zanikPx: [20, 60],
  promien: 0.018, promienMin: 1.6, promienMax: 24, moc: 3, srodek: 0.2,
  zasiegNaDl: 0.07, minZasieg: 22, maxZasieg: 120, swiatlo: 9
};
/** Kontrast pyłu w snopie: 0,8 z kamery 2D (domyślne `SNOPY_TUNE`) dawało w perspektywie ciemne plamy na końcu snopu. */
const SZUM_SNOPU = 0.45;
const MAX = 64, DEG = Math.PI / 180;
const COS_WYGIECIA = Math.cos(35 * DEG);

const hex = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const STYLE = Object.fromEntries(Object.entries(NAV_LIGHT_STYLES).map(([k, s]) => [k, { lewa: hex(s.port), prawa: hex(s.starboard), wzor: s.pattern, przesuniecie: s.sideLag, moc: s.power / 1.5 }]));
// Liczby robocze klatki: tablice zamiast argumentów (patrz `Poswiaty3D.dodaj`).
const _K = new Float64Array(4), _S = new Float64Array(8), _N = new Float64Array(2);     // _N: moc lamp nawigacyjnych, czas [s]
const LUZ = 0.12;     // część odcięta: dalej niż tyle długości od miejsca w spoczynku
const mix = (a, b, t) => a + (b - a) * t;
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Zasięg stożka okrętu o długości `dl`. */
export const zasiegStozka = (T, dl) => Math.min(T.maxZasieg, Math.max(T.minZasieg, T.zasiegNaDl * dl));

/**
 * Położenie i kierunek lampy w scenie z pozy płyty (wiersze R | t w puli `P.poza`) i macierzy grupy okrętu: out = [x, y, z, dx, dy, dz].
 * `K` = [kierunek w pozycji spoczynkowej (3), najdalej od miejsca w spoczynku [j.]]; null zamiast wyniku, gdy lampy już nie ma na okręcie.
 */
export function pozaLampy(P, l, K, out) {
  const o = l.obj, lot = P.lot, T = P.poza, b = o * POZA_FLOAT, kx = K[0], ky = K[1], kz = K[2], luz = K[3];
  if (b + 11 >= T.length || (lot && lot[o * LOT_FLOAT + 7] > 0.5)) return null;
  const x = T[b] * l.x + T[b + 1] * l.y + T[b + 2] * l.z + T[b + 3];
  const y = T[b + 4] * l.x + T[b + 5] * l.y + T[b + 6] * l.z + T[b + 7];
  const z = T[b + 8] * l.x + T[b + 9] * l.y + T[b + 10] * l.z + T[b + 11];
  const ox = x - l.x, oy = y - l.y, oz = z - l.z;
  if (!(ox * ox + oy * oy + oz * oz <= luz * luz)) return null;     // odcięta część; też NaN
  const dx = T[b] * kx + T[b + 1] * ky + T[b + 2] * kz, dy = T[b + 4] * kx + T[b + 5] * ky + T[b + 6] * kz, dz = T[b + 8] * kx + T[b + 9] * ky + T[b + 10] * kz;
  if (dx * kx + dy * ky + dz * kz < COS_WYGIECIA) return null;
  const m = P.grupa.matrixWorld.elements;
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  out[3] = m[0] * dx + m[4] * dy + m[8] * dz;
  out[4] = m[1] * dx + m[5] * dy + m[9] * dz;
  out[5] = m[2] * dx + m[6] * dy + m[10] * dz;
  return out;
}

/** Prąd okrętu dla reflektorów i lamp nawigacyjnych: { reflektory, nav } 0…1; wrak, okręt zniszczony albo ukryty — zera. */
export function pradOkretu(ob, gracz, out) {
  const ok = ob.okret, Z = ob.partie.zasilanie;
  out.reflektory = 0; out.nav = 0;
  // `dzialajacy` gracza jest zawsze fałszem (pole kukieł), jego śmierć to `zniszczony`
  if (!ok || ok.zniszczony || (!ok.dzialajacy && ob !== gracz) || ob.partie.grupa.visible === false) return out;
  if (!Z) { out.reflektory = 1; out.nav = 1; return out; }
  if (Z.faza.x === -1) return out;
  const L = Z.kanaly;
  // w rozruchu reflektory zapalają się ostatnie i migoczą jak świetlówki obwodu 0
  out.reflektory = L.flood * (L.flicker ? Z.lampy.x : 1);
  out.nav = Z.faza.z;
  return out;
}

export class ReflektoryOkretow {
  constructor() {
    this.swiat = null;
    this.krok = null;
    this.gniazda = new Map();
    /** Stan od strony, przepisywany co klatkę. `encja` — obiekt gracza, którego pyta pas asteroid i planeta (`shipLightsAdded`). */
    this.wej = { wl: true, moc: 1, mocInnych: 1, encja: null, dziobowy: false, az: 0, el: 0 };
    this.stat = { okrety: 0, reflektory: 0, nav: 0, dziobowy: 0, slonce: 1 };
    this._ob = new Array(MAX).fill(null);
    this._odl = new Float64Array(MAX);
    this._px = new Float64Array(MAX);
    this._n = 0;
    this._p = new Float64Array(6);
    this._q = new Float64Array(6);
    this._v = [1, 1, 1];
    this._prad = { reflektory: 0, nav: 0 };
    this._fazy = new Map();
  }

  /** `swiat` — `SwiatOkretow3D`; `modele` — dane modeli, których miejsca lamp liczą się od razu (pod kurtyną). */
  start(swiat, modele = []) {
    this.swiat = swiat;
    for (const d of modele) this.gniazdaModelu(d);
    const ok = ensureSnopy3D() && Poswiaty3D.ensure();
    Snopy3D.tune.noise = SZUM_SNOPU;
    // po pasie (0) i planecie (10): okręt, któremu zapaliły reflektory w tej klatce, drugiej pary nie dostaje
    if (ok && !this.krok) this.krok = Core3D.addFxStep({ name: 'reflektory okrętów', order: 11, lights: (ctx) => this.klatka(ctx) });
    return ok;
  }

  gniazdaModelu(d) {
    let g = this.gniazda.get(d.klucz);
    if (!g) {
      const ukryte = new Set();
      for (const w of wiezeModelu(d)) if (w.ukryjCzesc) ukryte.add(w.o);
      this.gniazda.set(d.klucz, g = gniazdaSwiatel(d, ukryte));
    }
    return g;
  }

  /** Okręty z prądem od najbliższego oka → `_ob`, `_odl`, `_px`. */
  _wybierz(oko, skala) {
    const O = this.swiat.obrazy, gracz = this.swiat.obrazGracza();
    let n = 0;
    for (let i = 0; i < O.length; i++) {
      const ob = O[i];
      if (!ob || !ob.okret) continue;
      pradOkretu(ob, gracz, this._prad);
      if (!(this._prad.reflektory + this._prad.nav > 0)) continue;
      const m = ob.partie.grupa.matrixWorld.elements, dx = m[12] - oko[12], dy = m[13] - oko[13], dz = m[14] - oko[14];
      const odl = Math.sqrt(dx * dx + dy * dy + dz * dz), dl = ob.d.obrys.x1 - ob.d.obrys.x0, px = dl * skala / Math.max(odl - 0.5 * dl, 0.25 * dl);
      if (!(px >= NAWIGACYJNE.zanikPx[0])) continue;
      let at = n;
      while (at > 0 && this._odl[at - 1] > odl) at--;
      if (at >= MAX) continue;
      for (let k = Math.min(n, MAX - 1); k > at; k--) { this._ob[k] = this._ob[k - 1]; this._odl[k] = this._odl[k - 1]; this._px[k] = this._px[k - 1]; }
      this._ob[at] = ob; this._odl[at] = odl; this._px[at] = px;
      if (n < MAX) n++;
    }
    for (let i = n; i < this._n; i++) this._ob[i] = null;
    this._n = n;
    return n;
  }

  _stozek(grid, T, p, dl, moc) {
    const i = grid.add(p[0] - grid.originX, p[1] - grid.originY, p[2], zasiegStozka(T, dl), T.barwa[0] * moc, T.barwa[1] * moc, T.barwa[2] * moc, T.rozpraszanie,
      p[3], p[4], p[5], Math.cos(T.pol * DEG), Math.cos(T.wewn * DEG), 1, 0, MODEL_LIGHT_OWNER);
    return i >= 0;
  }

  /** Soczewka: z boku słaby punkt, patrząc w snop — oślepiający. */
  _soczewka(p, oko, dl, moc, barwa, pol) {
    const x = oko[12] - p[0], y = oko[13] - p[1], z = oko[14] - p[2], l = Math.sqrt(x * x + y * y + z * z) || 1;
    const c = (x * p[3] + y * p[4] + z * p[5]) / l, w = gladko(-0.15, 0.6, c), prosto = gladko(Math.cos(3 * pol * DEG), Math.cos(0.5 * pol * DEG), c);
    if (!(w > 0.01)) return;
    const S = REFLEKTORY, r = Math.max(S.soczewkaMin, S.soczewka * dl) * (1 + 1.6 * prosto), I = S.soczewkaMoc * moc * w * (0.45 + 2 * prosto);
    _S[0] = p[0]; _S[1] = p[1]; _S[2] = p[2]; _S[3] = r; _S[4] = barwa[0] * I; _S[5] = barwa[1] * I; _S[6] = barwa[2] * I; _S[7] = 0.24;
    Poswiaty3D.dodaj(_S);
  }

  _faza(id) { let f = this._fazy.get(id); if (f === undefined) this._fazy.set(id, f = navPhaseFromId(id)); return f; }

  /** Sześć lamp okrętu; `_N` = [moc, czas]. */
  _nawigacja(grid, ob, g, wSiatce) {
    const moc = _N[0], t = _N[1], N = NAWIGACYJNE, S = STYLE[NAV_LIGHT_DEFAULT_STYLE], P = ob.partie, dl = g.dl, faza = this._faza(ob.okret.id), p = this._p;
    const r = Math.min(N.promienMax, Math.max(N.promienMin, N.promien * dl)), zas = Math.min(N.maxZasieg, Math.max(N.minZasieg, N.zasiegNaDl * dl));
    let blysk = navBlinkValue(t, navBlinkCode(S.wzor, faza));
    for (let q = 0; q < 2; q++) {
      const lewa = q === 0, k = lewa ? S.lewa : S.prawa;
      if (!lewa && S.przesuniecie) blysk = navBlinkValue(t, navBlinkCode(S.wzor, faza + S.przesuniecie));
      const swieci = blysk > 0.004;
      // między błyskami sam mały punkt bez obwódki
      const I = N.moc * S.moc * moc * Math.max(blysk, NAV_LIGHT_LOOK.idle * 0.5), na = 0.35 * r;     // `na`: przed burtę, żeby krawędź pokładu nie ucinała obwódki
      _K[0] = 0; _K[1] = lewa ? 1 : -1; _K[2] = 0; _K[3] = LUZ * dl;
      for (let i = 0; i < g.nav.length; i++) {
        if ((g.nav[i].burta > 0) !== lewa || !pozaLampy(P, g.nav[i], _K, p)) continue;
        _S[0] = p[0] + p[3] * na; _S[1] = p[1] + p[4] * na; _S[2] = p[2] + p[5] * na; _S[3] = swieci ? r : 0.32 * r;
        _S[4] = k[0] * I; _S[5] = k[1] * I; _S[6] = k[2] * I; _S[7] = swieci ? N.srodek : 0.5;
        if (Poswiaty3D.dodaj(_S)) this.stat.nav++;
        if (!wSiatce || !swieci) continue;
        const od = 0.3 * zas, L = N.swiatlo * S.moc * moc * blysk;
        grid.add(p[0] + p[3] * od - grid.originX, p[1] + p[4] * od - grid.originY, p[2] + p[5] * od, zas, k[0] * L, k[1] * L, k[2] * L, 0.2, 0, 0, -1, OMNI, 0, 0, 0, MODEL_LIGHT_OWNER);
      }
    }
  }

  klatka(ctx) {
    const W = this.wej, st = this.stat, grid = ctx?.grid, S = this.swiat;
    st.okrety = 0; st.reflektory = 0; st.nav = 0; st.dziobowy = 0;
    const kam = Core3D.getPassCamera?.(true);
    if (!W.wl || !grid || !S || !kam) { Poswiaty3D.poczatek(0, 0, 0); Poswiaty3D.koniec(1); return; }
    const oko = kam.matrixWorld.elements, skala = kam.projectionMatrix.elements[5] * 0.5 * (Number(Core3D.height) || 1080);
    const gracz = S.obrazGracza(), t = Core3D.frameNowMs() * 0.001, n = this._wybierz(oko, skala), R = REFLEKTORY;
    const G = gracz ? gracz.partie.grupa.matrixWorld.elements : oko;
    Poswiaty3D.poczatek(G[12], G[13], G[14]);
    const cien = STAN_CIENIA.aktywny && STAN_CIENIA.wlaczony;
    let swieci = 0;
    for (let i = 0; i < n; i++) {
      const ob = this._ob[i], toGracz = ob === gracz, P = ob.partie, m = P.grupa.matrixWorld.elements, g = this.gniazdaModelu(ob.d), dl = g.dl;
      pradOkretu(ob, gracz, this._prad);
      const slonce = cien ? luminancjaCpu(widocznoscSloncaCpu(m[12], m[13], m[14], STAN_CIENIA, this._v)) : 1;
      const zewn = toGracz ? W.moc : W.mocInnych, prad = this._prad.reflektory * zewn;
      if (toGracz) st.slonce = slonce;
      st.okrety++;
      const reflektor = prad > 0.01 && this._px[i] >= R.minPx && (toGracz || swieci < R.okretow);
      if (reflektor) {
        swieci++;
        const moc = prad * mix(R.cien, R.slonce, slonce) * gladko(R.minPx * 0.8, R.minPx * 2, this._px[i]);
        // pas asteroid i planeta zapalają graczowi własną parę (`addShipLights`)
        if (!(toGracz && W.encja && shipLightsAdded(grid, W.encja))) this._para(grid, ob, g, moc, toGracz || swieci <= R.parami, oko);
        if (toGracz && W.dziobowy) this._dziobowy(grid, ob, g, prad * mix(DZIOBOWY.cien, DZIOBOWY.slonce, slonce), oko);
      }
      if (i < NAWIGACYJNE.okretow && this._prad.nav * zewn > 0.01) {
        _N[0] = this._prad.nav * zewn * gladko(NAWIGACYJNE.zanikPx[0], NAWIGACYJNE.zanikPx[1], this._px[i]); _N[1] = t;
        this._nawigacja(grid, ob, g, reflektor);
      }
    }
    Poswiaty3D.koniec(skala);
  }

  _para(grid, ob, g, moc, dwa, oko) {
    const R = REFLEKTORY, dl = g.dl, cp = Math.cos(R.pochylenie * DEG), sp = Math.sin(R.pochylenie * DEG), rz = R.rozchyl * DEG;
    let zywe = 0;
    for (let q = 0; q < 2; q++) {
      const p = q ? this._q : this._p;
      _K[0] = cp * Math.cos(rz); _K[1] = (q ? -1 : 1) * cp * Math.sin(rz); _K[2] = -sp; _K[3] = LUZ * dl;
      if (!pozaLampy(ob.partie, g.para[q], _K, p)) continue;
      zywe |= 1 << q;
      this._soczewka(p, oko, dl, moc / R.cien, R.barwa, R.pol);
      if (dwa && this._stozek(grid, R, p, dl, moc / Math.SQRT2)) this.stat.reflektory++;
    }
    if (dwa || !zywe) return;
    // daleki okręt: jeden snop ze środka pary, tyle samo światła
    const a = this._p, b = this._q;
    if (zywe === 3) for (let k = 0; k < 6; k++) a[k] = (a[k] + b[k]) / 2;
    if (this._stozek(grid, R, zywe === 2 ? b : a, dl, zywe === 3 ? moc : moc / Math.SQRT2)) this.stat.reflektory++;
  }

  /** Kąty `az` (w lewo od dziobu) i `el` (w górę) w ramie okrętu — `src/gra/reflektory/katReflektora.js`. */
  _dziobowy(grid, ob, g, moc, oko) {
    const W = this.wej, c = Math.cos(W.el), p = this._p;
    _K[0] = c * Math.cos(W.az); _K[1] = c * Math.sin(W.az); _K[2] = Math.sin(W.el); _K[3] = LUZ * g.dl;
    if (!pozaLampy(ob.partie, g.dziobowy, _K, p)) return;
    this._soczewka(p, oko, g.dl, 1.6 * moc / DZIOBOWY.cien, DZIOBOWY.barwa, DZIOBOWY.pol);
    if (this._stozek(grid, DZIOBOWY, p, g.dl, moc)) this.stat.dziobowy++;
  }

  /** Snopy rysują się razem ze światłami tego modułu: bez niego nowa gra ich nie ma. */
  ustawSnopy(wl) { Snopy3D.tune.enabled = !!wl; }
}
