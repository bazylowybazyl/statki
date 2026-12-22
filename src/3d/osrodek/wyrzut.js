// WYRZUT — ziemia, piasek, śnieg i skała spod kadłuba, który wbija się w planetę: stożek przy uderzeniu z góry, dwa odkosy jak za
// pługiem w bruździe, grudki, bryły i ciężki pył, który rozlewa się po gruncie. Zdarzenia daje rdzeń (`ZD_F` liczb, strumień kilkudziesięciu
// na sekundę), obraz niczego mu nie odsyła.
//
// ŁĄCZENIE: zdarzenie obok miejsca, które jeszcze sypie, przedłuża je zamiast dokładać następne. Jedno miejsce sypie więc ciągle przez cały
// przejazd kadłuba nad nim i nic nie pulsuje, a przy przepełnianiu puli miejsca robią się rzadsze i dłuższe.
//
// PYŁ to osobna pula kłębów. Ich ruch liczy strona, bo miękkie rzeczy trzeba rysować od najdalszej (kłęby różnych miejsc przenikają się),
// a przy okazji zna ich pokrycie na ekranie i przy oku w środku chmury rysuje mniej, za to gęstszych. Bez powietrza (`profil.slady.proznia`)
// pyłu nie ma: zostają płaskie strugi ziemi i bryły, które lecą prosto i daleko.
//
// Rama jak w plusku: miejsca w ramie PLANETY w podwójnej precyzji, co klatkę przeliczane do osi terenu pod okiem. Pule stałe, bez alokacji
// w klatce, w spoczynku siatki są zgaszone. Rodzaj 4 (woda) należy do pluska.
import { Color, Matrix4, Vector3 } from 'three/webgpu';
import { instancedArray, uniform } from 'three/tsl';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { fxRandom } from '../fx/fxRandom.js';
import { TEMPO, rzut } from '../plusk/plusk.js';
import { DOSYP, KLAB_F, MIEJSCE_F, siatkiWyrzutu } from './wyrzutSiatki.js';

export const ZD_F = 14;
export const MIEJSC = 48, KLEBOW = 300;
export const RODZAJ = Object.freeze({ ZIEMIA: 0, PIASEK: 1, SNIEG: 2, SKALA: 3, WODA: 4 });
const DALEKO = 60000;              // [m] od oka — dalej wyrzut jest mniejszy od kilku pikseli
const TRZYMA = 0.32;               // [s] tyle miejsce sypie po ostatnim zdarzeniu, zanim zacznie słabnąć
const NAJDLUZEJ = 10;              // [s] po tym czasie jedno miejsce oddaje sypanie następnemu
const PO = 8;                      // liczb na kłąb policzonych w tej klatce: xyz w osiach terenu, promień, wysokość, grunt docelowy, droga, ku Słońcu
/** Ile ekranów kłębów wolno narysować (suma ich powierzchni). Więcej: część gaśnie, a reszta gęstnieje. */
export const POKRYCIE = 5.5;
const KP = 33;                     // liczb na kłąb w `kl`

// opor — opór powietrza porcji [1/s]; skaly — udział kamieni; wys — wysokość wyrzutu; pyl — ile kurzu zostaje w powietrzu
const RODZAJE = [
  { opor: 0.70, skaly: 0.35, wys: 1, pyl: 1 },
  { opor: 0.85, skaly: 0.05, wys: 0.95, pyl: 1.15 },
  { opor: 0.90, skaly: 0.02, wys: 1.1, pyl: 1.1 },
  { opor: 0.45, skaly: 1, wys: 0.8, pyl: 0.75 }
];
const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
const gladko = x => { const t = sat(x); return t * t * (3 - 2 * t); };
/** exp(−x) dla x ≥ 0 z dokładnością do procenta; kłębów są setki, a prawdziwa kosztuje kilka razy więcej. */
const zanika = x => 1 / (1 + x * (1 + x * (0.5 + x * (0.16667 + x * 0.045))));
const razy = (b, s) => [b[0] * s, b[1] * s, b[2] * s];
const srednia = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Albedo ziemi i pyłu dla czterech rodzajów gruntu. Bez wpisów w profilu — Planeta 21. */
export function barwyGruntu(profil) {
  const s = profil?.slady, lad = profil?.lad, L = 1 / 1.5;                  // `slady.pyl` to barwa oświetlona, tu trzeba albedo
  if (s?.proznia) {
    const p = razy(s.pyl[0], 0.86), j = razy(s.pyl[1], 0.86);
    return [[p, j], [p, j], [j, j], [razy(p, 0.85), p]];
  }
  // Piasek spod powierzchni jest ciemniejszy od niej: w tej samej barwie wyrzut ginie na tle wydm.
  // Grunt z mapy planety ma barwę skały (`lad.skala`), a gleba jest pod nią: wyrzut jest mieszaniną obu.
  const kamien = lad?.kamien?.[1] ?? [0.264, 0.204, 0.154], snieg = [0.70, 0.78, 0.90];
  const ziemia = lad?.gleba ? srednia(lad.gleba[0], lad.skala ?? kamien, 0.35) : s?.ziemia ?? [0.19, 0.115, 0.056], sucha = lad ? srednia(lad.skala ?? kamien, kamien, 0.28) : [0.41, 0.235, 0.100];
  const pyl = s?.pyl ? s.pyl.map(b => razy(b, L)) : lad ? [razy(srednia(ziemia, sucha, 0.6), 0.92), sucha] : [[0.265, 0.17, 0.097], [0.52, 0.33, 0.160]];
  // Tam, gdzie barwę daje mapa (Mars), pył leży też na skale: goły kamień z tabeli był przy niej szarobeżowy.
  const skalna = lad?.skala ? [srednia(kamien, lad.skala, 0.6), srednia(kamien, pyl[0], 0.9)] : [kamien, srednia(kamien, pyl[0], 0.35)];
  return [[ziemia, pyl[0]], [sucha, pyl[1]], [snieg, razy(snieg, 0.84)], skalna];
}

