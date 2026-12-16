// ============================================================
// NOWA GRA — OBRAZ BOMB (strona): bomby w locie i wybuchy z migawki rdzenia (`src/okrety-szkielet/walka/bomby.js` —
// lustro `fiz.bomby.lustro`) → kule, kłęby, smugi, poświaty (`src/3d/bomby/`), łuna na kadłubach (światła efektów
// Core3D) i błysk (wspólny z wybuchem reaktora). Przebieg wybuchów jak w demie lotu nad miastem
// (`dema/miasto-lot/bomby.js`: `klatkaAtomu`, `klatkaPlazmy`, `lukiPlazmy`), przełożony na próżnię:
//  - ATOM: błysk, kula ognia rośnie, wrze i stygnie w dym — bez wznoszenia (w próżni nic nie unosi się); „czapa grzyba”
//    to tu kłęby z żarem rodzące się w kuli i odlatujące promieniście (obłok dymu rośnie dookoła punktu); bez trzonu
//    pyłu z gruntu, pyłu fali i pogorzeliska (nie ma gruntu).
//  - PLAZMA: implozja (rosnący punkt światła), błękitny błysk, kula plazmy rośnie, trzyma się z wyładowaniami (łuki
//    w przestrzeń dookoła), zapada się z drugim błyskiem; zostaje para i żar wyciętego metalu.
//  - SUPERNOVA: zapadająca się gwiazda, wyrzuty z biegunów i dysk materii (`supernova.js`).
// FALA UDERZENIOWA — SAMA REFRAKCJA (decyzja użytkownika o falach), KULISTA (prośba użytkownika 2026-12-15): kula na
// warstwie zniekształceń DIST (`src/3d/bomby/falaKulista3D.js`; w nowej grze warstwa siatek DIST działa w perspektywie).
// Front fali na obrazie = front fali w rdzeniu (`promienFrontu`, czas od implozji) — fala dochodzi do okrętu w chwili, gdy
// ten pęka; gaśnie za zasięgiem fali. Plazma: najpierw soczewka implozji (kula gaussowska, do środka). Przełącznik w grze
// „Fala uderzeniowa bomb” (F2): kulista (front) / kulista + szybka fala atomowej jak w demie (`falaPow` dema) / wyłączona.
// Czas: czas fizyki lustra (pauza — wybuch stoi), obraz w chwili `czasObrazu` (interpolacja między krokami). Duże liczby:
// grupa bomb w grupie okrętów (początek fizyki), `position` = początek klatki przy celu kamery, bufory względem niego.
// Losowość — ziarno (mulberry32), nie `Math.random`. Obraz nie zmienia wyniku gry.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../../3d/core3d.js';
import { OPTYKA_DETONACJI } from '../../3d/tsl/postGry.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { utworzEfektyBomb, los } from '../../3d/bomby/efektyBomb3D.js';
import { utworzKuleBomb } from '../../3d/bomby/kuleBomb3D.js';
import { utworzFaleKuliste, FALA_KULISTA } from '../../3d/bomby/falaKulista3D.js';
import { BOMBY, RODZAJE_BOMB, ZD_BOMBA, LOT_BOMBY, promienFrontu } from '../../okrety-szkielet/walka/bomby.js';
import { promienPowrotu } from '../../okrety-szkielet/plyty/powrotFali.js';
import { scenaNaFizyke, fizykaNaGre } from '../uklad.js';
import { ATOM, PLAZMA, SUPERNOVA, REAKTOR, impulsDetonacji } from './impulsDetonacji.js';
import { utworzSupernovy } from '../../3d/bomby/supernova3D.js';
import { lotSupernovy, supernova } from './supernova.js';
import { rozpryskOgnia, skupieniePlazmy, wstegiPlazmy } from './koronaDetonacji.js';

