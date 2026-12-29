// PARA I DYM Z ROZDARĆ KADŁUBA W POWIETRZU (TSL) — jeden pierścień porcji i jeden rysunek na wszystkie okręty.
//
// Metoda za RallyBench (`src/fx/steam.wgsl`, `docs/fx.md`; https://github.com/matthewthedude/rallybench, MIT, © 2026 @matthewabides): porcja jest
// kawałkiem zasłony tak długim jak droga do sąsiadki, powietrze ją hamuje, unosi i fałduje wirami, a bryły pojazdu nie przebija.
// U nas bez pamięci toru okrętu: procesor zapisuje tylko narodziny (miejsce, prędkość), a resztę drogi karta liczy wzorem od wieku. Dlatego
// smuga zostaje tam, gdzie powstała: skręt zostawia łuk, a pauza ją zatrzymuje.
//
//  - RUCH: opór liniowy względem wiatru, wznoszenie, trzy skale wirów z tekstury curl w układzie POWIETRZA (nie okrętu);
//  - KADŁUB: porcja w środku bryły albo tuż przy niej jest wypychana po polu odległości (`poleKadluba.js`) w bieżącej pozie okrętu;
//  - OBRAZ: kształt daje szum 3D czytany w miejscu piksela, wspólny dla wszystkich porcji. Nakładające się porcje pokazują jedną, ciągłą
//    chmurę, a nie rząd kulek. Druga próbka w stronę Słońca daje jasną i ciemną stronę kłębów;
//  - ŚWIATŁO: Słońce z cieniem planet i światło nieba, nic własnego. W nocy dym jest ciemny.
//
// TRZY RYSUNKI po świecie (`Core3D.addPoSwiecie`, wzór: `swiatlaOkretow/snopy.js`): głębia świata w połowie rozdzielczości, porcje w małym celu bez
// wygładzania, nakładka na cel sceny. Dym jest miękki, więc mały obraz mu wystarcza, a wprost w celu MSAA kilkadziesiąt warstw kosztowało 4–7 ms.
// Porcja gaśnie miękko przy powierzchni, za którą wchodzi. Nakładka wybiera teksele z głębi własnego piksela, więc krawędź kadłuba jest
// ostra, a alfy celu nie rusza (znaczniki Słońca, reguła `slonce-gry`).
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Discard, cameraProjectionMatrix, cameraWorldMatrix, clamp, dot, exp, float, floor, fract, instancedBufferAttribute, int, ivec2, length, max, min, mix, modelViewMatrix,
  normalize, positionGeometry, pow, renderGroup, screenCoordinate, select, smoothstep, sqrt, step, texture3D, textureLoad, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { fxNoise } from '../fx/noise.js';
import { PierscienUpustu, CZASTKA } from '../dekompresja/upust3D.js';
import { widocznoscSlonca3D } from '../slonce/cienCial.js';
import { resizeRenderTarget } from '../renderTargetResize.js';
import { renderCzyszczac } from '../czyszczenieWPassie.js';
import { PIETRO, POLE, polowkiPola, przeliczPole, pudloPola } from './poleKadluba.js';

export const POJEMNOSC = 16384;
/** Okrętów, których bryłę porcje omijają naraz. */
export const OKRETOW = 8;
/** Ile razy mniejszy (w każdej osi) jest obraz smugi od obrazu gry. */
export const MNIEJSZY = 3;
const GLEBIA = 1000;                  // głębia w małym celu: GLEBIA / odległość wzdłuż osi widoku, 0 — niebo
const WPIS = 5;                       // vec4 na okręt: trzy osie z położeniem, róg pudła z piętrem, wymiary pudła z ważnością
/** Ile porcji zostaje, gdy urosną: `ZOSTAJE` · promień na starcie / promień teraz (lustro w podglądzie narzędzi). */
export const ZOSTAJE = 1.2;
/** O tyle rzednie dym, który leży między okiem a okrętem gracza. */
const ODSLANIA = 0.92;
/** Okres szumu [m]; wszystkie skale są jego dzielnikami, więc początek pierścienia i wiatr można zwinąć w double. */
export const OKRES = 900;
/** Okresy wzoru [m]: duży i drobny. Połowa `OKRES` musi się dzielić przez pierwszy i przez trzykrotność drugiego (obrócony układ). */
export const SZUM = Object.freeze([450, 150]);

const wspolny = v => uniform(v).setGroup(renderGroup);
const celSmugi = nazwa => {
  const c = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  c.texture.colorSpace = THREE.NoColorSpace; c.texture.name = nazwa;
  return c;
};

