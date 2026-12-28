// ============================================================
// NOWA GRA — OBRAZ TARCZ NA STRONIE: lustro rdzenia (`ok.tarcza`, zdarzenia `fiz.walka.zd.tarcze`) → pule slotów w Core3D
// (warstwa tarcz 7, warstwa DIST; siatki w grupie okrętów). DWA WYGLĄDY (przełącznik w grze „Wygląd tarcz”, na żywo):
//  • „jak w starej grze” (domyślnie) — `PulaTarczDawnych3D` (`src/3d/shield/tarczaDawna3D.js`): symulacja płytek dawnej
//    puli na GPU (ciało miękkie, żar, fala, energia, pęknięcie z odłamkami, iskry ślizgające się po polu), poświata na
//    pancerzu, załamanie tła, tarcza pokazana (tryb TARCZE gracza), światła trafień i rozgrzanych miejsc — strojenie
//    i liczby dawnej gry (`shield3D.js`: `SHIELD_TUNING`, `HIT_LIGHT`, `BREAK_SPARKS`, `CRACKLE`);
//  • „uproszczony” — `ShieldPool3D` (`src/3d/shield/shieldPool3D.js`): stan płytki ze wzoru w wierzchołku, iskry z CPU.
// Obie pule dzielą geometrię płytek (bufor `tilesB`) i bity dziur przebicia; rekordy tarcz i sloty są wspólne.
//
// Slot dostaje tarcza OBUDZONA: trafienie w ostatnich `TARCZE_OBRAZ.budzenie` s, rozruch, gaszenie, pęknięcie (dopóki
// trwa animacja), tarcza pokazana; reszta pól nic nie kosztuje (tarcza w spoczynku niewidoczna). Pełna pula — wypierana
// tarcza obudzona najdawniej. Na slot co klatkę: poza ramy obrazu okrętu (`okr3d.obrazOkretu(ok).rama` — ta sama
// interpolacja co płyty) względem początku siatek (rama gracza), barwa z HP, stan pola, pęknięcie, bity dziur.
// Czas obrazu = czas gry strony (stoi w pauzie). Losowość obrazu — `prng` (`src/okrety-szkielet/stale.js`).
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { FX_DISTORT_LAYER } from '../../3d/fx/fxFrame.js';
import { oddajKopieCpu } from '../../3d/tsl/kopiaCpu.js';
import {
  ShieldPool3D, SLOTY_3D, SLOT_3D, TRAFIEN_SLOTU, TARCZE_3D_STROJENIE, BARWA_TARCZY, POJEMNOSC_3D
} from '../../3d/shield/shieldPool3D.js';
import {
  PulaTarczDawnych3D, SLOT_D, DAWNA_PODKROK, DAWNA_MAKS_PODKROKOW, DAWNA_POLE,
  SHIELD_SHATTER, SHIELD_HIT_CLASS, SHIELD_SPARK_CLASS, SHIELD_SPARK_COUNT_SCALE
} from '../../3d/shield/tarczaDawna3D.js';
import { PLYTKA_FLOAT } from '../../3d/shield/plytkiTarczy3D.js';
import { STAN_TARCZY, TARCZE, tarczaModelu, NAZWY_KLAS_TARCZY } from '../../okrety-szkielet/tarcze/tarcza.js';
import { ksztaltTarczy, normalnaPola, platPola, wzdluzPlata, PLAT_POLA } from '../../okrety-szkielet/tarcze/ksztalt.js';
import { ZD_TARCZA } from '../../okrety-szkielet/walka/walka.js';
import { prng } from '../../okrety-szkielet/stale.js';
import { fizykaNaGre, fizykaNaScene } from '../uklad.js';
import { rzutNaEkran } from '../kamera.js';
import { pekaTrwa, utworzPuleSlotow, przydzielSlot, zwolnijSlot, dziennikWyparc } from './sloty.js';

const S = STAN_TARCZY;
/** Warstwa tarcz Core3D (pass tarcz po passie gry, wspólna głębia). */
const WARSTWA_TARCZ = 7;

export const TARCZE_OBRAZ = {
  budzenie: 4.5,          // s — slot trzyma tarczę po ostatnim trafieniu (żar, fala, iskry gasną)
  // WYGLĄD UPROSZCZONY: promień klasy [j.] — połowa `SHIELD_HIT_CLASS`, energia żaru (energia klasy + na obrażenia) × `zarNaEnergie`
  promienKlasy: [10, 22, 55],
  zarNaEnergie: 2.2,
  // iskry na klasę: liczba, życie [s], prędkość × promień klasy [1/s], udział lotu od pola, żar
  iskry: [
    { n: [3, 6], zycie: [0.10, 0.22], v: [5, 11], lot: 0.35, zar: 0.8 },
    { n: [10, 16], zycie: [0.26, 0.52], v: [4, 9], lot: 0.25, zar: 1.0 },
    { n: [30, 50], zycie: [0.65, 1.35], v: [3, 7], lot: 0.2, zar: 1.35 }
  ],
  pylPekniecia: 90,       // iskier-pyłu przy pęknięciu (przy czole)
  // światła trafień (dawne HIT_LIGHT): życie [s], moc, zasięg [j.]
  swiatla: [{ zycie: 0.12, moc: 2.4, zasieg: 300 }, { zycie: 0.32, moc: 4.5, zasieg: 520 }, { zycie: 0.85, moc: 9.0, zasieg: 1050 }],
  swiatloPekniecia: { zycie: 0.45, moc: 6.5, zasieg: 1500 }
};

/**
 * WYGLĄD „JAK W STAREJ GRZE”: strojenie dawnej gry (`SHIELD_TUNING` w `src/3d/shield3D.js` — te same nazwy i wartości;
 * pęknięcie — `SHIELD_SHATTER`, pole pokazane — `DAWNA_POLE`). Konsola: `window.__gra.tarcze.dawne`.
 */
export const TARCZE_DAWNE = {
  waveSpeed: 900, damping: 1.6, stiffness: 9, coolTime: 2.6, threshold: 1.4, hullGlow: 1, diffusion: 1000, kick: 1, heat: 1,
  stress: 1, refraction: 1, lights: 1, sparks: 1, fronts: true,
  compute: true,         // narzędzia (pomiar): false — stan płytek i iskier zamrożony (bez dispatchy)
  showFade: 0.45,
  field: DAWNA_POLE,
  shatter: SHIELD_SHATTER,
  // dawne światła (`shield3D.js`: HIT_LIGHT, BREAK_SPARKS, CRACKLE, MAX_HOT)
  hitLight: {
    pd: { life: 0.12, power: 2.4, range: 300 }, main: { life: 0.32, power: 4.5, range: 520 }, special: { life: 0.85, power: 9.0, range: 1050 },
    break: { life: 0.45, power: 6.5, range: 1500 }, breakDome: { life: 0.6, power: 2.0, range: 1900 }
  },
  breakSparks: { count: 240, speed: [260, 1100], life: [0.3, 0.8], fly: 0.3, heat: 1.1, width: 2.6, spread: 1.1 },
  crackle: { count: 10, sparks: [16, 34], speed: [120, 520], life: [0.14, 0.38], jitter: 0.05 }
};
const MAX_HOT = 6;
const SLABE_POLE = 0.35;

/** Przełącznik w grze: wygląd tarcz (`naZywo` — obie pule rozgrzane, zmiana podmienia widoczność). */
export const WYGLAD_TARCZ = Object.freeze({ dawny: 'dawny', uproszczony: 'uproszczony' });

const _g = [0, 0];