/** Siatki, bufory i uniformy: jeden komplet na Core3D. Rysuje się najwyżej jedna planeta, więc `kto` mówi, czyje są teraz dane. */
const ZESTAWY = new WeakMap();
function zestaw(core) {
  let z = ZESTAWY.get(core);
  if (z) return z;
  const dane = new Float32Array(MIEJSC * MIEJSCE_F), pyl = new Float32Array(KLEBOW * KLAB_F);
  const miejsca = instancedArray(dane, 'vec4').setName('wyrzutMiejsca').toReadOnly(), kleby = instancedArray(pyl, 'vec4').setName('wyrzutKleby').toReadOnly();
  const U = { slonce: uniform(new Vector3(0, 0, 1)), oko: uniform(new Vector3()), promien: uniform(new Color(1, 1, 1)), niebo: uniform(new Color(0, 0, 0)), pxK: uniform(0.001), probki: uniform(1) };
  const S = siatkiWyrzutu({ miejsca, kleby, U, ileMiejsc: MIEJSC, ileKlebow: KLEBOW });
  z = { dane, pyl, miejsca, kleby, U, ...S, siatki: [...S.zMiejsc, S.pyl], kto: null };
  for (const s of z.siatki) core.scene.add(s);
  core.warmup.add({ name: 'wyrzut ziemi', objects: () => z.siatki, layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
  ZESTAWY.set(core, z);
  return z;
}

const nowe = () => ({ zyje: false, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 1, tx: 1, ty: 0, tz: 0, bx: 0, by: 1, bz: 0, t0: 0, tOst: 0, T: 0, r: 1, rCel: 1, V: 1, lot: 1, opor: 0.3, bruzda: 0, l: 1, ziarno: 0,
  rodzaj: 0, krycie: 1, wt: 0, wb: 0, zanik: 1, bok: 0.7, pylNast: 0, nPylu: 0, salwa: 1, moc: 1, opad: 1 });
const _rzut = { V: 0, lot: 0 };

export class WyrzutGruntu {
  /** `core` — Core3D; `planeta` — { x, y (gra), R, g }; `profil` — barwy planety (`pole.profil`). */
  constructor(core, planeta, profil = null) {
    this.k = planeta;
    this.proznia = !!profil?.slady?.proznia;
    // Przy słabym ciążeniu wyrzut wisiałby kwadrans; w próżni ma prawo, w powietrzu połowę różnicy oddaje.
    this.g = Math.max(3, this.proznia ? planeta.g : 0.5 * (planeta.g + 9.8)) * TEMPO;
    this.barwy = barwyGruntu(profil);
    this.core = core;
    this.Z = zestaw(core);
    const s = profil?.swiatlo;
    this.promien = this.proznia ? razy(profil.promien?.[0] ?? [0.84, 0.835, 0.82], 1.38 * (s?.moc ?? 1)) : razy(profil?.promien?.[0] ?? [1.17, 0.99, 0.77], 1.38);
    this.zachod = this.proznia ? this.promien : razy(profil?.promien?.[1] ?? [1.51, 0.79, 0.50], 1.38);
    this.niebo = (this.proznia ? s?.wypelnienie : profil?.wypelnienie) ?? [0.127, 0.173, 0.248];
    this.lista = Array.from({ length: MIEJSC }, nowe);
    // Kłąb: 0–2 start, 3–5 prędkość, 6 opór, 7 opadanie, 8 chwila, 9 życie, 10–11 promień od / do, 12 krycie, 13–15 miejsce, 16 rodzaj, 17 ziarno,
    // 18 kolej gaszenia, 19 obrót, 20 struga ziemi (1) albo pył (0), 21 promień miejsca, 22–24 oś, 25 rozciąganie strugi [m/s] albo spłaszczenie pyłu,
    // 26–28 miejsce spoczynku na gruncie, 29–31 jego normalna, 32 moc miejsca; `klOsie`: pion i normalna gruntu
    this.kl = new Float64Array(KLEBOW * KP); this.klZyje = new Uint8Array(KLEBOW); this.klOsie = new Float64Array(KLEBOW * 6);
    this.kolej = new Int32Array(KLEBOW); this.nKolej = 0; this.odl = new Float64Array(KLEBOW); this.wCiele = new Float64Array(KLEBOW * PO);
    this.doTeren = new Matrix4(); this._v = new Vector3(); this._c = new Color();
    this.sr = new Float64Array(4); this.tSr = -1e9;                            // środek ostatnich zdarzeń: gdzie jest kadłub
    this.czas = 0; this.piksel = 1; this.czynne = 0; this.sito = 1;
    this.swieci = false;
    this.widoczny = true;                                                      // pomiar kosztu gasi obraz, miejsca żyją dalej
    /**
     * Opcjonalnie: (x, y, z) w ramie planety → odległość gruntu od jej środka [m]. Pył płynie setki metrów od miejsca i bez tego zna
     * tylko płaszczyznę gruntu przy samym uderzeniu, więc na pofałdowanym terenie miejscami w niego wchodzi. Pytanie raz na kłąb.
     */
    this.grunt = null;
    this.stat = { zdarzen: 0, dodane: 0, scalone: 0, miejsca: 0, kleby: 0, pokrycie: 0, sito: 1 };
  }

  /** Zdarzenie rdzenia: `ZD_F` liczb od indeksu `od`: punkt, normalna, kierunek poślizgu (długość 0…1), prędkość, promień, objętość, rodzaj, ziarno. */
  zdarzenie(tab, od, czas) {
    const rodzaj = tab[od + 12] | 0;
    if (!(rodzaj >= 0 && rodzaj < 4)) return;
    const x = tab[od], y = tab[od + 1], z = tab[od + 2], v = tab[od + 9], r = Math.min(350, Math.max(12, tab[od + 10])), obj = Math.max(0, tab[od + 11]), C = RODZAJE[rodzaj];
    this.stat.zdarzen++;
    // Wysokość wyrzutu: z energii, ale nie więcej niż kilka promieni miejsca.
    const H = C.wys * (this.proznia ? 0.6 : 1) * Math.min(0.30 * v * v / 19.6, r * (0.9 + 4.4 * Math.pow(Math.min(1.3, v / 900), 0.8)));
    if (!(H > 2.5)) return;
    const opor = this.proznia ? 0.02 : C.opor, tl = Math.min(1, Math.sqrt(tab[od + 6] ** 2 + tab[od + 7] ** 2 + tab[od + 8] ** 2));
    rzut(H, this.g, opor, _rzut);
    const V = _rzut.V, S = this.sr;
    // Środek kadłuba z ostatnich zdarzeń, ważony objętością: miejsce przy burcie sypie na zewnątrz.
    if (czas < this.tSr || czas - this.tSr > 1.5) S.fill(0);
    else { const q = Math.exp((this.tSr - czas) / 0.35); for (let i = 0; i < 4; i++) S[i] *= q; }
    this.tSr = czas;
    const waga = 1 + obj;
    S[0] += x * waga; S[1] += y * waga; S[2] += z * waga; S[3] += waga;

    const L = this.lista, pelna = this.czynne / MIEJSC, zasieg = 0.60 + 1.1 * pelna * pelna;
    let wolne = null, ofiara = null, najm = Infinity, cel = null, blisko = Infinity;
    for (let i = 0; i < MIEJSC; i++) {
      const m = L[i];
      if (!m.zyje) { if (!wolne) wolne = m; continue; }
      const wiek = czas - m.t0, zostalo = Math.max(0, m.tOst + TRZYMA + 2.4 * m.lot - czas) * m.r + 0.001 * (m.T - wiek);
      if (zostalo < najm) { najm = zostalo; ofiara = m; }
      if (m.rodzaj !== rodzaj || wiek < 0 || wiek > NAJDLUZEJ || czas - m.tOst > TRZYMA + 0.5 * DOSYP) continue;
      const dx = m.x - x, dy = m.y - y, dz = m.z - z, d2 = (dx * dx + dy * dy + dz * dz) / (Math.max(m.r, r) ** 2);
      if (d2 > zasieg * zasieg || d2 > blisko) continue;
      // Słabnący kadłub nie podtrzymuje dawnej, wysokiej ściany, a mocniejsze uderzenie dostaje własną.
      const teraz = m.V * (0.38 + 0.62 * Math.exp(-wiek / m.zanik));
      if (V < 0.5 * teraz || V > (wiek < 0.25 ? 9 : 1.9) * m.V) continue;
      cel = m; blisko = d2;
    }
    if (cel) {
      cel.tOst = czas;
      cel.rCel = Math.min(Math.max(cel.rCel, r), 1.35 * cel.rCel);
      if (czas - cel.t0 < 0.25 && V > cel.V) { cel.V = V; cel.lot = _rzut.lot; cel.moc = Math.sqrt(H * cel.r); cel.opad = Math.min(5.5, 1.4 * cel.lot); }
      cel.T = czas - cel.t0 + this._zycie(cel);
      this.stat.scalone++;
      return;
    }
    const m = wolne || ofiara, d = Math.sqrt(x * x + y * y + z * z);
    if (!m.zyje) this.czynne++;
    m.zyje = true; m.x = x; m.y = y; m.z = z; m.px = x / d; m.py = y / d; m.pz = z / d; m.nx = tab[od + 3]; m.ny = tab[od + 4]; m.nz = tab[od + 5];
    m.t0 = m.tOst = czas; m.r = m.rCel = r; m.V = V; m.lot = _rzut.lot; m.opor = opor; m.rodzaj = rodzaj;
    m.ziarno = 0.2 + 5.7 * (tab[od + 13] || 0); m.krycie = 0.72 + 0.28 * gladko(Math.sqrt(obj / (0.006 * r * r * r)));
    m.bruzda = gladko((tl - 0.5) / 0.38); m.zanik = 1.1 + 2.2 * m.bruzda; m.bok = (this.proznia ? 1.35 : 0.72) + 0.12 * m.bruzda;
    m.l = r * (0.72 + 0.9 * pelna * pelna);
    // Osie na gruncie: wzdłuż poślizgu, a bez niego dowolne.
    let tx = tab[od + 6], ty = tab[od + 7], tz = tab[od + 8], p = tx * m.px + ty * m.py + tz * m.pz;
    tx -= p * m.px; ty -= p * m.py; tz -= p * m.pz;
    let l = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (l < 0.02) { const f = Math.abs(m.pz) < 0.9 ? 1 : 0; tx = -m.py * f + (1 - f) * m.pz; ty = m.px * f; tz = -(1 - f) * m.px; l = Math.sqrt(tx * tx + ty * ty + tz * tz); }
    tx /= l; ty /= l; tz /= l;
    m.tx = tx; m.ty = ty; m.tz = tz; m.bx = m.py * tz - m.pz * ty; m.by = m.pz * tx - m.px * tz; m.bz = m.px * ty - m.py * tx;
    const cx = x - S[0] / S[3], cy = y - S[1] / S[3], cz = z - S[2] / S[3], sk = 1 / (0.8 * r);
    m.wt = Math.max(-1, Math.min(1, (cx * tx + cy * ty + cz * tz) * sk)) * (1 - 0.8 * m.bruzda) + 0.55 * tl * (1 - m.bruzda); m.wb = Math.max(-1, Math.min(1, (cx * m.bx + cy * m.by + cz * m.bz) * sk));
    l = Math.sqrt(m.wt * m.wt + m.wb * m.wb); if (l > 1) { m.wt /= l; m.wb /= l; }
    // Pula kłębów idzie do mocnych miejsc: słabe dostają mniejszą salwę i rzadszy pył, a gdy pula się kończy, wszystkie.
    m.moc = Math.sqrt(H * r); m.opad = Math.min(5.5, 1.4 * m.lot);
    m.salwa = Math.max(2, Math.round((m.bruzda > 0.5 ? 5 : 15) * (0.15 + 0.85 * Math.min(1, H / (1.5 * r))) * (1 - 0.6 * this.nKolej / KLEBOW)));
    m.pylNast = czas + 0.02; m.nPylu = 0;
    m.T = this._zycie(m);
    this.stat.dodane++;
  }
  /** Ile jeszcze [s] miejsce ma co rysować po ostatnim zdarzeniu: opadanie ziemi albo leżące bryły. */
  _zycie(m) { return TRZYMA + DOSYP + Math.max(2.5 * m.lot, 2 * m.lot + (m.r > 40 ? 15 : 6)); }

  /** Wolny kłąb puli albo ten, który i tak dogasa; słabszemu miejscu wolno zabrać i młodszy. −1, gdy nie ma czego zabrać. */
  _wolny(t, moc) {
    let i = -1, naj = 0.72;
    for (let q = 0; q < KLEBOW; q++) {
      if (!this.klZyje[q]) { this.klZyje[q] = 1; this.kolej[this.nKolej++] = q; return q; }
      const o = q * KP, u = (t - this.kl[o + 8]) / this.kl[o + 9] + (moc > 1.6 * this.kl[o + 32] ? 0.4 : 0);
      if (u > naj) { naj = u; i = q; }
    }
    return i;
  }

  /**
   * Nowy kłąb z miejsca `m` w chwili `m.pylNast`. `rodz`: 0 — struga ziemi, 1 — pył niesiony w górę, 2 — pył płynący nisko po
   * gruncie. `opada` — ile połówek lotu minęło od ostatniego sypnięcia: ziemia spada wtedy coraz dalej od miejsca.
   */
  _klab(m, rodz, opada) {
    const t = m.pylNast, i = this._wolny(t, m.moc);
    if (i < 0) return;
    const K = this.kl, o = i * KP, O = this.klOsie, w = i * 6, r = m.r, C = RODZAJE[m.rodzaj], los = fxRandom, A = los.next(), B = los.next(), E = los.next(), skala = Math.sqrt(r / 100), ziemia = rodz === 0, nisko = rodz === 2;
    // Kierunek: dookoła po kolei albo na boki bruzdy, z przewagą na zewnątrz kadłuba. W układzie (wzdłuż poślizgu, w bok).
    const kat = 2.399963 * m.nPylu + 0.9 * A + m.ziarno;
    let c = Math.cos(kat), s = Math.sin(kat);
    if (m.bruzda > 0.5) { s = (los.next() < 0.5 + 0.8 * m.wb ? 1 : -1) * (0.80 + 0.20 * E); c = 0.5 * (A - 0.35); }
    else if (c * m.wt + s * m.wb < -0.45) { c = -c; s = -s; }
    const naZewnatrz = Math.max(0.25, 1 + 0.6 * (c * m.wt + s * m.wb)), wzdluz = m.bruzda * m.l * (2 * ((0.618034 * m.nPylu + m.ziarno) % 1) - 1), start = (ziemia ? 0.62 : nisko ? 0.70 + 0.9 * opada * (0.2 + 1.2 * B) : 0.45) * r;
    const wiek = Math.max(0, t - m.t0), V = m.V * (0.38 + 0.62 * Math.exp(-wiek / m.zanik)) * naZewnatrz * (opada > 0 ? 0.55 : 1);
    const vz = V * (ziemia ? 0.40 + 0.60 * Math.sqrt(B) : nisko ? 0.05 + 0.08 * B : 0.24 + 0.50 * B), vh = ziemia ? vz * m.bok * (0.75 + 0.55 * E + 0.35 * m.bruzda) : V * (nisko ? 0.22 + 0.62 * E : 0.10 + 0.34 * E) * (0.9 - 0.2 * m.bruzda);
    for (let q = 0; q < 3; q++) {
      const e = q === 0 ? m.tx : q === 1 ? m.ty : m.tz, f = q === 0 ? m.bx : q === 1 ? m.by : m.bz, g = q === 0 ? m.px : q === 1 ? m.py : m.pz, h = q === 0 ? m.x : q === 1 ? m.y : m.z, n = q === 0 ? m.nx : q === 1 ? m.ny : m.nz;
      K[o + q] = h + e * (c * start + wzdluz) + f * s * start; K[o + 3 + q] = (e * c + f * s) * vh + g * vz; K[o + 13 + q] = h; O[w + q] = g; O[w + 3 + q] = n;
    }
    // Grunt tam, gdzie kłąb się zatrzyma: punkt z terenu, a normalna miejsca pochylona tak, żeby płaszczyzna szła przez oba punkty.
    let nx = m.nx, ny = m.ny, nz = m.nz, ux = m.tx * c + m.bx * s, uy = m.ty * c + m.by * s, uz = m.tz * c + m.bz * s, dal = vh / 0.62;
    let x = K[o] + ux * dal, y = K[o + 1] + uy * dal, z = K[o + 2] + uz * dal;
    if (nisko && this.grunt) {
      const p = this.grunt(x, y, z) / Math.sqrt(x * x + y * y + z * z);
      x *= p; y *= p; z *= p;
      ux = x - K[o]; uy = y - K[o + 1]; uz = z - K[o + 2]; dal = (ux * nx + uy * ny + uz * nz) / Math.max(1, ux * ux + uy * uy + uz * uz);
      nx -= ux * dal; ny -= uy * dal; nz -= uz * dal; dal = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= dal; ny /= dal; nz /= dal;
    } else { dal = (x - m.x) * nx + (y - m.y) * ny + (z - m.z) * nz; x -= dal * nx; y -= dal * ny; z -= dal * nz; }
    K[o + 26] = x; K[o + 27] = y; K[o + 28] = z; K[o + 29] = nx; K[o + 30] = ny; K[o + 31] = nz;
    const v0 = Math.max(1, Math.sqrt(vh * vh + vz * vz)), R1 = ziemia ? r * (0.22 + 0.14 * A + (0.20 + 0.12 * B) * m.bruzda) : 100 * Math.pow(r / 100, 0.6) * (nisko ? 0.74 + 0.50 * A : 0.58 + 0.42 * A) * C.pyl;
    K[o + 6] = ziemia ? m.opor : nisko ? 0.62 : 0.80; K[o + 7] = ziemia ? 0 : (nisko ? 1 : 4 + 3 * E) * skala; K[o + 8] = t; K[o + 9] = ziemia ? Math.min(this.proznia ? 24 : 9, (2.1 - 0.35 * m.bruzda) * m.lot + 0.6) : (nisko ? 8 + 5 * E : 5.5 + 4 * A) * Math.max(0.75, Math.min(1.3, skala));
    K[o + 10] = (ziemia ? 0.5 : 0.34) * R1; K[o + 11] = R1; K[o + 12] = (ziemia ? 3.4 : (nisko ? 2.6 : 2.0) * (0.4 + 0.6 * Math.min(1, m.moc / 90))) * m.krycie; K[o + 16] = m.rodzaj; K[o + 17] = los.next(); K[o + 18] = los.next(); K[o + 19] = ziemia ? 0 : (nisko ? 0.30 : 0.55) * (E < 0.5 ? -1 : 1);
    K[o + 21] = r; K[o + 32] = m.moc;
    // Ziarno strugi nie drobniejsze od piksela. Ustalone przy wyrzucie, żeby wzór nie płynął, gdy kamera jedzie.
    K[o + 20] = ziemia ? Math.max(0.28, Math.min(4.5, 0.05 * R1 / Math.max(0.01, this.piksel))) : 0;
    // Oś strugi to kierunek wyrzutu: porcje lecą z różną prędkością po tej samej prostej i razem opadają.
    for (let q = 0; q < 3; q++) K[o + 22 + q] = ziemia ? K[o + 3 + q] / v0 : O[w + q];
    // Rozrzut prędkości wzdłuż strugi (odkos jest zwarty); w pyle ile razy kłąb jest wyższy niż szerszy.
    K[o + 25] = ziemia ? v0 * (1 - 0.25 * m.bruzda) : nisko ? 0.52 : 0.86;
  }

  czysc() {
    for (const m of this.lista) m.zyje = false;
    this.klZyje.fill(0); this.nKolej = 0; this.czynne = 0; this.tSr = -1e9;
    this.zgas();
  }
  zgas() {
    this.swieci = false;
    this.stat.miejsca = this.stat.kleby = this.stat.pokrycie = 0;
    if (this.Z.kto !== this) return;                                           // siatki należą teraz do innej planety
    this.Z.kto = null;
    for (const s of this.Z.siatki) s.visible = false;
  }

  /**
   * Klatka: `czas` — zegar obrazu lotu, `teren` — grupa planety (pozycja i obrót osi pod okiem), `oko` — kamera, `slonce` — kierunek
   * do Słońca w scenie, `wysPx` — wysokość bufora [px]. Tak samo jak `Plusk.klatka`.
   */
  klatka(czas, teren, oko, slonce, wysPx) {
    if (czas < this.czas - 0.5) this.czysc();                                  // reset zegara
    const dt = Math.min(0.1, Math.max(0, czas - this.czas));
    this.czas = czas;
    if (!(this.czynne || this.nKolej) || !this.widoczny) { if (this.swieci) this.zgas(); return; }
    const Z = this.Z, U = Z.U, D = this.doTeren, p = teren.position, k = this.k, v = this._v;
    this.swieci = true; Z.kto = this;
    D.makeRotationFromQuaternion(teren.quaternion).setPosition(p.x - k.x, p.y + k.y, p.z).invert();
    const okoX = v.set(oko.position.x - k.x, oko.position.y + k.y, oko.position.z).applyMatrix4(D).x, okoY = v.y, okoZ = v.z;
    U.oko.value.set(okoX, okoY, okoZ);
    U.slonce.value.copy(slonce).transformDirection(D);
    U.pxK.value = 2 * Math.tan(oko.fov * Math.PI / 360) / Math.max(1, wysPx);
    U.probki.value = this.core.composerTarget && !(this.core.composerTarget.samples > 1) ? 0 : 1;
    this._swiatlo(U.slonce.value.z);
    const e = D.elements;

    // Miejsca: pył z tych, które sypią, i dane dla karty.
    let n = 0, zywe = 0, sypie = 0, najMoc = 0;
    for (const m of this.lista) if (m.zyje) {
      const teraz = czas < m.tOst + TRZYMA;
      sypie += m.moc * (teraz ? 1 : czas < m.tOst + TRZYMA + m.opad ? 0.45 : 0);
      if (teraz && m.moc > najMoc) najMoc = m.moc;
    }
    // Kłębów przybywa tyle, ile ich znika z pełnej puli, bez względu na liczbę miejsc. Dzielą się nimi według mocy.
    // Kadłub, który już tylko dociera po ziemi, kurzy się słabo: inaczej po kilku sekundach stałby cały w jednolitej chmurze.
    const okres = sypie / (KLEBOW / (this.proznia ? 13 : 10) * (0.2 + 0.8 * Math.min(1, najMoc / 110)));
    for (const m of this.lista) {
      if (!m.zyje) continue;
      const t = czas - m.t0;
      if (t >= m.T) { m.zyje = false; continue; }
      zywe++;
      if (t < 0) continue;
      if (m.r < m.rCel) m.r = Math.min(m.rCel, m.r + (m.rCel - m.r) * (1 - Math.exp(-3 * dt)) + 0.01);
      v.set(m.x, m.y, m.z).applyMatrix4(D);
      const dx = v.x - okoX, dy = v.y - okoY, dz = v.z - okoZ, d2 = dx * dx + dy * dy + dz * dz;
      this.piksel = Math.sqrt(d2) * U.pxK.value;
      for (let q = 0; q < 12 && m.pylNast <= czas; q++) {
        const n = m.nPylu, salwa = m.salwa, koniec = m.tOst + TRZYMA;
        // Najpierw wieniec strug ziemi, pył rośnie za nimi. Potem spadająca ziemia podrywa jeszcze pył tam, gdzie uderza.
        // Bez powietrza są same strugi: pył nie ma się na czym unosić.
        if (m.pylNast < koniec) this._klab(m, this.proznia || (n < salwa ? n % 5 < 4 : n % 5 < (m.bruzda > 0.5 ? 3 : 2)) ? 0 : 1 + n % 2, 0);
        else if (!this.proznia && m.pylNast < koniec + m.opad) this._klab(m, n % 3 === 0 ? 1 : 2, 1.4 * (m.pylNast - koniec) / m.opad);
        else break;
        m.nPylu++;
        m.pylNast += n < salwa ? 0.016 : Math.max(0.05, okres / m.moc) * (0.6 + 0.8 * fxRandom.next()) * (m.pylNast < koniec ? 1 : 2.4);
      }
      if (d2 > DALEKO * DALEKO) continue;
      this._pisz(m, n++ * MIEJSCE_F, e, v);
    }
    this.czynne = zywe;
    for (let q = 0; q < Z.zMiejsc.length; q++) {
      const s = Z.zMiejsc[q];
      s.visible = n > 0;
      s.geometry.instanceCount = n * Z.naMiejsce[q];
      if (n) { s.matrix.compose(p, teren.quaternion, s.scale); s.matrixWorld.copy(s.matrix); }
    }
    if (n) Z.miejsca.value.needsUpdate = true;
    const ile = this._pyl(dt, e, oko, slonce, wysPx), s = Z.pyl;
    s.visible = ile > 0;
    s.geometry.instanceCount = ile;
    if (ile) { s.matrix.compose(p, teren.quaternion, s.scale); s.matrixWorld.copy(s.matrix); Z.kleby.value.needsUpdate = true; }
    this.stat.miejsca = n; this.stat.kleby = ile; this.stat.sito = this.sito;
    if (!this.czynne && !this.nKolej) this.zgas();
  }

  /** Barwa Słońca i nieba dla wysokości Słońca `mu` (sinus): nisko czerwienieje, w nocy zostaje niebo jak na gruncie. */
  _swiatlo(mu) {
    const U = this.Z.U, dzien = gladko((mu + 0.15) / 0.57), jest = gladko((mu + 0.06) / (this.proznia ? 0.07 : 0.20)), nisko = 1 - gladko((mu - 0.015) / 0.35), a = this.promien, b = this.zachod, n = this.niebo;
    U.promien.value.setRGB(a[0] + (b[0] - a[0]) * nisko, a[1] + (b[1] - a[1]) * nisko, a[2] + (b[2] - a[2]) * nisko).multiplyScalar(jest * (1 - 0.35 * nisko));
    if (this.proznia) U.niebo.value.setRGB(n[0], n[1], n[2]).multiplyScalar(0.05 + 0.95 * jest);
    else U.niebo.value.setRGB(n[0] * (0.034 + 0.966 * dzien), n[1] * (0.067 + 0.933 * dzien), n[2] * (0.129 + 0.871 * dzien));
    // Światło odbite od gruntu i sąsiednich kłębów: strona od cienia nie jest czarna.
    U.niebo.value.add(this._c.copy(U.promien.value).multiplyScalar(this.proznia ? 0.03 : 0.10));
  }

  _pisz(m, o, e, v) {
    const t = this.czas - m.t0;                                                // liczba w argumencie byłaby alokacją
    const D = this.Z.dane, B = this.barwy[m.rodzaj][0];
    D[o] = v.x; D[o + 1] = v.y; D[o + 2] = v.z; D[o + 3] = t;
    D[o + 4] = m.r; D[o + 5] = m.V; D[o + 6] = this.g; D[o + 7] = m.opor;
    const tx = e[0] * m.tx + e[4] * m.ty + e[8] * m.tz, ty = e[1] * m.tx + e[5] * m.ty + e[9] * m.tz, l = Math.max(1e-6, Math.sqrt(tx * tx + ty * ty));
    D[o + 8] = tx / l; D[o + 9] = ty / l; D[o + 10] = m.bruzda; D[o + 11] = m.l;
    D[o + 12] = m.tOst - m.t0 + TRZYMA + DOSYP; D[o + 13] = m.ziarno; D[o + 14] = RODZAJE[m.rodzaj].skaly; D[o + 15] = m.krycie;
    D[o + 16] = B[0]; D[o + 17] = B[1]; D[o + 18] = B[2]; D[o + 19] = m.zanik;
    D[o + 20] = e[0] * m.nx + e[4] * m.ny + e[8] * m.nz; D[o + 21] = e[1] * m.nx + e[5] * m.ny + e[9] * m.nz; D[o + 22] = e[2] * m.nx + e[6] * m.ny + e[10] * m.nz; D[o + 23] = m.bok;
    D[o + 24] = m.wt; D[o + 25] = m.wb;
  }

  /** Kłęby pyłu: ruch, sortowanie od najdalszego, pokrycie ekranu i zapis do bufora. Zwraca liczbę rysowanych. */
  _pyl(dt, e, oko, slonce, wysPx) {
    const czas = this.czas, okoX = this.Z.U.oko.value.x, okoY = this.Z.U.oko.value.y, okoZ = this.Z.U.oko.value.z, sx = slonce.x, sy = slonce.y, sz = slonce.z;
    const K = this.kl, O = this.klOsie, P = this.wCiele, L = this.kolej, odl = this.odl, W = oko.matrixWorld.elements, pxK = this.Z.U.pxK.value;
    // Oś widoku w osiach terenu: kłąb poza stożkiem kadru nie zajmuje pokrycia.
    const fx = -(e[0] * W[8] + e[4] * W[9] + e[8] * W[10]), fy = -(e[1] * W[8] + e[5] * W[9] + e[9] * W[10]), fz = -(e[2] * W[8] + e[6] * W[9] + e[10] * W[10]);
    const tg = Math.tan(oko.fov * Math.PI / 360), tgR = tg * Math.sqrt(1 + (oko.aspect || 1.78) ** 2), cosR = 1 / Math.sqrt(1 + tgR * tgR), sinR = tgR * cosR, ekran = wysPx * wysPx * (oko.aspect || 1.78);
    const rozchodzi = this.proznia ? 0.032 : 0.055;                            // bez powietrza strugi nie puchną, tylko się wydłużają
    let n = 0, pole = 0;
    for (let q = 0; q < this.nKolej; q++) {
      const i = L[q], o = i * KP, a = czas - K[o + 8], T = K[o + 9];
      if (a >= T) { this.klZyje[i] = 0; continue; }
      const w = i * 6, kd = K[o + 6], wiek = a > 0 ? a : 0, ex = zanika(kd * wiek), d = (1 - ex) / kd, u = wiek / T, ziemia = K[o + 20] > 0;
      const R = ziemia ? K[o + 10] + (K[o + 11] - K[o + 10]) * Math.min(1, 2 * u) + rozchodzi * K[o + 25] * d : K[o + 10] + (K[o + 11] - K[o + 10]) * (1 - zanika(2.6 * u)) * (1 + 0.35 * u);
      // Struga ziemi opada razem, jak każdy rzut. Pył osiada powoli i nie wchodzi w grunt: przy ziemi rozlewa się.
      const spada = ziemia ? this.g * (wiek - d) / kd : 0;
      let x = K[o] + K[o + 3] * d - O[w] * spada, y = K[o + 1] + K[o + 4] * d - O[w + 1] * spada, z = K[o + 2] + K[o + 5] * d - O[w + 2] * spada;
      // Grunt pod kłębem przechodzi od płaszczyzny miejsca do płaszczyzny tam, gdzie kłąb się zatrzyma.
      const t = ziemia ? 0 : 1 - ex, h0 = (x - K[o + 13]) * O[w + 3] + (y - K[o + 14]) * O[w + 4] + (z - K[o + 15]) * O[w + 5];
      const h = t > 0 ? h0 + ((x - K[o + 26]) * K[o + 29] + (y - K[o + 27]) * K[o + 30] + (z - K[o + 28]) * K[o + 31] - h0) * t : h0;
      let hk = h;
      if (!ziemia) {
        hk = Math.max(0.30 * R, h - K[o + 7] * Math.max(0, a - 1));
        const g = hk - h; x += O[w] * g; y += O[w + 1] * g; z += O[w + 2] * g;
      } else if (h < -1.6 * R) { this.klZyje[i] = 0; continue; }
      const j = i * PO, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Q = e[2] * x + e[6] * y + e[10] * z + e[14];
      P[j] = X; P[j + 1] = Y; P[j + 2] = Q; P[j + 3] = R; P[j + 4] = hk; P[j + 5] = t; P[j + 6] = d;
      P[j + 7] = (x - K[o + 13]) * sx + (y - K[o + 14]) * sy + (z - K[o + 15]) * sz;
      const dx = X - okoX, dy = Y - okoY, dz = Q - okoZ, d2 = dx * dx + dy * dy + dz * dz, dal = Math.sqrt(d2), wprzod = dx * fx + dy * fy + dz * fz;
      odl[i] = d2;
      // Odstęp od stożka kadru; ujemny dystans to kłąb w kadrze.
      const bokiem = Math.sqrt(Math.max(0, d2 - wprzod * wprzod));
      if (bokiem * cosR - wprzod * sinR < (ziemia ? 2.4 * R + 0.35 * K[o + 25] * d : 2.4 * R) && dal < DALEKO) {
        const px = 2.25 * R / Math.max(dal, R) / pxK;
        pole += Math.min(0.8 * ekran, 2.83 * px * px * (ziemia ? Math.min(7, 1 + 0.20 * K[o + 25] * d / R) : 1));
      } else odl[i] = -1;                                                       // poza kadrem: na koniec kolejki, bez rysowania
      L[n++] = i;
    }
    this.nKolej = n;
    // Kolejność z poprzedniej klatki prawie się zgadza, więc wstawianie jest liniowe.
    for (let q = 1; q < n; q++) { const i = L[q], d = odl[i]; let j = q - 1; while (j >= 0 && odl[L[j]] < d) { L[j + 1] = L[j]; j--; } L[j + 1] = i; }
    this.stat.pokrycie = pole / ekran;
    const cel = Math.min(1, POKRYCIE * ekran / Math.max(1, pole));
    this.sito = dt > 0 ? this.sito + (cel - this.sito) * (1 - Math.exp(-dt * (cel < this.sito ? 9 : 2))) : cel;
    const F = this.Z.kleby.value.array, sito = this.sito, zapas = 0.12;
    let k = 0;
    for (let q = 0; q < n; q++) {
      const i = L[q], o = i * KP, j = i * PO, w = i * 6;
      if (odl[i] < 0) break;
      const zostal = sat((sito * (1 + zapas) - K[o + 18]) / zapas);
      if (zostal === 0) continue;
      const a = Math.max(0, czas - K[o + 8]), u = a / K[o + 9], R = P[j + 3], hk = P[j + 4], r = K[o + 21];
      const dal = Math.sqrt(odl[i]), blisko = sat((dal / R - 0.25) / 1.1);       // oko w środku kłębu: nie zasłaniamy nim całego kadru
      const ziemia = K[o + 20] > 0;
      const krycie = K[o + 12] * zostal * blisko * (1 + 0.8 * (1 - sito)) * (ziemia ? sat(a / 0.06) * (1 - gladko((u - 0.25) / 0.75)) * Math.min(1, 1.3 * K[o + 11] / R)
        : gladko(a / 0.9) * (1 - gladko((u - 0.22) / 0.78)) * zanika(0.9 * Math.max(0, hk - 0.4 * R) / r));
      if (krycie < 0.006) continue;
      const f = k++ * KLAB_F, B = this.barwy[K[o + 16]][ziemia ? 0 : 1], dl = ziemia ? Math.min(7, 1 + 0.20 * K[o + 25] * P[j + 6] / R) : K[o + 25], ox = K[o + 22] * dl, oy = K[o + 23] * dl, oz = K[o + 24] * dl;
      F[f] = P[j]; F[f + 1] = P[j + 1]; F[f + 2] = P[j + 2]; F[f + 3] = R;
      F[f + 4] = B[0]; F[f + 5] = B[1]; F[f + 6] = B[2]; F[f + 7] = krycie;
      // Cień chmury na samej sobie: strona od Słońca i wierzch jasne, środek i spód ciemne.
      F[f + 8] = K[o + 17]; F[f + 9] = K[o + 18]; F[f + 10] = K[o + 19] * a / (1 + 0.12 * a); F[f + 11] = Math.max(0.50, Math.min(1, 0.64 + (0.23 * P[j + 7] + 0.16 * hk) / r + 0.25 * u));
      const t = P[j + 5], nx = O[w + 3] + (K[o + 29] - O[w + 3]) * t, ny = O[w + 4] + (K[o + 30] - O[w + 4]) * t, nz = O[w + 5] + (K[o + 31] - O[w + 5]) * t;
      F[f + 12] = e[0] * nx + e[4] * ny + e[8] * nz; F[f + 13] = e[1] * nx + e[5] * ny + e[9] * nz; F[f + 14] = e[2] * nx + e[6] * ny + e[10] * nz; F[f + 15] = hk;
      F[f + 16] = e[0] * ox + e[4] * oy + e[8] * oz; F[f + 17] = e[1] * ox + e[5] * oy + e[9] * oz; F[f + 18] = e[2] * ox + e[6] * oy + e[10] * oz; F[f + 19] = K[o + 20] * (ziemia ? Math.min(2, Math.sqrt(Math.max(1, R / K[o + 11]))) : 0) - (ziemia ? 0 : u);
    }
    return k;
  }
}
