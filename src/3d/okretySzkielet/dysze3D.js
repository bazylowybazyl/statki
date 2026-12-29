// Strugi MAIN, boczne i pionowe jadą z płytą, na której stoi dysza, i gasną po jej oderwaniu.
// Z SIDE współdzielą początek rekordu (iJetF.w = pion osi), palety i automat zaworu dysz manewrowych.
import * as THREE from 'three/webgpu';
import { widokWAtmosferze } from './atmosfera.js';
import { materialStrugi3D } from './strugaDyszy.tsl.js';
import { SideJetInternals, SIDE_JET_TUNE as T, SIDE_JET_PALETTES, createSideJetState, stepSideJet } from '../sideJets3D.js';
import { fxRandom } from '../fx/fxRandom.js';
import { STRUGA_LOTU } from '../../okrety-szkielet/lot.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { STRUGI_WSTECZ, proporcjaWylotow } from './rewers3D.js';
import { zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { kierunekDyszy, skosna, momentDyszy, maksMomentow, udzialDyszy } from '../../okrety-szkielet/momentDysz.js';

export { materialStrugi3D };
const STRIDE = SideJetInternals.STRIDE + 4;
const ATTRS = [...SideJetInternals.ATTRS, ['iJetG', SideJetInternals.STRIDE]]; // pion przekroju i wysokość / szerokość
/** Paleta strug Atlasa (MAIN_EXHAUST_PALETTES: 1 — plazma). */
export const PALETA_DYSZ = 1;
const PLAZMA_TN = new Set(['atlas', 'augusta-tn', 'supercapital-tn', 'pancernik-tn', 'niszczyciel-tn', 'fregata-tn']);
// ARES: fiolet w gęstej części strugi, pomarańcz na rozrzedzonym końcu.
const ARES = Object.freeze({ core: [2.4, 1.5, 5.1], body: [0.83, 0.34, 1.86], edge: [1.65, 0.43, 0.045] });

function geometriaStrug(n) {
  const base = new THREE.BoxGeometry(1, 1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(base.index);
  g.setAttribute('position', base.getAttribute('position'));
  const arr = new Float32Array(Math.max(1, n) * STRIDE);
  const buf = new THREE.InstancedInterleavedBuffer(arr, STRIDE, 1);
  for (const [name, offset] of ATTRS) g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, 4, offset));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return { g, arr, buf };
}

/**
 * OBUDOWA DYSZY SKOŚNEJ — toczony kołnierz z ciemną gardzielą i wewnętrznym pierścieniem dzwonu: oś +Y, y = 0 na poszyciu,
 * jednostka = promień wylotu. Zwykła tuleja (dysza w osi kadłuba) wystaje z płaskiego pokładu o 0,05 r, więc na skosie
 * tonęłaby z jednej strony w blasze; obudowa leży na nim całym obwodem i sama zakrywa poszycie w wylocie.
 * Punkt: [promień, wysokość, jasny — pas od poprzedniego punktu w barwie kołnierza].
 */
const PROFIL_OBUDOWY = [[1.25, -1, 0], [1.25, 0.13, 1], [1.17, 0.24, 1], [0.98, 0.24, 1], [0.88, 0.12, 0], [0.66, 0.1, 0], [0.62, 0.19, 1],
  [0.54, 0.19, 1], [0.46, 0.09, 1], [0, 0.08, 0]];
