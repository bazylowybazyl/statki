// WYBUCH REAKTORA (Fable) — wejście modułu według kontraktu `docs/BRIEF-wybuch-reaktora.md`. Obraz zależy tylko od
// (t − t0, ziarno, L, paleta): cofnięcie czasu daje tę samą klatkę, pauza stoi. Przebieg i strojenie — `profil.js`,
// materiały — `materialy.tsl.js`, szum — `szum.js`.
//
// Układ: `rodzic` w układzie fizyki; siatki wiszą w grupie z `position` = początek klatki (duże liczby tylko na CPU, double),
// do bufora wierszy idzie pozycja względem początku. Pula `STROJENIE.pula`; pełna — najstarszy ustępuje miejsca.
// W klatce: policzenie wierszy aktywnych wybuchów (kilkadziesiąt liczb), wysyłka zakresu, liczniki instancji. Bez alokacji.
import * as THREE from 'three/webgpu';
import { WARIANT_INSTANCJI } from '../../rozgrzewka.js';
import { zbierzZakres } from '../../zakresyWysylki.js';
import {
  I_BLOOM, I_BLOOM0, I_KULA, I_LUNA, MIEJSCE, NAZWY_PALET, PALETY, STROJENIE, V, WIERSZY, czasDoBlysku, czasZapasci, czasZycia, daneRampy, normalnaDysku, promienDysku, promienPierscienia, skalaCzasu, swiatloCpu, wierszeWybuchu
} from './profil.js';
import { liczSzum3D, szum3D } from './szum.js';
import {
  WARSTWA_DIST, materialBlony, materialChmury, materialCienia, materialKrawedzi, materialKuli, materialIskier, materialOdlamkow, materialSmug, materialSmugi, materialSwiatla, glebiaZnacznika, utworzZasoby
} from './materialy.tsl.js';

import { POZIOMY_PROMIENI, przejscieZrodla, zgloszeniePromieni } from '../promienieProfil.js';
import { utworzKwadPromieni } from '../promienie.tsl.js';

export { normalnaDysku, promienPierscienia, promienDysku, czasZycia, czasDoBlysku, czasZapasci, STROJENIE, NAZWY_PALET };

const N_SZUM = 64, N_RAMPA = 128;
/** Liczb na wybuch w `_pr` (promienie) i na światło kadłubów w `kadluby`: x, y, z sceny, zasięg [j.], barwa × moc, odległość połowy mocy [j.]. */
const N_PR = 13, N_KADL = 8;

