// Generator statków 3D — ŁADUNEK RUDY: OBRAZ PYŁU (three + TSL; rysuje `PulaPylu` z `ladunek/pyl.js`, niczego nie dolicza).
//
// Wzór: pył rudy huty (`dema/ring-dzielnice/huta/ruda/pyl.js` — kłąb na kwadzie zwróconym do kamery, rekord w pierścieniu,
// barwa `dustColor` rudy, krycie pod progiem bloomu, mieszanie alfa bez zapisu głębi). Huta oświetla krążek „po ekranie”
// (jasna połowa od strony słońca) — z ukosa i z boku to płaski krążek (uwaga użytkownika do dymu huty: „kłęby dymu z góry
// wyglądają jak krążki”). Tu kłąb ma OBJĘTOŚĆ:
//  - kwad do kamery (rozmiar = promień kłębu w chwili obrazu) cieniowany jak KULA: normalna widoku (u, v, √(1 − u² − v²)),
//    słońce SCENY dema (kierunek świata `uSlonce` → widok przez macierz kamery; ta sama strona jasna co na kadłubach),
//    światło owinięte (pył rozprasza), samocień z grubości (strona od słońca jaśniejsza, środek pod spodem ciemniejszy),
//    otoczenie sceny;
//  - gęstość = cięciwa kuli × szum 3D (MaterialX fbm, 2 oktawy — wnętrze kłębu w punkcie kuli, obrót z ziarnem i wiekiem)
//    × gęstość kłębu z czasem (`PulaPylu.stan` — ten sam wzór, ∝ r0 / r); brzeg postrzępiony szumem, poza kołem 0;
//  - barwa: `dustColor` rudy × światło, kolano pod progiem bloomu (luminancja ≤ 0,8 — pył nie świeci);
//  - GŁĘBIA piksela = przód kuli w tym punkcie (`depthNode`, bez zapisu): kłąb z ładowni wychodzi nad pokład, a okręt
//    stojący przed kłębem go zasłania.
// KOSZT: jedna partia (jeden rysunek), kwad zbędny (martwy, poza życiem) — poza bryłą obcinania; liczba kłębów i ich
// nakładanie ogranicza budżet puli (`NASTAWY_PYLU`: tempo, scalanie). Siatka w grupie okrętu 1 z ramą obrazu (jak iskry),
// w scenie od startu (rozgrzewka strony), bez kłębów — schowana.
import * as THREE from 'three/webgpu';
import {
  Fn, cameraProjectionMatrix, cameraViewMatrix, clamp, dot, exp, float, instancedBufferAttribute, length, max, min, mix,
  modelViewMatrix, mx_fractal_noise_float, normalize, positionGeometry, smoothstep, sqrt, step, uniform, varyingProperty,
  vec2, vec3, vec4
} from 'three/tsl';
import { oreOf } from '../../ring-dzielnice/huta/ruda/rudy.js';
import { KLAB_FLOAT, NASTAWY_PYLU } from './pyl.js';

export const NASTAWY_OBRAZU_PYLU = Object.freeze({
  slonce: 1 / Math.PI,   // irradiancja słońca → barwa (jak lambert pancerza: albedo × moc · cos / π)
  otoczenie: 0.16,       // stała otoczenia (niebo dema) × barwa
  owiniecie: 0.45,       // owinięcie światła (pył rozprasza do tyłu)
  krycie: 0.9,           // mnożnik krycia
  optyka: 4.5,           // grubość optyczna kłębu o gęstości 1 przez środek (krycie 1 − e^(−τ))
  lumaMax: 0.8,          // jasność pod progiem bloomu
});

