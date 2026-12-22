// UCIEKAJĄCE POWIETRZE (TSL): mgła skroplonej pary, kryształki lodu i drobiazgi wyrwane z wnętrza przez stłuczoną szybę.
//
// Jeden pierścień cząstek i jeden rysunek. Procesor zapisuje tylko narodziny (miejsce, prędkość, życie, barwa), a lot liczy
// karta: w próżni nic ich nie hamuje, więc droga to p0 + v · wiek. Pula wisi w grupie okrętów, w układzie fizyki, względem
// lepkiego początku przy okręcie (`ustawPoczatek`), więc float32 dostaje małe liczby także daleko od środka układu.
// Czas = czas obrazu fizyki: pauza zatrzymuje obłoki razem z okrętem.
//  - MGLA — porcja wydłużona wzdłuż lotu, gęstnieje przy szybie, a krycie maleje, gdy się rozpręża (stała „masa”);
//    oświetla ją Słońce (gaśnie w cieniu planet) i, tuż przy oknie, światło z wnętrza;
//  - LOD — punkty nie mniejsze niż piksel, migoczą w słońcu (HDR);
//  - DROBIAZG — koziołkujący płatek z własną barwą: papier, liść, talerz, poduszka.
// Rysunek sprawdza głębię: chmura za burtą jest za burtą.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, cameraProjectionMatrix, cameraWorldMatrix, clamp, cos, cross, dot, exp, float, fract, hash, instancedBufferAttribute, length, max, min, mix,
  modelViewMatrix, normalize, positionGeometry, pow, renderGroup, screenSize, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { fxNoise } from '../fx/noise.js';
import { cienCialUniforms, luminancjaWidocznosci, widocznoscSlonca3D } from '../slonce/cienCial.js';

export const RODZAJ = Object.freeze({ MGLA: 0, LOD: 1, DROBIAZG: 2 });
/** Liczby na cząstkę: [p0, t0] [v, życie] [rozmiar 0 i 1, krycie, ziarno] [barwa, rodzaj] [światło wnętrza, jego zasięg]. */
export const CZASTKA = 20;
export const POJEMNOSC = 16384;
const PUSTY = -1e9;

/** Pierścień cząstek (czysty — bez karty): głowa zapisu i zakres do wysłania. */
export class PierscienUpustu {
  constructor(max = POJEMNOSC) {
    this.max = max; this.dane = new Float32Array(max * CZASTKA);
    this.glowa = 0; this.uzyte = 0; this.od = 0; this.ile = 0; this.calosc = false;
    this.zyjeDo = -1e9;
    this.wyczysc();
  }
  wyczysc() { for (let i = 0; i < this.max; i++) this.dane[i * CZASTKA + 3] = PUSTY; this.calosc = true; this.zyjeDo = -1e9; }
  /** Miejsce na kolejną cząstkę → początek w `dane` (12 pierwszych liczb i barwy wpisuje wołający). */
  nowa(t0, zycie) {
    const i = this.glowa, o = i * CZASTKA;
    if (this.ile === 0) this.od = i;
    this.ile++;
    this.glowa = i + 1 === this.max ? 0 : i + 1;
    if (i + 1 > this.uzyte) this.uzyte = i + 1;
    this.dane[o + 3] = t0; this.dane[o + 7] = zycie;
    if (t0 + zycie > this.zyjeDo) this.zyjeDo = t0 + zycie;
    return o;
  }
  /** Początek pierścienia przeskoczył o (dx, dy, dz): żywe cząstki zostają w świecie na miejscu. */
  przesun(dx, dy, dz, t) {
    const d = this.dane;
    for (let i = 0; i < this.uzyte; i++) {
      const o = i * CZASTKA;
      if (d[o + 3] + d[o + 7] < t) continue;
      d[o] -= dx; d[o + 1] -= dy; d[o + 2] -= dz;
    }
    this.calosc = true;
  }
  /** Zakresy do wysłania → [[start, liczb], …] w liczbach (najwyżej dwa). */
  zakresy(out) {
    out.length = 0;
    if (this.calosc) { out.push([0, Math.max(1, this.uzyte) * CZASTKA]); this.calosc = false; this.ile = 0; return out; }
    if (!this.ile) return out;
    const n = Math.min(this.ile, this.max), k = this.od + n;
    out.push([this.od * CZASTKA, (Math.min(k, this.max) - this.od) * CZASTKA]);
    if (k > this.max) out.push([0, (k - this.max) * CZASTKA]);
    this.ile = 0;
    return out;
  }
}