export class Smuga3D {
  /** slonce — wspólny wektor KU Słońcu (`SwiatOkretow3D.kierunekSlonca`), rodzic — grupa w układzie fizyki, glebiaSceny — głębia celu sceny. */
  constructor(slonce, rodzic, glebiaSceny, max = POJEMNOSC) {
    this.rodzic = rodzic;
    this.pula = new PierscienUpustu(max);
    this.bufor = new THREE.InstancedInterleavedBuffer(this.pula.dane, CZASTKA, 1);
    this.bufor.clearUpdateRanges = () => {};
    this._z = [];
    this.poczatek = [0, 0, 0]; this.jest = false;
    this.U = { czas: wspolny(0), wiatr: wspolny(new THREE.Vector3()), gora: wspolny(new THREE.Vector3(0, 0, 1)), faza: wspolny(new THREE.Vector3()), sito: wspolny(1), gracz: wspolny(new THREE.Vector4(0, 0, 0, 0)),
      promien: wspolny(new THREE.Color(1, 1, 1)), niebo: wspolny(new THREE.Color(0, 0, 0)), slonce: wspolny(slonce),
      // bufor sceny [px] i mały cel [teksele]; GLEBIA / near i / far; prostokąt nakładki w NDC (x0, y0, x1, y1)
      rozm: uniform(new THREE.Vector4(1, 1, 1, 1)), bliskoDaleko: uniform(new THREE.Vector2(1, 0)), okno: uniform(new THREE.Vector4(-1, -1, 1, 1)) };
    this.glebia = celSmugi('smuga: głębia'); this.cel = celSmugi('smuga: obraz');
    this.statki = Array.from({ length: OKRETOW * WPIS }, () => new THREE.Vector4());
    // piętra pól modeli; puste piętro to „daleko od wszystkiego”
    this.dane = new Uint16Array(PIETRO * POLE.PIETER);
    this.pole = new THREE.Data3DTexture(this.dane, POLE.W, POLE.H, POLE.D * POLE.PIETER);
    this.pole.format = THREE.RedFormat; this.pole.type = THREE.HalfFloatType; this.pole.minFilter = this.pole.magFilter = THREE.LinearFilter;
    this.pole.unpackAlignment = 1; this.pole.needsUpdate = true; this.pole.name = 'smuga: pola kadłubów';
    this.modele = new Map();          // klucz modelu → { pietro, gotowe, ob, ostatnio }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 1;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.siatka = new THREE.Mesh(g, materialSmugi(this.bufor, this.U, uniformArray(this.statki, 'vec4').setGroup(renderGroup), this.pole, this.glebia.texture));
    this.siatka.name = 'para i dym z rozdarć';
    this.siatka.frustumCulled = false; this.siatka.castShadow = this.siatka.receiveShadow = false;
    this.siatka.matrixAutoUpdate = false;
    this.siatka.visible = false;
    this.scena = new THREE.Scene(); this.scena.name = 'smuga: porcje'; this.scena.add(this.siatka);
    this.quadGlebi = new THREE.QuadMesh(materialGlebi(glebiaSceny, this.U)); this.quadGlebi.name = 'smuga: głębia';
    this.nakladka = new THREE.Mesh(g.clone(), materialNakladki(this.U, this.glebia.texture, this.cel.texture));
    this.nakladka.name = 'smuga: nakładka'; this.nakladka.frustumCulled = false;
    this.scenaNakladki = new THREE.Scene(); this.scenaNakladki.name = 'smuga: nakładka'; this.scenaNakladki.add(this.nakladka);
    this._barwa = new THREE.Color(); this._p = [0, 0, 0]; this._v4 = new THREE.Vector4(); this._m = new THREE.Matrix4();
    /** Ile porcji obejrzało ostatnie szukanie prostokąta i część ekranu, którą zajmuje [0…1]. */
    this.ekran = 0;
  }

  /** Lepki początek pierścienia (układ fizyki, double); żywe porcje zostają na miejscu. */
  ustawPoczatek(x, y, z, t) {
    const p = this.poczatek, dx = x - p[0], dy = y - p[1], dz = z - p[2];
    if (this.jest && dx * dx + dy * dy + dz * dz < 4000 * 4000) return;
    p[0] = x; p[1] = y; p[2] = z; this.jest = true;
    if (this.pula.zyjeDo > t) this.pula.przesun(dx, dy, dz, t);
  }