/** Dodatki obrazu (strojenie po kadrach; promienie [j.], czasy [s]) — liczby z dema (`OBRAZ_FALI`), bez gruntu. */
export const OBRAZ_BOMB = {
  atom: {
    kula: ATOM.kula, rosnie: 0.12, ognia: 4.0, swiatlo: { moc: 90, zasieg: 4500 }, czapa: { od: 0.55, do: 2.6, naS: 70 },
    // fala: front z rdzenia (grubość szer + szerNaR · r, siła [px przy 1440 px wysokości], gaśnie do gasnie × zasięg fali);
    // szybka — dawna fala w powietrzu z dema (`falaPow`: r = v · t^wyk + kula), przy niej front słabszy (`front`, jak grunt dema)
    fala: { szer: 55, szerNaR: 0.06, sila: 26, gasnie: 1.2, wykGasniecia: 0.7 },
    szybka: { v: 2600, wyk: 0.75, szer: 55, sila: 26, czas: 1.4, front: 15 }
  },
  plazma: {
    implozja: BOMBY.plazma.implozja, rosnie: BOMBY.plazma.rosnie, trzyma: 0.6, zapada: 0.24, swiatlo: { moc: 70, zasieg: 3500 }, luki: { co: 0.045, ile: [3, 7], od: 0.2, do: 2.6 },
    fala: { szer: 38, szerNaR: 0.06, sila: 22, gasnie: 1.2, wykGasniecia: 0.7 },
    // soczewka implozji (dema: koło r = 420 · (1 − 0,35 u), siła 30 u², do środka) — gauss s = 0,47 r (szczyt na r / 3)
    implozjaFali: { r: 420, s: 0.47, sila: 30 }
  },
  supernova: {
    kula: SUPERNOVA.kula, poZaplonie: 7,
    fala: { szer: 155, szerNaR: 0.055, sila: 40, gasnie: 1.15, wykGasniecia: 0.65 }
  },
  // fala na ekranie: szum siły na kuli, sufit amplitudy względem promienia kuli na ekranie (mała kula z daleka nie
  // rozrywa obrazu), skala siły z wysokością bufora (liczby dema — 2560 × 1440)
  falaObraz: { szum: 0.22, kRel: 0.1, wysBufora: 1440 },
  // bomba w locie: skala kadłubka, płomienia i smugi względem dema (okręty gry są dużo dalej od kamery niż miasto)
  lot: { skala: 2.4 },
  blysk: { bloom: 1.4 },      // podbicie bloomu przy pełnym błysku (Core3D: siła bazowa 0,85)
  koniec: 26                  // [s] — wybuch żyje w obrazie najdłużej tyle (dym, para)
};

const TAU = Math.PI * 2;