const wspolny = (v) => uniform(v).setGroup(renderGroup);

export class Upust3D {
  /** slonce — wspólny wektor kierunku KU Słońcu (`SwiatOkretow3D.kierunekSlonca`). */
  constructor(slonce, max = POJEMNOSC) {
    this.pula = new PierscienUpustu(max);
    this.bufor = new THREE.InstancedInterleavedBuffer(this.pula.dane, CZASTKA, 1);
    this.bufor.clearUpdateRanges = () => {};
    this._z = [];
    this.uCzas = wspolny(0);
    this.poczatek = [0, 0, 0];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 1;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.siatka = new THREE.Mesh(g, materialUpustu(this.bufor, this.uCzas, wspolny(slonce)));
    this.siatka.name = 'uciekające powietrze';
    this.siatka.frustumCulled = false;
    this.siatka.castShadow = this.siatka.receiveShadow = false;
    this.siatka.renderOrder = 12;       // po szybach i odłamkach
    this.siatka.visible = false;
  }

  /** Początek pierścienia (układ fizyki) idzie za okrętem skokami; żywe cząstki zostają na miejscu. */
  ustawPoczatek(x, y, z, t) {
    const p = this.poczatek, dx = x - p[0], dy = y - p[1], dz = z - p[2];
    if (dx * dx + dy * dy + dz * dz < 2500 * 2500) return;
    p[0] = x; p[1] = y; p[2] = z;
    if (this.pula.zyjeDo > t) this.pula.przesun(dx, dy, dz, t);
    this.siatka.position.set(x, y, z);
    this.siatka.updateMatrixWorld();
  }

  /**
   * Nowa cząstka: miejsce i prędkość w układzie fizyki (double), t0 — czas fizyki, r0 → r1 [j.] (drobiazg: szerokość, wysokość).
   * barwa i swiatlo — trójki liczb; `zasieg` — jak daleko od okna sięga światło wnętrza [j.].
   */
  dodaj(rodzaj, x, y, z, vx, vy, vz, t0, zycie, r0, r1, krycie, ziarno, barwa, swiatlo = null, zasieg = 1) {
    const d = this.pula.dane, o = this.pula.nowa(t0, zycie), p = this.poczatek;
    d[o] = x - p[0]; d[o + 1] = y - p[1]; d[o + 2] = z - p[2];
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz;
    d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = krycie; d[o + 11] = ziarno;
    d[o + 12] = barwa[0]; d[o + 13] = barwa[1]; d[o + 14] = barwa[2]; d[o + 15] = rodzaj;
    d[o + 16] = swiatlo ? swiatlo[0] : 0; d[o + 17] = swiatlo ? swiatlo[1] : 0; d[o + 18] = swiatlo ? swiatlo[2] : 0; d[o + 19] = zasieg;
  }

  klatka(czas) {
    this.uCzas.value = czas;
    this.siatka.visible = this.pula.zyjeDo > czas;
    this.siatka.geometry.instanceCount = Math.max(1, this.pula.uzyte);
    const Z = this.pula.zakresy(this._z);
    if (!Z.length) return;
    const R = this.bufor.updateRanges;
    R.length = 0;
    for (const [start, count] of Z) R.push({ start, count });
    this.bufor.needsUpdate = true;
  }

  wyczysc() { this.pula.wyczysc(); this.siatka.visible = false; }
}