function geometriaObudowy(barwa, kolnierz, podzial = 28) {
  const p = [], nn = [], c = [], ix = [], jasny = [kolnierz.r / barwa.r, kolnierz.g / barwa.g, kolnierz.b / barwa.b];
  for (let k = 1; k < PROFIL_OBUDOWY.length; k++) {
    const [r0, h0] = PROFIL_OBUDOWY[k - 1], [r1, h1, j] = PROFIL_OBUDOWY[k], l = Math.hypot(r1 - r0, h1 - h0), o = p.length / 3;
    for (let i = 0; i <= podzial; i++) {
      const a = i / podzial * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      for (const [r, h] of [[r0, h0], [r1, h1]]) {
        p.push(x * r, h, z * r); nn.push(x * (h1 - h0) / l, (r0 - r1) / l, z * (h1 - h0) / l);
        c.push(...(j ? jasny : [1, 1, 1]));
      }
      if (i < podzial) { const q = o + i * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  return g;
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/**
 * Zawór pracy AUTOMATU (utrzymanie wysokości, hamowanie obrotu) z histerezą na wygładzonym sterze: otwiera się od `wl`,
 * zamyka poniżej `wyl`. Zgłoszenie 12-10 („silniki side włączają się / wyłączają”): w zakręcie `ster.pion` skakał co krok
 * 0,02 ↔ 0,09 (szum prędkości pionowej z fizyki), wygładzony ~0,05 — wokół progu zaworu gry (0,03): dysze dolne zapalały
 * się i gasły bez wejścia pilota. Wejście pilota (R / F, Q / E, A / D) omija histerezę — dysza rusza od razu.
 */
export const ZAWOR_AUTOMATU = Object.freeze({ wl: 0.12, wyl: 0.06 });
const _p = [0, 0, 0], _d = [0, 0, 0], _g = [0, 0, 0], _w = new Float64Array(7), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

// Eksporter osadza początek części na osi wylotu. Supercapital ma pionowe szczeliny
// 56 × 148 (naped.py). Zasięg strugi jest niezależny od zwężenia otworu.
const SKALA_MARSA = 1550 / 2449.6;
function wylotyMarsa(d) {
  const wynik = [], ob = d.pj.obiekty, proporcja = proporcjaWylotow(d), szczelina = proporcja > 1;
  for (let plyta = 0; plyta < ob.length; plyta++) {
    if (!ob[plyta].nazwa.startsWith('czesc__silnik-')) continue;
    const e = ob[plyta], [x, y, z] = e.transformacja.poczatek;
    if (e.wylot) {      // wymiary z eksportu, [pół szerokości, pół wysokości]: „Olimp” ma szczeliny i okrągłe dysze naraz
      const s = d.uklad?.s || 1, r = e.wylot[0] * s, k = e.wylot[1] / e.wylot[0];
      wynik.push({ plyta, r, proporcja: k > 1.2 ? k : 1, skalaDlugosci: k > 1.2 ? 0.86 * r * Math.sqrt(k) : r,
        p: [x * s - d.com[0], y * s - d.com[1], z * s - d.com[2]], d: [-1, 0, 0] });
      continue;
    }
    const r = szczelina ? 28 * SKALA_MARSA
      : 0.4 * Math.min(e.pudlo.max[1] - e.pudlo.min[1], e.pudlo.max[2] - e.pudlo.min[2]);
    wynik.push({ plyta, r, proporcja, skalaDlugosci: szczelina ? 39 * SKALA_MARSA : r,
      p: [x - d.com[0], y - d.com[1], z - d.com[2]], d: [-1, 0, 0] });
  }
  return wynik;
}

// Pozostałe wyloty MAIN to żarzące wnętrza dzwonów w GLB. Na Atlasie jest ich pięć, pozostałe
// części „silnik” są osłonami. Pozycja na tylnej krawędzi żaru w P0, kierunek ku rufie.
const _wyloty = new WeakMap();
export function wylotyModelu(d) {
  if (_wyloty.has(d.glb)) return _wyloty.get(d.glb);
  if (MODELE_SZKIELETU[d.klucz]?.mars) {
    const wynik = wylotyMarsa(d);
    _wyloty.set(d.glb, wynik);
    return wynik;
  }
  const wyloty = new Map(), wynik = [];
  for (const P of d.glb.partie) {
    if (P.material?.name !== 'atlasZar' && P.material?.name !== 'zar') continue;
    for (let k = 0; k < P.obj.length; k++) {
      const o = P.obj[k];
      if (!d.M.nazwa[o].startsWith('czesc__silnik')) continue;  // materiał zar mają też wyrzutnie
      let a = wyloty.get(o);
      if (!a) { a = [Infinity, Infinity, Infinity, -Infinity, -Infinity]; wyloty.set(o, a); }
      const x = P.pos[k * 3], y = P.pos[k * 3 + 1], z = P.pos[k * 3 + 2];
      a[0] = Math.min(a[0], x);
      a[1] = Math.min(a[1], y); a[2] = Math.min(a[2], z);
      a[3] = Math.max(a[3], y); a[4] = Math.max(a[4], z);
    }
  }
  for (const [plyta, a] of wyloty) {
    const r = (a[3] - a[1] + a[4] - a[2]) * 0.25;
    if (!(r > 0)) continue;
    wynik.push({ plyta, r, p: [a[0], (a[1] + a[3]) / 2, (a[2] + a[4]) / 2], d: [-1, 0, 0] });
  }
  _wyloty.set(d.glb, wynik);
  return wynik;
}

/**
 * Dysze jednego okrętu: rozstaw (układ modelu, `rozstawDysz` / rejestr), przypięcie do najbliższej płyty, stany zaworów.
 * okret — OkretSzkieletu (d.com, stan.M — środki płyt w ramie P0).
 */
export class DyszeOkretu {
  constructor(okret, rozstaw, zasilanie = null) {
    this.okret = okret;
    this.zasilanie = zasilanie;
    const k = okret.d.klucz;
    this.paletaMain = MODELE_SZKIELETU[k]?.mars ? ARES : SIDE_JET_PALETTES[PLAZMA_TN.has(k) ? PALETA_DYSZ : 0];
    this.glowne = zasilanie ? wylotyModelu(okret.d).map(n => ({
      ...n, stan: createSideJetState(), wylot: [0, 0, 0], os: [0, 0, 0], dym: false
    })) : [];
    this.ciag = STRUGA_LOTU.jalowy;
    this.hiper = 0;
    this.wstecz = 0;            // moc gazu puszczonego do przodu (ciąg wsteczny)
    this.rewers = 0;            // domknięcie osłon silników 0…1
    this.gondole = false;       // płyty silników, które są mechanizmami (Set); pozostałe dysze okrętu mają dawną strugę
    this.dym = 0;
    const com = okret.d.com, M = okret.stan.M;
    this.lista = [];
    // kierunek wydechu z tabeli (w osi kadłuba albo skośny) — ten sam, którym pcha fizyka
    const dodaj = (w, grupa) => {
      const p = [w.x - com[0], w.y - com[1], w.z - com[2]];
      // płyta pod dyszą: najbliższy środek obiektu (rama P0)
      let o = -1, bd = Infinity;
      for (let i = 0; i < M.n; i++) {
        const ex = M.srodek[i * 3] - p[0], ey = M.srodek[i * 3 + 1] - p[1], ez = M.srodek[i * 3 + 2] - p[2];
        const q = ex * ex + ey * ey + ez * ez;
        if (q < bd) { bd = q; o = i; }
      }
      this.lista.push({ p, d: kierunekDyszy(w, [0, 0, 0]), skos: skosna(w), r: w.r || 12, grupa, plyta: o, stan: createSideJetState(), ster: 0, wl: false,
        wylot: [0,0,0], os: [0,0,0], i: this.lista.length });
    };
    for (const w of rozstaw.pion || []) dodaj(w, w.nz > 0 ? 'gora' : 'dol');
    for (const w of rozstaw.bok || []) dodaj(w, w.x >= 0 ? (w.ny > 0 ? 'dziobL' : 'dziobP') : (w.ny > 0 ? 'rufaL' : 'rufaP'));
    // moment dyszy (siła jednostkowa, rama P0) — obrót kadłuba strzałkami zapala dysze tą samą regułą co fizyka
    // (`momentDysz.js`: dysza pomaga osi kadłuba w żądaną stronę)
    this.tau = new Float64Array(this.lista.length * 3);
    for (const n of this.lista) momentDyszy(n.p, n.d, n.skos, n.grupa === 'gora' || n.grupa === 'dol', this.tau, n.i * 3);
    this.maksTau = maksMomentow(this.tau, this.lista.length, new Float64Array(6));
  }
  /**
   * Ciąg każdej dyszy z wejścia lotu: ster = { pion (−1 … 1, + w górę), bok (+ w lewo), obrot (+ przeciwnie do
   * zegara), beczka / pochyl (udziały momentu osi kadłuba X / Y z obrotu strzałkami — `momentDysz.js`) } —
   * przyspieszenia z modelu lotu w udziałach tabeli. Wygładzanie jak struga MAIN (`STRUGA_LOTU`).
   * wejscie — klawisze pilota (`ScenaSzkieletu.wejscie`): dysza grupy, którą pilot steruje wprost, pomija histerezę automatu.
   */
  steruj(ster, dt, wejscie = null, postoj = false, hiper = null) {
    const S = STRUGA_LOTU, Z = ZAWOR_AUTOMATU;
    // Ręczny hipercruise zasila te same dzwony co lot zwykły. Jasność najwyżej jak na
    // dopalaczu, dłuższy ogon w zapisie strugi. Na hamulcu odpuszcza razem z gazem.
    const przelot = !postoj && hiper?.reczny3D;
    const gaz = przelot ? Math.sqrt(clamp01(hiper.gaz || 0)) : clamp01(ster.glowny || 0);
    const moc = postoj ? 0 : S.jalowy + gaz * ((przelot || ster.dopalacz ? S.dopalacz : S.pelny) - S.jalowy);
    const a = 1 - Math.exp(-dt / (moc > this.ciag ? S.narasta : S.opada));
    this.ciag += (moc - this.ciag) * a;
    this.hiper += ((przelot ? gaz : 0) - this.hiper) * a;
    if (this.hiper < 1e-4) this.hiper = 0;
    const wstecz = postoj ? 0 : ster.wstecz || 0;
    this.rewers = ster.rewers || 0;
    this.wstecz += (wstecz - this.wstecz) * (1 - Math.exp(-dt / (wstecz > this.wstecz ? 0.16 : 0.22)));
    for (const n of this.lista) {
      let cel = 0, pilot = false;
      // pion: w górę pchają dysze DOLNE (wydech w dół), w dół — GÓRNE
      if (n.grupa === 'dol' || n.grupa === 'gora') {
        const dol = n.grupa === 'dol';
        cel = Math.max(0, dol ? ster.pion : -ster.pion); pilot = !!(dol ? wejscie?.gora : wejscie?.dol);
        // obrót kadłuba (beczka, pochylenie): dysze, które dają moment w żądaną stronę
        const obr = udzialDyszy(this.tau, n.i * 3, this.maksTau, ster.beczka || 0, ster.pochyl || 0, 0);
        if (obr > 0) {
          if (obr > cel) cel = obr;
          if (wejscie && (wejscie.dziobGora || wejscie.dziobDol || wejscie.beczkaL || wejscie.beczkaP)) pilot = true;
        }
      } else {
        pilot = !!(wejscie && (wejscie.lewo || wejscie.prawo || wejscie.bokL || wejscie.bokP));
        // bok: ciąg w lewo (+y) = wydech w prawo (−y); obrót CCW: dziób w lewo (wydech dziobu −y), rufa w prawo (+y)
        const ny = n.d[1];
        const bokCel = ster.bok > 0 ? (ny < 0 ? ster.bok : 0) : (ny > 0 ? -ster.bok : 0);
        const dziob = n.grupa === 'dziobL' || n.grupa === 'dziobP';
        const obr = ster.obrot;
        const obrCel = obr > 0 ? ((dziob ? ny < 0 : ny > 0) ? obr : 0) : ((dziob ? ny > 0 : ny < 0) ? -obr : 0);
        cel = Math.max(bokCel, obrCel);
      }
      cel = clamp01(cel);
      n.ster += (cel - n.ster) * (1 - Math.exp(-dt / (cel > n.ster ? S.narasta : S.opada)));
      n.wl = n.wl ? n.ster > Z.wyl : n.ster > Z.wl;
      // automat zaworu gry (impulsy PWM, zapłon, moc) — w kroku fizyki (60 Hz, powtarzalnie); obraz tylko czyta stan;
      // dysza na oderwanej płycie — zawór zamknięty
      const martwa = n.plyta >= 0 && this.okret.stan.stan[n.plyta] !== 0;
      stepSideJet(n.stan, martwa || !(n.wl || pilot) ? 0 : n.ster, dt);
    }
  }
  /** Opary rozprężają się w próżni, zachowując prędkość okrętu. Wspólna pula kłębów 3D z rakietami. */
  emitujDym(e, dt) {
    const v = this.okret.model.bodies[0].vel;
    // Przy gaszeniu z przewodów uchodzi już tylko resztka gazu.
    const gestosc = this.zasilanie.gaszenie ? 0.07 + 0.1 * this.dym : 0.13 + 0.19 * this.dym;
    for (let i = 0; i < this.glowne.length; i++) {
      const n = this.glowne[i];
      if (!n.dym) continue;
      const a = n.stan, p = n.wylot, d = n.os, r = n.r;
      a.accVapor += dt * this.dym * 32;
      while (a.accVapor >= 1) {
        a.accVapor--;
        const pred = r * (3.4 + this.dym * 5 + fxRandom.next() * 4);
        const rozrzut = r * 2.8;
        const vx = v.x + d[0] * pred + (fxRandom.next() - 0.5) * rozrzut;
        const vy = v.y + d[1] * pred + (fxRandom.next() - 0.5) * rozrzut;
        const vz = v.z + d[2] * pred + (fxRandom.next() - 0.5) * rozrzut;
        // Pula przesuwa cząstki jeszcze w tej klatce. Cofamy początek o ruch nośnika.
        e.kleb(p[0] - v.x * dt, p[1] - v.y * dt, p[2] - v.z * dt, vx, vy, vz,
          r * 0.6, r * (2.4 + fxRandom.next() * 1.7), 1.1 + fxRandom.next() * 0.8,
          gestosc, 0.58, 0.66, 0.76, 0.16, 0.24, 0.52, 1, 0);
      }
    }
  }
}

/** Partia strug wszystkich dysz (jeden rysunek), tuleje (jeden rysunek) i obudowy dysz skośnych (jeden, gdy są). */
export class DyszeObraz {
  /** `okrety` — `SwiatOkretow3D` (mapa otoczenia płyt i jej obrót); bez niego (dema) metal ma tylko światła sceny. */
  constructor(maks = 128, okrety = null) {
    this.maks = maks;
    const { g, arr, buf } = geometriaStrug(maks);
    this.geo = g; this.dane = arr; this.bufor = buf;
    this.material = materialStrugi3D();
    this.siatka = new THREE.Mesh(g, this.material);
    this.siatka.name = 'dysze: strugi';
    this.siatka.frustumCulled = false;
    this.siatka.renderOrder = 6;
    const mt = new THREE.MeshStandardNodeMaterial({ color: 0x23272d, metalness: 0.55, roughness: 0.55 });
    mt.name = 'statkiSzkielet/dysze (tuleja)';
    // Światło jak na płytach obok: lampy okrętu, planeta i odbicie nieba. Bez tego obudowa w cieniu to czarny krążek.
    if (okrety) {
      zastosujSwiatloKadluba(mt, { tag: 'dysze' });
      mt.envMap = okrety.envMapNowy || okrety.envMap;
      mt.envMapRotation = okrety.obrotOtoczenia;
    }
    widokWAtmosferze(mt);
    this.tuleje = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.15, 1, 14, 1, true), mt, maks);
    this.tuleje.name = 'dysze: tuleje';
    this.tuleje.frustumCulled = false;
    this.tuleje.count = 0;
    mt.side = THREE.DoubleSide;
    mt.vertexColors = true;      // kołnierz obudowy jaśniejszy od gardzieli; tuleje nie mają atrybutu barwy
    this.obudowy = new THREE.InstancedMesh(geometriaObudowy(mt.color, new THREE.Color(0x6b6b6c)), mt, maks);
    this.obudowy.name = 'dysze: obudowy skośnych';
    this.obudowy.frustumCulled = false;
    this.obudowy.count = 0;
    this.tuleje.receiveShadow = this.obudowy.receiveShadow = true;
    this.n = 0; this.nT = 0; this.nO = 0;
    /** Osłony silników gracza (`rewers3D.js`), podpina `SwiatOkretow3D`. */
    this.oslony = null;
    this.zrodlaDymu = new Array(8).fill(null);  // gracz pierwszy, zapas puli kłębów na trafienia rakiet
    this.nDym = 0;
    this.stat = { dysze: 0, strugi: 0, zgaszone: 0, maxWsp: 0 };
    // AGENT (krok 2 — dług FLOAT32, 2026-12-13): POCZĄTEK PUL ZA GRACZEM — strugi i tuleje piszą do buforów float32
    // współrzędne względem `pocz` (układ fizyki, co klatkę rama gracza), siatki stoją w `pocz` (macierz w double na CPU).
    // Bez tego okręt daleko od początku fizyki (Mars, Jowisz: miliony j.) miał strugi drgające o ~0,06–0,25 j.
    this.pocz = [0, 0, 0];
  }
  /** Początek klatki: początek pul (układ fizyki — zwykle rama gracza). */
  poczatek(ox = 0, oy = 0, oz = 0) {
    const P = this.pocz;
    if (P[0] !== ox || P[1] !== oy || P[2] !== oz) {
      P[0] = ox; P[1] = oy; P[2] = oz;
      for (const s of [this.siatka, this.tuleje, this.obudowy]) { s.position.set(ox, oy, oz); s.updateMatrixWorld(); }
    }
    this.stat.maxWsp = 0;
    for (let i = 0; i < this.nDym; i++) this.zrodlaDymu[i] = null;
    this.nDym = 0;
    this.n = 0; this.nT = 0; this.nO = 0;
    this.stat.dysze = 0; this.stat.strugi = 0; this.stat.zgaszone = 0;
  }
  /**
   * Dysze okrętu w tej klatce: rama — rama obrazu (pos, R: rama M → świat, interpolowana).
   * Pozycja dyszy = poza płyty pod nią (rama M) → rama obrazu. Płyta oderwana — dysza gaśnie (bez strugi i tulei).
   */
  dodaj(dysze, rama, czas = 0) {
    const ok = dysze.okret, stan = ok.stan, P = stan.poza, R = rama.R;
    const Z = dysze.zasilanie, boczne = dysze.lista.length;
    dysze.dym = Z?.dym || 0;
    if (dysze.dym > 0 && this.nDym < this.zrodlaDymu.length) this.zrodlaDymu[this.nDym++] = dysze;
    for (let i = 0; i < boczne + dysze.glowne.length; i++) {
      const main = i >= boczne;
      const n = main ? dysze.glowne[i - boczne] : dysze.lista[i];
      if (main) n.dym = false;
      this.stat.dysze++;
      if (n.plyta >= 0 && stan.stan[n.plyta] !== 0) { this.stat.zgaszone++; continue; }
      const b = n.plyta * POZA_FLOAT;
      // rama P0 → rama M (poza płyty: wiersze R | t) → świat
      const px = n.p[0], py = n.p[1], pz = n.p[2], dx0 = n.d[0], dy0 = n.d[1], dz0 = n.d[2];
      const mx = P[b] * px + P[b + 1] * py + P[b + 2] * pz + P[b + 3];
      const my = P[b + 4] * px + P[b + 5] * py + P[b + 6] * pz + P[b + 7];
      const mz = P[b + 8] * px + P[b + 9] * py + P[b + 10] * pz + P[b + 11];
      const ex = P[b] * dx0 + P[b + 1] * dy0 + P[b + 2] * dz0, ey = P[b + 4] * dx0 + P[b + 5] * dy0 + P[b + 6] * dz0, ez = P[b + 8] * dx0 + P[b + 9] * dy0 + P[b + 10] * dz0;
      // względem początku pul (`pocz`) — małe liczby w buforze float32
      const pz0 = this.pocz;
      _p[0] = rama.pos[0] - pz0[0] + R[0] * mx + R[1] * my + R[2] * mz;
      _p[1] = rama.pos[1] - pz0[1] + R[3] * mx + R[4] * my + R[5] * mz;
      _p[2] = rama.pos[2] - pz0[2] + R[6] * mx + R[7] * my + R[8] * mz;
      { const a = Math.max(Math.abs(_p[0]), Math.abs(_p[1]), Math.abs(_p[2])); if (a > this.stat.maxWsp) this.stat.maxWsp = a; }
      _d[0] = R[0] * ex + R[1] * ey + R[2] * ez; _d[1] = R[3] * ex + R[4] * ey + R[5] * ez; _d[2] = R[6] * ex + R[7] * ey + R[8] * ez;
      const dl = Math.sqrt(_d[0] * _d[0] + _d[1] * _d[1] + _d[2] * _d[2]) || 1; _d[0] /= dl; _d[1] /= dl; _d[2] /= dl;
      const r = n.r;
      // tuleja: walec wzdłuż osi dyszy, wylot w punkcie dyszy; skośna — obudowa na poszyciu
      if (!main && (n.skos ? this.nO : this.nT) < this.maks) {
        const cofnij = n.skos ? 0 : r * 0.4;
        _q.setFromUnitVectors(_y, _v.set(_d[0], _d[1], _d[2]));
        if (n.skos) _s.set(r, r, r); else _s.set(r * 1.25, r * 0.9, r * 1.25);
        _m4.compose(_v.set(_p[0] - _d[0] * cofnij, _p[1] - _d[1] * cofnij, _p[2] - _d[2] * cofnij), _q, _s);
        if (n.skos) this.obudowy.setMatrixAt(this.nO++, _m4); else this.tuleje.setMatrixAt(this.nT++, _m4);
      }
      // rekord strugi jak `SideJets3D.push` (stan zaworu z kroku fizyki — `DyszeOkretu.steruj`)
      const st = n.stan;
      // Dane w ramie fizyki z tej samej interpolowanej pozy co struga.
      // Przy gruncie ciśnienie pochodzi z obu list, również z dysz bocznych.
      if (dysze.przyGruncie || (main && dysze.dym > 0)) {
        for (let a = 0; a < 3; a++) { n.wylot[a] = _p[a] + pz0[a]; n.os[a] = _d[a]; }
      }
      if (main) {
        if (dysze.dym > 0) {
          n.dym = true;
        }
        if (dysze.gondole && dysze.gondole.has(n.plyta)) continue;      // płomień rysuje gondola (`gondola/silnikiGry.js`), tu zostaje tylko dym rozruchu
        st.ignite = Z.blysk;
        st.power = Math.max(st.ignite, dysze.ciag * Z.struga);
        if (dysze.oslony) {
          const x = P[b + 2], y = P[b + 6], z = P[b + 10];
          for (let a = 0; a < 3; a++) _g[a] = R[a * 3] * x + R[a * 3 + 1] * y + R[a * 3 + 2] * z;
          if (dysze.oslony.dodaj(n, _p, _d, _g)) {
            st.power *= Math.max(0, 1 - dysze.oslony.k * 1.6);      // domykane płatki odcinają strugę do tyłu
            this._wstecz(dysze, dysze.wstecz * Z.struga, st);
          }
        }
        st.time = czas + st.seed * 100;
      } else if (Z && !Z.sterowanie) continue;
      const pilot = main ? T.pilotBase * Z.struga * (dysze.oslony ? Math.max(0, 1 - dysze.oslony.k * 1.6) : 1) : T.pilotBase;
      if (!(st.power > 0.003 || st.ignite > 0.01) || this.n >= this.maks) continue;
      const pal = main ? dysze.paletaMain : SIDE_JET_PALETTES[PALETA_DYSZ];
      const o = (this.n++) * STRIDE, d = this.dane;
      const dlugosc = main ? 1 + (13 + 15 * dysze.hiper) * st.power : T.len0 + T.len1 * st.power;
      d[o] = _p[0]; d[o + 1] = _p[1]; d[o + 2] = _p[2]; d[o + 3] = (n.skalaDlugosci ?? r) * (dlugosc + T.lenIgn * st.ignite);
      // Półszerokość bryły w promieniach wylotu. Dopalacz wydłuża strugę, przekrój pozostaje ograniczony.
      const szer = 1.28 + (pal === ARES ? 0.28 : 0.52) * clamp01(st.power) + 0.14 * st.ignite;
      d[o + 4] = _d[0]; d[o + 5] = _d[1]; d[o + 6] = r * szer; d[o + 7] = r;
      d[o + 8] = st.power; d[o + 9] = st.ignite; d[o + 10] = st.seed; d[o + 11] = st.time;
      d[o + 12] = pal.core[0]; d[o + 13] = pal.core[1]; d[o + 14] = pal.core[2]; d[o + 15] = T.gain;
      d[o + 16] = pal.body[0]; d[o + 17] = pal.body[1]; d[o + 18] = pal.body[2]; d[o + 19] = pilot;
      d[o + 20] = pal.edge[0]; d[o + 21] = pal.edge[1]; d[o + 22] = pal.edge[2]; d[o + 23] = _d[2];
      if (n.proporcja > 1) {
        // Pion szczeliny obraca się z płytą i okrętem, także przy przechyle wokół osi ciągu.
        const x = P[b + 2], y = P[b + 6], z = P[b + 10];
        d[o + 24] = R[0] * x + R[1] * y + R[2] * z;
        d[o + 25] = R[3] * x + R[4] * y + R[5] * z;
        d[o + 26] = R[6] * x + R[7] * y + R[8] * z;
        d[o + 27] = n.proporcja;
      } else {
        // Dla koła wystarczy dowolna oś nierównoległa do strugi.
        const pionowa = Math.abs(_d[2]) >= 0.95;
        d[o + 24] = pionowa ? 1 : 0; d[o + 25] = 0; d[o + 26] = pionowa ? 0 : 1; d[o + 27] = 1;
      }
      this.stat.strugi++;
    }
  }
  /** Gaz ze szczeliny przed osłoną: wieniec strug do przodu i na boki. */
  _wstecz(dysze, moc, st) {
    if (moc < 0.02) return;
    const pal = dysze.paletaMain, W = STRUGI_WSTECZ;
    for (let j = 0; j < W.ile && this.n < this.maks; j++) {
      const w = dysze.oslony.struga(j, _w), o = (this.n++) * STRIDE, d = this.dane, r = w[6];
      d[o] = w[0]; d[o + 1] = w[1]; d[o + 2] = w[2]; d[o + 3] = r * (1.5 + W.dl * moc) * (1.9 + 0.35 * Math.sin(st.time * 9 + j * 2.4));
      d[o + 4] = w[3]; d[o + 5] = w[4]; d[o + 6] = r * (1.5 + 0.7 * moc); d[o + 7] = r;
      d[o + 8] = moc; d[o + 9] = 0; d[o + 10] = st.seed + j * 0.173; d[o + 11] = st.time + j * 3.1;
      d[o + 12] = pal.core[0]; d[o + 13] = pal.core[1]; d[o + 14] = pal.core[2]; d[o + 15] = T.gain;
      d[o + 16] = pal.body[0]; d[o + 17] = pal.body[1]; d[o + 18] = pal.body[2]; d[o + 19] = T.pilotBase * moc;
      d[o + 20] = pal.edge[0]; d[o + 21] = pal.edge[1]; d[o + 22] = pal.edge[2]; d[o + 23] = w[5];
      const pionowa = Math.abs(w[5]) >= 0.95;
      d[o + 24] = pionowa ? 1 : 0; d[o + 25] = 0; d[o + 26] = pionowa ? 0 : 1; d[o + 27] = 1;
      this.stat.strugi++;
    }
  }
  emitujDym(e, dt) {
    for (let i = 0; i < this.nDym; i++) this.zrodlaDymu[i].emitujDym(e, dt);
  }
  /** Koniec klatki: liczby instancji i wysyłka zapisanego zakresu. */
  koniec() {
    this.geo.instanceCount = this.n;
    this.siatka.visible = this.n > 0;
    if (this.n > 0) { this.bufor.clearUpdateRanges(); this.bufor.addUpdateRange(0, this.n * STRIDE); this.bufor.needsUpdate = true; }
    this.tuleje.count = this.nT;
    this.tuleje.visible = this.nT > 0;
    if (this.nT > 0) this.tuleje.instanceMatrix.needsUpdate = true;
    this.obudowy.count = this.nO;
    this.obudowy.visible = this.nO > 0;
    if (this.nO > 0) this.obudowy.instanceMatrix.needsUpdate = true;
  }
  /** Siatki partii (scena i rozgrzewka). */
  get siatki() { return [this.siatka, this.tuleje, this.obudowy]; }
  /** Rozgrzewka: jedna instancja strugi, tulei i obudowy widoczne na czas kompilacji. */
  doRozgrzewki() {
    this.geo.instanceCount = 1;
    const d = this.dane; d.fill(0, 0, STRIDE); d[3] = 10; d[4] = 1; d[6] = 5; d[7] = 3; d[8] = 0.5;
    d[26] = 1; d[27] = 1;
    this.bufor.needsUpdate = true;
    for (const s of [this.tuleje, this.obudowy]) { s.count = 1; s.setMatrixAt(0, new THREE.Matrix4()); s.instanceMatrix.needsUpdate = true; }
    this.siatka.visible = this.tuleje.visible = this.obudowy.visible = true;
  }
}
