// PŁYNNE SZKŁO — optyka wspólna dla powłoki, koron i kropel (TSL).
//
// Szkło na czarnym niebie widać tylko po tym, co odbija, świeci i skupia, więc kolor składa się z: załamanego obrazu sceny
// (kopia rozwiązanego celu sprzed passa tarcz, trzy próbki — rozszczepienie barw), ostrego odblasku Słońca i błysków
// trafień (GGX, chropowatość rośnie z wariancją normalnej — bez migotania z daleka), odbicia nieba z wysokim fresnelem na
// stromych ścianach, pochłaniania w grubej warstwie (ciemny brzeg — czytelność na jasnej Ziemi) i żaru od środka.
// Wyjście „premultiplied over”: rgb + tło × (1 − a); alfy celu nie rusza (znaczniki Słońca).
import * as THREE from 'three/webgpu';
import { If, Loop, clamp, dFdx, dFdy, dot, exp, float, int, max, min, mix, normalize, reflect, screenUV, smoothstep, sqrt, texture, uniform, uniformArray,
  vec2, vec3, vec4 } from 'three/tsl';
import { fxNoise } from '../../../src/3d/fx/noise.js';
import { resizeRenderTarget } from '../../../src/3d/renderTargetResize.js';
import { z2, z3, z4, zf } from './symulacja.js';

export const SWIATLA = 8;

export function materialSzkla(nazwa, strona = THREE.FrontSide) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = nazwa; m.transparent = true; m.depthWrite = false; m.depthTest = true; m.side = strona; m.forceSinglePass = true;
  m.lights = false; m.fog = false; m.premultipliedAlpha = false; m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquationAlpha = THREE.AddEquation; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  return m;
}

/** Kopia sceny pod szkłem: rozwiązanie MSAA i kopia celu przed passem tarcz (wzór `Core3D._runKilwaterPass`); raz na klatkę, dla wszystkich okrętów. */
const _tla = new WeakMap();
export class TloSzkla {
  /** Jedna kopia na Core3D: `wl` ustawia każdy okręt, który rysuje w tej klatce; kopiuje pierwszy hak passa i gasi `wl`. */
  static dla(Core3D) { let t = _tla.get(Core3D); if (!t) { t = new TloSzkla(Core3D); _tla.set(Core3D, t); } return t; }
  constructor(Core3D) {
    const t = Core3D.composerTarget;
    this.C = Core3D; this.wl = false; this.kopie = 0; this.pusta = new THREE.Scene(); this.pusta.name = 'szkło: rozwiązanie MSAA';
    this.cel = new THREE.RenderTarget(t.width, t.height, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: false, stencilBuffer: false, samples: 0 });
    this.cel.texture.name = 'szkło: tło'; Core3D.renderer.initRenderTarget(this.cel);
  }
  kopiuj(kamera) {
    const C = this.C, r = C.renderer, t = C.composerTarget;
    if (!this.wl || !t) return;
    this.wl = false;
    if (this.cel.width !== t.width || this.cel.height !== t.height) resizeRenderTarget(this.cel, t.width, t.height, r);
    const bez = C._resolveSkipTarget;
    try { C._resolveSkipTarget = null; r.render(this.pusta, kamera); r.copyTextureToTexture(t.texture, this.cel.texture); this.kopie++; } finally { C._resolveSkipTarget = bez; }
  }
}

