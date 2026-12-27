// HUTA TERRA NOVY — BRYŁY nabrzeża (GLB z scripts/blender/h02-ruda.py) i statek M03 na wspólnym materiale (TSL).
//
// Jeden graf dla wszystkiego: część = `Mesh` z `InstancedBufferGeometry` (partia), egzemplarz = macierz 3 × 4 i dwie
// czwórki (lakier + połysk, barwa rudy + numer własnej wywrotnicy). COLOR_0.a to kod powierzchni (KODY skryptu Blendera).
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, dFdx, dFdy, dot, float, floor, fract, hash, int, max, mix, modelViewMatrix, normalize, pow, sin, smoothstep, step, texture, uniformArray, varyingProperty, vec3, vec4 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { blachaTN } from '../../src/3d/ringStocznia/mapyStoczni.js';
import { M03, SRODEK_LADOWNI } from './uklad.js';
import { pomocnicze, uSwiatlo } from './swiatlo.js';

const { odw, profil, kroki } = pomocnicze;
const pasmo = (a, b, x) => step(a, x).mul(odw(step(b, x)));
const REKORD = 20;                            // macierz 12, iA 4, iB 4
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();

/** Wczytuje części: { nazwa: { pos, nor, kol, idx } } w metrach. */
export async function wczytajBryly(url) {
  const { scene } = await new GLTFLoader().loadAsync(url), out = {};
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, p = g.attributes.position, c = g.attributes.color, n = p.count;
    const pos = new Float32Array(n * 3), kol = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      v3.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).multiplyScalar(1000).toArray(pos, i * 3);
      kol[i * 4] = c.getX(i); kol[i * 4 + 1] = c.getY(i); kol[i * 4 + 2] = c.getZ(i); kol[i * 4 + 3] = c.getW(i);
    }
    const nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) v3.fromBufferAttribute(g.attributes.normal, i).toArray(nor, i * 3);
    out[o.name] = { pos, nor, kol, idx: Uint32Array.from(g.index.array) };
  });
  return out;
}

/**
 * Materiał brył. `statek` — wariant statku: pozycja z macierzy mechanizmów (atrybut `mechanizm`), lakier z palety GLB.
 */