/** Rekord tarczy okrętu po stronie obrazu (pamięć trafień i slotu). */
function nowyRekord(ok) {
  return { ok, slot: -1, epoka: 0, ostTraf: -1e9, ostPunkt: [0, 0, 0], maPunkt: false, traf: new Float64Array(TRAFIEN_SLOTU * 6), glowa: 0,
    stanPoprz: -1, pekT: -1, pekP: [0, 0, 0], pekKoniec: -1, werDziur: -1, budzonyT: -1e9, slotT: -1e9,
    gracz: false, naEkranie: true, rPx: 0, ekranKl: -1,
    // wygląd dawny
    resetMode: 0, epokaT: 0, frontSpeed: 1300, show: 0, rippleT: 0, sizeK: 1, meanR: 1,
    hot: Array.from({ length: MAX_HOT }, () => ({ on: false, x: 0, y: 0, z: 0, e: 0 })),
    crackles: Array.from({ length: 10 }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1 })) };
}

export class ObrazTarcz {
  constructor(ctx) {
    this.ctx = ctx;
    this.pula = new ShieldPool3D();
    this.dawna = new PulaTarczDawnych3D(this.pula.tilesB, this.pula.dziuryB);
    this.wyglad = WYGLAD_TARCZ.dawny;
    this.czas = 0;
    this._dt = 0;
    this.rek = new Map();          // okręt lustra → rekord
    this.P = utworzPuleSlotow(SLOTY_3D);   // przydział slotów (`sloty.js`)
    this.slotRek = this.P.slotRek;
    this._akt = new Int32Array(SLOTY_3D);
    this._epoka = new Int32Array(SLOTY_3D);
    this.los = prng(0x7a3c1);
    this._plat = new Float32Array(PLAT_POLA); this._luk = new Float64Array(3);   // kształt pola wokół trafienia (iskry)
    this.pokaz = true;
    this.stres = 0;
    // narzędzia (rozbicie kadru na warstwy wyglądu dawnego): ukryte warstwy — plytki, iskry, poswiata, czasza, dist
    this.ukryj = { plytki: false, iskry: false, poswiata: false, czasza: false, dist: false };
    this._ostZd = null;
    this._resetPending = false;
    this._acc = 0;
    this._nAkt = 0;
    this._iskryDo = -1;
    this._warm = false; this._cpuDrop = false;
    this.stat = { aktywne: 0, trafienia: 0, iskry: 0, pekniecia: 0, wyparte: 0, modele: 0, plytki: {}, sasiedzi: {}, klatkiZPassem: 0, klatkiBezPassu: 0,
      dispatchy: 0, pokazane: 0, przydzialy: 0 };
    const G = ctx.okr3d.grupa;
    for (const m of this.pula.siatki()) { Core3D.enableShield3D(m); G.add(m); }
    for (const m of this.dawna.siatkiTarcz()) { Core3D.enableShield3D(m); G.add(m); }
    for (const m of this.dawna.siatkiDist()) { m.layers.set(FX_DISTORT_LAYER); G.add(m); }
    this._siatkiWszystkie = [...this.pula.siatki(), ...this.dawna.siatkiTarcz(), ...this.dawna.siatkiDist()];
    this._t = [0, 0, 0]; this._n = [0, 0, 0]; this._te = [0, 0, 0];
    this._rzut = { x: 0, y: 0, glebia: 0, przed: false };
    this._klatkaNr = 0; this._cam = null;
  }

  /** Geometria płytek modeli z tarczą (raz, przed rozgrzewką), wpisy rozgrzewki i krok compute wyglądu dawnego. */
  start() {
    const fiz = this.ctx.fiz;
    for (const ok of fiz.okrety) this._model(ok);
    // modele z rejestru, których okrętów jeszcze nie ma (F6 dodaje w biegu) — przed rozgrzewką, żeby wgrać bufor raz
    for (const k of Object.keys(fiz.modele || {})) {
      if (!tarczaModelu(k)) continue;
      const K = ksztaltTarczy(fiz.modele[k]);
      if (K) this._modelK(K, k);
    }
    Core3D.warmup.add({ name: 'tarcze 3D (płytki, iskry)', objects: () => this.pula.siatki(), phase: 'loading', layer: WARSTWA_TARCZ, ortho: false, variant: WARIANT_INSTANCJI });
    Core3D.warmup.add({ name: 'tarcze dawne (płytki, poświata, czasza, iskry)', objects: () => this.dawna.siatkiTarcz(), phase: 'loading', layer: WARSTWA_TARCZ, ortho: false, variant: WARIANT_INSTANCJI });
    Core3D.warmup.add({ name: 'tarcze dawne (DIST)', objects: () => this.dawna.siatkiDist(), phase: 'loading', layer: FX_DISTORT_LAYER, ortho: false, variant: WARIANT_INSTANCJI });
    if (typeof Core3D.addFxStep === 'function') {
      this._krok = Core3D.addFxStep({
        name: 'tarcze dawne',
        update: (c) => this._dispatch(c.renderer),
        // pipeline'y compute powstają synchronicznie — rozgrzewka pustymi dispatchami (żaden slot nie żyje)
        warm: (c) => {
          const r = c.renderer, d = this.dawna;
          if (!r) return;
          d.zatwierdzZdarzenia(); d.zatwierdzIskry(0);
          r.compute(d.kReset); r.compute(d.group(2)); r.compute(d.kSparks);
          this._warm = true; this._cpuDrop = true;
        }
      });
    }
  }
  _modelK(K, klucz) {
    const w = this.pula.zarejestrujModel(K);
    if (w) {
      const sa = this.dawna.zarejestrujModel(K, w);
      this.stat.plytki[klucz] = { plytek: w.n, odstep: +w.h.toFixed(1) };
      if (sa) this.stat.sasiedzi[klucz] = { srednio: +sa.sredniaSasiadow.toFixed(2), maloSasiadow: sa.maloSasiadow };
      this.stat.modele = this.pula.nModeli;
    }
    return w;
  }
  _model(ok) {
    // kształt z danych modelu (ten sam obiekt co `T.K` — pamięć po mapie), BEZ budowy tarczy w lustrze: tarczę lustra
    // tworzy migawka, gdy worker ją ma (rdzeń buduje pola dopiero przy włączonych tarczach sceny)
    return tarczaModelu(ok.d.klucz) ? this._modelK(ksztaltTarczy(ok.d), ok.d.klucz) : null;
  }
  _rekord(ok) {
    let r = this.rek.get(ok);
    if (!r) { r = nowyRekord(ok); this.rek.set(ok, r); this._rozmiar(r, ok); }
    return r;
  }
  _rozmiar(r, ok) {
    const K = ksztaltTarczy(ok.d);
    if (!K) return;
    // dawne sizeK = clamp(maxR obrysu / 900, 0,35, 1,2) — obrys płaski: połowa długości (z odstępem pola)
    const maxR = Math.max(K.e[0], K.e[1]);
    r.sizeK = Math.max(0.35, Math.min(1.2 * (ok.d.oczko || 1), maxR / 900));      // superkapitał: fala trzy razy większa, jak on sam
    r.meanR = (K.e[0] + K.e[1]) * 0.5;
  }
  get dawny() { return this.wyglad === WYGLAD_TARCZ.dawny; }

  /** Wygląd tarcz (przełącznik w grze, na żywo): 'dawny' | 'uproszczony'. */
  ustawWyglad(v) {
    const nowy = v === WYGLAD_TARCZ.uproszczony ? WYGLAD_TARCZ.uproszczony : WYGLAD_TARCZ.dawny;
    if (nowy === this.wyglad) return;
    this.wyglad = nowy;
    // stan płytek dawnej puli od nowa w zajętych slotach (bez śladów sprzed przełączenia)
    for (let s = 0; s < SLOTY_3D; s++) { const r = this.slotRek[s]; if (r) { r.resetMode = 1; this._resetPending = true; } }
  }

