// Budowa miasta — PYŁ LINII PRACY (2026-12-27, `jezykBudowy.js`): jedna partia kłębów dla dronów drogowych i drukarek.
// Kłąb powstaje na linii pracy pod belką, rośnie, unosi się i gaśnie; co kilka — gorący (krótki, żarzący). Zapis tylko przy
// narodzinach (rekord: miejsce, chwila, wielkość, żar, ziarno, zegar), ruch liczy shader z zegara symulacji — pauza
// zatrzymuje pył, koniec roboty pozwala mu się rozejść. Jeden rysunek, mieszanie z barwą przemnożoną (pył kryje, żar dodaje).
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraProjectionMatrix, cos, float, length, max, mix, modelViewMatrix, sin, smoothstep, step, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { fxRandom } from '../../src/3d/fx/fxRandom.js';
import { JEZYK_BUDOWY as J } from './jezykBudowy.js';

const CAP = 512, REK = 8;

export function utworzPylBudowy({ U }) {
  // zegary symulacji: 0 — wzrost zabudowy (drukarki), 1 — budowa dróg (drony)
  const uZeg0 = uniform(0), uZeg1 = uniform(0);
  const ig = new THREE.InstancedBufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  ig.setIndex([0, 1, 2, 0, 2, 3]);
  const dane = new Float32Array(CAP * REK), bufor = new THREE.InstancedInterleavedBuffer(dane, REK, 1);
  ig.setAttribute('iPyA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  ig.setAttribute('iPyB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  for (let i = 0; i < CAP; i++) dane[i * REK + 3] = -1e6;
  ig.instanceCount = 0;
  const A = attribute('iPyA', 'vec4'), B = attribute('iPyB', 'vec4'), rog = attribute('position', 'vec3').xy;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  m.name = 'budowa: pył linii pracy';
  m.forceSinglePass = true; m.fog = false;
  const zycie = mix(float(J.zyciePylu), float(0.7), B.y);
  const wiek = mix(uZeg0, uZeg1, B.w).sub(A.w);
  const u = wiek.div(zycie);
  const zyje = step(0.0, u).mul(step(u, 1.0));
  m.vertexNode = Fn(() => {
    const kat = B.z.mul(6.2832), v = vec2(cos(kat), sin(kat));
    const c = vec3(A.x.add(v.x.mul(u).mul(2.4)), A.y.add(v.y.mul(u).mul(2.4)), A.z.add(u.mul(mix(float(2.6), float(0.8), B.y))));
    const r = B.x.mul(mix(float(0.7), float(2.6), smoothstep(0.0, 1.0, u))).mul(zyje);
    // obrót kłębu z ziarna, lekko płynie z wiekiem
    const o = kat.mul(3.0).add(u.mul(0.8)), co = cos(o), so = sin(o);
    const q = vec2(rog.x.mul(co).sub(rog.y.mul(so)), rog.x.mul(so).add(rog.y.mul(co))).mul(r);
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(c, 1.0)).add(vec4(q, 0.0, 0.0)));
  })();
  const rv = varying(rog, 'vPyRog'), d = varying(vec4(u, B.y, B.z, zyje), 'vPyDane');
  const obraz = Fn(() => {
    // miękki kłąb z nierównym brzegiem (dwie fale z ziarna zamiast tekstury)
    const f = sin(rv.x.mul(3.1).add(d.z.mul(17.0))).mul(sin(rv.y.mul(3.7).sub(d.z.mul(11.0)))).mul(0.3)
      .add(sin(rv.x.mul(7.3).sub(rv.y.mul(5.9)).add(d.z.mul(29.0))).mul(0.12));
    // gładki spadek od środka (bez krążka z ostrym brzegiem)
    const k = float(1.0).sub(smoothstep(0.0, 1.0, length(rv).mul(f.add(1.0)))).pow2().toVar();
    const zanik = smoothstep(0.0, 0.12, d.x).mul(float(1.0).sub(smoothstep(0.35, 1.0, d.x))).mul(d.w);
    const kryje = k.mul(zanik).mul(0.34).mul(float(1.0).sub(d.y));
    const jasnosc = mix(float(0.85), float(0.1), U.uNoc);
    const zar = vec3(...J.linia).mul(k).mul(zanik).mul(d.y).mul(0.5);
    return vec4(vec3(...J.pyl).mul(jasnosc).mul(kryje).add(zar), kryje);
  })();
  m.colorNode = obraz.xyz;
  m.opacityNode = max(obraz.w, 0.0);
  const mesh = new THREE.Mesh(ig, m);
  mesh.name = 'budowa: pył linii pracy';
  mesh.frustumCulled = false; mesh.renderOrder = 6;

  let nast = 0, wys0 = CAP, wys1 = 0, zywy = -1e6;
  const reszta = new Float32Array(64);
  const czas = [0, 0];
  /**
   * Maszyna `id` pracuje w tej klatce: (x, y, z) — środek linii pracy, `pol` — pół jej długości [m], `kx, ky` — kierunek
   * linii (jednostkowy), `dt` — krok zegara `zegar` (0 drukarki, 1 drony).
   */
  function pracuje(id, x, y, z, pol, kx, ky, dt, zegar) {
    if (!(dt > 0)) return;
    const i = id & 63;
    reszta[i] += Math.min(dt, 0.25) * Math.min(J.pylMaks, Math.max(2, 2 * pol * J.pylNaMetr));
    while (reszta[i] >= 1) {
      reszta[i] -= 1;
      const b = (fxRandom.next() * 2 - 1) * pol, goracy = fxRandom.next() < 0.2 ? 1 : 0, o = nast * REK;
      dane[o] = x + kx * b; dane[o + 1] = y + ky * b; dane[o + 2] = z + (goracy ? 0.3 : 0.8); dane[o + 3] = czas[zegar] - fxRandom.next() * dt;
      dane[o + 4] = goracy ? 1.4 + fxRandom.next() * 0.8 : 1.7 + fxRandom.next() * 1.6; dane[o + 5] = goracy; dane[o + 6] = fxRandom.next(); dane[o + 7] = zegar;
      if (nast < wys0) wys0 = nast;
      if (nast > wys1) wys1 = nast;
      nast = (nast + 1) % CAP;
      zywy = 0;
    }
  }
  /** Początek klatki: zegary [s]; skok zegara wstecz (wczytanie, przełączenie) czyści pył. */
  function zegary(tW, tD) {
    if (tW < czas[0] - 1e-3 || tD < czas[1] - 1e-3) { for (let i = 0; i < CAP; i++) dane[i * REK + 3] = -1e6; wys0 = 0; wys1 = CAP - 1; }
    zywy += Math.max(0, tW - czas[0], tD - czas[1]);
    czas[0] = tW; czas[1] = tD; uZeg0.value = tW; uZeg1.value = tD;
  }
  /** Koniec klatki: wysyłka nowych kłębów; bez żywego pyłu — bez rysunku. */
  function wyslij() {
    if (wys1 >= wys0) { bufor.clearUpdateRanges(); bufor.addUpdateRange(wys0 * REK, (wys1 - wys0 + 1) * REK); bufor.needsUpdate = true; wys0 = CAP; wys1 = -1; }
    ig.instanceCount = zywy < J.zyciePylu + 0.5 ? CAP : 0;
  }
  function wymusInstancje() { const v = ig.instanceCount; ig.instanceCount = 2; return () => { ig.instanceCount = v; }; }
  return { mesh, zegary, pracuje, wyslij, wymusInstancje, stats: () => ({ pyl: ig.instanceCount }) };
}