export class PylObraz {
  /** @param {{ pula: import('./pyl.js').PulaPylu, ruda?: number|string }} o */
  constructor({ pula, ruda = 0 }) {
    this.pula = pula;
    const buf = new THREE.InstancedInterleavedBuffer(pula.dane, KLAB_FLOAT, 1);
    buf.clearUpdateRanges = () => {};
    this.bufor = buf;
    this._r = { start: 0, count: 0 };
    this._z = [0, 0];
    this.uCzas = uniform(0);
    this.uKolor = uniform(new THREE.Vector3(0.5, 0.3, 0.2));
    this.uSlonce = uniform(new THREE.Vector3(0.5, -0.3, 0.8));      // kierunek ku słońcu (świat dema)
    this.uSlonceBarwa = uniform(new THREE.Vector3(1, 1, 1));         // barwa × moc słońca sceny
    this.ustawRude(ruda);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.instanceCount = 1;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.material = utworzMaterialPylu(buf, this);
    const m = new THREE.Mesh(geo, this.material);
    m.name = 'pył rudy';
    m.frustumCulled = false;
    m.castShadow = false; m.receiveShadow = false;
    m.renderOrder = 12;
    this.siatka = m;
    /** Rozgrzewka strony: widoczna bez kłębów (pipeline pod kurtyną); potem — tylko z kłębami. */
    this.zawszeWidoczna = true;
  }
  ustawRude(ruda) { const o = oreOf(ruda); this.uKolor.value.set(o.dustColor[0], o.dustColor[1], o.dustColor[2]); return o; }
  /** Słońce sceny: kierunek ku słońcu (świat) i barwa × moc. */
  ustawSlonce(kier, barwa, moc) {
    this.uSlonce.value.copy(kier).normalize();
    this.uSlonceBarwa.value.set(barwa.r * moc, barwa.g * moc, barwa.b * moc);
  }
  ustawRame(r) {
    this.siatka.position.set(r.tx, r.ty, 0);
    this.siatka.rotation.z = Math.atan2(r.s, r.c);
  }
  aktualizuj(czas) {
    this.uCzas.value = czas;
    const p = this.pula;
    this.siatka.geometry.instanceCount = Math.max(1, p.uzyte);
    this.siatka.visible = this.zawszeWidoczna || (p.wlaczony && p.uzyte > 0 && czas - this._ostatni(czas) < NASTAWY_PYLU.zycieMax + 0.1);
    const z = p.zakres(this._z);
    if (!z) return;
    this._r.start = z[0] * KLAB_FLOAT; this._r.count = z[1] * KLAB_FLOAT;
    const R = this.bufor.updateRanges;
    R.length = 0; R.push(this._r);
    this.bufor.needsUpdate = true;
  }
  /** Chwila narodzin najmłodszego kłębu (pierścień: kłąb przed głową). */
  _ostatni(czas) {
    const p = this.pula;
    if (!p.uzyte) return -Infinity;
    const i = (p.glowa - 1 + p.cap) % p.cap;
    const t = p.dane[i * KLAB_FLOAT + 3];
    return t <= czas + 1 ? t : -Infinity;
  }
  zwolnij() {
    this.siatka.parent?.remove(this.siatka);
    this.siatka.geometry.dispose();
    this.material.dispose();
  }
}