  /**
   * Prostokąt smugi na ekranie z próby żywych porcji (tor bez wirów, z zapasem) → `okno`; false — nic w kadrze.
   * Nakładka rysuje tylko jego, więc dym daleko w rogu nie kosztuje całego ekranu.
   */
  _okno(kamera) {
    const d = this.pula.dane, n = this.pula.uzyte, krok = Math.max(1, Math.floor(n / 500)), t = this.U.czas.value, W = this.U.wiatr.value, G = this.U.gora.value, v = this._v4, p = this._p, e = kamera.projectionMatrix.elements;
    let x0 = 2, y0 = 2, x1 = -2, y1 = -2;
    this._m.multiplyMatrices(kamera.matrixWorldInverse, this.siatka.matrixWorld);
    for (let i = 0; i < n; i += krok) {
      const o = i * CZASTKA, w = t - d[o + 3];
      if (!(w >= 0) || w > d[o + 7]) continue;
      const k = Math.max(0.05, d[o + 13]), h = (1 - Math.exp(-k * w)) / k, u = d[o + 14] * (w - (1 - Math.exp(-0.8 * w)) / 0.8);
      p[0] = d[o] + W.x * w + (d[o + 4] - W.x) * h + G.x * u; p[1] = d[o + 1] + W.y * w + (d[o + 5] - W.y) * h + G.y * u; p[2] = d[o + 2] + W.z * w + (d[o + 6] - W.z) * h + G.z * u;
      v.set(p[0], p[1], p[2], 1).applyMatrix4(this._m);
      const r = 1.6 * d[o + 9] + d[o + 15] + 70, z = -v.z;
      if (z < -r) continue;
      if (z < 1.2 * r) { x0 = y0 = -1; x1 = y1 = 1; break; }      // oko w smudze: cały ekran
      const cx = v.x * e[0] / z, cy = v.y * e[5] / z, rx = r * e[0] / z, ry = r * e[5] / z;
      if (cx - rx < x0) x0 = cx - rx; if (cx + rx > x1) x1 = cx + rx; if (cy - ry < y0) y0 = cy - ry; if (cy + ry > y1) y1 = cy + ry;
    }
    x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    this.ekran = x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) / 4 : 0;
    this.U.okno.value.set(x0, y0, x1, y1);
    return this.ekran > 0;
  }

  /** Krok po świecie: głębia → porcje → nakładka. `kamera` — kamera tego renderu, `celSceny` — cel sceny gry. */
  rysuj(renderer, kamera, celSceny) {
    if (!this.siatka.visible || kamera.isPerspectiveCamera !== true) return;
    const W = celSceny.width, H = celSceny.height, w = Math.ceil(W / MNIEJSZY), h = Math.ceil(H / MNIEJSZY), p = this.poczatek, S = this.siatka;
    S.matrixWorld.makeTranslation(p[0], p[1], p[2]).premultiply(this.rodzic.matrixWorld); S.matrix.copy(S.matrixWorld); S.matrixWorldNeedsUpdate = false;
    if (!this._okno(kamera)) return;
    this.U.rozm.value.set(W, H, w, h); this.U.bliskoDaleko.value.set(GLEBIA / kamera.near, GLEBIA / kamera.far);
    const alfa = renderer.getClearAlpha(), barwa = renderer.getClearColor(this._barwa);
    try {
      kamera.layers.set(0);
      resizeRenderTarget(this.glebia, Math.ceil(W / 2), Math.ceil(H / 2), renderer);
      renderer.setRenderTarget(this.glebia); this.quadGlebi.render(renderer);
      resizeRenderTarget(this.cel, w, h, renderer);
      renderer.setRenderTarget(this.cel); renderer.setClearColor(0x000000, 0); renderCzyszczac(renderer, this.scena, kamera, true, false, false);
      renderer.setRenderTarget(celSceny); renderer.render(this.scenaNakladki, kamera);
    } finally { renderer.setClearColor(barwa, alfa); }
  }

  /** Potoki pod kurtyną, każdy w swojej scenie i na swoim celu (inny cel to inny klucz). → Promise. */
  rozgrzej(renderer, kamera, celSceny, compileAsyncNaCelu) {
    const przed = renderer.getRenderTarget(), maska = kamera.layers.mask, v = this.siatka.visible, n = this.siatka.geometry.instanceCount, czeka = [];
    if (renderer.info.calls === 0) renderer.info.calls = 1;                    // pułapka 45
    renderer.initRenderTarget(celSceny);                                       // głębia sceny musi wiedzieć, ile ma próbek
    this.siatka.visible = true; this.siatka.geometry.instanceCount = 2;
    try {
      kamera.layers.set(0);
      for (const [cel, scena, kam] of [[this.glebia, this.quadGlebi, this.quadGlebi.camera], [this.cel, this.scena, kamera], [celSceny, this.scenaNakladki, kamera]]) { renderer.setRenderTarget(cel); czeka.push(compileAsyncNaCelu(renderer, scena, kam)); }
    } finally { renderer.setRenderTarget(przed); kamera.layers.mask = maska; this.siatka.visible = v; this.siatka.geometry.instanceCount = n; }
    return Promise.all(czeka);
  }

  /**
   * Nowa porcja: miejsce i prędkość w układzie fizyki, chwila, życie [s], promień od / do [m], krycie, los 0…1, dym 0…1 (0 — para; + 2 — duży okręt, grubszy wzór), opór [1/s],
   * wznoszenie [m/s], pół długości zasłony [m], bok −1…1 (ku Słońcu od środka smugi), grubość smugi (tłumi światło), miejsce okrętu −1…7, wiry (mnożnik).
   */
  dodaj(x, y, z, vx, vy, vz, t0, zycie, r0, r1, krycie, los, dym, opor, wznos, dl, bok, grub, okret, wiry) {
    const d = this.pula.dane, o = this.pula.nowa(t0, zycie), p = this.poczatek;
    d[o] = x - p[0]; d[o + 1] = y - p[1]; d[o + 2] = z - p[2];
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz;
    d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = krycie; d[o + 11] = los;
    d[o + 12] = dym; d[o + 13] = opor; d[o + 14] = wznos; d[o + 15] = dl;
    d[o + 16] = bok; d[o + 17] = grub; d[o + 18] = okret; d[o + 19] = wiry;
  }

  /** Pole kadłuba modelu: raz, w workerze (bez niego na stronie). Miejsc jest `POLE.PIETER`, najdawniej używane ustępuje. */
  wezModel(d, nr) {
    let m = this.modele.get(d.klucz);
    if (m) { m.ostatnio = nr; return m; }
    let pietro = this.modele.size;
    if (pietro >= POLE.PIETER) {
      let stary = null;
      for (const [k, q] of this.modele) if (q.gotowe && (!stary || q.ostatnio < this.modele.get(stary).ostatnio)) stary = k;
      if (stary === null || this.modele.get(stary).ostatnio >= nr - 1) return null;
      pietro = this.modele.get(stary).pietro; this.modele.delete(stary);
    }
    const o = d.obrys, ob = { x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, z0: o.z0, z1: o.z1 }, T = { pos: d.glb.trafienia.pos, tri: d.glb.trafienia.tri };
    m = { pietro, gotowe: false, pudlo: pudloPola(ob), ostatnio: nr };
    this.modele.set(d.klucz, m);
    const wpisz = w => { if (this.modele.get(d.klucz) !== m) return; this.dane.set(w, pietro * PIETRO); this.pole.needsUpdate = true; m.gotowe = true; };
    if (typeof Worker === 'undefined') { wpisz(polowkiPola(przeliczPole(T, ob))); return m; }
    const w = new Worker(new URL('./poleKadluba.worker.js', import.meta.url), { type: 'module', name: 'smuga-pole' });
    w.onmessage = ({ data }) => { w.terminate(); wpisz(data); };
    w.onerror = e => { w.terminate(); console.warn('[smuga] pole kadłuba bez workera: ' + (e.message || e)); wpisz(polowkiPola(przeliczPole(T, ob))); };
    w.postMessage({ T, obrys: ob });
    return m;
  }

  /** Poza okrętu w tej klatce: `rama` obrazu (pos, R wierszami, sh), model z `wezModel` albo null (bryły nie ma: wrak w kawałkach). */
  ustawOkret(i, rama, sh, m) {
    const o = i * WPIS, S = this.statki, R = rama.R, p = this.poczatek;
    const x = rama.pos[0] + R[0] * sh[0] + R[1] * sh[1] + R[2] * sh[2] - p[0], y = rama.pos[1] + R[3] * sh[0] + R[4] * sh[1] + R[5] * sh[2] - p[1], z = rama.pos[2] + R[6] * sh[0] + R[7] * sh[1] + R[8] * sh[2] - p[2];
    S[o].set(R[0], R[3], R[6], x); S[o + 1].set(R[1], R[4], R[7], y); S[o + 2].set(R[2], R[5], R[8], z);
    if (m?.gotowe) { S[o + 3].set(m.pudlo.x0, m.pudlo.y0, m.pudlo.z0, m.pietro); S[o + 4].set(m.pudlo.dx, m.pudlo.dy, m.pudlo.dz, 1); } else S[o + 4].w = 0;
  }
  zwolnijOkret(i) { this.statki[i * WPIS + 4].w = 0; }

  /** Wiatr i pion planety [układ fizyki], światło: barwa Słońca i nieba, `sito` — część porcji, które się rysują. */
  otoczenie(czas, wiatr, gora, promien, niebo, sito) {
    const U = this.U, p = this.poczatek, f = (a, w) => { const v = (a - w * czas) % OKRES; return v < 0 ? v + OKRES : v; };
    U.czas.value = czas; U.wiatr.value.set(wiatr[0], wiatr[1], wiatr[2]); U.gora.value.set(gora[0], gora[1], gora[2]);
    U.faza.value.set(f(p[0], wiatr[0]), f(p[1], wiatr[1]), f(p[2], wiatr[2]));
    U.promien.value.setRGB(promien[0], promien[1], promien[2]); U.niebo.value.setRGB(niebo[0], niebo[1], niebo[2]); U.sito.value = sito;
  }

  /** Okręt gracza (układ fizyki) i promień, w którym dym przed nim rzednie [m]; 0 — bez odsłaniania. */
  ustawGracza(x, y, z, r) { const p = this.poczatek; this.U.gracz.value.set(x - p[0], y - p[1], z - p[2], r); }

  klatka(czas, ukryta = false) {
    this.U.czas.value = czas;
    this.siatka.visible = !ukryta && this.pula.zyjeDo > czas;
    this.siatka.geometry.instanceCount = Math.max(1, this.pula.uzyte);
    const Z = this.pula.zakresy(this._z);
    if (!Z.length) return;
    const R = this.bufor.updateRanges;
    R.length = 0;
    for (let i = 0; i < Z.length; i++) R.push({ start: Z[i][0], count: Z[i][1] });
    this.bufor.needsUpdate = true;
  }

  wyczysc() { this.pula.wyczysc(); this.siatka.visible = false; this.jest = false; }
}