  /**
   * Po kroku fizyki: zdarzenia trafień pola (lustro `walka.zd.tarcze`) → rekordy, zdarzenia płytek, iskry, światła. Każdy
   * pakiet walki raz (`zd` to nowy obiekt na pakiet) — `klatka` łapie też pakiety z wyników rozkazów (strzał testowy).
   */
  poKroku() {
    const W = this.ctx.fiz.walka, zd = W && W.zd;
    if (!zd || zd === this._ostZd) return;
    this._ostZd = zd;
    if (!zd.nTarcz) return;
    const Z = zd.tarcze;
    for (let k = 0; k < zd.nTarcz; k++) {
      const o = k * ZD_TARCZA;
      const ok = W.okretId(Z[o]);
      if (!ok || !ok.tarcza) continue;
      this._trafienie(ok, Z, o);
    }
  }

  _trafienie(ok, Z, o) {
    const r = this._rekord(ok), x = Z[o + 1], y = Z[o + 2], z = Z[o + 3], obr = Z[o + 7], kl = Math.max(0, Math.min(2, Z[o + 8] | 0));
    const K = TARCZE.klasy[kl];
    const E = Math.min(2.0, Math.max(0.05, (K.e + K.eNaObr * obr) * TARCZE_OBRAZ.zarNaEnergie));
    const t = r.traf, i = r.glowa * 6;
    t[i] = x; t[i + 1] = y; t[i + 2] = z; t[i + 3] = this.czas; t[i + 4] = TARCZE_OBRAZ.promienKlasy[kl]; t[i + 5] = E;
    r.glowa = (r.glowa + 1) % TRAFIEN_SLOTU;
    r.ostTraf = this.czas; r.ostPunkt[0] = x; r.ostPunkt[1] = y; r.ostPunkt[2] = z; r.maPunkt = true;
    this.stat.trafienia++;
    if (this._przydziel(r) < 0) return;
    const nx = Z[o + 4], ny = Z[o + 5], nz = Z[o + 6];
    if (this.dawny) { this._trafienieDawne(ok, r, x, y, z, nx, ny, nz, obr, NAZWY_KLAS_TARCZY[kl], Z[o + 11], Z[o + 12], Z[o + 13]); return; }
    // iskry ślizgające się po polu: kierunki styczne do normalnej, rozrzut z klasy
    const I = TARCZE_OBRAZ.iskry[kl], L = this.los;
    const n = Math.round((I.n[0] + (I.n[1] - I.n[0]) * L()) * TARCZE_3D_STROJENIE.iskry);
    const R = TARCZE_OBRAZ.promienKlasy[kl], A = this._luk;
    const P = platPola(ok.tarcza.K, x, y, z, nx, ny, nz, Math.max(60, R * I.v[1] * I.zycie[1]), this._plat);
    for (let s = 0; s < n; s++) {
      let dx = L() * 2 - 1, dy = L() * 2 - 1, dz = L() * 2 - 1;
      const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const v = R * (I.v[0] + (I.v[1] - I.v[0]) * L());
      const vl = v * I.lot * L();
      const zycie = I.zycie[0] + (I.zycie[1] - I.zycie[0]) * L() * L();
      // opad pola w kierunku iskry, dopasowany na końcu jej drogi (g = v · t → a · g² = opad · t²)
      wzdluzPlata(P, dx, dy, dz, A);
      const g = Math.min(A[0], v * zycie), op = -(A[1] + A[2] * g * g) * v * v;
      this.pula.dodajIskre(x, y, z, dx / l * v + nx * vl, dy / l * v + ny * vl, dz / l * v + nz * vl, this.czas,
        zycie, r.slot, r.epoka, I.zar * (0.8 + 0.4 * L()), 0.7 + 0.7 * L(), nx * op, ny * op, nz * op, A[0] / v);
      this.stat.iskry++;
    }
    // światło trafienia w punkcie świata (barwa pola z HP)
    const S3 = TARCZE_OBRAZ.swiatla[kl];
    this._swiatlo(Z[o + 11], Z[o + 12], Z[o + 13], Z[o + 14], S3.moc * (0.8 + 0.2 * Math.min(2, obr / 150)), S3.zasieg, S3.zycie);
  }

  /** Trafienie w wyglądzie dawnym (dawne `hitEvent` + `flash`): zdarzenie płytek, żar w punkcie, iskry klasy, światło. */
  _trafienieDawne(ok, r, x, y, z, nx, ny, nz, dmg, cls, wx, wy, wz) {
    const T = ok.tarcza, D = TARCZE_DAWNE, k = SHIELD_HIT_CLASS[cls] || SHIELD_HIT_CLASS.main;
    const radius = k.radius * r.sizeK * (0.85 + 0.15 * Math.min(2, dmg / 150));
    const life = T.max > 0 ? Math.max(0, Math.min(1, T.val / T.max)) : 0;
    const lowPower = Math.max(0, Math.min(1, (SLABE_POLE - life) / SLABE_POLE));
    const weak = 1 - 0.5 * lowPower;
    const energy = k.energy + k.energyPerDmg * dmg;
    this.dawna.zdarzenie(r.slot, x, y, z, radius, -(k.impulse + k.impulsePerDmg * dmg) * weak, energy, 0);
    this._dodajZar(r, x, y, z, energy);
    // iskry klasy: prędkość × promień w miejscu trafienia zmieszany ze średnim promieniem pola (jak dawne)
    const sk = SHIELD_SPARK_CLASS[cls] || SHIELD_SPARK_CLASS.main, L = this.los, Kk = T.K;
    const dxc = x - Kk.c[0], dyc = y - Kk.c[1], dzc = z - Kk.c[2];
    const R = Math.sqrt(dxc * dxc + dyc * dyc + dzc * dzc) * 0.7 + r.meanR * 0.3;
    const power = Math.max(0.2, Math.min(2.0, 0.25 + dmg / 260));
    const count = (sk.count[0] + L() * (sk.count[1] - sk.count[0])) * SHIELD_SPARK_COUNT_SCALE * (0.62 + 0.38 * power);
    this._iskry(r, x + nx * 2, y + ny * 2, z + nz * 2, nx, ny, nz, count,
      sk.speed[0] * R * (0.7 + 0.3 * power), sk.speed[1] * R * (0.7 + 0.3 * power), sk.life[0] * 1.6, sk.life[1] * 1.8, sk.fly, sk.heat, 2.4 + 1.6 * power, 0.9);
    const h = D.hitLight[cls] || D.hitLight.main;
    const boost = (0.8 + 0.2 * Math.min(2, dmg / 150)) * r.sizeK * D.lights;
    this._swiatlo(wx, wy, wz, life, h.power * boost, h.range * r.sizeK, h.life);
  }

  _iskry(r, x, y, z, nx, ny, nz, count, vmin, vmax, lmin, lmax, fly, heat, width, spread) {
    if (r.slot < 0 || !(TARCZE_DAWNE.sparks > 0)) return;
    const n = this.dawna.iskry(r.slot, x, y, z, nx, ny, nz, count * TARCZE_DAWNE.sparks, vmin, vmax, lmin, lmax, fly, heat, width, spread,
      this.czas + lmax + 0.1);
    if (n > 0) { this.stat.iskry += n; if (this.czas + lmax + 0.1 > this._iskryDo) this._iskryDo = this.czas + lmax + 0.1; }
  }

