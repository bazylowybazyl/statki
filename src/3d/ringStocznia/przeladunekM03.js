// Wariant przeładunkowy TN M z Blendera. Z ładownią i suwnicą jest kilkaset
// grup materiałów, ale tylko ruchome układy odniesienia wymagają osobnych macierzy.
// Scena źródłowa służy wyłącznie do odczytu animacji, cały pokaz rysuje jedna siatka.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Fn, abs, attribute, dot, float, max, mix, normalGeometry, normalize, positionGeometry,
  pow, uint, uniformArray, varyingProperty, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPortu } from '../swiatloKanalu.js';
import { zeZrodel } from '../swiatloZrodel.js';
import gniazda from '../../../assets/terra-nova/frachtowiec-m03/gniazda.json' with { type: 'json' };

// Na stanowisku odczytujemy liniową barwę i światła, pomijamy tylko dwie
// płaskie naklejki. Nie wczytujemy dodatkowych bitmap do tej partii.
function paleta(parser) {
  return { name: 'BarwyPrzeladunku',
    loadMaterial(i) {
      const w = parser.json.materials[i], m = new THREE.MeshBasicMaterial();
      const p = w.pbrMetallicRoughness, e = w.emissiveFactor;
      if (p?.baseColorTexture) m.userData.pomin = true;
      const rgb = e ?? p?.baseColorFactor ?? [1, 1, 1];
      m.userData.rgba = [rgb[0], rgb[1], rgb[2], e ? 1.65 : 0];
      return Promise.resolve(m);
    }
  };
}

function scal(scena, wezly) {
  const czesci = [], geometrie = new Set(), materialy = new Set();
  let nv = 0, nt = 0;
  scena.traverse(o => {
    if (!o.isMesh) return;
    geometrie.add(o.geometry);
    materialy.add(o.material);
    if (o.material.userData.pomin) return;
    czesci.push(o);
    nv += o.geometry.attributes.position.count;
    nt += o.geometry.index.count;
  });
  const pos = new Float32Array(3 * nv), norm = new Float32Array(3 * nv);
  const barwa = new Float32Array(4 * nv), numer = new Float32Array(nv);
  const ind = new (nv > 65535 ? Uint32Array : Uint16Array)(nt);
  let iv = 0, it = 0;
  const wektor = new THREE.Vector3(), obrot = new THREE.Matrix3(), lokalnie = new THREE.Matrix4();
  for (const o of czesci) {
    let u = o;
    while (!wezly.has(u)) u = u.parent;
    const k = wezly.get(u), g = o.geometry;
    lokalnie.copy(u.matrixWorld).invert().multiply(o.matrixWorld);
    obrot.getNormalMatrix(lokalnie);
    const { position: p, normal: n } = g.attributes;
    for (let i = 0; i < g.index.count; i++) ind[it++] = iv + g.index.getX(i);
    for (let i = 0; i < p.count; i++, iv++) {
      wektor.fromBufferAttribute(p, i).applyMatrix4(lokalnie).toArray(pos, iv * 3);
      wektor.fromBufferAttribute(n, i).applyNormalMatrix(obrot).toArray(norm, iv * 3);
      barwa.set(o.material.userData.rgba, iv * 4);
      numer[iv] = k;
    }
  }
  for (const g of geometrie) g.dispose();
  for (const m of materialy) m.dispose();
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(ind, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(barwa, 4));
  g.setAttribute('mechanizm', new THREE.BufferAttribute(numer, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 450);
  return g;
}

function powloka(macierze, kurs, slonce) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'Terra Nova / frachtowiec i przeładunek M03';
  const macierz = uniformArray(macierze, 'mat4').setName('TN_M03_Pozy');
  const normalna = varyingProperty('vec3','vM03N');
  const poz = varyingProperty('vec3','vM03P');
  const c = Math.cos(kurs), s = Math.sin(kurs);
  const obrot = v => vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z);
  m.positionNode = Fn(() => {
    const T = macierz.element(uint(attribute('mechanizm', 'float')));
    const p = T.mul(vec4(positionGeometry, 1)).xyz.toVar();
    const n = T.mul(vec4(normalGeometry, 0)).xyz.toVar();
    poz.assign(p);
    normalna.assign(normalize(obrot(n)));
    return obrot(p);
  })();
  m.colorNode = Fn(() => {
    const n = normalize(vec3(normalna)).toVar(), p = vec3(poz);
    const k = attribute('color', 'vec4'), v = normalize(pozycjaWzglOka().negate()).toVar();
    const gora = max(n.z, 0), przod = max(n.y.mul(c).sub(n.x.mul(s)), 0);
    const rytm = abs(p.x).div(113).fract().sub(.5);
    const lampa = float(1).div(rytm.mul(rytm).mul(8).add(1));
    const swiatlo = swiatloPortu(n, slonce, .42, float(.35), true);
    // Reflektory suwnicy co 113 m: między nimi półcień, a odblask i światło odbite od posadzki tylko w ich plamach.
    const odbicie = pow(max(0, dot(n, normalize(v.add(vec3(-s, c, .95))))), 21).mul(zeZrodel(1, lampa));
    const reflektor = vec3(.87,.86,.81).mul(gora.mul(.7).add(przod.mul(.56)).mul(lampa.add(zeZrodel(.31, .06))));
    const rozproszone = vec3(.16,.105,.065).mul(mix(.43, 1, gora)).mul(zeZrodel(1, lampa.mul(.6)));
    return vec4(k.rgb.mul(swiatlo.add(reflektor).add(rozproszone).add(k.a)).add(odbicie.mul(.19)), 1);
  })();
  return m;
}