export function materialH02(swiatlo, { macierze = null } = {}) {
  const m = new THREE.NodeMaterial();
  m.name = macierze ? 'Huta TN / statek M03' : 'Huta TN / bryły';
  m.side = THREE.DoubleSide; m.forceSinglePass = true; m.fog = false; m.lights = false; m.toneMapped = false;
  const vP = varyingProperty('vec3', 'vHtP'), vN = varyingProperty('vec3', 'vHtN'), vK = varyingProperty('vec4', 'vHtK'), vQ = varyingProperty('vec3', 'vHtQ');
  const vR = varyingProperty('vec3', 'vHtR'), vW = varyingProperty('float', 'vHtW'), vO = varyingProperty('vec3', 'vHtO');
  const mech = macierze ? uniformArray(macierze, 'mat4').setName('H02_M03') : null;
  m.vertexNode = Fn(() => {
    const p0 = attribute('position', 'vec3'), n0 = attribute('normal', 'vec3'), k = attribute('color', 'vec4');
    const p = vec3(0).toVar(), n = vec3(0).toVar();
    if (mech) {
      const T = mech.element(int(attribute('mechanizm', 'float').add(0.5)));
      p.assign(T.mul(vec4(p0, 1)).xyz); n.assign(normalize(T.mul(vec4(n0, 0)).xyz));
      vR.assign(vec3(0)); vW.assign(-1); vK.assign(k); vQ.assign(p);
      p.x.addAssign(uSwiatlo.statekX);
    } else {
      const a = attribute('iT0', 'vec4'), b = attribute('iT1', 'vec4'), c = attribute('iT2', 'vec4'), A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4');
      p.assign(vec3(dot(a, vec4(p0, 1)), dot(b, vec4(p0, 1)), dot(c, vec4(p0, 1))));
      n.assign(vec3(dot(a.xyz, n0), dot(b.xyz, n0), dot(c.xyz, n0)));
      // lakier egzemplarza: barwa z iA × okluzja zapisana w barwie wierzchołka (wzorzec 0,55 / 0,6)
      const lak = pasmo(0.25, 0.29, k.a), rud = pasmo(0.29, 0.33, k.a);
      vK.assign(vec4(mix(mix(k.rgb, A.rgb.mul(k.r.div(0.55)), lak), B.rgb.mul(k.r.div(0.6)), rud), k.a));
      vR.assign(B.rgb); vW.assign(B.w); vQ.assign(p0);
    }
    const mv = modelViewMatrix.mul(vec4(p, 1)).toVar();
    vP.assign(p); vN.assign(n); vO.assign(mv.xyz.negate());
    return cameraProjectionMatrix.mul(mv);
  })();
  const arkusz = blachaTN();
  m.fragmentNode = Fn(() => {
    const p = vec3(vP).toVar(), q = vec3(vQ).toVar(), k = vec4(vK).toVar(), kod = k.a;
    const dx = vec3(0).toVar(), dy = vec3(0).toVar();
    dx.assign(dFdx(q)); dy.assign(dFdy(q));
    const piksel = max(dot(abs(dx), vec3(1)), dot(abs(dy), vec3(1))).toVar();
    // kierunek do oka w ramce nabrzeża (gospodarz stoi bez obrotu: osie sceny = osie nabrzeża)
    const wid = vec3(0).toVar();
    wid.assign(normalize(cameraViewMatrix.transpose().mul(vec4(vO, 0)).xyz));
    const n = normalize(vec3(vN)).toVar();
    n.mulAssign(step(0, dot(n, wid)).mul(2).sub(1));
    const a = abs(n).toVar(), gora = step(max(a.x, a.y), a.z).toVar(), bok = odw(gora).mul(step(a.y, a.x)).toVar();
    const podloga = pasmo(0.03, 0.085, kod), zolty = pasmo(0.085, 0.14, kod), zloto = pasmo(0.14, 0.2, kod), krata = pasmo(0.2, 0.25, kod), lakier = pasmo(0.25, 0.33, kod), okl = pasmo(0.38, 0.45, kod);
    // arkusz poszycia R01 w skali człowieka: płyta ok. 9 × 4,5 m (pokład), 5 × 2,5 m (reszta)
    const uv = mix(mix(q.xz, q.yz, bok), q.xy, gora).mul(mix(float(1 / 20), float(1 / 36), podloga));
    const bl = vec4(0).toVar();
    bl.assign(texture(arkusz, uv));
    const drob = odw(smoothstep(0.25, 1.6, piksel)).toVar();                    // szczegół arkusza gaśnie z oddaleniem
    const d = bl.gb.sub(0.5).mul(mix(float(0.42), float(0.95), podloga)).mul(drob);
    const dn = mix(mix(vec3(d.x, 0, d.y), vec3(0, d), bok), vec3(d, 0), gora);
    const N = normalize(n.add(dn)).toVar();
    const sl = swiatlo.slonce(p, n, vW).toVar(), lam = max(dot(N, swiatlo.L), 0).toVar();
    const lampy = swiatlo.oprawy(p, N).toVar(), nieb = swiatlo.niebo(N).toVar();
    // ładownia statku: w głębi kadłuba nie ma nieba, świecą tylko listwy ładowni
    if (mech) {
      const wnetrze = odw(smoothstep(25, 28.5, abs(p.y))).mul(smoothstep(-20, -16, p.z)).mul(odw(smoothstep(19, 24, p.z))).mul(odw(smoothstep(146, 150, abs(q.x)))).toVar();
      nieb.mulAssign(odw(wnetrze.mul(0.85)));
      lampy.addAssign(vec3(1, 0.66, 0.36).mul(profil(abs(p.y).sub(27), kroki(p.z.sub(1.5), 21), 7, 6).mul(wnetrze).mul(0.55)));
    }
    const rough = clamp(bl.a.mul(0.55).add(0.22).sub(zloto.mul(0.13)).add(okl.mul(0.2)), 0.12, 0.95).toVar();
    const pol = normalize(wid.add(swiatlo.L)), F = pow(odw(clamp(dot(N, wid), 0, 1)), 4).toVar();
    const polysk = pow(max(0, dot(N, pol)), mix(float(150), float(12), rough)).mul(sl).mul(step(1e-4, lam));
    // zużycie: osad w szwach, na farbie ostrzegawczej i lakierze odpryski do podkładu
    const osad = mix(float(1), mix(float(0.42), float(1.24), bl.r), drob.mul(0.75).add(0.25)).toVar();
    const odprysk = max(zolty, lakier).mul(odw(smoothstep(0.3, 0.42, bl.r))).mul(drob).mul(0.8);
    const baza = mix(k.rgb, vec3(0.05, 0.055, 0.06), odprysk).mul(osad).toVar();
    // żaluzje i koryta krat
    const lam2 = smoothstep(0.32, 0.5, abs(fract(q.y.add(q.z.mul(0.6)).mul(1.4)).sub(0.5))).mul(krata).mul(odw(smoothstep(0.2, 0.7, piksel)));
    baza.mulAssign(odw(lam2.mul(0.6)));
    // pył rudy: osiada na okładzinie zasieku i na pokładzie przy krawędzi wysypu
    const s = step(p.y, 0).mul(2).sub(1), v = p.y.mul(s).negate();
    const pyl = max(okl.mul(0.55), smoothstep(52, 58, v).mul(odw(smoothstep(112, 119, v))).mul(gora).mul(0.4)).mul(odw(smoothstep(150, 162, abs(p.x)))).mul(bl.r.mul(0.8).add(0.35));
    const rudaTu = mix(vec3(0.055, 0.17, 0.12), vec3(0.24, 0.092, 0.05), step(p.y, 0));
    if (!mech) baza.assign(mix(baza, rudaTu.mul(0.55), clamp(pyl, 0, 0.8)));
    const swiatloN = vec3(0.98, 0.93, 0.85).mul(lam.mul(sl).mul(0.98)).add(nieb).add(lampy).toVar();
    const metal = mix(vec3(0.94, 0.8, 0.62), vec3(1, 0.55, 0.18), zloto);
    const odb = metal.mul(polysk.mul(0.6)).add(vec3(0.09, 0.13, 0.17).mul(F.mul(0.5)).mul(uSwiatlo.dzien)).add(lampy.mul(0.09).mul(odw(rough)));
    const barwa = baza.mul(swiatloN).add(odb).toVar();
    // SZKŁO: pokoje za szybą — piętra 3,5 m, przęsła 4,5 m, część oświetlona
    If(pasmo(0.33, 0.38, kod).greaterThan(0.5), () => {
      const o = mix(q.x, q.y, bok).div(4.5).toVar(), w = q.z.add(42).div(3.5).toVar(), nr = floor(o).mul(17).add(floor(w).mul(131)).add(4096), sz = fract(w).toVar();
      const jest = step(0.45, hash(nr)), sl2 = smoothstep(0.03, 0.06, fract(o)).mul(odw(smoothstep(0.94, 0.97, fract(o)))).mul(smoothstep(0.05, 0.1, sz)).mul(odw(smoothstep(0.93, 0.97, sz)));
      const pokoj = vec3(1, 0.55, 0.22).mul(jest.mul(hash(nr.add(7)).mul(0.24).add(0.1))).mul(sl2).mul(sz.mul(sz).mul(1.5).add(0.25));
      barwa.assign(vec3(0.012, 0.045, 0.055).add(pokoj).add(vec3(0.42, 0.62, 0.7).mul(F.mul(0.5).add(polysk.mul(0.8)))));
    });
    // oprawy
    const mig = pow(max(0, sin(uSwiatlo.czas.mul(3.4).add(p.x.mul(0.02)))), 8).mul(3).add(0.35);
    const plynie = smoothstep(0.86, 0.995, fract(p.x.mul(1 / 62).sub(uSwiatlo.czas.mul(0.35))));
    const moc = mix(mix(mix(float(0.7), mig, step(0.66, kod)), float(1.55), step(0.77, kod)), float(1.5), step(0.875, kod)).toVar();
    moc.assign(mix(moc, float(2.6).add(sin(uSwiatlo.czas.mul(5.1).add(p.z.mul(0.7))).mul(0.25)), step(0.915, kod)));
    moc.assign(mix(moc, float(1.25).add(plynie.mul(1.4)), step(0.96, kod)));
    // żar wlotu: gorące jądro nisko w portalu, ku brzegom ciemniejsza czerwień, falowanie gorąca
    const zar = pasmo(0.915, 0.96, kod).toVar(), zx = q.y.add(85.2), zz = q.z.add(21);
    const fala = sin(zz.mul(0.55).sub(uSwiatlo.czas.mul(2.1)).add(sin(zx.mul(0.4).add(uSwiatlo.czas)).mul(1.3))).mul(0.12).add(0.9);
    const rdzen = float(1).div(zx.mul(zx).div(90).add(zz.mul(zz).div(150)).add(1)).mul(fala).toVar();
    const barwaZaru = mix(vec3(0.42, 0.03, 0.004), vec3(3.4, 1.35, 0.3), rdzen.mul(rdzen));
    if (mech) moc.assign(float(1.35));
    return vec4(max(mix(barwa, mix(k.rgb.mul(moc), barwaZaru, zar), step(0.55, kod)), vec3(0)), 1);
  })();
  return m;
}