  // energia w pobliżu (90 j. — skala dawna × sizeK) dokłada się do gorącego punktu (światło co klatkę)
  _dodajZar(r, x, y, z, e) {
    let wolny = null, slaby = null;
    const R2 = 8100 * r.sizeK * r.sizeK;
    for (const h of r.hot) {
      if (!h.on) { if (!wolny) wolny = h; continue; }
      const dx = h.x - x, dy = h.y - y, dz = h.z - z;
      if (dx * dx + dy * dy + dz * dz < R2) {
        const w = e / (h.e + e);
        h.x += (x - h.x) * w; h.y += (y - h.y) * w; h.z += (z - h.z) * w;
        h.e = Math.min(6, h.e + e);
        return;
      }
      if (!slaby || h.e < slaby.e) slaby = h;
    }
    const h = wolny || slaby;
    h.on = true; h.x = x; h.y = y; h.z = z; h.e = e;
  }

  _swiatlo(wx, wy, wz, hp, moc, zasieg, zycie) {
    const fl = Core3D.fx?.lights;
    if (!fl) return;
    const h = Math.max(0, Math.min(1, hp)), c = BARWA_TARCZY;
    const rr = 1.0 + (c.r - 1.0) * h, gg = 0.08 + (c.g - 0.08) * h, bb = 0.04 + (c.b - 0.04) * h;
    fizykaNaGre(this.ctx.u, wx, wy, _g);
    fl.flash(_g[0], _g[1], rr * 0.6 + 0.4, gg * 0.6 + 0.4, bb * 0.6 + 0.4, moc, zasieg, zycie, 2, 0, wz);
  }

  /**
   * Slot dla rekordu → numer albo −1 (dawne priorytety — `sloty.js`: w kadrze i ≥ 9 px, ≤ 3 przydziały na klatkę, wyparcie
   * najlżejszej z zapasem × 1,5, gracz i pole pokazane pierwsze, świeżo obudzone i pękające chronione). `wymus` —
   * pęknięcie (poza limitem i zapasem, ale tylko w kadrze). `obudz` — prawdziwe obudzenie (trafienie, przejście stanu,
   * pole pokazane): `budzonyT` = teraz PRZED wyborem; pętla budzenia tarczy już obudzonej podaje false — inaczej kandydat
   * miał zawsze wiek 0 i ważył kilka razy więcej niż tarcze w slotach (wypieranie w kółko po ustaniu ostrzału).
   */
  _przydziel(r, wymus = false, obudz = true) {
    if (r.slot >= 0) { if (obudz) r.budzonyT = this.czas; return r.slot; }
    this._ekran(r);
    // przydział i wyparcie — prawdziwa ścieżka w czystym `sloty.js` (testy); tu tylko skutki na GPU i w rekordzie
    const s = przydzielSlot(this.P, r, this.czas, wymus, obudz);
    if (s < 0) return -1;
    if (this.P.wyparty) this._poZwolnieniu(s);
    r.epoka = ++this._epoka[s];
    r.epokaT = this.czas;
    r.werDziur = -1;
    // stan płytek dawnej puli od nowa; w rozruchu siatka odrasta za czołem
    const T = r.ok.tarcza;
    r.resetMode = T && T.stan === S.ROZRUCH ? 2 : 1;
    this._resetPending = true;
    for (const h of r.hot) h.on = false;
    return s;
  }
  /**
   * Tarcza na ekranie (kamera ostatniej klatki): `rPx` — promień pola [px CSS], `naEkranie` — kula pola przecina kadr. Raz na
   * klatkę na rekord (`ekranKl`); bez kamery (testy, pierwsza klatka) — na ekranie.
   */
  _ekran(r) {
    if (r.ekranKl === this._klatkaNr) return;
    r.ekranKl = this._klatkaNr;
    const c = this._cam, ok = r.ok, T = ok.tarcza;
    r.gracz = ok === this.ctx.fiz.gracz;
    if (!c || !c.przod || !T) { r.naEkranie = true; r.rPx = 1e4; return; }
    const ob = this.ctx.okr3d.obrazOkretu(ok);
    if (!ob || !ob.okret) { r.naEkranie = false; r.rPx = 0; return; }
    const K = T.K, R = ob.rama.R, P = ob.rama.pos, c0 = K.c;
    const x = P[0] + R[0] * c0[0] + R[1] * c0[1] + R[2] * c0[2], y = P[1] + R[3] * c0[0] + R[4] * c0[1] + R[5] * c0[2];
    const z = P[2] + R[6] * c0[0] + R[7] * c0[1] + R[8] * c0[2];
    const Rk = Math.max(K.e[0], K.e[1], K.e[2]) * K.maxR;
    fizykaNaScene(this.ctx.u, x, y, z, this._te);
    const e = rzutNaEkran(c, this._te[0], this._te[1], this._te[2], this._rzut);
    if (!(e.glebia > Rk)) { r.naEkranie = e.glebia > -Rk; r.rPx = r.naEkranie ? 1e4 : 0; return; }
    r.rPx = Rk * (c.viewH / 2) / (e.glebia * Math.tan(c.fov * Math.PI / 360));
    r.naEkranie = e.x + r.rPx >= 0 && e.x - r.rPx <= c.viewW && e.y + r.rPx >= 0 && e.y - r.rPx <= c.viewH;
  }
  _zwolnij(r) {
    const s = zwolnijSlot(this.P, r);
    if (s >= 0) this._poZwolnieniu(s);
  }
  _poZwolnieniu(s) {
    this.dawna.slotVec(s, SLOT_D.GEOM).w = 0;
    this.dawna.slotVec(s, SLOT_D.FLAGS).w = 0;
  }