/** Położenie porcji po `t` s bez wirów i kadłuba — lustro wzoru z shadera (testy, narzędzia). */
export function drogaCpu(p, v, wiatr, gora, opor, wznos, t, out = [0, 0, 0]) {
  const e = (1 - Math.exp(-opor * t)) / opor, w = wznos * (t - (1 - Math.exp(-0.8 * t)) / 0.8);
  for (let i = 0; i < 3; i++) out[i] = p[i] + wiatr[i] * t + (v[i] - wiatr[i]) * e + gora[i] * w;
  return out;
}

/** Graf raz. */
function materialSmugi(bufor, U, statki, polePola, glebia) {
  const at = o => instancedBufferAttribute(bufor, 'vec4', CZASTKA, o);
  const A = at(0), B = at(4), C = at(8), D = at(12), E = at(16);
  const vA = varyingProperty('vec4', 'vSmugaA');       // kwad −1…1, krycie, wiek 0…1
  const vB = varyingProperty('vec4', 'vSmugaB');       // miejsce piksela w układzie szumu [m], dym 0…1
  const vC = varyingProperty('vec3', 'vSmugaC');       // światło Słońca po cieniu planet i samej smugi
  const vD = varyingProperty('vec4', 'vSmugaD');       // Słońce w osiach kwadu, gęstość wzoru (1 albo 0,5)
  const vE = varyingProperty('vec2', 'vSmugaE');       // odległość porcji wzdłuż osi widoku, 1 / promień
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'smuga/para i dym';
  m.lights = false; m.fog = false; m.transparent = true; m.depthTest = m.depthWrite = false;
  m.side = THREE.DoubleSide; m.forceSinglePass = true; m.map = null; m.alphaMap = null;
  m.blending = THREE.CustomBlending; m.blendEquation = m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = false;
  const curl = fxNoise.curl3D(), szum = fxNoise.noise3D();
  const N = vec3(POLE.W, POLE.H, POLE.D), pol = vec3(0.5).div(N);

  m.vertexNode = Fn(() => {
    const a = vec4(A).toVar(), b = vec4(B).toVar(), c = vec4(C).toVar(), d = vec4(D).toVar(), e = vec4(E).toVar();
    const duzy = float(step(1.5, d.x)).toVar(), dym = float(d.x.sub(duzy.mul(2.0))).toVar();
    const wiek = float(U.czas.sub(a.w)).toVar(), u = float(clamp(wiek.div(max(b.w, 1e-3)), 0.0, 1.0)).toVar();
    // Porcje rosną, a droga między nimi nie, więc stara smuga miałaby ich nad sobą ponad sto. Im większa porcja, tym mniej ich zostaje:
    // zbędne gasną płynnie, a pozostałe gęstnieją o tyle samo. `sito` to samo robi dla smugi na pół ekranu.
    const r = float(mix(c.x, c.y, sqrt(u).mul(0.55).add(u.mul(0.45)))).toVar(), los2 = float(fract(c.w.mul(61.7).add(0.137))).toVar();
    const zostaje = float(clamp(c.x.mul(ZOSTAJE).add(d.w.mul(2.0)).div(max(r, 1.0)), 0.07, 1.0).mul(U.sito)).toVar();
    const trwa = float(clamp(zostaje.sub(los2).div(zostaje.mul(0.2)), 0.0, 1.0)).toVar();
    const zyje = float(step(0.0, wiek).mul(step(wiek, b.w)).mul(step(1e-4, trwa))).toVar();
    const wynik = vec4(2.0, 2.0, 2.0, 1.0).toVar();
    vA.assign(vec4(0.0)); vB.assign(vec4(0.0)); vC.assign(vec3(0.0)); vE.assign(vec2(1.0)); vD.assign(vec4(0.0));
    If(zyje.greaterThan(0.5), () => {
      const t = float(max(wiek, 0.0)).toVar(), h = float(exp(d.y.negate().mul(t)).oneMinus()).toVar();
      const wzg = vec3(b.xyz.sub(U.wiatr)).toVar();
      const p = vec3(a.xyz.add(U.wiatr.mul(t)).add(wzg.mul(h.div(max(d.y, 0.05))))
        .add(U.gora.mul(d.z.mul(t.sub(exp(t.mul(-0.8)).oneMinus().div(0.8)))))).toVar();
      // — wiry powietrza: duży wygina całą smugę, małe ją strzępią
      const q0 = vec3(p.add(U.faza)).toVar(), rozwoj = float(exp(t.mul(-0.55)).oneMinus()).mul(e.w).toVar();
      const w1 = texture3D(curl, q0.div(OKRES)).level(0), w2 = texture3D(curl, q0.yzx.div(OKRES).add(vec3(0.31, 0.07, 0.59))).level(0);
      const w3 = texture3D(curl, q0.div(OKRES / 4).add(vec3(0.17, 0.53, 0.29))).level(0), w4 = texture3D(curl, q0.zxy.div(OKRES / 4).add(vec3(0.71, 0.13, 0.43))).level(0);
      const w5 = texture3D(curl, q0.yxz.div(OKRES / 12).add(vec3(0.05, 0.37, 0.83))).level(0);
      p.addAssign(vec3(w1.x, w1.y.add(w2.x), w2.y).mul(rozwoj.mul(21.0)).add(vec3(w3.x, w3.y.add(w4.x), w4.y).mul(rozwoj.mul(9.5))).add(vec3(w5.x, w5.z.mul(1.4), w5.y).mul(rozwoj.mul(3.4))));
      // — kadłub: porcja nie wchodzi w bryłę, zsuwa się po polu odległości
      If(e.z.greaterThan(-0.5), () => {
        const i0 = int(e.z.add(0.5)).mul(WPIS).toVar();
        const s0 = vec4(statki.element(i0)).toVar(), s1 = vec4(statki.element(i0.add(1))).toVar(), s2 = vec4(statki.element(i0.add(2))).toVar(), s3 = vec4(statki.element(i0.add(3))).toVar(), s4 = vec4(statki.element(i0.add(4))).toVar();
        If(s4.w.greaterThan(0.5), () => {
          const g = vec3(p.sub(vec3(s0.w, s1.w, s2.w))).toVar();
          const q = vec3(dot(s0.xyz, g), dot(s1.xyz, g), dot(s2.xyz, g)).toVar();
          const probka = w => { const n = vec3(w.sub(s3.xyz).div(s4.xyz)).toVar(), k = vec3(clamp(n, pol, vec3(1.0).sub(pol))).toVar();
            return texture3D(polePola, vec3(k.x, k.y, k.z.add(s3.w).div(POLE.PIETER))).level(0).r.add(length(n.sub(k).mul(s4.xyz))); };
          const chce = float(r.mul(0.62).add(3.0)).toVar(), dist = float(probka(q)).toVar();
          If(dist.lessThan(chce), () => {
            const eps = vec3(s4.xyz.div(N)).toVar();
            Loop(3, () => {
              const gr = vec3(probka(q.add(vec3(eps.x, 0.0, 0.0))).sub(probka(q.sub(vec3(eps.x, 0.0, 0.0)))).div(eps.x),
                probka(q.add(vec3(0.0, eps.y, 0.0))).sub(probka(q.sub(vec3(0.0, eps.y, 0.0)))).div(eps.y),
                probka(q.add(vec3(0.0, 0.0, eps.z))).sub(probka(q.sub(vec3(0.0, 0.0, eps.z)))).div(eps.z)).toVar();
              q.addAssign(gr.div(max(length(gr), 0.05)).mul(max(chce.sub(dist), 0.0)));
              dist.assign(probka(q));
            });
            p.assign(vec3(s0.w, s1.w, s2.w).add(vec3(s0.x, s0.y, s0.z).mul(q.x)).add(s1.xyz.mul(q.y)).add(s2.xyz.mul(q.z)));
          });
        });
      });
      // — kwad: wzdłuż lotu rozciągnięty do sąsiadek, w poprzek promień porcji
      const oko = vec4(modelViewMatrix.mul(vec4(p, 1.0))).toVar(), kO = vec3(modelViewMatrix.mul(vec4(wzg, 0.0)).xyz).toVar(), dlK = float(max(length(kO), 1e-3)).toVar();
      const pl = vec2(kO.xy.div(dlK)).toVar(), lp = float(length(pl)).toVar();
      const kier = vec2(mix(vec2(1.0, 0.0), pl.div(max(lp, 1e-4)), step(1e-3, lp))).toVar();
      const obrot = float(fract(c.w.mul(17.3)).sub(0.5).mul(0.9)).toVar();
      kier.assign(normalize(kier.add(vec2(kier.y.negate(), kier.x).mul(obrot.mul(u)))));
      const polDl = float(r.add(d.w.mul(h).mul(lp))).toVar(), k0 = vec2(positionGeometry.xy).toVar();
      const przes = vec3(kier.x.mul(k0.x).mul(polDl).sub(kier.y.mul(k0.y).mul(r)), kier.y.mul(k0.x).mul(polDl).add(kier.x.mul(k0.y).mul(r)), 0.0).toVar();
      const dal = float(max(oko.z.negate(), 0.1)).toVar();
      // — krycie: ta sama masa na rosnącym polu, wejście i zejście, zanik tuż przed okiem
      const pole0 = c.x.mul(c.x), pole1 = r.mul(polDl);
      const kr = float(c.z.mul(pow(clamp(pole0.div(max(pole1, 1.0)), 0.0, 1.0), 0.42)).mul(smoothstep(0.0, 0.10, t)).mul(smoothstep(0.55, 1.0, u).oneMinus()).mul(smoothstep(r.mul(0.5), r.mul(2.6), dal))).toVar();
      kr.assign(pow(max(clamp(kr, 0.0, 0.97).oneMinus(), 1e-3), float(1.0).div(max(zostaje.mul(0.9), 0.03))).oneMinus().mul(trwa));
      // Dym między okiem a okrętem gracza rzednie: smuga ciągnie się za rufą, a z rufy zakrywałaby cały okręt. Dym przy samym kadłubie zostaje.
      const oG = vec3(modelViewMatrix.mul(vec4(U.gracz.xyz, 1.0)).xyz).toVar(), wzdl = float(dot(oko.xyz, oG).div(max(dot(oG, oG), 1.0))).toVar();
      const promien = max(U.gracz.w, 1.0), obok = float(length(oko.xyz.sub(oG.mul(wzdl))).div(promien)).toVar(), przed = float(wzdl.oneMinus().mul(length(oG)).div(promien)).toVar();
      kr.mulAssign(float(1.0).sub(step(1.0, U.gracz.w).mul(ODSLANIA).mul(smoothstep(0.70, 1.45, obok).oneMinus()).mul(smoothstep(0.85, 1.9, przed))));
      // — światło: Słońce z cieniem planet, słabsze w głębi smugi i po stronie od Słońca odwróconej
      const wid = vec3(widocznoscSlonca3D(cameraWorldMatrix.mul(vec4(oko.xyz, 0.0)).xyz)).toVar();
      const glab = float(exp(e.y.mul(e.x.oneMinus().mul(0.5)).mul(u.mul(0.55).oneMinus()).negate())).toVar();
      const sO = vec3(modelViewMatrix.mul(vec4(U.slonce, 0.0)).xyz).toVar();
      const os = vec3(cameraWorldMatrix.mul(vec4(przes, 0.0)).xyz).toVar();
      vA.assign(vec4(k0, kr, u));
      vB.assign(vec4(p.add(U.faza).add(os), dym));
      vC.assign(U.promien.mul(wid).mul(glab));
      vD.assign(vec4(dot(sO.xy, kier), dot(sO.xy, vec2(kier.y.negate(), kier.x)), sO.z, duzy.mul(-0.5).add(1.0)));
      vE.assign(vec2(dal, float(1.0).div(max(r, 1.0))));
      wynik.assign(select(kr.greaterThan(0.004), cameraProjectionMatrix.mul(vec4(oko.xyz.add(przes), 1.0)), vec4(2.0, 2.0, 2.0, 1.0)));
    });
    return wynik;
  })();

  m.fragmentNode = Fn(() => {
    // Świat za teksel smugi: na przemian bliższa i dalsza powierzchnia z okolicy, więc przy krawędzi kadłuba nakładka ma z czego wybrać.
    const g = float(glebiaTeksela(glebia, U, ivec2(screenCoordinate.xy))).toVar();
    const miekko = float(select(g.greaterThan(0.0), clamp(float(GLEBIA).div(max(g, 1e-5)).sub(vE.x).mul(vE.y).mul(1.7).add(0.35), 0.0, 1.0), float(1.0))).toVar();
    If(miekko.lessThan(0.004), () => { Discard(); });
    const q = vec2(vA.xy).toVar(), u = float(vA.w).toVar(), dym = float(vB.w).toVar(), r2 = float(dot(q, q)).toVar();
    const P = vec3(vB.xyz).toVar(), klab = float(exp(r2.mul(-2.3)).sub(0.10).max(0.0).mul(1.11)).toVar();
    // Szum w miejscu piksela: sąsiednie porcje pokazują ten sam wzór, więc smuga jest jedną chmurą.
    // Wzór rośnie z okrętem: na dwukilometrowym drobny szum wygląda jak ziarno. Połowa gęstości dalej dzieli `OKRES`.
    // Drobny wzór czyta obrócony układ. Macierz jest całkowita (trzykrotność obrotu), więc okres dalej się zgadza, a wzór nie wraca
    // wzdłuż prostego lotu co jedną kostkę. AGENT: macierz musi być odwracalna, osobliwa rozciąga wzór w smugi.
    const obroc = w => vec3(w.x.mul(2.0).sub(w.y).add(w.z.mul(2.0)), w.x.mul(2.0).add(w.y.mul(2.0)).sub(w.z), w.y.mul(2.0).add(w.z.mul(2.0)).sub(w.x)).div(3.0 * SZUM[1]).add(vec3(0.37, 0.11, 0.73));
    const n1 = float(texture3D(szum, P.div(SZUM[0])).level(0).r).toVar(), drobne = vec2(texture3D(szum, obroc(P)).level(0).rg).toVar(), n2 = drobne.x, n3 = drobne.y;
    const nS = float(texture3D(szum, obroc(P.add(U.slonce.mul(18.0)))).level(0).r).toVar();
    const n = float(n1.mul(0.42).add(n2.mul(0.40)).add(n3.mul(0.18))).toVar();
    // Z wiekiem zostają same strzępy: próg rośnie, a brzeg kłębu znika pierwszy.
    const prog = float(mix(0.10, 0.50, smoothstep(0.0, 1.0, u))).toVar();
    const gest = float(clamp(klab.mul(1.45).add(n.sub(0.5).mul(2.6)).sub(prog), 0.0, 1.0)).toVar();
    const al = float(vA.z.mul(miekko).mul(gest.mul(gest.mul(0.35).add(0.65))).mul(smoothstep(0.0, 0.12, klab))).toVar();
    const bok = float(clamp(q.x.mul(vD.x).add(q.y.mul(vD.y)).mul(0.42).add(vD.z.mul(0.12)), -0.5, 0.5)).toVar();
    const jasno = float(clamp(float(0.58).add(n2.sub(nS).mul(2.0)).add(bok), 0.10, 1.25)).toVar();
    // Para jest biała, dym z rozdarcia ciemny; im rzadszy, tym więcej światła przechodzi przez niego i szarzeje.
    const albedo = vec3(mix(vec3(0.90, 0.92, 0.95), mix(vec3(0.036, 0.035, 0.035), vec3(0.20, 0.198, 0.196), smoothstep(0.10, 1.0, u)), dym)).toVar();
    const swiatlo = vec3(vC.mul(jasno).add(U.niebo.mul(n1.mul(0.5).add(0.62)))).toVar();
    return vec4(max(albedo.mul(swiatlo).mul(al), vec3(0.0)), clamp(al, 0.0, 1.0));
  })();
  return m;
}