/** Tekstura 3D szumu z danych RGBA8 (zawijana, liniowa, jeden poziom). */
export function teksturaSzumu3D(dane, N = N_SZUM) {
  const t = new THREE.Data3DTexture(dane, N, N, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.unpackAlignment = 1; t.name = 'wybuch reaktora — szum 3D'; t.needsUpdate = true;
  return t;
}
/** Rampa stygnięcia (wiersz na paletę) jako tekstura połówkowa. */
export function teksturaRampy() {
  const d = daneRampy(N_RAMPA), h = new Uint16Array(d.length);
  for (let i = 0; i < d.length; i++) h[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(h, N_RAMPA, NAZWY_PALET.length, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  t.name = 'wybuch reaktora — rampa stygnięcia'; t.needsUpdate = true;
  return t;
}

/** Geometria instancji z samą pozycją; pudła z góry — pozycje i tak przestawia wierzchołek. */
function instancje(zrodlo) {
  const g = new THREE.InstancedBufferGeometry();
  if (zrodlo.index) g.index = zrodlo.index;
  g.setAttribute('position', zrodlo.attributes.position);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
  return g;
}
const kwad = () => new THREE.PlaneGeometry(2, 2);
/** Wstęga smugi: x 0…1 wzdłuż, y −1…1 w poprzek. */
const wstega = () => { const g = new THREE.PlaneGeometry(1, 2, 28, 1); g.translate(0.5, 0, 0); return g; };

/** Wstęga krawędzi dysku: x 0…1 wokół, y −1…1 w poprzek. */
const okrag = () => { const g = new THREE.PlaneGeometry(1, 2, 192, 1); g.translate(0.5, 0, 0); return g; };

/** Siatki wybuchu na wspólnych zasobach (osobno — testy budują z nich WGSL w Node). [siatka, instancji na wybuch] */
export function utworzSiatki(Z) {
  const S = STROJENIE, L = [
    ['odłamki', new THREE.BoxGeometry(1.6, 1.6, 1.6), materialOdlamkow(Z), S.odlamkow, 0],
    ['cień', kwad(), materialCienia(Z), 1, 59],
    ['kula: tył', kwad(), materialKuli(Z, false), 1, 59.5],
    ['światło', kwad(), materialSwiatla(Z, false), 1, 60],
    ['smugi z tyłu', wstega(), materialSmug(Z, -1), S.smug, 61],
    ['chmura', kwad(), materialChmury(Z), 1, 62],
    ['smugi z przodu', wstega(), materialSmug(Z, 1), S.smug, 63],
    ['kula: przód', kwad(), materialKuli(Z, true), 1, 63.3],
    ['dysk: błona', kwad(), materialBlony(Z), 1, 63.5],
    ['dysk: krawędź', okrag(), materialKrawedzi(Z), 1, 63.6],
    ['zasłona', kwad(), materialSwiatla(Z, true), 2, 64],
    ['iskry', kwad(), materialIskier(Z), S.smug + S.iskier, 65],
    ['smuga obiektywu', kwad(), materialSmugi(Z), 1, 66],
    ['dysk: refrakcja', kwad(), materialBlony(Z, true), 1, 0]
  ];
  return L.map(([nazwa, geo, mat, ile, kolejnosc]) => {
    const s = new THREE.Mesh(instancje(geo), mat);
    s.name = `Wybuch reaktora — ${nazwa}`; s.frustumCulled = false; s.renderOrder = kolejnosc; s.userData.ile = ile;
    s.castShadow = s.receiveShadow = false;
    if (nazwa === 'dysk: refrakcja') s.layers.set(WARSTWA_DIST);
    return s;
  });
}

const pusty = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, opor: 0, L: 600, t0: 0, ziarno: 0, normalna: new Float32Array(3), paleta: 'pomaranczowy', zyje: false, k: 1, koniec: 0 });

export class WybuchReaktora {
  constructor({ Core3D, rodzic }) {
    this.Core3D = Core3D;
    this.grupa = new THREE.Group();
    this.grupa.name = 'Wybuch reaktora (Fable)';
    this.grupa.visible = false;
    rodzic.add(this.grupa);
    this.pula = Array.from({ length: STROJENIE.pula }, pusty);
    this.dane = new Float32Array(STROJENIE.pula * WIERSZY * 4);
    this.siatki = null; this.Z = null;
    // światła okolicy i bloom tej klatki (krok efektów Core3D czyta je przed passami)
    this.swiatla = new Float64Array(STROJENIE.pula * 5); this.nSwiatel = 0; this._b = new Float64Array(1);
    this.rampa = daneRampy(N_RAMPA);
    // PROMIENIE: zgłoszenie dla Core3D (najmocniejszy wybuch na ekranie), dane wybuchów tej klatki, kwad znacznika
    this.promienie = zgloszeniePromieni(); this.poziomPromieni = 'zwykle'; this.kwad = null;
    this._pr = new Float64Array(STROJENIE.pula * N_PR); this._prz = { klucz: -1, sila: 0 }; this._tObrazu = -1;
    // światło wprost na kadłubach: dwa najmocniejsze wybuchy klatki (klej podaje je materiałom okrętów)
    this.kadluby = new Float64Array(2 * N_KADL); this.nKadlubow = 0;
    this.dysk = false;           // w tej klatce jest krawędź dysku (warstwa DIST)
    this.stat = { aktywne: 0, odrzucone: 0, rysunki: 0 };
  }

  /** Szum 3D porcjami (po ~8 ms), siatki, wpis rozgrzewki, krok efektów (światło na okolicę, bloom). */
  async przygotuj() {
    if (this.siatki) return;
    const g = liczSzum3D(N_SZUM);
    let dane = null, t0 = performance.now();
    for (;;) {
      const r = g.next();
      if (r.done) { dane = r.value; break; }
      if (performance.now() - t0 > 8) { await new Promise((ok) => setTimeout(ok, 0)); t0 = performance.now(); }
    }
    this._zbuduj(dane);
    const C = this.Core3D;
    C?.warmup?.add({ name: 'wybuch reaktora (Fable)', objects: () => this.siatki, phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
    if (this.kwad) C?.warmup?.add({ name: 'wybuch reaktora (Fable): znacznik promieni', objects: () => [this.kwad], phase: 'loading', ortho: false });
    C?.addFxStep?.({ name: 'wybuch reaktora (Fable)', spawn: () => this._krokEfektow() });
  }

  _zbuduj(dane) {
    this.Z = utworzZasoby(this.dane, teksturaSzumu3D(dane), teksturaRampy());
    this.siatki = utworzSiatki(this.Z);
    for (const s of this.siatki) this.grupa.add(s);
    // promienie są w poście nowej gry (Core3D.jedenSwiat) — gdzie indziej alfy sceny nikt z przesunięcia nie czyta
    if (this.Core3D?.jedenSwiat === true) { this.kwad = utworzKwadPromieni(glebiaZnacznika(this.Z)); this.grupa.add(this.kwad); this.Core3D.promienieWybuchu = this.promienie; }
  }

  /** `opor` [1/s] — w powietrzu gaz wytraca pęd okrętu; 0 — dryf w próżni. */
  start({ x, y, z, vx = 0, vy = 0, vz = 0, opor = 0, L, t0, ziarno = 0.5, paleta = 'pomaranczowy' }) {
    let w = null;
    for (const q of this.pula) if (!q.zyje) { w = q; break; }
    if (!w) { w = this.pula[0]; for (const q of this.pula) if (q.t0 < w.t0) w = q; this.stat.odrzucone++; }
    w.x = x; w.y = y; w.z = z; w.vx = vx; w.vy = vy; w.vz = vz; w.opor = opor; w.L = Math.max(1, L); w.t0 = t0; w.k = skalaCzasu(w.L); w.koniec = czasZycia(w.L);
    w.ziarno = ((ziarno % 1) + 1) % 1; w.paleta = PALETY[paleta] ? paleta : 'pomaranczowy'; w.zyje = true;
    normalnaDysku(w.ziarno, 0, w.normalna);
    return true;
  }

  /** Barwa trwających i następnych wybuchów (przełącznik w grze — na żywo). */
  ustawPalete(paleta) { if (PALETY[paleta]) for (const w of this.pula) w.paleta = paleta; }

  /** Poziom promieni („Promienie wybuchu” w F2 — na żywo): klucz `POZIOMY_PROMIENI`. */
  ustawPromienie(poziom) { if (POZIOMY_PROMIENI[poziom]) this.poziomPromieni = poziom; }

  /** `grunt` — planeta pod wybuchem: pion i punkt gruntu względem początku, jasność dnia 0…1 [7 liczb] albo null. */
  klatka({ t, kamera, poczatek, grunt = null }) {
    this.nKadlubow = 0; this.promienie.on = false; this.promienie.jasne = this.promienie.ciemne = 0; if (this.kwad) this.kwad.visible = false;
    this.nSwiatel = 0; this._b[0] = 0; this.dysk = false;
    if (!this.siatki) return;
    let n = 0;
    const D = this.dane, S = this.swiatla;
    const e = kamera.matrixWorld.elements, Z = this.Z;
    // oko względem początku: kamera jest w SCENIE, początek w układzie rodzica (jego przesunięcie — początek fizyki)
    const r = this.grupa.parent.matrixWorld.elements;
    const ox = e[12] - r[12] - poczatek[0], oy = e[13] - r[13] - poczatek[1], oz = e[14] - r[14] - poczatek[2];
    for (let i = 0; i < this.pula.length; i++) {
      const w = this.pula[i];
      if (!w.zyje) continue;
      const dt = t - w.t0;
      if (dt > w.koniec) { w.zyje = false; continue; }
      const d = w.opor > 0 ? (1 - Math.exp(-w.opor * dt)) / w.opor : dt, x = w.x + w.vx * d - poczatek[0], y = w.y + w.vy * d - poczatek[1], z = w.z + w.vz * d - poczatek[2];
      const q = n * WIERSZY * 4;
      D[q] = x; D[q + 1] = y; D[q + 2] = z; D[q + 4] = dt;
      if (!wierszeWybuchu(D, q, w)) continue;
      if (D[q + 54] > 0.004) this.dysk = true;
      // światło na okolicę: barwa z rampy chmury, moc ze świecenia zalania
      const o = this.nSwiatel++ * 5;
      S[o] = r[12] + poczatek[0] + x; S[o + 1] = r[13] + poczatek[1] + y; S[o + 2] = r[14] + poczatek[2] + z; S[o + 3] = Math.max(V[I_LUNA], 0.045 * V[I_KULA]); S[o + 4] = i;
      // bloom słabnie tym mocniej, im większą część wysokości kadru zajmuje zalanie (z daleka to zwykły jasny punkt)
      const odl = Math.sqrt((x - ox) * (x - ox) + (y - oy) * (y - oy) + (z - oz) * (z - oz));
      const u = Math.min(1, (w.L * 1.5) / Math.max(1, odl * Math.tan(kamera.fov * Math.PI / 360)) / 0.25);
      const b = STROJENIE.bloom * Math.max(V[I_BLOOM], V[I_BLOOM0]) * u;
      if (b < this._b[0]) this._b[0] = b;
      this._zapiszPromienie(n, i, q, odl);
      this._dodajKadlub(w, S, o);
      n++;
    }
    this.grupa.visible = n > 0;
    this.stat.aktywne = n;
    for (const s of this.siatki) s.geometry.instanceCount = n * s.userData.ile;
    if (!n) return;
    zbierzZakres(Z.atr, 0, n * WIERSZY * 4);
    this.grupa.position.set(poczatek[0], poczatek[1], poczatek[2]);
    this._zglosPromienie(n, kamera, poczatek, grunt ? grunt[6] : 0);
    this.grupa.updateMatrixWorld(true);
    Z.uOko.value.set(ox, oy, oz);
    Z.uPrawo.value.set(e[0], e[1], e[2]); Z.uGora.value.set(e[4], e[5], e[6]); Z.uPrzod.value.set(-e[8], -e[9], -e[10]);
    Z.uFaza.value = (t * 143.7) % 1;
    if (grunt) {
      const [nx, ny, nz] = grunt, g = nx * (grunt[3] - ox) + ny * (grunt[4] - oy) + nz * (grunt[5] - oz);
      // zapas na drzewa, wały i pagórki; oko tuż nad ziemią dostaje ułamek swojej wysokości
      Z.uGrunt.value.set(e[0] * nx + e[1] * ny + e[2] * nz, e[4] * nx + e[5] * ny + e[6] * nz, e[8] * nx + e[9] * ny + e[10] * nz, Math.min(g + STROJENIE.nadGruntem, g * 0.25));
    } else Z.uGrunt.value.set(0, 0, 0, 0);
    Z.uDzien.value = grunt ? grunt[6] : 0;
    Z.uRefr.value = (this.Core3D?.distortionTarget?.height || this.Core3D?.composerTarget?.height || 1080) / 1440;
    Z.uPx.value = 2 * Math.tan(kamera.fov * Math.PI / 360) / (this.Core3D?.composerTarget?.height || 1080);
  }

  /** Chwila wybuchu `n` (slot puli `i`, wiersze od `q`) dla promieni: krzywe `V` przepadają przy następnym wybuchu. */
  _zapiszPromienie(n, i, q, odl) {
    const P = this._pr, o = n * N_PR, M = MIEJSCE, przed = this.dane[q + 4] < 0;
    P[o] = i; P[o + 1] = q; P[o + 2] = Math.max(V[M.promPocz], V[M.prom]);
    P[o + 3] = przed ? Math.max(0.05, V[M.kulaR]) : V[M.promR]; P[o + 4] = V[M.promZ]; P[o + 5] = V[M.promC]; P[o + 6] = V[M.promU]; P[o + 7] = V[M.promRef];
    P[o + 8] = P[o + 2] * this.pula[i].L / Math.max(1, odl);      // waga: siła × rozmiar na ekranie
  }

  /** Dwa najmocniejsze światła na kadłubach (moc × rozmiar wybuchu). */
  _dodajKadlub(w, S, o) {
    const C = STROJENIE.kadluby, moc = C.moc * Math.max(V[MIEJSCE.kadlPocz], V[MIEJSCE.kadl]), K = this.kadluby;
    if (!(moc > 0.01)) return;
    let j = this.nKadlubow;
    if (j < 2) this.nKadlubow++;
    else { j = K[3] * (K[4] + K[5] + K[6]) < K[N_KADL + 3] * (K[N_KADL + 4] + K[N_KADL + 5] + K[N_KADL + 6]) ? 0 : 1; }
    const k = 4 * (NAZWY_PALET.indexOf(w.paleta) * N_RAMPA + Math.round(V[MIEJSCE.promU] * (N_RAMPA - 1))), R = this.rampa, m = moc / Math.max(R[k], R[k + 1], R[k + 2], 1e-3);
    const q = j * N_KADL;
    K[q] = S[o]; K[q + 1] = S[o + 1]; K[q + 2] = S[o + 2]; K[q + 3] = C.zasieg * w.L;
    K[q + 4] = R[k] * m; K[q + 5] = R[k + 1] * m; K[q + 6] = R[k + 2] * m; K[q + 7] = C.blisko * w.L;
  }

  /** Zgłoszenie promieni najmocniejszego z `n` wybuchów i kwad znacznika w płaszczyźnie jego środka. W dzień cień w blasku nie schodzi do czerni. */
  _zglosPromienie(n, kamera, poczatek, dzien) {
    const teraz = this.Core3D?.frameNowMs?.() ?? 0, dt = this._tObrazu < 0 ? 0 : Math.min(0.1, Math.max(0, (teraz - this._tObrazu) / 1000));
    this._tObrazu = teraz;
    const Q = POZIOMY_PROMIENI[this.poziomPromieni], P = this._pr, X = this._prz;
    if (!this.kwad || !(Q.jasne > 0)) { X.klucz = -1; return; }
    let naj = -1, waga = 1e-5, biezacy = -1;
    for (let j = 0; j < n; j++) {
      const o = j * N_PR;
      if (P[o] === X.klucz && P[o + 2] > 1e-3) biezacy = j;
      if (P[o + 8] > waga) { waga = P[o + 8]; naj = j; }
    }
    if (naj < 0) { X.klucz = -1; return; }
    // obecne źródło trzyma się, dopóki nowe nie jest wyraźnie mocniejsze (dwa podobne wybuchy nie przerzucają się promieniami)
    if (biezacy >= 0 && P[biezacy * N_PR + 8] * 1.3 > waga) naj = biezacy;
    przejscieZrodla(X, P[naj * N_PR], dt, biezacy >= 0);
    const j = X.klucz === P[naj * N_PR] ? naj : biezacy, o = j * N_PR, q = P[o + 1], D = this.dane, r = this.promienie, w = this.pula[P[o]], rod = this.grupa.parent.matrixWorld.elements;
    const k = 4 * (NAZWY_PALET.indexOf(w.paleta) * N_RAMPA + Math.round(P[o + 6] * (N_RAMPA - 1))), R = this.rampa, m = Math.max(R[k], R[k + 1], R[k + 2], 1e-3);
    r.on = true; r.L = w.L; r.x = rod[12] + poczatek[0] + D[q]; r.y = rod[13] + poczatek[1] + D[q + 1]; r.z = rod[14] + poczatek[2] + D[q + 2];
    r.jasne = Q.jasne * P[o + 2] * X.sila; r.ciemne = Q.ciemne * P[o + 5] * X.sila * (1 - 0.65 * dzien); r.R = P[o + 3]; r.zasieg = P[o + 4]; r.ref = P[o + 7];
    if (D[q + 4] > 0.02 && D[q + 8] > 1e-3) {
      // po błysku barwa samego zalania na 2,2 L — mgiełka jest jego częścią, nie drugim światłem
      const B = swiatloCpu(D, q, 2.2, r.barwa), s = Math.max(B[0], B[1], B[2], 1e-6);
      B[0] /= s; B[1] /= s; B[2] /= s;
    } else { r.barwa[0] = R[k] / m; r.barwa[1] = R[k + 1] / m; r.barwa[2] = R[k + 2] / m; }
    r.zal[0] = D[q + 8]; r.zal[1] = D[q + 13]; r.zal[2] = D[q + 12]; r.zal[3] = D[q + 9] * (D[q + 4] > 0 ? 1 : 0); r.zal[4] = D[q + 14];
    this.kwad.visible = true;
    this.kwad.position.set(D[q], D[q + 1], D[q + 2]); this.kwad.quaternion.setFromRotationMatrix(kamera.matrixWorld); this.kwad.scale.setScalar(w.L);
  }

  /** Krok efektów Core3D: światło na kadłuby okolicy (siatka świateł) i osłabienie bloomu w trakcie zalania. */
  _krokEfektow() {
    const fx = this.Core3D?.fx;
    if (!fx || !this.stat.aktywne) return;
    if (this._b[0] < 0) fx.post.bloomBoost = (fx.post.bloomBoost || 0) + this._b[0] * (this.Core3D.bloomBaseStrength || 0);
    if (this.dysk) this.Core3D.setDistortLayerActive(true);
    const S = this.swiatla, C = STROJENIE.swiatlo;
    for (let i = 0; i < this.nSwiatel; i++) {
      const o = i * 5, w = this.pula[S[o + 4]], moc = S[o + 3] * C.moc;
      if (!(moc > 0.05)) continue;
      const k = 4 * (NAZWY_PALET.indexOf(w.paleta) * N_RAMPA + Math.round((0.52 - 0.22 * S[o + 3]) * (N_RAMPA - 1))), R = this.rampa, m = Math.max(R[k], R[k + 1], R[k + 2], 1e-3);
      fx.lights.point(S[o], -S[o + 1], R[k] / m, R[k + 1] / m, R[k + 2] / m, moc, C.zasieg * w.L, S[o + 2]);
    }
  }

  wyczysc() {
    for (const w of this.pula) w.zyje = false;
    this.promienie.on = false; this._prz.klucz = -1; this.nKadlubow = 0; if (this.kwad) this.kwad.visible = false;
    this.grupa.visible = false; this.stat.aktywne = 0; this.nSwiatel = 0; this._b[0] = 0;
    if (this.siatki) for (const s of this.siatki) s.geometry.instanceCount = 0;
  }

  stats() { return { aktywne: this.stat.aktywne, odrzucone: this.stat.odrzucone, bloom: this._b[0] }; }
}

/** Egzemplarz bez Core3D i rozgrzewki (testy): dane szumu od razu, mała kostka. */
export function wybuchDoTestow(rodzic = new THREE.Object3D(), N = 8) {
  const w = new WybuchReaktora({ Core3D: null, rodzic });
  const d = szum3D(N, 1);
  w.Z = utworzZasoby(w.dane, teksturaSzumu3D(d, N), teksturaRampy());
  w.siatki = utworzSiatki(w.Z);
  for (const s of w.siatki) w.grupa.add(s);
  return w;
}