  /** Klatka obrazu: czas, obudzenie i zwolnienie slotów, bloki slotów, iskry; dtGry — czas gry klatki (0 w pauzie). */
  klatka(dtGry, cam = null) {
    this._cam = cam;
    this._klatkaNr = (this._klatkaNr || 0) + 1;
    const dt = Math.max(0, dtGry || 0);
    this._dt = Math.min(0.1, dt);
    this.czas += dt;
    const ctx = this.ctx, fiz = ctx.fiz, pula = this.pula, U = pula.U, dawny = this.dawny;
    this.poKroku();       // pakiet z wyniku rozkazu (strzał testowy) — bez haka kroku
    U.czas.value = this.czas;
    pula.przepiszStrojenie();
    // początek siatek = rama obrazu gracza (małe liczby przy graczu)
    const og = fiz.gracz ? ctx.okr3d.obrazOkretu(fiz.gracz) : null;
    const P0 = og && og.okret ? og.rama.pos : null;
    const px = P0 ? P0[0] : 0, py = P0 ? P0[1] : 0, pz = P0 ? P0[2] : 0;
    for (const m of this._siatkiWszystkie) m.position.set(px, py, pz);
    // stan tarcz z lustra: przejścia stanów (pęknięcie, rozruch), pokazanie (tryb TARCZE), budzenie
    const fade = this._dt / Math.max(0.05, TARCZE_DAWNE.showFade);
    for (const ok of fiz.okrety) {
      const T = ok.tarcza;
      if (!T) continue;
      const r = this._rekord(ok);
      if (T.stan !== r.stanPoprz) {
        if (T.stan === S.PEKANIE && r.stanPoprz !== -1) this._pekniecie(ok, T, r);
        if (T.stan === S.ROZRUCH) { r.budzonyT = this.czas; r.pekT = -1; }
        if (T.stan === S.GASZENIE) r.budzonyT = this.czas;
        r.stanPoprz = T.stan;
      }
      const showOn = dawny && !!T.pokaz && T.wl && (T.stan === S.AKTYWNA || T.stan === S.ROZRUCH);
      r.show = showOn ? Math.min(1, r.show + fade) : Math.max(0, r.show - fade);
      const przejscie = T.stan === S.ROZRUCH || T.stan === S.GASZENIE || T.stan === S.PEKANIE;
      const pekanie = pekaTrwa(r, this.czas);
      const obudzona = przejscie || pekanie || r.show > 0 || this.czas - r.ostTraf < TARCZE_OBRAZ.budzenie;
      this._ekran(r);
      // obudzona tarcza w kadrze bierze slot (budzenie z przejść i pola pokazanego — bez przesuwania `budzonyT` co klatkę);
      // spokój albo zejście z kadru (poza pęknięciem) oddaje slot
      if (obudzona && r.slot < 0) this._przydziel(r, false, false);   // obudzenie liczą trafienia i zmiany stanu (wyżej)
      else if (r.slot >= 0 && (!obudzona || (!r.naEkranie && !pekanie))) this._zwolnij(r);
    }
    // bloki slotów
    let n = 0, pokazane = 0;
    for (let s = 0; s < SLOTY_3D; s++) {
      const r = this.slotRek[s];
      if (!r) continue;
      const ok = r.ok, T = ok.tarcza, ob = ctx.okr3d.obrazOkretu(ok), w = T ? pula.modele.get(T.K) : null;
      if (!T || !ob || !ob.okret || !w) { this._zwolnij(r); continue; }
      this._akt[n++] = s;
      this._blokSlotu(s, r, ok, T, ob.rama, w, px, py, pz);
      if (dawny) {
        this._blokDawny(s, r, T, ob.rama, w, px, py, pz);
        if (r.show > 0) { pokazane++; this._zmarszczki(r, w); }
        this._trzaski(r, w);
        this._zarSwiatla(r, ob.rama);
      }
    }
    if (!this.pokaz) n = 0;    // A/B kosztu obrazu (narzędzia: `__gra.tarcze.widoczne(false)`) — rdzeń bez zmian
    // łuk żywych iskier (rysunek i kernel tylko po nim — po zawinięciu pierścienia nie cała pula)
    const lukIskier = dawny ? this.dawna.zakresIskier(this.czas) : 0;
    const iskryDawne = dawny && n > 0 && lukIskier > 0;
    if (dawny) {
      pula.ustawAktywne(this._akt, 0);
      pula.wyslijIskry(false, this.czas);
      this.dawna.ustawAktywne(this._akt, n, pokazane > 0);
      this.dawna.sparkMesh.visible = iskryDawne;
      this.dawna.distMesh.visible = n > 0 && TARCZE_DAWNE.refraction > 0;
      this.dawna.fieldDistMesh.visible = this.dawna.fieldDistMesh.visible && TARCZE_DAWNE.refraction > 0 && DAWNA_POLE.lens > 0;
      this.dawna.glowMesh.visible = n > 0 && TARCZE_DAWNE.hullGlow > 0;
      const u = this.ukryj, d = this.dawna;
      if (u.plytki) d.mesh.visible = false;
      if (u.iskry) d.sparkMesh.visible = false;
      if (u.poswiata) d.glowMesh.visible = false;
      if (u.czasza) d.fieldMesh.visible = false;
      if (u.dist) { d.distMesh.visible = false; d.fieldDistMesh.visible = false; }
    } else {
      this.dawna.ustawAktywne(this._akt, 0, false);
      this.dawna.sparkMesh.visible = false;
      pula.ustawAktywne(this._akt, n);
      pula.wyslijIskry(this.pokaz, this.czas);
    }
    this._nAkt = n;
    this.stat.aktywne = n; this.stat.pokazane = pokazane;
    // pass tarcz tylko z zawartością (płytki obudzonych tarcz albo żywe iskry); w spoczynku Core3D go pomija
    const pass = n > 0 || (dawny ? iskryDawne : pula.iskryMesh.visible);
    Core3D.setShieldLayerActive(pass);
    if (pass) this.stat.klatkiZPassem++; else this.stat.klatkiBezPassu++;
    if (this.stres > 0) this._stres(dtGry);
    this.P.przydzialyKlatki = 0;   // budżet przydziałów: zdarzenia następnego kroku (poKroku) i następna klatka
  }

  /** Krok Core3D.fx (przed passami): compute wyglądu dawnego — zdarzenia, podkroki, stany, wygląd, iskry. */
  _dispatch(renderer) {
    const d = this.dawna;
    if (!renderer) return;
    if (this._cpuDrop && this._warm && oddajKopieCpu(renderer, d.gpuOnlyBuffers) === 0) this._cpuDrop = false;
    const n = this._nAkt;
    // kernele tylko po wątkach aktywnych slotów (lista aktywnych — `ustawAktywne` w tej klatce); zerowanie dotyczy tylko slotów
    // z tej listy (nowy przydział), więc bez aktywnych slotów czeka do najbliższej klatki z nimi
    if (!this.dawny || n === 0 || !TARCZE_DAWNE.compute) { d.zatwierdzZdarzenia(); d.zatwierdzIskry(0); return; }
    const watki = n * POJEMNOSC_3D;
    const T = TARCZE_DAWNE, U = d.U, h = DAWNA_PODKROK;
    U.time.value = this.czas;
    U.dt.value = this._dt;
    U.h.value = h;
    U.heatK.value = Math.exp(-h / Math.max(0.05, T.coolTime * 0.5));
    U.stressK.value = Math.exp(-h / 0.22);
    U.eCoolK.value = Math.exp(-h / Math.max(0.05, T.coolTime));
    U.kick.value = T.kick;
    U.heatPeak.value = 3.2 * T.heat;
    U.stressGain.value = 1.2 * T.stress;
    U.frontGlow.value = T.fronts ? 1 : 0;
    U.refr.value = T.refraction;
    U.hullGlow.value = T.hullGlow;
    const F = T.field;
    U.fieldA.value.set(F.limb, F.limbWidth, F.limbPx, F.rim);
    U.fieldB.value.set(F.lattice, F.flow, F.twinkle, F.sheen);
    U.fieldC.value.set(F.lens, F.hullTint, F.flowSpeed, F.shimmer);
    const SH = T.shatter;
    U.shatV.value.set(SH.kickNear, SH.kickRadius, SH.drift, SH.jitter);
    U.shatL.value.set(SH.shardLife[0], SH.shardLife[1], SH.dustLife[0], SH.dustLife[1]);
    U.shatD.value.set(SH.drag, SH.spin, SH.dustSpeed, 0);
    U.shatC.value.set(SH.crack, SH.crackRadial, SH.shardFrac, SH.power);
    // JEDNO `renderer.compute` na klatkę (zerowanie, zdarzenia, podkroki, stany, wygląd, iskry): każde wywołanie to osobny
    // przebieg compute i wysyłka do kolejki — trzy wywołania kosztowały ~0,5 ms GPU stałego narzutu przy jednej tarczy.
    // Liczba wątków kerneli płytek = aktywne sloty × CAP (`count` węzła — three liczy dispatch przy zmianie), iskry — łuk żywych w pierścieniu (`zakresIskier`).
    const L = this._lista || (this._lista = []);
    L.length = 0;
    for (const k of d.kernels) if (k !== d.kSparks) k.count = watki;
    const reset = this._resetPending;
    if (reset) {
      for (let s = 0; s < SLOTY_3D; s++) { const r = this.slotRek[s]; d.slotVec(s, SLOT_D.FLAGS).w = r ? r.resetMode : 0; }
      L.push(d.kReset);
    }
    this._acc += this._dt;
    let pary = Math.floor(this._acc / (2 * h));
    const maks = DAWNA_MAKS_PODKROKOW / 2;
    if (pary > maks) { pary = maks; this._acc = 0; } else this._acc -= pary * 2 * h;
    d.zatwierdzZdarzenia();
    const G = d.group(pary * 2);
    for (let i = 0; i < G.length; i++) L.push(G[i]);
    // łuk od nowa tuż przed dispatchem: zgłoszenia po klatce (stres narzędzi) też dostają wątki w tej klatce
    if (d.zakresIskier(this.czas) > 0) { d.zatwierdzIskry(Math.floor(this.los() * 1e6)); L.push(d.kSparks); }
    else d.zatwierdzIskry(0);
    renderer.compute(L);
    this.stat.dispatchy++;
    if (reset) {
      // FLAGS.w poszło w tym wywołaniu; w następnej klatce zero (inne kernele go nie czytają)
      for (let s = 0; s < SLOTY_3D; s++) { d.slotVec(s, SLOT_D.FLAGS).w = 0; const r = this.slotRek[s]; if (r) r.resetMode = 0; }
      this._resetPending = false;
    }
    if (T.refraction > 0) Core3D.setDistortLayerActive(true);
  }

