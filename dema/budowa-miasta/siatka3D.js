// Budowa miasta — SIATKA BUDOWY w obrazie: cienkie linie co oczko, grubsze co `gruba` oczek, na płaszczyźnie tuż nad
// gruntem (budynki ją zasłaniają). Widoczna przy narzędziach drogi i ronda. Siatka to dana stanu (`stan.siatka`:
// początek, kąt, oczko) — materiał czyta ją z uniformów (inne siatki = te same węzły TSL). Jasność poniżej progu bloomu,
// linie gasną, gdy oczko ma mniej niż kilka pikseli. Jeden rysunek (płaszczyzna terenu), materiał nieoświetlany TSL.
import * as THREE from 'three/webgpu';
import { Fn, abs, float, fract, fwidth, max, positionWorld, smoothstep, uniform, vec2, vec3 } from 'three/tsl';

/** Na prawdziwym terenie siatka to płat gruntu wokół punktu patrzenia: bok, oczko i po ilu metrach jazdy kamery liczy się od nowa. */
const PLAT = { bok: 2400, oczko: 24, krok: 240 };

/**
 * `pozycja` — położenie w metrach miasta (domyślnie położenie w scenie), `grunt(x, y)` — prawdziwy teren [m]; wtedy strona woła
 * `przesun(x, y)` z punktem patrzenia. `las(x, y)` — 1 tam, gdzie rosną drzewa, 0 na zabudowanej ziemi (`nadLasem.js`).
 */
export function utworzSiatke({ R = 6000, pozycja = positionWorld, grunt = null, las = () => 1 } = {}) {
  const uP = uniform(new THREE.Vector2(0, 0));
  const uKat = uniform(new THREE.Vector2(1, 0));     // cos, sin kąta siatki
  const uOczko = uniform(26);
  const uGruba = uniform(5);
  const uKrycie = uniform(1);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.name = 'budowa: siatka';
  m.forceSinglePass = true;
  const linie = (g, szer) => {
    const fw = max(fwidth(g), vec2(1e-4));
    const f = abs(fract(g.add(0.5)).sub(0.5));
    const a = smoothstep(fw.mul(szer + 0.8), fw.mul(Math.max(0.05, szer - 0.6)), f);
    return max(a.x, a.y);
  };
  const krycie = Fn(() => {
    const d = pozycja.xy.sub(uP);
    const g = vec2(d.x.mul(uKat.x).add(d.y.mul(uKat.y)), d.y.mul(uKat.x).sub(d.x.mul(uKat.y))).div(uOczko).toVar();
    const fw = max(fwidth(g.x), fwidth(g.y));
    // oczko w pikselach: cienkie linie gasną poniżej ~5 px, grube zostają do ~1,5 px oczka grubego
    const zanik = smoothstep(4.0, 10.0, float(1).div(max(fw, 1e-5)));
    const cienka = linie(g, 0.6).mul(0.12).mul(zanik);
    const gruba = linie(g.div(uGruba), 1.1).mul(0.26).mul(smoothstep(1.5, 5.0, float(1).div(max(fw.mul(uGruba), 1e-5))));
    return max(cienka, gruba).mul(uKrycie);
  })();
  m.colorNode = vec3(0.9, 0.94, 1.0);
  m.opacityNode = krycie;
  const ile = Math.round(PLAT.bok / PLAT.oczko), geo = grunt ? new THREE.PlaneGeometry(PLAT.bok, PLAT.bok, ile, ile) : new THREE.PlaneGeometry(2 * R, 2 * R);
  const plaskie = grunt ? geo.attributes.position.array.slice() : null;
  if (grunt) geo.setAttribute('las', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
  let px = NaN, py = NaN;
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'budowa: siatka';
  mesh.position.set(0, 0, grunt ? 0 : 0.3);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.updateMatrixWorld(true);
  return {
    mesh,
    /** Siatka ze stanu: { x, y, kat, oczko } i co ile oczek linia gruba. */
    ustaw(s, gruba = 5) {
      uP.value.set(s.x, s.y);
      uKat.value.set(Math.cos(s.kat || 0), Math.sin(s.kat || 0));
      uOczko.value = s.oczko;
      uGruba.value = gruba;
    },
    pokaz(tak) { mesh.visible = !!tak; },
    /** Płat siatki idzie za punktem patrzenia (tylko widoczny). `wymus` — grunt się zmienił. */
    przesun(x, y, wymus = false) {
      if (!grunt || !mesh.visible || (!wymus && Math.abs(x - px) < PLAT.krok && Math.abs(y - py) < PLAT.krok)) return;
      px = Math.round(x / PLAT.oczko) * PLAT.oczko; py = Math.round(y / PLAT.oczko) * PLAT.oczko;
      const a = geo.attributes.position, p = a.array, l = geo.attributes.las;
      for (let i = 0; i < p.length; i += 3) { p[i] = plaskie[i] + px; p[i + 1] = plaskie[i + 1] + py; p[i + 2] = grunt(p[i], p[i + 1]) + 0.8; l.array[i / 3] = las(p[i], p[i + 1]); }
      a.needsUpdate = l.needsUpdate = true;
    }
  };
}