// ---------------------------------------------------------------------------------------------------- głębia i nakładka

/** Głębia świata w połowie rozdzielczości: cztery składowe to cztery piksele (GLEBIA / odległość wzdłuż osi widoku, 0 — niebo). */
function materialGlebi(tekstura, U) {
  const m = new THREE.NodeMaterial();
  m.name = 'smuga/głębia'; m.depthTest = m.depthWrite = false; m.lights = false; m.fog = false;
  m.fragmentNode = Fn(() => {
    const p = ivec2(ivec2(screenCoordinate.xy).mul(2)).toVar(), ost = ivec2(ivec2(U.rozm.xy).sub(1)).toVar();
    const w = (x, y) => { const g = float(textureLoad(tekstura, min(p.add(ivec2(x, y)), ost), int(0))).toVar(); return float(1).sub(g).mul(U.bliskoDaleko.x).add(g.mul(U.bliskoDaleko.y)); };
    const v = vec4(w(0, 0), w(1, 0), w(0, 1), w(1, 1)).toVar();
    return min(v.mul(step(U.bliskoDaleko.y.mul(1.001), v)), 60000);
  })();
  return m;
}
/** Głębia piksela bufora sceny. */
function glebiaPiksela(glebia, px) {
  const v = vec4(textureLoad(glebia, px.div(2))).toVar(), x = px.x.bitAnd(1), y = px.y.bitAnd(1);
  return select(y.equal(0), select(x.equal(0), v.x, v.y), select(x.equal(0), v.z, v.w));
}
/** Głębia, z którą liczy się teksel małego obrazu: na przemian najbliższa i najdalsza z czterech pikseli w jego środku. */
function glebiaTeksela(glebia, U, t) {
  const px = ivec2(min(t.mul(MNIEJSZY).add(MNIEJSZY >> 1), ivec2(U.rozm.xy).sub(1))).toVar(), v = vec4(textureLoad(glebia, px.div(2))).toVar();
  return select(t.x.add(t.y).bitAnd(1).equal(0), max(max(v.x, v.y), max(v.z, v.w)), min(min(v.x, v.y), min(v.z, v.w)));
}