/** Materiał kłębów (graf raz). */
export function utworzMaterialPylu(buf, U) {
  const A = instancedBufferAttribute(buf, 'vec4', KLAB_FLOAT, 0);
  const B = instancedBufferAttribute(buf, 'vec4', KLAB_FLOAT, 4);
  const C = instancedBufferAttribute(buf, 'vec4', KLAB_FLOAT, 8);
  const vUV = varyingProperty('vec2', 'v_pylUV');
  const vD = varyingProperty('vec4', 'v_pylD');          // (gęstość, ziarno, wiek / życie, promień)
  const vP = varyingProperty('vec4', 'v_pylP');          // (x, y widoku piksela kwadu, z widoku środka, promień)
  const N = NASTAWY_OBRAZU_PYLU, P = NASTAWY_PYLU;
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'statki3d/pyl-rudy';
  m.lights = false;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.vertexNode = Fn(() => {
    const a = vec4(A).toVar(), b = vec4(B).toVar(), c = vec4(C).toVar();
    const wiek = float(U.uCzas.sub(a.w)).toVar();
    const zycie = float(max(b.w, 1e-3)).toVar();
    const u = float(wiek.div(zycie)).toVar();
    const zyje = float(step(0.0, wiek).mul(step(wiek, zycie)).mul(step(1e-3, b.w))).toVar();
    const r = float(mix(c.x, c.y, float(1.0).sub(exp(wiek.negate().div(P.tau))))).toVar();
    const rz = float(c.x.div(max(r, 1e-3))).toVar();
    const zanik = float(min(u.div(0.06), 1.0).mul(u.oneMinus()).mul(float(1.0).sub(u.mul(0.5)))).toVar();
    const srodek = vec3(a.xyz.add(b.xyz.mul(max(wiek, 0.0)))).toVar();
    const mvC = vec4(modelViewMatrix.mul(vec4(srodek, 1.0))).toVar();
    // kwad na głębokości środka; głębię piksela daje przód KULI w tym punkcie (`depthNode`): środek kłębu leży w ładowni,
    // pod pokładem — kwad na głębokości środka chował test głębi pod kadłubem w całości, a kwad przesunięty ku kamerze
    // kładł kłąb na okręcie stojącym przed nim
    const mv = vec4(mvC.xy.add(positionGeometry.xy.mul(r)), mvC.z, 1.0).toVar();
    vUV.assign(positionGeometry.xy);
    vP.assign(vec4(mv.xy, mvC.z, r));
    vD.assign(vec4(c.w.mul(rz).mul(clamp(zanik, 0.0, 1.0)).mul(zyje), c.z, u, r));
    return mix(vec4(2.0, 2.0, 2.0, 1.0), cameraProjectionMatrix.mul(mv), zyje);
  })();
  m.colorNode = Fn(() => {
    const d2 = float(dot(vUV, vUV)).toVar();
    const zs = float(sqrt(max(float(1.0).sub(d2), 0.0))).toVar();
    // punkt na kuli (widok) — normalna i miejsce próbki szumu (obrót z ziarnem i wiekiem: kłąb się „kłębi”)
    const n = vec3(vUV.x, vUV.y, zs).toVar();
    const q = vec3(n.mul(1.7).add(vec3(vD.y.mul(91.3), vD.y.mul(47.1), vD.z.mul(0.9)))).toVar();
    // szum 2 oktawy (koszt wypełnienia: liczony w każdym pikselu kwadu; 3 oktawy — +0,5 ms GPU przy dużym rozbiciu)
    const sz = float(mx_fractal_noise_float(q, 2, 2.0, 0.5, 1.0)).toVar();
    const brzeg = float(float(1.0).sub(smoothstep(0.55, 1.0, sqrt(d2).add(sz.mul(0.22))))).toVar();
    // krycie z grubości optycznej: τ = gęstość × `optyka` × cięciwa kuli × szum (iloczyn ułamków dawał ~0,06 po 0,5 s)
    const tau = float(vD.x.mul(N.optyka).mul(zs.mul(0.8).add(0.2)).mul(clamp(sz.mul(0.6).add(0.8), 0.2, 1.6))).toVar();
    const gest = float(clamp(float(1.0).sub(exp(tau.negate())).mul(brzeg).mul(N.krycie), 0.0, 1.0)).toVar();
    // światło: słońce sceny w widoku, owinięte; samocień: strona od słońca jaśniejsza
    const L = vec3(normalize(cameraViewMatrix.mul(vec4(U.uSlonce, 0.0)).xyz)).toVar();
    const ndl = float(dot(normalize(n), L)).toVar();
    const lam = float(clamp(ndl.add(N.owiniecie).div(1.0 + N.owiniecie), 0.0, 1.0)).toVar();
    const sam = float(mix(0.45, 1.0, clamp(ndl.mul(0.5).add(0.5), 0.0, 1.0))).toVar();
    const swiatlo = vec3(U.uSlonceBarwa.mul(N.slonce).mul(lam).mul(sam).add(vec3(N.otoczenie))).toVar();
    const kol = vec3(U.uKolor.mul(swiatlo).mul(sz.mul(0.25).add(0.9))).toVar();
    const luma = float(dot(kol, vec3(0.2126, 0.7152, 0.0722))).toVar();
    kol.mulAssign(min(float(1.0), float(N.lumaMax).div(max(luma, 1e-3))));
    return vec4(max(kol, vec3(0.0)), gest);
  })();
  // głębia piksela: przód kuli kłębu (z widoku środka + r · √(1 − u² − v²)) w rzucie kamery
  m.depthNode = Fn(() => {
    const zs = float(sqrt(max(float(1.0).sub(dot(vUV, vUV)), 0.0))).toVar();
    const c = vec4(cameraProjectionMatrix.mul(vec4(vP.x, vP.y, vP.z.add(vP.w.mul(zs)), 1.0))).toVar();
    return clamp(c.z.div(max(c.w, 1e-6)), 0.0, 1.0);
  })();
  return m;
}