  /**
   * STRES (narzędzia — pomiar GPU przy pełnej puli): sztuczne trafienia TYLKO W OBRAZIE (rdzeń nic nie wie) w `n` okrętów
   * z tarczą, co ~0,12 s w losową płytkę — tarcze stale obudzone, płytki z energią, iskry. 0 — wyłączone.
   */
  _stres(dt) {
    this._stresT = (this._stresT || 0) - Math.max(0, dt || 0);
    if (this._stresT > 0) return;
    const fiz = this.ctx.fiz;
    // ROZŁOŻONY (`stresNaSek` > 0): po kolei jedno trafienie co 1 / naSek s w kolejny z `stres` okrętów — ogień rozłożony
    // w czasie (każda tarcza trafiana co n / naSek s); bez — wszystkie `stres` okrętów naraz co 0,12 s
    if (this.stresNaSek > 0) {
      this._stresT += 1 / this.stresNaSek;
      if (this._stresT < 0) this._stresT = 0;
      let k = 0;
      const cel = (this._stresI = ((this._stresI || 0) + 1) % Math.max(1, this.stres));
      for (const ok of fiz.okrety) {
        if (!ok.tarcza || !this.pula.modele.get(ok.tarcza.K)) continue;
        if (k++ === cel) { this._stresTraf(ok); break; }
      }
      return;
    }
    this._stresT = 0.12;
    let k = 0;
    for (const ok of fiz.okrety) {
      if (k >= this.stres) break;
      if (this._stresTraf(ok)) k++;
    }
  }
  _stresTraf(ok) {
    const Z = this._stresZ || (this._stresZ = new Float64Array(16)), L = this.los;
    const T = ok.tarcza, w = T ? this.pula.modele.get(T.K) : null, ob = this.ctx.okr3d.obrazOkretu(ok);
    if (!w || !ob || !ob.okret) return false;
    const D = this.pula.tilesB.value.array, o = (w.indeks * POJEMNOSC_3D + Math.floor(L() * w.n)) * PLYTKA_FLOAT;
    const R = ob.rama.R, P = ob.rama.pos, x = D[o], y = D[o + 1], z = D[o + 2];
    Z[0] = ok.id; Z[1] = x; Z[2] = y; Z[3] = z; Z[4] = D[o + 4]; Z[5] = D[o + 5]; Z[6] = D[o + 6];
    Z[7] = this.stresCiezkie || L() < 0.15 ? 450 : 10; Z[8] = Z[7] > 150 ? 2 : 1; Z[9] = 0; Z[10] = -1;
    Z[11] = P[0] + R[0] * x + R[1] * y + R[2] * z; Z[12] = P[1] + R[3] * x + R[4] * y + R[5] * z; Z[13] = P[2] + R[6] * x + R[7] * y + R[8] * z;
    Z[14] = T.max > 0 ? T.val / T.max : 1; Z[15] = -1;
    this._trafienie(ok, Z, 0);
    return true;
  }

  /** Narzędzia (pomiar GPU): pęknięcie TYLKO W OBRAZIE `n` tarcz naraz (rdzeń bez zmian) — czoło, odłamki, iskry, trzaski. */
  pekniecieObrazu(n) {
    let k = 0;
    for (const ok of this.ctx.fiz.okrety) {
      if (k >= n) break;
      const T = ok.tarcza;
      if (!T || !this.pula.modele.get(T.K)) continue;
      this._pekniecie(ok, T, this._rekord(ok));
      k++;
    }
    return k;
  }

  _blokSlotu(s, r, ok, T, rama, w, px, py, pz) {
    const p = this.pula, R = rama.R;
    p.slotVec(s, SLOT_3D.POS).set(rama.pos[0] - px, rama.pos[1] - py, rama.pos[2] - pz, w.indeks);
    p.slotVec(s, SLOT_3D.R0).set(R[0], R[1], R[2], 0);
    p.slotVec(s, SLOT_3D.R1).set(R[3], R[4], R[5], 0);
    p.slotVec(s, SLOT_3D.R2).set(R[6], R[7], R[8], 0);
    const hp = T.max > 0 ? Math.max(0, Math.min(1, T.val / T.max)) : 0;
    p.slotVec(s, SLOT_3D.LOOK).set(BARWA_TARCZY.r, BARWA_TARCZY.g, BARWA_TARCZY.b, hp);
    const tryb = T.stan === S.ROZRUCH ? 1 : T.stan === S.GASZENIE ? 2 : T.stan === S.WYL && r.pekT < 0 ? 2 : 0;
    const postep = T.stan === S.WYL ? 0 : T.postep;
    const slabe = hp < TARCZE.slabe && T.stan === S.AKTYWNA ? (TARCZE.slabe - hp) / TARCZE.slabe : 0;
    p.slotVec(s, SLOT_3D.STAN).set(postep, tryb, slabe, r.epoka);
    p.slotVec(s, SLOT_3D.SHAT).set(r.pekP[0], r.pekP[1], r.pekP[2], r.pekT >= 0 ? r.pekT : -1);
    p.slotVec(s, SLOT_3D.MISC).set(w.h, T.K.odstep, w.n, 0);
    // trafienia (pierścień rekordu; puste — energia 0)
    const t = r.traf;
    for (let i = 0; i < TRAFIEN_SLOTU; i++) {
      const o = i * 6;
      p.trafVec(s, i, 0).set(t[o], t[o + 1], t[o + 2], t[o + 3]);
      p.trafVec(s, i, 1).set(t[o + 4], t[o + 5], 0, 0);
    }
    if (r.werDziur !== T.wersjaDziur) { r.werDziur = T.wersjaDziur; p.ustawDziury(s, T.nDziur ? T.dziury : null); }
  }