/** Nakładka: cztery sąsiednie teksele, z wagą dwuliniową i za zgodność głębi z własnym pikselem. */
function materialNakladki(U, glebia, obraz) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'smuga/nakładka'; m.lights = false; m.fog = false; m.transparent = true; m.depthTest = m.depthWrite = false; m.map = null; m.alphaMap = null;
  m.blending = THREE.CustomBlending; m.blendEquation = m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.vertexNode = Fn(() => vec4(mix(U.okno.xy, U.okno.zw, positionGeometry.xy.mul(0.5).add(0.5)), 0.5, 1.0))();
  m.fragmentNode = Fn(() => {
    const px = ivec2(screenCoordinate.xy).toVar(), g = float(glebiaPiksela(glebia, px)).toVar();
    const rog = vec2(vec2(px).add(0.5).div(MNIEJSZY).sub(0.5)).toVar(), od = vec2(floor(rog)).toVar(), f = vec2(rog.sub(od)).toVar(), poz = ivec2(od).toVar(), ost = ivec2(ivec2(U.rozm.zw).sub(1)).toVar();
    const suma = vec4(0.0).toVar(), wagi = float(0.0).toVar();
    for (let k = 0; k < 4; k++) {
      const x = k & 1, y = k >> 1, t = ivec2(clamp(poz.add(ivec2(x, y)), ivec2(0), ost)).toVar();
      const gt = float(glebiaTeksela(glebia, U, t)).toVar(), roz = float(gt.sub(g).abs().div(max(max(gt, g), 1e-4)).mul(26.0)).toVar();
      const w = float((x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.002).div(roz.mul(roz).add(1.0))).toVar();
      suma.addAssign(vec4(textureLoad(obraz, t)).mul(w)); wagi.addAssign(w);
    }
    return suma.div(max(wagi, 1e-5));
  })();
  return m;
}