export async function wczytajPrzeladunek(p, poczatek, slonce, bufor = null) {
  if (!bufor) {
    const res = await fetch(new URL('../../../assets/terra-nova/frachtowiec-m03/M03-pokaz.glb', import.meta.url));
    if (!res.ok) throw new Error('M03-pokaz.glb ' + res.status);
    bufor = await res.arrayBuffer();
  }
  const { scene, animations } = await new GLTFLoader().register(paleta).parseAsync(bufor, '');
  const klip = animations.find(a => a.name === 'Przeladunek_M03');
  if (!klip) throw new Error('Brak klipu przeładunku M03');
  scene.rotation.set(Math.PI / 2, 0, Math.PI, 'ZXY');
  scene.scale.setScalar(gniazda.skala);
  scene.position.x = -gniazda.dx;
  scene.updateMatrixWorld(true);
  const wezly = new Map([[scene, 0]]);
  for (const tor of klip.tracks) {
    const nazwa = THREE.PropertyBinding.parseTrackName(tor.name).nodeName;
    const w = THREE.PropertyBinding.findNode(scene, nazwa);
    if (!w) throw new Error('Brak węzła ' + nazwa);
    if (!wezly.has(w)) wezly.set(w, wezly.size);
  }
  const geo = scal(scene, wezly), macierze = [...wezly.keys()].map(w => w.matrixWorld);
  const mesh = new THREE.Mesh(geo, powloka(macierze, p.kurs, slonce));
  mesh.name = 'RingStocznia:M03:przeladunek';
  mesh.position.set(p.x - poczatek.x, p.y - poczatek.y, p.z);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(klip).play();
  // Zostają tylko układy mechanizmów i ich rodzice. Nie aktualizujemy co klatkę
  // macierzy nieruchomych detali, a zwolnione geometrie może zebrać GC.
  const zachowaj = new Set(wezly.keys());
  for (const w of wezly.keys()) for (let u = w.parent; u; u = u.parent) zachowaj.add(u);
  for (const w of zachowaj) {
    for (const o of [...w.children]) if (!zachowaj.has(o)) w.remove(o);
    if (w.isMesh) { w.geometry = null; w.material = null; }
  }
  function ustaw(sekundy) {
    mixer.setTime(sekundy % klip.duration);
    scene.updateMatrixWorld(true);
  }
  ustaw(0);
  mesh.material.addEventListener('dispose', () => { mixer.stopAllAction(); mixer.uncacheRoot(scene); });
  return { mesh, ustaw, macierze, czas: klip.duration, wezly };
}