/** Graf raz. Rodzaj wybierany maskami 0 / 1 (pułapka 39: bez zagnieżdżonych `select`). */
function materialUpustu(bufor, uCzas, slonce) {
  const at = (o) => instancedBufferAttribute(bufor, 'vec4', CZASTKA, o);
  const A = at(0), B = at(4), C = at(8), D = at(12), E = at(16);
  const vUV = varyingProperty('vec4', 'vUpustUV');         // kwad −1…1, wiek 0…1, krycie
  const vBarwa = varyingProperty('vec4', 'vUpustBarwa');   // barwa albo światło gotowe, rodzaj
  const vSw = varyingProperty('vec4', 'vUpustSwiatlo');    // kierunek Słońca w osiach kwadu, ziarno
  const vWn = varyingProperty('vec4', 'vUpustWnetrze');    // światło wnętrza, widoczność Słońca
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'dekompresja/upust';
  m.lights = false; m.fog = false; m.transparent = true; m.depthTest = true; m.depthWrite = false;
  m.side = THREE.DoubleSide; m.forceSinglePass = true; m.map = null; m.alphaMap = null;
  // rgb już pomnożone; alfa celu bez zmian — niesie znaczniki Słońca (reguła `slonce-gry`)
  m.blending = THREE.CustomBlending; m.blendEquation = m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;

  m.vertexNode = Fn(() => {
    const a = vec4(A).toVar(), b = vec4(B).toVar(), c = vec4(C).toVar(), d = vec4(D).toVar(), e = vec4(E).toVar();
    const wiek = float(uCzas.sub(a.w)).toVar(), u = float(clamp(wiek.div(max(b.w, 1e-3)), 0.0, 1.0)).toVar();
    const zyje = float(step(0.0, wiek).mul(step(wiek, b.w))).toVar();
    const mgla = float(step(d.w, 0.5)).toVar(), drob = float(step(1.5, d.w)).toVar(), lod = float(mgla.add(drob).oneMinus()).toVar();
    const q = vec2(positionGeometry.xy).toVar(), z = float(c.w).toVar();
    const srodek = vec3(a.xyz.add(b.xyz.mul(max(wiek, 0.0)))).toVar();
    const oko = vec4(modelViewMatrix.mul(vec4(srodek, 1.0))).toVar(), dal = float(max(oko.z.negate(), 0.1)).toVar();
    const px = float(dal.mul(2.0).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y))).toVar();     // [j.] na piksel bufora
    // — mgła: rośnie z wiekiem, krycie maleje z kwadratem rozmiaru; na początku smuga wzdłuż lotu
    const r = float(mix(c.x, c.y, pow(u, 0.75))).toVar();
    const vOko = vec3(modelViewMatrix.mul(vec4(b.xyz, 0.0)).xyz).toVar(), vp = float(length(vOko.xy)).toVar();
    const kier = vec2(mix(vec2(1.0, 0.0), vOko.xy.div(max(vp, 1e-3)), step(1e-3, vp))).toVar();
    const wydl = float(u.oneMinus().mul(min(vp.div(38.0), 1.6)).add(1.0)).toVar();
    const rozM = vec2(kier.mul(q.x.mul(r).mul(wydl)).add(vec2(kier.y.negate(), kier.x).mul(q.y).mul(r))).toVar();
    // — lód: punkt nie mniejszy niż ~1,2 px
    const rL = float(max(c.x, px.mul(1.2))).toVar();
    // — drobiazg: płatek obracany wokół losowej osi, pod koniec maleje
    const os = vec3(normalize(vec3(hash(z.mul(977.0).add(1.0)), hash(z.mul(977.0).add(2.0)), hash(z.mul(977.0).add(3.0))).sub(0.5).add(0.001))).toVar();
    const kat = float(wiek.mul(hash(z.mul(977.0).add(4.0)).mul(7.0).add(1.0)).add(z.mul(6.283))).toVar(), ck = float(cos(kat)).toVar(), sk = float(sin(kat)).toVar();
    const obrot = (w) => w.mul(ck).add(cross(os, w).mul(sk)).add(os.mul(dot(os, w)).mul(ck.oneMinus()));
    const zanik = float(smoothstep(0.8, 1.0, u).oneMinus()).toVar();
    const rog = vec3(obrot(vec3(q.x.mul(max(c.x, px.mul(0.6))), q.y.mul(max(c.y, px.mul(0.6))), 0.0))).mul(zanik).toVar();
    const nD = vec3(obrot(vec3(0.0, 0.0, 1.0))).toVar();
    const wOku = vec4(oko.add(vec4(vec3(rozM, 0.0).mul(mgla).add(vec3(q.mul(rL), 0.0).mul(lod)).add(modelViewMatrix.mul(vec4(rog, 0.0)).xyz.mul(drob)), 0.0))).toVar();
    // — światło: Słońce z cieniem planet, w osiach kwadu (kłąb ma jasną i ciemną stronę)
    const wid = float(luminancjaWidocznosci(widocznoscSlonca3D(cameraWorldMatrix.mul(vec4(oko.xyz, 0.0)).xyz))).toVar();
    const sOko = vec3(modelViewMatrix.mul(vec4(slonce, 0.0)).xyz).toVar();
    const gestosc = float(mix(1.0, pow(c.x.div(max(r, 1e-3)), 1.35), mgla)).toVar();
    const wejscie = float(mix(1.0, smoothstep(0.0, 0.05, u), mgla)).toVar();
    vUV.assign(vec4(q, u, c.z.mul(gestosc).mul(wejscie).mul(zyje)));
    const jD = float(abs(dot(nD, slonce)).mul(0.8).add(0.2).mul(wid).add(0.05)).toVar();
    vBarwa.assign(vec4(d.xyz.mul(mix(1.0, jD, drob)), d.w));
    vSw.assign(vec4(dot(sOko.xy, kier), dot(sOko.xy, vec2(kier.y.negate(), kier.x)), sOko.z, z));
    vWn.assign(vec4(e.xyz.mul(exp(length(b.xyz).mul(max(wiek, 0.0)).div(max(e.w, 0.1)).negate())), wid));
    return mix(vec4(2.0, 2.0, 2.0, 1.0), cameraProjectionMatrix.mul(wOku), zyje);
  })();

  const szum = fxNoise.tile2D(), C0 = cienCialUniforms;
  m.fragmentNode = Fn(() => {
    const q = vec2(vUV.xy).toVar(), u = float(vUV.z).toVar(), z = float(vSw.w).toVar(), rodzaj = float(vBarwa.w).toVar();
    const mgla = float(step(rodzaj, 0.5)).toVar(), drob = float(step(1.5, rodzaj)).toVar(), lod = float(mgla.add(drob).oneMinus()).toVar();
    const r2 = float(dot(q, q)).toVar();
    // mgła: włókna wzdłuż lotu z dwóch próbek szumu, miękki brzeg
    const p = vec2(q.x.mul(0.16).add(fract(z.mul(7.31))), q.y.mul(0.30).add(fract(z.mul(3.77)))).toVar();
    const n1 = texture(szum, p.add(vec2(u.mul(-0.10), 0.0))).level(0).r, n2 = texture(szum, p.mul(2.3).add(vec2(0.37, z))).level(0).g;
    const wlokna = float(smoothstep(0.22, 0.88, n1.mul(0.72).add(n2.mul(0.38)))).toVar();
    const klab = float(exp(r2.mul(-2.6)).sub(0.075).max(0.0).mul(1.08)).toVar();
    const aM = float(klab.mul(wlokna.mul(0.8).add(0.2)).mul(vUV.w).mul(smoothstep(0.30, 1.0, u).oneMinus())).toVar();
    const bok = float(clamp(vSw.x.mul(q.x).add(vSw.y.mul(q.y)).mul(0.5).add(vSw.z.mul(0.22)).add(0.62), 0.12, 1.15)).toVar();
    const swiatlo = vWn.w;                                            // 0 w cieniu planety
    const cM = vec3(vBarwa.xyz.mul(bok.mul(swiatlo).mul(0.92).add(0.035)).add(C0.poswiataBarwa.mul(0.05)).add(vWn.xyz)).toVar();
    // lód: iskra w chwili, gdy ścianka łapie Słońce
    const blysk = float(pow(abs(sin(u.mul(hash(z.mul(3301.0)).mul(60.0).add(16.0)).add(z.mul(40.0)))), 18.0)).toVar();
    const kL = float(smoothstep(0.1, 1.0, r2).oneMinus().mul(vUV.w).mul(blysk.mul(5.5).add(0.28)).mul(swiatlo.mul(0.95).add(0.05)).mul(smoothstep(0.7, 1.0, u).oneMinus())).toVar();
    const aD = float(vUV.w).toVar();
    const rgb = vec3(cM.mul(aM).mul(mgla).add(vBarwa.xyz.mul(kL).mul(lod)).add(vBarwa.xyz.mul(aD).mul(drob))).toVar();
    return vec4(max(rgb, vec3(0.0)), clamp(aM.mul(mgla).add(kL.mul(0.12).mul(lod)).add(aD.mul(drob)), 0.0, 1.0));
  })();
  return m;
}