export function utworzOptyke(tlo, barwa) {
  const v3 = (x = 0, y = 0, z = 0) => uniform(new THREE.Vector3(x, y, z)), v4 = () => new THREE.Vector4(0, 0, 0, 0);
  // barwa własna: błękit pola → ciemna czerwień słabego; przejście przygasa, zamiast iść przez fiolet
  const barwaWl = () => { const s = smoothstep(0.04, 0.36, U.slabe); return mix(U.barwa.mul(0.80).add(vec3(0.10, 0.14, 0.15)), vec3(0.80, 0.07, 0.02), s).mul(s.mul(s.oneMinus()).mul(-1.6).add(1.15)); };
  const U = { kam: v3(), prawo: v3(1), gora: v3(0, 1), przod: v3(0, 0, -1), slonce: v3(0.4, -0.3, 0.86), pxK: uniform(900), rozm: uniform(new THREE.Vector2(1600, 900)), czas: uniform(0), slabe: uniform(0),
    barwa: uniform(new THREE.Color(barwa.r, barwa.g, barwa.b)), nSw: uniform(0, 'int') };
  const swA = Array.from({ length: SWIATLA }, v4), swB = Array.from({ length: SWIATLA }, v4);
  const SA = uniformArray(swA, 'vec4').setName('szkloSwA'), SB = uniformArray(swB, 'vec4').setName('szkloSwB');   // punkt i zasięg; barwa z mocą
  const T0 = texture(tlo.cel.texture, vec2(0)), SZ = texture(fxNoise.tile2D(), vec2(0));

  /** Barwa żaru: ciemna czerwień → pomarańcz → żółta biel; jasność rośnie szybciej niż barwa. */
  const zar = (T) => vec3(smoothstep(0.02, 0.5, T), smoothstep(0.02, 0.5, T).mul(0.11).add(smoothstep(0.12, 1.5, T).mul(0.52)), smoothstep(0.70, 2.5, T).mul(0.42).add(0.006)).mul(T.mul(T).mul(3.6).add(T.mul(1.2)));

  /** Niebo do odbić: chłodny gradient, pas Drogi Mlecznej z włóknami, światło boczne; Słońce liczy odblask GGX. */
  const niebo = (R) => {
    const g = smoothstep(-0.5, 1.0, dot(R, U.slonce)), b = dot(R, vec3(0.36, 0.48, 0.80)), n = SZ.sample(vec2(R.x.mul(0.9).add(R.z.mul(0.4)), R.y.mul(1.1).sub(R.z.mul(0.3)))).level(0);
    const pas = exp(b.mul(b).mul(-26)).mul(n.x.mul(n.x).mul(1.7).add(0.12));
    const bok = smoothstep(0.55, 0.98, dot(R, normalize(vec3(-0.55, -0.62, 0.35))));
    return vec3(0.010, 0.017, 0.034).add(vec3(0.075, 0.105, 0.17).mul(g.mul(g))).add(vec3(0.42, 0.56, 0.86).mul(pas)).add(vec3(0.27, 0.39, 0.62).mul(bok.mul(0.70)));
  };
  const ggx = (nh, a2) => { const d = nh.mul(nh).mul(a2.sub(1)).add(1); return a2.div(max(d.mul(d).mul(Math.PI), 1e-5)); };

  /**
   * Szkło w punkcie P. n — normalna, nOdn — normalna, przy której obraz pod spodem stoi w miejscu, V — do oka, grub — grubość
   * względem spokojnej warstwy, T — żar, kr — pokrycie 0…1, sila — ramię załamania [j.], relief 0…1 — ile odbić (gładka
   * tafla nie świeci), wl — światło własne [barwa]. Zwraca vec4 (premultiplied).
   */
  const szklo = ({ P, n, nOdn, V, grub, T, kr, sila, relief, wl, ostr = 0.0011 }) => {
    const dx = z3(dFdx(n)), dy = z3(dFdy(n));
    const a2 = zf(min(float(ostr).add(dot(dx, dx).add(dot(dy, dy)).mul(0.22)), 0.35));
    const nv = zf(clamp(dot(n, V), 0.0, 1.0)), f1 = zf(nv.oneMinus()), f2 = zf(f1.mul(f1)), fr = zf(f2.mul(f2).mul(f1).mul(0.965).add(0.035));
    // załamanie: kierunek i długość w pikselach z ramienia w jednostkach świata
    const gleb = zf(max(dot(P.sub(U.kam), U.przod), 1.0)), dn = z3(n.sub(nOdn)), skala = zf(U.pxK.div(gleb).mul(sila));
    // gdzie normalna zmienia się szybciej niż obraz pod nią, załamanie słabnie — bez tego drobna fala sypie kolorowymi pikselami
    const rozb = zf(sqrt(dot(dx, dx).add(dot(dy, dy))).mul(skala)), rozs = zf(float(0.055).div(rozb.mul(0.35).add(1)));
    const px = z2(vec2(dot(dn, U.prawo), dot(dn, U.gora)).mul(skala)), dl = zf(sqrt(max(dot(px, px), 1e-6)));
    px.mulAssign(min(float(1), U.pxK.mul(0.06).div(dl)).div(rozb.mul(0.10).add(1)));
    const uvO = z2(vec2(px.x, px.y.negate()).div(U.rozm));
    const uv0 = z2(screenUV), pr = (k) => T0.sample(clamp(uv0.sub(uvO.mul(rozs.mul(k).add(1))), vec2(0.001), vec2(0.999))).level(0);
    const tlo = z3(vec3(pr(-1).r, pr(0).g, pr(1).b)), w = zf(smoothstep(0.25, 1.4, min(dl, U.pxK.mul(0.06))).mul(kr));
    // pochłanianie: gruba warstwa i skos ciemnieją, błękit przechodzi najłatwiej
    const droga = zf(min(grub.div(nv.add(0.22)), 9.0)), prz = z3(exp(vec3(0.150, 0.088, 0.052).mul(droga.negate())));
    prz.assign(mix(prz, exp(vec3(0.05, 0.20, 0.26).mul(droga.negate())), smoothstep(0.04, 0.36, U.slabe)));
    const pSr = dot(prz, vec3(0.3, 0.5, 0.2)), a = zf(kr.mul(float(1).sub(w.oneMinus().mul(pSr))));
    const c = z3(min(tlo, vec3(30)).mul(prz).mul(w));
    // odbicia
    const R = z3(reflect(V.negate(), n)), H = normalize(V.add(U.slonce)), nl = clamp(dot(n, U.slonce).mul(4).add(0.4), 0.0, 1.0);
    const slonce = min(ggx(clamp(dot(n, H), 0.0, 1.0), a2).mul(fr.mul(0.6).add(0.03)).mul(nl), 30.0);
    const odb = z3(niebo(R).mul(mix(vec3(1), vec3(0.66, 0.24, 0.19), smoothstep(0.04, 0.36, U.slabe))).mul(fr.mul(1.25).add(0.02)).add(vec3(1.0, 0.94, 0.84).mul(slonce)));
    // błyski trafień: odblask i prześwit przez grubą ciecz
    const a2b = zf(min(a2.add(0.006), 0.4));
    Loop({ start: int(0), end: U.nSw, type: 'int', condition: '<', name: 'sw' }, ({ sw }) => {
      const A = z4(SA.element(sw)), B = z3(SB.element(sw).xyz), d = z3(A.xyz.sub(P)), r2 = zf(dot(d, d)), z = zf(A.w.mul(A.w));
      If(r2.lessThan(z), () => {
        const l = z3(d.div(sqrt(max(r2, 1.0)))), o = float(1).sub(r2.div(z)), zan = o.mul(o).div(r2.div(z).mul(14).add(1));
        const sp = ggx(clamp(dot(n, normalize(V.add(l))), 0.0, 1.0), a2b).mul(fr.mul(0.7).add(0.05));
        odb.addAssign(B.mul(zan).mul(min(sp, 14.0).add(clamp(dot(n, l).negate().mul(0.6).add(0.4), 0.0, 1.0).mul(min(grub, 3.0)).mul(0.035))));
      });
    });
    c.addAssign(odb.mul(relief).mul(kr));
    c.addAssign(wl.mul(kr).mul(exp(T.mul(-4))));
    // żar świeci od środka: mocniej w grubej warstwie, z chłodniejszą skórą na skosie
    c.addAssign(zar(T).mul(kr).mul(nv.mul(0.72).add(0.28)).mul(min(grub.mul(0.4).add(0.6), 1.7)));
    return vec4(clamp(c, vec3(0), vec3(38)), clamp(a, 0.0, 1.0));
  };
  return { U, barwaWl, swA, swB, szklo, zar, niebo, SZ };
}