/** Partia jednej części: `n` egzemplarzy. */
export function partia(czesc, n, material, nazwa) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(new THREE.BufferAttribute(czesc.idx, 1));
  g.setAttribute('position', new THREE.BufferAttribute(czesc.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(czesc.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(czesc.kol, 4));
  const bufor = new THREE.InstancedInterleavedBuffer(new Float32Array(n * REKORD), REKORD);
  ['iT0', 'iT1', 'iT2', 'iA', 'iB'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(bufor, 4, i * 4)));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'Huta TN / ' + nazwa; mesh.frustumCulled = false;
  const d = bufor.array;
  return {
    mesh, bufor,
    /** Egzemplarz i: macierz, lakier [r, g, b], ruda [r, g, b], numer własnej wywrotnicy. */
    ustaw(i, T, A, B, wl = -1) {
      const o = i * REKORD, e = T.elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[o + r * 4 + c] = e[c * 4 + r];
      if (A) { d[o + 12] = A[0]; d[o + 13] = A[1]; d[o + 14] = A[2]; }
      if (B) { d[o + 16] = B[0]; d[o + 17] = B[1]; d[o + 18] = B[2]; }
      d[o + 19] = wl;
    },
    ukryj(i) { d.fill(0, i * REKORD, i * REKORD + 12); },
    wyslij() { bufor.needsUpdate = true; }
  };
}