export class ObrazBomb {
  constructor(ctx) {
    this.ctx = ctx;
    this.grupa = new THREE.Group();
    this.grupa.name = 'Bomby (obraz)';
    ctx.okr3d.grupa.add(this.grupa);
    this.efekty = utworzEfektyBomb({ grupa: this.grupa, ziarno: 20261215, poswiatMax: 3072 });
    this.kule = utworzKuleBomb(this.grupa);
    this.supernovy = utworzSupernovy(this.grupa, this.efekty.szum);
    this.fale = utworzFaleKuliste(this.grupa);
    this.trybDetonacji = 'powrot';
    this.mocKamery = 1;
    this.kadr = new THREE.Vector4(0, 0, 0, 0);
    this.slad = new THREE.Vector4(0, 0, 0, 0);
    this.reaktory = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, t0: 0, R: 0, ziarno: 0, nowy: null }));
    this.nReaktorow = 0;
    this.trybFali = 'kula';             // przełącznik „Fala uderzeniowa bomb”: 'kula' | 'podwojna' | 'brak'
    this.losuj = los(20261215 ^ 0x5bd1);
    this.lot = new Map();               // id bomby → { nr, slad, a: Float64Array(6), b: Float64Array(6), nowa, widziana }
    this.wybuchy = [];                  // { nr, B, F, x, y, z, t0, kula, luki, lukiT, czapaAkum, paraAkum, ziarno }
    this.pocz = new Float64Array(3);
    this.czas = NaN;                    // ostatni czas obrazu (dt klatki efektów)
    this._ostPakiet = null;
    this._g = [0, 0];
    this._oko = new Float64Array(3);
    this._kam = { przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0], oko: this._oko };
    // światła i błysk tej klatki — wpis w kroku `Core3D.fx` (bloom zerowany na początku klatki efektów)
    this.swiatla = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, moc: 0, zasieg: 0 }));
    this.nSwiatel = 0;
    this._slonce = [0, 0, 0];
    this._statEfektow = {};
    this.blysk = 0;
    this.stat = { wybuchy: 0, wLocie: 0, kleby: 0, poswiaty: 0, fale: 0, faleMaxPx: 0, powroty: 0, reaktory: 0 };
  }

  start() {
    const siatki = () => [...this.efekty.siatki, ...this.kule.siatki, ...this.supernovy.siatki];
    Core3D.warmup.add({ name: 'bomby (kule, kłęby, smugi, poświaty, kadłubki)', objects: siatki, phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
    // fala kulista: warstwa DIST (cel `distortionTarget` z warstwy siatki), kamera perspektywy; jeden materiał na pulę
    Core3D.warmup.add({ name: 'bomby: fala kulista (DIST)', objects: () => [this.fale.siatki[0]], phase: 'loading', ortho: false });
    Core3D.addFxStep({
      name: 'bomby',
      spawn: () => {
        OPTYKA_DETONACJI.kadr.value.copy(this.kadr);
        OPTYKA_DETONACJI.slad.value.copy(this.slad);
        const fx = Core3D.fx;
        if (!fx) return;
        if (this.blysk > 0) fx.post.bloomBoost = Math.max(fx.post.bloomBoost || 0, this.blysk * OBRAZ_BOMB.blysk.bloom);
        // warstwa DIST tylko w klatkach z falą (flagę kasuje start klatki efektów — zgłoszenie z kroku)
        if (this.fale.n > 0) Core3D.setDistortLayerActive(true);
        const L = fx.lights;
        for (let i = 0; i < this.nSwiatel; i++) {
          const s = this.swiatla[i];
          fizykaNaGre(this.ctx.u, s.x, s.y, this._g);
          L.point(this._g[0], this._g[1], s.r, s.g, s.b, s.moc, s.zasieg, s.z);
        }
      }
    });
  }

  /** Reset świata (F9): bomby i wybuchy precz (czas fizyki od 0, id od 1). */
  poResecie() {
    for (const b of this.lot.values()) this.efekty.koniecSladu(b.slad);
    this.lot.clear();
    for (const w of this.wybuchy) this.kule.oddaj(w.kula);
    this.wybuchy.length = 0;
    this.nReaktorow = 0;
    this.kadr.w = this.slad.w = 0;
    OPTYKA_DETONACJI.kadr.value.w = OPTYKA_DETONACJI.slad.value.w = 0;
    this.blysk = 0;
    this.nSwiatel = 0;
    this.stat.poswiaty = this.stat.kleby = this.stat.wLocie = this.stat.fale = this.stat.powroty = 0;
    this.efekty.wyczysc();
    this.fale.wyczysc();
    this.supernovy.poczatek();
    this.czas = NaN;
  }

  /** Tylko główna detonacja komory. Kopia punktu z chwili zdarzenia, bez trzymania okrętu lub bufora lustra. */
  impulsReaktora(p, t, rozmiar, id, nowy = null) {
    if (this.nReaktorow === this.reaktory.length) return;
    const w = this.reaktory[this.nReaktorow++];
    w.x = p[0]; w.y = p[1]; w.z = p[2]; w.t0 = t; w.R = rozmiar;
    w.obiektyw = false;
    w.ziarno = (id * 0.618034 + t) % 1;
    // nowy wybuch reaktora (`src/gra/wnetrznosci/wybuchReaktora.js`): tylko refrakcja, front ze świetlnym pierścieniem
    w.nowy = nowy ? { x: p[0], y: p[1], z: p[2], vx: nowy.vx, vy: nowy.vy, vz: nowy.vz, L: nowy.L, pierscien: nowy.pierscien, zapasc: nowy.zapasc || 0 } : null;
    this.stat.reaktory++;
  }

  /** Po kroku fizyki (pakiet kroku w lustrze): bomby w locie (pozycje kroku), wybuchy kroku. */
  poKroku() {
    const L = this.ctx.fiz.bomby?.lustro;
    if (!L || L === this._ostPakiet) return;
    this._ostPakiet = L;
    for (const b of this.lot.values()) b.widziana = false;
    const n = L.n | 0, lot = L.lot;
    for (let i = 0; i < n; i++) {
      const o = i * LOT_BOMBY, id = lot[o + 7];
      let b = this.lot.get(id);
      if (!b) {
        const s = OBRAZ_BOMB.lot.skala;
        const nr = lot[o + 6];
        const slad = nr === BOMBY.supernova.nr
          ? this.efekty.slad(18, 53, 1.2, 0.48, 0.44, 0.15, 1, 0.1, 26, 6)
          : this.efekty.slad(1.4 * s, 9 * s, 3.2, 0.42, 0.78, 0.78, 0.8, 0.5, 9 * s, 5 + nr);
        b = { nr, slad, a: new Float64Array(6), b: new Float64Array(6), nowa: true, widziana: true, t: 0 };
        this.lot.set(id, b);
      }
      if (b.nowa) { for (let q = 0; q < 6; q++) b.a[q] = lot[o + q]; b.nowa = false; } else b.a.set(b.b);
      for (let q = 0; q < 6; q++) b.b[q] = lot[o + q];
      b.t = lot[o + 8];
      b.widziana = true;
    }
    for (const [id, b] of this.lot) if (!b.widziana) { this.efekty.punktSladu(b.slad, b.b[0], b.b[1], b.b[2], true); this.efekty.koniecSladu(b.slad); this.lot.delete(id); }
    const nz = L.nZd | 0, Z = L.zd;
    for (let i = 0; i < nz; i++) {
      const o = i * ZD_BOMBA, nr = Z[o] | 0, r = RODZAJE_BOMB[nr];
      if (!r) continue;
      this.wybuchy.push({
        nr, B: BOMBY[r], F: OBRAZ_BOMB[r], x: Z[o + 1], y: Z[o + 2], z: Z[o + 3], t0: Z[o + 7],
        kula: null, luki: [], lukiT: 0, czapaAkum: 0, paraAkum: 0, ziarno: this.losuj(), obiektyw: false
      });
      this.stat.wybuchy++;
    }
  }

  /** Klatka obrazu: początek przy celu kamery, bomby w locie (interpolacja), wybuchy, efekty. */
  przedRenderem(czasObrazu, alpha, cam) {
    const ctx = this.ctx, e = this.efekty;
    this.nSwiatel = 0; this.blysk = 0;
    this.kadr.w = this.slad.w = 0;
    this.fale.poczatek();
    this.supernovy.poczatek();
    this.stat.fale = this.stat.powroty = 0;
    if (!this.lot.size && !this.wybuchy.length && !this.nReaktorow && !e.aktywne) { this.czas = czasObrazu; return; }
    const dt = Number.isFinite(this.czas) ? Math.max(0, Math.min(0.1, czasObrazu - this.czas)) : 0;
    this.czas = czasObrazu;
    // początek klatki: cel kamery (scena → fizyka); grupa w grupie okrętów (początek fizyki) — `position` = początek
    scenaNaFizyke(ctx.u, cam.cel[0], cam.cel[1], cam.cel[2], this.pocz);
    this.grupa.position.set(this.pocz[0], this.pocz[1], this.pocz[2]);
    this.grupa.updateMatrixWorld(true);
    const p = ctx.przelaczniki;
    this.nowe = !p?.ma?.('efektyRakiet') || p.wartosc('efektyRakiet') !== 'dawne';
    e.poczatekKlatki(this.pocz[0], this.pocz[1], this.pocz[2], this.nowe);
    scenaNaFizyke(ctx.u, cam.position.x, cam.position.y, cam.position.z, this._oko);
    const K = this._kam; K.przod = cam.przod; K.prawo = cam.prawo; K.gora = cam.gora;
    this._fovPersp = Number(cam.fov) || Core3D.cameraPersp?.fov || 50;
    this._aspect = cam.aspect || Core3D.cameraPersp?.aspect || 16 / 9;
    // bomby w locie (obraz z kroku poprzedniego → bieżącego, chwila `alpha`)
    for (const b of this.lot.values()) this._lot(b, alpha);
    // wybuchy
    let zar = null;
    for (let i = this.wybuchy.length - 1; i >= 0; i--) {
      const w = this.wybuchy[i], t = czasObrazu - w.t0;
      if (t < 0) continue;
      if (w.B === BOMBY.supernova) {
        if (t - w.B.implozja < w.F.poZaplonie) supernova(this, w, t);
        else this.wybuchy.splice(i, 1);
        continue;
      }
      if (w.nr === 0) zar = this._atom(w, t, dt) || zar; else zar = this._plazma(w, t, dt) || zar;
      if (t > OBRAZ_BOMB.koniec && !w.kula) this.wybuchy.splice(i, 1);
    }
    // Najpierw fronty z symulacji i łuki, potem dodatkowe fale i drobiny w wolnych miejscach pul.
    if (this.trybDetonacji !== 'klasyczny') {
      for (let i = this.wybuchy.length - 1; i >= 0; i--) {
        const w = this.wybuchy[i], t = czasObrazu - w.t0, F = w.F;
        if (w.nr === 0) impulsDetonacji(this, w, ATOM, t, F.kula);
        else if (w.B === BOMBY.supernova) impulsDetonacji(this, w, SUPERNOVA, t - w.B.implozja, F.kula);
        else impulsDetonacji(this, w, PLAZMA, t - F.implozja, w.B.kula);
      }
    }
    for (let i = this.nReaktorow - 1; i >= 0; i--) {
      const w = this.reaktory[i], t = czasObrazu - w.t0;
      if (t > (w.nowy ? REAKTOR.zycie + 2 : REAKTOR.zycie)) {
        this.reaktory[i] = this.reaktory[--this.nReaktorow];
        this.reaktory[this.nReaktorow] = w;
      } else if (w.nowy) this._falaNowegoReaktora(w, t);
      else impulsDetonacji(this, w, REAKTOR, t, w.R);
    }
    if (!zar) e.zarKuli(this.pocz[0], this.pocz[1], this.pocz[2] - 1e6, 0, 0, 0, 500);
    const slonce = ctx.okr3d?.kierunekSlonca;
    if (slonce) { this._slonce[0] = slonce.x; this._slonce[1] = slonce.y; this._slonce[2] = slonce.z; }
    e.klatka(dt, K, slonce ? this._slonce : null);
    const st = e.stats(this._statEfektow);
    this.stat.wLocie = this.lot.size; this.stat.kleby = st.kleby; this.stat.poswiaty = st.poswiaty; this.stat.fale = this.fale.n;
  }

  _lot(b, alpha) {
    const e = this.efekty, s = OBRAZ_BOMB.lot.skala;
    const x = b.a[0] + (b.b[0] - b.a[0]) * alpha, y = b.a[1] + (b.b[1] - b.a[1]) * alpha, z = b.a[2] + (b.b[2] - b.a[2]) * alpha;
    const vx = b.b[3], vy = b.b[4], vz = b.b[5], v = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const kx = v ? vx / v : 1, ky = v ? vy / v : 0, kz = v ? vz / v : 0;
    if (b.nr === BOMBY.supernova.nr) return lotSupernovy(e, b, x, y, z, kx, ky, kz, v, this.czas);
    const atom = b.nr === 0;
    if (this.nowe) {
      const t = this.czas, narast = Math.max(0, Math.min(1, (b.t - 0.35) / 0.2));
      const puls = 0.5 + 0.5 * Math.sin(t * (atom ? 13 : 21));
      const dl = (atom ? 16 : 18) * s, r = (atom ? 2.45 : 2) * s;
      e.kadlubek(x, y, z, kx, ky, kz, dl, r, atom ? 5 : 6, narast, 1.6 + 2.6 * puls);
      const cr = atom ? 1 : 0.035, cg = atom ? 0.17 : 0.62, cb = atom ? 0.015 : 1;
      e.swiatlo(x, y, z, x, y, z, r * 2.9, cr, cg, cb, 0.27 + 0.48 * puls, 3);
      if (!narast) return;
      const nx = x - kx * dl * 0.5, ny = y - ky * dl * 0.5, nz = z - kz * dl * 0.5;
      const L = (atom ? 36 : 49) * s * narast * (1 + 0.045 * Math.sin(t * 61));
      e.swiatlo(nx, ny, nz, nx - kx * L, ny - ky * L, nz - kz * L, 4.1 * s, cr, cg, cb, 12 * narast, 4);
      e.swiatlo(nx, ny, nz, nx, ny, nz, 10.5 * s, atom ? 1 : 0.19, atom ? 0.21 : 0.27, cb, (2.1 + 0.5 * puls) * narast, 3);
      e.punktSladu(b.slad, nx, ny, nz, false, Math.max(12 * s, v * 0.032));
      e.glowaSladu(b.slad, nx, ny, nz);
      return;
    }
    // kadłub bomby, światło pozycyjne (miga), płomień ślizgu po zwolnieniu z luku, smuga
    e.kadlubek(x, y, z, kx, ky, kz, 15 * s, 1.5 * s, 0.2, 0.2, atom ? 0.17 : 0.26, atom ? 0 : 0.25);
    const mig = Math.sin(b.t * 18) > 0.2 ? 1 : 0.25;
    e.swiatlo(x, y, z + 2 * s, x, y, z + 2 * s, 3.2 * s, atom ? 1.0 : 0.45, atom ? 0.18 : 0.85, atom ? 0.1 : 1.0, 9 * mig, 2);
    if (b.t > 0.35) {
      const k = Math.min(1, (b.t - 0.35) / 0.2), o = 8 * s, d = (8 + 26 * k) * s;
      e.swiatlo(x - kx * o, y - ky * o, z - kz * o, x - kx * d, y - ky * d, z - kz * d, 2.6 * k * s, 1.0, 0.55, 0.2, 12 * k, 0);
      e.punktSladu(b.slad, x - kx * 9 * s, y - ky * 9 * s, z - kz * 9 * s, false, Math.max(12 * s, v * 0.032));
      e.glowaSladu(b.slad, x - kx * 9 * s, y - ky * 9 * s, z - kz * 9 * s);
    }
  }

  /**
   * Fala kulista w tej klatce: środek wybuchu w, promień R, grubość szer [j.], siła [px przy wysokości bufora dema; ujemna —
   * do środka], rodzaj (`FALA_KULISTA.rodzaj`; KULA: R = s Gaussa). Amplituda: siła × (wysokość bufora / 1440), najwyżej
   * kRel × promień kuli na ekranie; gaśnie, gdy oko kamery wchodzi w kulę (warstwa liczy promień przez całą kulę).
   */
  _fala(w, R, szer, sila, rodzaj = FALA_KULISTA.rodzaj.POWLOKA) {
    if (this.trybFali === 'brak' || !(R > 1) || !(Math.abs(sila) > 0.01)) return;
    const O = OBRAZ_BOMB.falaObraz;
    const dx = w.x - this._oko[0], dy = w.y - this._oko[1], dz = w.z - this._oko[2];
    const D = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const Rz = rodzaj === FALA_KULISTA.rodzaj.KULA ? R * 1.6 : R + 0.5 * szer;
    const uO = (D / Math.max(1, Rz) - 1.05) / 0.3;
    if (!(uO > 0)) return;
    const kOko = uO >= 1 ? 1 : uO * uO * (3 - 2 * uO);
    const cel = Core3D.composerTarget;
    const H = cel?.height || 1080;
    const f = (0.5 * H) / Math.tan((this._fovPersp || 50) * Math.PI / 360);
    const Rpx = (R * f) / Math.max(D, 1);
    const A = Math.min(Math.abs(sila) * H / O.wysBufora, O.kRel * Rpx) * kOko;
    if (!(A > 0.05)) return;
    if (this.fale.ustaw(w.x - this.pocz[0], w.y - this.pocz[1], w.z - this.pocz[2], R, szer, Math.sign(sila) * A, rodzaj, O.szum, w.ziarno)) {
      if (A > this.stat.faleMaxPx) this.stat.faleMaxPx = A;
      if (sila < 0 && rodzaj === FALA_KULISTA.rodzaj.POWLOKA) this.stat.powroty++;
    }
  }

  /** Nowy wybuch reaktora: sama refrakcja — zapaść do punktu (soczewka do środka), powrót jak w `REAKTOR` (ruch blach), słaby front przy błysku. */
  _falaNowegoReaktora(w, t) {
    const n = w.nowy;
    if (t < 0 || this.trybDetonacji === 'klasyczny') return;
    w.x = n.x + n.vx * t; w.y = n.y + n.vy * t; w.z = n.z + n.vz * t;
    if (t < n.zapasc) { const z = t / n.zapasc; this._fala(w, 0.4 * n.L * (1 - 0.45 * z), 0, -34 * Math.sin(Math.PI * Math.pow(z, 1.6)), FALA_KULISTA.rodzaj.KULA); }
    const r = n.pierscien(t, n.L), u = r / (3.4 * n.L);
    if (r > 0 && u < 1) this._fala(w, r, 0.1 * n.L + 0.08 * r, 14 * (1 - u * u));
    if (this.trybDetonacji !== 'powrot' || t <= REAKTOR.powrotOd || t >= REAKTOR.powrotDo) return;
    const q = (t - REAKTOR.powrotOd) / (REAKTOR.powrotDo - REAKTOR.powrotOd), rp = promienPowrotu(w.R * REAKTOR.promien, q);
    this._fala(w, rp, Math.min(0.35 * rp, 0.23 * w.R + 0.06 * rp), -REAKTOR.sila * Math.sin(Math.PI * q));
  }

  /** Front fali z rdzenia: promień w chwili t (od implozji), grubość, siła gasnąca za zasięgiem fali. */
  _front(w, t, sila) {
    const B = w.B, P = w.F.fala;
    const tf = t - B.implozja;
    if (!(tf > 0)) return;
    const r = promienFrontu(tf, B.front);
    const u = r / (B.zasieg * P.gasnie);
    if (!(u < 1)) return;
    this._fala(w, r, P.szer + P.szerNaR * r, sila * Math.pow(1 - u, P.wykGasniecia));
  }

  _swiatlo(x, y, z, r, g, b, moc, zasieg) {
    if (this.nSwiatel >= this.swiatla.length || !(moc > 0.05)) return;
    const s = this.swiatla[this.nSwiatel++];
    s.x = x; s.y = y; s.z = z; s.r = r; s.g = g; s.b = b; s.moc = moc; s.zasieg = zasieg;
  }

  /** ATOM: obraz klatki w chwili t po wybuchu. Zwraca true, gdy świeci dym (żar kuli). */
  _atom(w, t, dt) {
    const F = w.F, e = this.efekty, losuj = this.losuj;
    const R = F.kula * Math.pow(1 - Math.exp(-t / F.rosnie), 0.55) + 15;
    if (this.trybDetonacji === 'klasyczny') {
      const bl = Math.exp(-t / 0.06) * 1.3 + Math.exp(-t / 0.45) * 0.1;
      this.blysk = Math.max(this.blysk, bl);
      if (bl > 0.02) e.swiatlo(w.x, w.y, w.z, w.x, w.y, w.z, R * 2.4, 1.0, 0.93, 0.82, bl * 6, 2);
    }
    const cieplo = Math.max(0.1, 1 - 0.4 * t);
    const jasn = 10 * Math.exp(-t / 0.1) + 1.8 * Math.exp(-t / 1.2) + 0.45;
    const dym = Math.min(1, Math.max(0, (t - 0.9) / (F.ognia - 0.9)));
    if (!w.kula && dym < 1 && t < F.ognia) { w.kula = this.kule.kulaOgnia(); if (w.kula) w.kula.userData.ziarno = w.ziarno; }
    if (w.kula) {
      const u = w.kula.userData;
      u.t = t; u.jasn = jasn; u.cieplo = cieplo; u.dym = dym; u.nowy = this.nowe ? 1 : 0;
      w.kula.position.set(w.x - this.pocz[0], w.y - this.pocz[1], w.z - this.pocz[2]);
      w.kula.scale.setScalar(R);
      w.kula.updateMatrixWorld();
      if (dym >= 1) { this.kule.oddaj(w.kula); w.kula = null; }
    }
    // łuna kuli ognia na kadłubach (światła efektów) i na dymie (uniform kłębów)
    const moc = Math.exp(-t / 0.25) + 0.3 * Math.exp(-t / 2.4);
    const cr = 1.0, cg = 0.62 + 0.3 * cieplo, cb = 0.32 + 0.45 * cieplo * cieplo;
    this._swiatlo(w.x, w.y, w.z, cr, cg, cb, moc * F.swiatlo.moc, F.swiatlo.zasieg);
    const kz = Math.min(3, moc * (this.nowe ? 1.35 : 2.67));
    this.efekty.zarKuli(w.x, w.y, w.z, cr * kz, cg * kz, cb * kz, R * 2.2 * 2.5);
    // fala uderzeniowa: front z rdzenia (+ szybka fala dema w trybie „podwójna”)
    if (this.trybFali === 'podwojna') {
      const S2 = F.szybka;
      if (t < S2.czas) this._fala(w, S2.v * Math.pow(t, S2.wyk) + R, S2.szer, S2.sila * (1 - t / S2.czas));
      this._front(w, t, S2.front);
    } else this._front(w, t, F.fala.sila);
    if (this.nowe) rozpryskOgnia(e, w, t, R);
    // „czapa”: kłęby z żarem rodzą się w kuli i odlatują promieniście (w próżni obłok rośnie dookoła punktu)
    const C = F.czapa;
    if (t > C.od && t < C.do) {
      w.czapaAkum += dt * C.naS;
      while (w.czapaAkum >= 1) {
        w.czapaAkum -= 1;
        const a = losuj() * TAU, c = 2 * losuj() - 1, sq = Math.sqrt(1 - c * c);
        const nx = sq * Math.cos(a), ny = sq * Math.sin(a), nz = c;
        const rr = R * (0.35 + 0.55 * Math.sqrt(losuj()));
        const vo = 25 + 45 * losuj() + 40;
        const goracy = losuj() < 0.45;
        e.kleb(w.x + nx * rr, w.y + ny * rr, w.z + nz * rr, nx * vo, ny * vo, nz * vo,
          R * (0.3 + 0.15 * losuj()), R * (0.62 + 0.3 * losuj()), goracy ? 3.2 + 1.5 * losuj() : 20 + 8 * losuj(), goracy ? 0.5 : 0.62,
          goracy ? 0.16 : 0.3, goracy ? 0.12 : 0.26, goracy ? 0.1 : 0.23, goracy ? 3.5 + 2 * losuj() : 0.12, 1.0, 0.42, 0.1, 0.32, 0, 1, true);
      }
    }
    return moc > 0.01;
  }

  /** PLAZMA: obraz klatki w chwili t po wybuchu. Zwraca true, gdy świeci (żar na dymie). */
  _plazma(w, t, dt) {
    const F = w.F, K = w.B.kula, e = this.efekty, losuj = this.losuj;
    const t0 = F.implozja, t1 = t0 + F.rosnie, t2 = t1 + F.trzyma, t3 = t2 + F.zapada;
    const { x, y, z } = w;
    let R = 0, jasn = 0;
    if (t < t0) {
      // IMPLOZJA: rosnący punkt światła i soczewka do środka na warstwie DIST.
      const u = t / t0, I = F.implozjaFali;
      if (this.nowe) skupieniePlazmy(e, w, u, K);
      e.swiatlo(x, y, z, x, y, z, 4 + 26 * u * u, 0.6, 0.86, 1.0, 10 + 30 * u, 2);
      this._swiatlo(x, y, z, 0.55, 0.8, 1.0, F.swiatlo.moc * 0.15 * u, F.swiatlo.zasieg);
      // soczewka implozji: przestrzeń wciągana do punktu (amplituda ujemna — do środka)
      this._fala(w, I.s * I.r * (1 - 0.35 * u), 0, -I.sila * u * u, FALA_KULISTA.rodzaj.KULA);
      return true;
    }
    const tb = t - t0;
    const klasyczny = this.trybDetonacji === 'klasyczny';
    const bl = (klasyczny ? Math.exp(-tb / 0.04) * 0.6 : 0) + (t > t3 ? Math.exp(-(t - t3) / 0.05) * 0.25 : 0);
    if (klasyczny) this.blysk = Math.max(this.blysk, bl);
    if (bl > 0.02) e.swiatlo(x, y, z, x, y, z, K * 2.2, 0.62, 0.86, 1.0, bl * 7, klasyczny ? 2 : 3);
    if (t < t1) { const u = tb / F.rosnie; R = K * (1 - Math.pow(1 - u, 3)); jasn = 2.4 - 0.9 * u; }
    else if (t < t2) { R = K * (1 + 0.018 * Math.sin(t * 47) + 0.012 * Math.sin(t * 83)); jasn = 1.5 - 0.35 * (t - t1) / F.trzyma; }
    else if (t < t3) { const u = (t - t2) / F.zapada; R = K * (1 - u * u * u); jasn = 1.15 + 3.0 * u * u; }
    if (!w.kula && t < t3 && !w.kulaByla) { w.kula = this.kule.kulaPlazmy(); w.kulaByla = true; if (w.kula) w.kula.userData.ziarno = w.ziarno; }
    if (w.kula) {
      const u = w.kula.userData;
      u.t = t; u.jasn = jasn; u.nowy = this.nowe ? 1 : 0;
      if (R > 0.5) { w.kula.position.set(x - this.pocz[0], y - this.pocz[1], z - this.pocz[2]); w.kula.scale.setScalar(R); w.kula.updateMatrixWorld(); }
      if (t >= t3) { this.kule.oddaj(w.kula); w.kula = null; }
    }
    // światło: błękitne przy kuli, potem pomarańczowe od wyciętego, stopionego metalu (kadłuby — światła efektów, dym —
    // uniform żaru kłębów)
    if (t < t3) { const kz = Math.min(3, 2.2 * Math.exp(-tb / 0.6) + 0.4); e.zarKuli(x, y, z, 0.55 * kz, 0.82 * kz, kz, Math.max(R, 60) * 5.5); }
    else e.zarKuli(x, y, z, 1.0 * 0.6, 0.45 * 0.6, 0.15 * 0.6, K * 3);
    if (t < t3) this._swiatlo(x, y, z, 0.55, 0.82, 1.0, F.swiatlo.moc * (0.35 + 0.65 * Math.exp(-tb / 0.18)) * Math.min(1, R / (K * 0.3) + 0.2), F.swiatlo.zasieg);
    else this._swiatlo(x, y, z, 1.0, 0.45, 0.15, F.swiatlo.moc * 0.08 * Math.exp(-(t - t3) / 4), F.swiatlo.zasieg * 0.4);
    // fala uderzeniowa: front z rdzenia (czas od implozji)
    this._front(w, t, F.fala.sila);
    // łuki wyładowań: od kuli w przestrzeń dookoła, migoczą
    if (this.nowe) {
      wstegiPlazmy(e, w, tb, R, K);
      if (t > t2 && t < t3) skupieniePlazmy(e, w, (t - t2) / F.zapada, K);
    }
    if (t > F.luki.od && t < F.luki.do) this._luki(w, dt, R);
    // para i żar wyciętego metalu po zapadnięciu
    if (t > t3 - 0.1 && t < t3 + 3.5) {
      w.paraAkum += dt * 22;
      while (w.paraAkum >= 1) {
        w.paraAkum -= 1;
        const a = losuj() * TAU, c = 2 * losuj() - 1, sq = Math.sqrt(1 - c * c), rr = K * 0.75 * Math.sqrt(losuj());
        const nx = sq * Math.cos(a), ny = sq * Math.sin(a), nz = c, v = 12 + 40 * losuj();
        e.kleb(x + nx * rr, y + ny * rr, z + nz * rr, nx * v, ny * v, nz * v,
          18 + 14 * losuj(), 60 + 40 * losuj(), 4 + 2 * losuj(), 0.24, 0.62, 0.66, 0.72, 1.2 * Math.max(0, 1 - (t - t3) / 2), 1.0, 0.5, 0.2, 0.45, 0, 1);
      }
    }
    return t < t3 + 4;
  }

  /** Łuki wyładowań: odnawiane co `co` s (losowa łamana od kuli w przestrzeń), rysowane co klatkę jako poświaty-łuki. */
  _luki(w, dt, R) {
    const L = w.F.luki, K = w.B.kula, e = this.efekty, losuj = this.losuj;
    w.lukiT -= dt;
    if (w.lukiT <= 0) {
      w.lukiT = L.co * (0.6 + 0.8 * losuj());
      const n = L.ile[0] + Math.floor(losuj() * (L.ile[1] - L.ile[0] + 1));
      w.luki.length = 0;
      const r0 = R > 1 ? R : K * 0.8;
      for (let k = 0; k < n; k++) {
        const a = losuj() * TAU, c = 2 * losuj() - 1, sq = Math.sqrt(1 - c * c);
        const nx = sq * Math.cos(a), ny = sq * Math.sin(a), nz = c;
        const sx = w.x + nx * r0, sy = w.y + ny * r0, sz = w.z + nz * r0;
        const dd = r0 * (1.1 + 1.1 * losuj());
        const ex = w.x + nx * (r0 + dd), ey = w.y + ny * (r0 + dd), ez = w.z + nz * (r0 + dd);
        const seg = 9 + Math.floor(losuj() * 6);
        const pts = [];
        for (let q = 0; q <= seg; q++) {
          const u = q / seg, odch = Math.sin(u * Math.PI) * dd * 0.16;
          pts.push(sx + (ex - sx) * u + (losuj() - 0.5) * odch, sy + (ey - sy) * u + (losuj() - 0.5) * odch, sz + (ez - sz) * u + (losuj() - 0.5) * odch);
        }
        w.luki.push({ pts, jasn: 5 + 9 * losuj(), szer: 1.2 + 1.8 * losuj() });
      }
    }
    for (const l of w.luki) {
      const p = l.pts, mig = 0.77 + 0.22 * Math.sin(this.czas * 78 + l.jasn);
      const sila = this.nowe ? 0.68 * Math.min(1, (L.do - (this.czas - w.t0)) * 1.6) : 1;
      for (let q = 0; q + 5 < p.length; q += 3) e.swiatlo(p[q], p[q + 1], p[q + 2], p[q + 3], p[q + 4], p[q + 5], l.szer * 2,
        this.nowe ? 0.22 : 0.5, this.nowe ? 0.53 : 0.8, 1.0, l.jasn * mig * sila, 1);
    }
  }
}