  /** Blok slotu dawnej puli (dawne `writeSlotStatic` + `writeSlotFrame`). */
  _blokDawny(s, r, T, rama, w, px, py, pz) {
    const d = this.dawna, R = rama.R, D = TARCZE_DAWNE, K = T.K, h = DAWNA_PODKROK, cell = w.h;
    d.slotVec(s, SLOT_D.POS).set(rama.pos[0] - px, rama.pos[1] - py, rama.pos[2] - pz, w.indeks);
    d.slotVec(s, SLOT_D.R0).set(R[0], R[1], R[2], 0);
    d.slotVec(s, SLOT_D.R1).set(R[3], R[4], R[5], 0);
    d.slotVec(s, SLOT_D.R2).set(R[6], R[7], R[8], 0);
    const life = T.max > 0 ? Math.max(0, Math.min(1, T.val / T.max)) : 0;
    d.slotVec(s, SLOT_D.LOOK).set(BARWA_TARCZY.r, BARWA_TARCZY.g, BARWA_TARCZY.b, life);
    d.slotVec(s, SLOT_D.GEOM).set(cell, 0, 0, 1);
    // ciało miękkie i fala: prędkość fali w siatce ≈ fala pola (warunek CFL), rozpływ energii × rozmiar² (dawne)
    const cSoft = Math.min(D.waveSpeed, 0.15 * cell / h), k = cSoft / (0.642 * cell);
    d.slotVec(s, SLOT_D.SOFT).set(k * k, Math.exp(-4 * h), Math.exp(-h / 1.1), Math.exp(-h / 0.5));
    const diff = D.diffusion * r.sizeK * r.sizeK;
    d.slotVec(s, SLOT_D.SOFT2).set(0.1 * cell, 0.46 * cell, Math.min(0.2, 4 * 400 * h / (cell * cell)), Math.min(0.15, diff * h * (2 / 3) / (cell * cell)));
    const cWave = Math.min(D.waveSpeed, 0.45 * cell / h);
    // |h| maks.: dawne 0,32 × wysokość czaszy, czyli grubości pola nad kadłubem — w 3D pole stoi odstęp nad kadłubem (większa
    // fala zanurzałaby płytki w pancerz), więc ta sama proporcja: 0,32 × odstęp
    d.slotVec(s, SLOT_D.WAVE).set(cWave * cWave, D.damping, D.stiffness, K.odstep * 0.32);
    const shOn = r.pekT >= 0 && this.czas < r.pekKoniec;
    // po końcu pęknięcia chwila −1: rysy krawędzi (6 haszy w wierzchołku) liczą się tylko w trakcie pęknięcia
    d.slotVec(s, SLOT_D.SHAT).set(r.pekP[0], r.pekP[1], r.pekP[2], shOn ? r.pekT : -1);
    d.slotVec(s, SLOT_D.SHATK).set(r.frontSpeed, D.shatter.lag, D.shatter.lead, shOn ? 1 : 0);
    const st = T.stan, akt = st === S.AKTYWNA || st === S.ROZRUCH, sweep = st === S.ROZRUCH || st === S.GASZENIE;
    d.slotVec(s, SLOT_D.FLAGS).set(akt && T.wl ? 1 : 0, sweep ? T.postep * 1.2 : -1, st === S.ROZRUCH ? 1300 : -1700, 0);
    const lowPower = akt ? Math.max(0, Math.min(1, (SLABE_POLE - life) / SLABE_POLE)) : 0;
    d.slotVec(s, SLOT_D.MISC).set(r.epokaT, w.n, r.meanR, lowPower);
    const tw = (T.twardosc || 1) * (T.postawa ? TARCZE.postawa.twardosc : 1);
    d.slotVec(s, SLOT_D.HARD).set(Math.max(0.05, D.threshold) * tw, shOn ? 1 : 0, r.show, 0);
    d.slotVec(s, SLOT_D.CEN).set(K.c[0], K.c[1], K.c[2], 0);
    d.slotVec(s, SLOT_D.EXT).set(K.e[0], K.e[1], K.e[2], K.odstep);
    if (r.werDziur !== T.wersjaDziur) { r.werDziur = T.wersjaDziur; this.pula.ustawDziury(s, T.nDziur ? T.dziury : null); }
  }

  /** Zmarszczki pokazanej tarczy (dawne `emitRipples`): słabe impulsy samej fali w losowych płytkach. */
  _zmarszczki(r, w) {
    const F = DAWNA_POLE, d = this.dawna;
    if (!(F.ripple > 0) || !(F.rippleRate > 0) || r.show < 0.5) return;
    r.rippleT -= this._dt;
    const k0 = F.ripple * r.show * (1 + 1.5 * d.slotVec(r.slot, SLOT_D.MISC).w);
    const D = this.pula.tilesB.value.array, L = this.los;
    let n = 0;
    while (r.rippleT <= 0 && n < 3 && d.zdarzenWolnych > 16) {
      r.rippleT += (0.06 + 0.16 * L()) / F.rippleRate;
      const o = (w.indeks * POJEMNOSC_3D + Math.floor(L() * w.n)) * PLYTKA_FLOAT;
      d.zdarzenie(r.slot, D[o], D[o + 1], D[o + 2], w.h * (2.2 + 2.0 * L()), -(25 + 35 * L()) * k0, 0, 1);
      n++;
    }
    if (r.rippleT < -0.5) r.rippleT = 0;
  }

  /** Trzaski pęknięcia (dawne `emitCrackles`): losowe płytki sypią iskrami, gdy dojdzie do nich czoło. */
  _trzaski(r) {
    const C = TARCZE_DAWNE.crackle, L = this.los;
    for (const c of r.crackles) {
      if (!c.on || this.czas < c.t) continue;
      c.on = false;
      const count = C.sparks[0] + L() * (C.sparks[1] - C.sparks[0]);
      this._iskry(r, c.x + c.nx * 2, c.y + c.ny * 2, c.z + c.nz * 2, c.nx, c.ny, c.nz, count, C.speed[0], C.speed[1], C.life[0], C.life[1], 0.12, 1.0, 1.8, 0.8);
    }
  }

  /** Światła rozgrzanych miejsc (dawne `emitHot`): barwa jak energia płytek — barwa pola → biel → pomarańcz. */
  _zarSwiatla(r, rama) {
    const fl = Core3D.fx?.lights, D = TARCZE_DAWNE, T = r.ok.tarcza;
    const cool = Math.exp(-this._dt / Math.max(0.05, D.coolTime));
    const thr = Math.max(0.05, D.threshold) * (T.twardosc || 1) * (T.postawa ? TARCZE.postawa.twardosc : 1);
    const life = T.max > 0 ? Math.max(0, Math.min(1, T.val / T.max)) : 0, c = BARWA_TARCZY;
    const cr = 1.0 + (c.r - 1.0) * life, cg = 0.08 + (c.g - 0.08) * life, cb = 0.04 + (c.b - 0.04) * life;
    const R = rama.R, P = rama.pos;
    for (const h of r.hot) {
      if (!h.on) continue;
      h.e *= cool;
      const eN = h.e / thr;
      if (eN < 0.04) { h.on = false; continue; }
      if (!fl || !(D.lights > 0)) continue;
      const w = Math.max(0, Math.min(1, (eN - 0.42) / 0.48)), o = Math.max(0, Math.min(1, (eN - 0.95) / 0.5));
      const ws = w * w * (3 - 2 * w), os = o * o * (3 - 2 * o);
      let rr = cr + (1.25 - cr) * ws, gg = cg + (1.3 - cg) * ws, bb = cb + (1.4 - cb) * ws;
      rr += (1.9 - rr) * os; gg += (0.62 - gg) * os; bb += (0.16 - bb) * os;
      const p = Math.min(eN, 2.2) * 2.0 * D.lights;
      const wx = P[0] + R[0] * h.x + R[1] * h.y + R[2] * h.z, wy = P[1] + R[3] * h.x + R[4] * h.y + R[5] * h.z, wz = P[2] + R[6] * h.x + R[7] * h.y + R[8] * h.z;
      fizykaNaGre(this.ctx.u, wx, wy, _g);
      fl.point(_g[0], _g[1], rr * p, gg * p, bb * p, p > 0 ? 1 : 0, 420 * r.sizeK, wz);
    }
  }