// ------------------------------------------------------------------------------------------------------- statek M03
/**
 * Frachtowiec M03 jako jedna siatka: części ruchome (dziób, chwytak, panele burt) mają numer macierzy w `mechanizm`.
 * Kontenery z pliku są pomijane — stoją w nim kontenery rudowe. `ustaw(klatka)` — klatka klipu `Cykl_M03`.
 */
export async function wczytajStatek(url, swiatlo) {
  const paleta = (parser) => ({
    name: 'BarwyM03', loadMaterial(i) {
      const w = parser.json.materials[i], mm = new THREE.MeshBasicMaterial(), p = w.pbrMetallicRoughness, e = w.emissiveFactor;
      if (p?.baseColorTexture) mm.userData.pomin = true;
      const rgb = e ?? p?.baseColorFactor ?? [1, 1, 1];
      mm.userData.rgba = [rgb[0], rgb[1], rgb[2], e ? 0.81 : 0];
      return Promise.resolve(mm);
    }
  });
  const { scene, animations } = await new GLTFLoader().register(paleta).loadAsync(url);
  const klip = animations.find((a) => a.name === 'Cykl_M03');
  if (!klip) throw new Error('M03: brak klipu Cykl_M03');
  scene.rotation.x = Math.PI / 2; scene.scale.setScalar(M03); scene.position.x = -SRODEK_LADOWNI * M03;
  scene.updateMatrixWorld(true);
  const wezly = new Map([[scene, 0]]);
  for (const t of klip.tracks) {
    const w = THREE.PropertyBinding.findNode(scene, THREE.PropertyBinding.parseTrackName(t.name).nodeName);
    if (w && !wezly.has(w)) wezly.set(w, wezly.size);
  }
  const kontener = (o) => { for (let u = o; u; u = u.parent) if (/detal__kontener|^K03|^DNO_/.test(u.name)) return true; return false; };
  const cz = []; let nv = 0, ni = 0;
  scene.traverse((o) => {
    if (!o.isMesh || o.material.userData.pomin || kontener(o)) return;
    cz.push(o); nv += o.geometry.attributes.position.count; ni += o.geometry.index.count;
  });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), kol = new Float32Array(nv * 4), nr = new Float32Array(nv), idx = new Uint32Array(ni);
  const spocz = new Float32Array(nv * 3), burta = new Uint8Array(nv), N3 = new THREE.Matrix3();
  let iv = 0, ii = 0;
  for (const o of cz) {
    let u = o; while (!wezly.has(u)) u = u.parent;
    m4.copy(u.matrixWorld).invert().multiply(o.matrixWorld); N3.getNormalMatrix(m4);
    const g = o.geometry, c = o.material.userData.rgba, b = /^BURTA/.test(u.name) ? 1 : 0;
    for (let i = 0; i < g.index.count; i++) idx[ii++] = iv + g.index.getX(i);
    for (let i = 0; i < g.attributes.position.count; i++, iv++) {
      v3.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m4).toArray(pos, iv * 3);
      v3.applyMatrix4(u.matrixWorld).toArray(spocz, iv * 3);
      v3.fromBufferAttribute(g.attributes.normal, i).applyNormalMatrix(N3).toArray(nor, iv * 3);
      kol.set(c, iv * 4); nr[iv] = wezly.get(u); burta[iv] = b;
    }
  }
  const macierze = [...wezly.keys()].map((w) => w.matrixWorld);
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(kol, 4)); g.setAttribute('mechanizm', new THREE.BufferAttribute(nr, 1));
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(klip).play();
  const potrzebne = new Set();
  for (const w of wezly.keys()) for (let u = w; u; u = u.parent) potrzebne.add(u);
  for (const w of potrzebne) for (const o of [...w.children]) if (!potrzebne.has(o)) w.remove(o);
  let ostatnia = -1;
  const statek = {
    mesh: null, cien: { pos: spocz, idx, pomin: (i) => burta[i] === 1 },
    /** Materiał powstaje dopiero po mapach cienia (jedna z nich to mapa tego statku). */
    zbuduj(sw) { statek.mesh = new THREE.Mesh(g, materialH02(sw, { macierze })); statek.mesh.name = 'Huta TN / statek M03'; statek.mesh.frustumCulled = false; return statek.mesh; },
    ustaw(klatka) {
      if (Math.abs(klatka - ostatnia) < 1e-4) return;
      ostatnia = klatka; mixer.setTime(Math.min(klip.duration - 1e-3, Math.max(0, (klatka - 1) / 24))); scene.updateMatrixWorld(true);
    }
  };
  if (swiatlo) statek.zbuduj(swiatlo);
  statek.ustaw(1);
  return statek;
}