  /** Pęknięcie: czoło od ostatniego trafienia, iskry, trzaski, światła. */
  _pekniecie(ok, T, r) {
    const K = T.K;
    if (r.maPunkt) { r.pekP[0] = r.ostPunkt[0]; r.pekP[1] = r.ostPunkt[1]; r.pekP[2] = r.ostPunkt[2]; }
    else { r.pekP[0] = K.c[0]; r.pekP[1] = K.c[1]; r.pekP[2] = K.c[2] + K.e[2] * K.maxR; }
    r.pekT = this.czas;
    const dMax = 2 * Math.sqrt(K.e[0] * K.e[0] + K.e[1] * K.e[1] + K.e[2] * K.e[2]) * K.maxR;
    if (this.dawny) {
      // dawne `shatter`: prędkość czoła z przejścia przez pole w `crossTime`, koniec po najdłuższym życiu odłamka
      const SH = TARCZE_DAWNE.shatter;
      const maxDist = 2 * Math.max(K.e[0], K.e[1]);
      r.frontSpeed = Math.max(SH.speedMin, Math.min(SH.speedMax, maxDist / SH.crossTime));
      r.pekKoniec = this.czas + dMax / r.frontSpeed + SH.lag + Math.max(SH.shardLife[1], SH.dustLife[1]) + 0.2;
    } else {
      const sh = TARCZE_3D_STROJENIE.pekanie;
      r.pekKoniec = this.czas + dMax / sh.predkosc + sh.zycieOdl[1] + 0.2;
    }
    this.stat.pekniecia++;
    const s = this._przydziel(r, true);
    const ob = this.ctx.okr3d.obrazOkretu(ok);
    const swiat = (q, out) => {
      const Rm = ob.rama.R, P = ob.rama.pos;
      out[0] = P[0] + Rm[0] * q[0] + Rm[1] * q[1] + Rm[2] * q[2]; out[1] = P[1] + Rm[3] * q[0] + Rm[4] * q[1] + Rm[5] * q[2];
      out[2] = P[2] + Rm[6] * q[0] + Rm[7] * q[1] + Rm[8] * q[2];
      return out;
    };
    const w = this.pula.modele.get(K);
    if (this.dawny) {
      const D = TARCZE_DAWNE;
      if (ob && ob.okret) {
        const q = swiat(r.pekP, this._t), hl = D.hitLight;
        this._swiatlo(q[0], q[1], q[2], 0, hl.break.power * r.sizeK * D.lights, hl.break.range * r.sizeK, hl.break.life);
        const c = swiat(K.c, this._n);
        this._swiatlo(c[0], c[1], c[2], 0, hl.breakDome.power * r.sizeK * D.lights, hl.breakDome.range * r.sizeK, hl.breakDome.life);
      }
      if (s < 0 || !w) return;
      // snop iskier w punkcie pęknięcia, od prawdziwej normalnej pola (kierunek od środka leży na płaskim polu prawie w nim)
      const B = D.breakSparks, p = r.pekP, [nx, ny, nz] = normalnaPola(K, p[0], p[1], p[2], [0, 0, 1]);
      this._iskry(r, p[0] + nx * 2, p[1] + ny * 2, p[2] + nz * 2, nx, ny, nz, B.count, B.speed[0], B.speed[1], B.life[0], B.life[1], B.fly, B.heat, B.width, B.spread);
      // trzaski: losowe płytki, każda w chwili, gdy dojdzie do niej czoło
      const Dt = this.pula.tilesB.value.array, L = this.los, C = D.crackle;
      for (const c of r.crackles) {
        const o = (w.indeks * POJEMNOSC_3D + Math.floor(L() * w.n)) * PLYTKA_FLOAT;
        c.x = Dt[o]; c.y = Dt[o + 1]; c.z = Dt[o + 2]; c.nx = Dt[o + 4]; c.ny = Dt[o + 5]; c.nz = Dt[o + 6];
        const dd = Math.sqrt((c.x - p[0]) ** 2 + (c.y - p[1]) ** 2 + (c.z - p[2]) ** 2);
        c.t = this.czas + dd / r.frontSpeed + L() * C.jitter;
        c.on = true;
      }
      return;
    }
    if (s < 0) return;
    // wygląd uproszczony — pył: losowe płytki modelu, narodziny przy dojściu czoła
    if (w) {
      const D = this.pula.tilesB.value.array, base = w.indeks * POJEMNOSC_3D * PLYTKA_FLOAT, L = this.los, sh = TARCZE_3D_STROJENIE.pekanie;
      for (let q = 0; q < TARCZE_OBRAZ.pylPekniecia; q++) {
        const i = Math.floor(L() * w.n), o = base + i * PLYTKA_FLOAT;
        const x = D[o], y = D[o + 1], z = D[o + 2], nx = D[o + 4], ny = D[o + 5], nz = D[o + 6];
        const dS = Math.sqrt((x - r.pekP[0]) ** 2 + (y - r.pekP[1]) ** 2 + (z - r.pekP[2]) ** 2);
        const v = 20 + 60 * L();
        let dx = L() * 2 - 1, dy = L() * 2 - 1, dz = L() * 2 - 1;
        const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz;
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        this.pula.dodajIskre(x, y, z, dx / l * v + nx * 15, dy / l * v + ny * 15, dz / l * v + nz * 15, this.czas + dS / sh.predkosc,
          0.25 + 0.35 * L(), s, r.epoka, 0.7 + 0.3 * L(), 0.6 + 0.5 * L());
      }
    }
    if (ob && ob.okret) {
      const q = swiat(r.pekP, this._t);
      const SL = TARCZE_OBRAZ.swiatloPekniecia;
      this._swiatlo(q[0], q[1], q[2], 0, SL.moc, SL.zasieg, SL.zycie);
    }
  }

  /** Po zmianie listy okrętów lustra (F6, F10, reset): rekordy okrętów, których już nie ma, zwalniają sloty. */
  synchronizuj() {
    const L = this.ctx.fiz.okrety;
    for (const [ok, r] of [...this.rek]) if (!L.includes(ok)) { this._zwolnij(r); this.rek.delete(ok); }
    for (const ok of L) this._model(ok);
  }

  /** Stan dla narzędzi: tarcze okrętów lustra i pula. */
  stan() {
    const fiz = this.ctx.fiz;
    return {
      wl: !!fiz.tarczeWl,
      mocne: !!fiz.tarczeMocne,
      wyglad: this.wyglad,
      okrety: fiz.okrety.filter((ok) => ok.tarcza).map((ok) => {
        const T = ok.tarcza, r = this.rek.get(ok);
        return { id: ok.id, model: ok.d.klucz, val: Math.round(T.val), max: T.max, stan: T.stan, postep: +T.postep.toFixed(3), dziury: T.nDziur,
          blokuje: T.blokuje(), postawa: !!T.postawa, pokazane: !!T.pokaz, slot: r ? r.slot : -1, pokaz: r ? +r.show.toFixed(2) : 0 };
      }),
      obraz: { ...this.stat, przydzialy: this.P.przydzialy, wyparte: this.P.wyparte, iskryUzyte: this.pula.iskryUzyte, iskryDawneLuk: this.dawna.iskryUzyte, iskryDawneWyemitowane: this.dawna._wyemitowane, czas: +this.czas.toFixed(2) },
      wyparcia: dziennikWyparc(this.P)
    };
  }
}
