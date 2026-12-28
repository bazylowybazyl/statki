// WNĘTRZA BUDYNKÓW W DRUKU — obraz (`src/game/cityBuilder/wnetrzaDruku.js` układa piętra, tu się rysują). Jeden rysunek na wszystkie
// budynki w druku: skrzynka jednostkowa rozciągana w wierzchołku na element piętra. Maska, żar i linia pracy biorą się z tej samej
// funkcji głowicy co ściany (`drukGlowica.tsl.js`), więc strop i ściany działowe rosną pod głowicą razem z fasadą.
//
// W buforze są tylko piętra bieżącej i poprzedniej warstwy: niższych nie widać, a po dachu nie ma czego chować. Gotowe miasto nie
// rysuje nic (licznik instancji 0).
import * as THREE from 'three/webgpu';
import { Fn, attribute, cos, exp, float, int, max, mix, positionGeometry, sin, smoothstep, step, uniformArray, varying, varyingProperty, vec3 } from 'three/tsl';
import { DRUKOW, drukWPunkcie } from './drukGlowica.tsl.js';
import { wygnijKarta } from '../budynki-miasta/giecieKarty.js';
import { JEZYK_BUDOWY as J } from './jezykBudowy.js';
import { postepDruku, warstwaDruku } from '../../src/game/cityBuilder/glowicaDruku.js';
import { ELEMENT, LICZB_ELEMENTU, utworzWnetrze } from '../../src/game/cityBuilder/wnetrzaDruku.js';

export const PLIK_WNETRZ = '/dema/budynki-miasta/tn2/wnetrza.json';
/** Najwięcej elementów naraz (kwartał ma do 1200 na piętro, zwykły dom ok. 160). */
const POJEMNOSC = 16384;
const BARWY = Object.freeze({ strop: [0.40, 0.385, 0.36], dzialowa: [0.66, 0.63, 0.58], korytarz: [0.55, 0.56, 0.57], trzon: [0.30, 0.31, 0.33], schody: [0.24, 0.25, 0.27], slup: [0.20, 0.215, 0.24], mokra: [0.19, 0.38, 0.42], meble: [0.34, 0.21, 0.12] });

/** Miejsca budynków: (x, y, cos, sin), (κ, yF, wysokość podstawy, wolne) na numer druku. */
const miejsca = uniformArray(Array.from({ length: DRUKOW * 2 }, () => new THREE.Vector4(0, 0, 1, 0)), 'vec4').setName('miejscaWnetrz');

function materialWnetrz(U) {
  const Y = attribute('iWnA', 'vec4'), X = attribute('iWnB', 'vec4'), O = attribute('iWnC', 'vec4');
  const lok = varyingProperty('vec3', 'vWnLok'), opis = varying(O.xyz, 'vWnOpis').setInterpolation('flat');
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: wnętrza w druku';
  m.flatShading = true;
  m.positionNode = Fn(() => {
    const t = positionGeometry.add(0.5).toVar(), i = int(O.x.sub(0.5)).mul(2).toVar();
    const A = miejsca.element(i).toVar(), B = miejsca.element(i.add(1)).toVar();
    const p = vec3(mix(mix(X.x, X.z, t.y), mix(X.y, X.w, t.y), t.x), mix(Y.x, Y.y, t.y), mix(Y.z, Y.w, t.z)).toVar();
    lok.assign(p);
    const { bx, by } = wygnijKarta(p.x, p.y, B.x, B.y);
    return vec3(bx.mul(A.z).sub(by.mul(A.w)).add(A.x), bx.mul(A.w).add(by.mul(A.z)).add(A.y), p.z.add(B.z));
  })();
  const barwa = Fn(() => {
    const c = vec3(...BARWY.strop).toVar(), jest = (n) => step(opis.y.sub(ELEMENT[n]).abs(), 0.5);
    // ściany działowe w kilku jasnych tynkach, meble drewniane albo granatowe
    const odc = opis.z, tynk = mix(vec3(...BARWY.dzialowa), mix(vec3(0.60, 0.50, 0.40), vec3(0.44, 0.54, 0.56), step(0.8, odc)), step(0.62, odc).mul(0.7));
    c.assign(mix(c, tynk, jest('dzialowa')));
    for (const n of ['korytarz', 'trzon', 'schody', 'slup', 'mokra']) c.assign(mix(c, vec3(...BARWY[n]), jest(n)));
    c.assign(mix(c, mix(vec3(...BARWY.meble), vec3(0.10, 0.17, 0.30), step(0.55, odc)), jest('meble')));
    return c;
  });
  const D = () => drukWPunkcie(opis.x, lok);
  m.maskNode = Fn(() => D().jest)().greaterThan(0.5);
  // im niżej pod szczytem ścian, tym ciemniej: w studni między ścianami nie ma nieba
  const glebia = lok.z.sub(attribute('iWnA', 'vec4').z);
  m.colorNode = Fn(() => barwa().mul(mix(float(0.62), float(1), smoothstep(0, 2.6, varying(glebia, 'vWnNad')))))();
  m.emissiveNode = Fn(() => {
    const d = D(), odNoc = mix(float(0.10), float(0.85), U.uNoc);
    const linia = float(1).sub(smoothstep(0, J.szerLinii, d.pod)), zar = float(1).sub(smoothstep(0, J.czasZaru, d.wiek)).mul(d.rosnie);
    // lampy głowicy: świeży kawałek piętra jest oświetlony, dalej gaśnie; nocą zostaje słabe światło budowy
    const lampa = exp(d.wiek.mul(-1.1)).mul(odNoc).add(U.uNoc.mul(0.10));
    return vec3(...J.linia).mul(J.mocLinii).mul(linia).add(vec3(...J.zar).mul(J.mocZaru * 0.7).mul(zar)).add(barwa().mul(vec3(1.0, 0.86, 0.66)).mul(lampa));
  })();
  m.roughnessNode = float(0.92); m.metalnessNode = float(0);
  return m;
}

/** Wnętrza: `U` — uniformy strony (`uNoc`). Zwraca { siatka, wczytaj(), dodaj(nr, opis), usun(nr), klatka(t), wymusInstancje(), stats() }. */
export function utworzWnetrza({ U }) {
  const baza = new THREE.BoxGeometry(1, 1, 1), ig = new THREE.InstancedBufferGeometry();
  ig.setAttribute('position', baza.getAttribute('position')); ig.setAttribute('normal', baza.getAttribute('normal')); ig.setIndex(baza.index);
  const dane = new Float32Array(POJEMNOSC * LICZB_ELEMENTU), bufor = new THREE.InstancedInterleavedBuffer(dane, LICZB_ELEMENTU, 1);
  ['iWnA', 'iWnB', 'iWnC'].forEach((n, i) => ig.setAttribute(n, new THREE.InterleavedBufferAttribute(bufor, 4, i * 4)));
  ig.instanceCount = 0;
  const siatka = new THREE.Mesh(ig, materialWnetrz(U));
  siatka.name = 'budowa: wnętrza w druku';
  siatka.frustumCulled = false; siatka.castShadow = false; siatka.receiveShadow = true; siatka.visible = false;
  let modele = null, brudne = false, ile = 0, pominiete = 0;
  const czynne = new Map();                 // numer druku → { D, W, warstwa }
  /** Przekroje wszystkich modeli (jeden plik). Bez niego budynki drukują się puste, jak dotąd. */
  async function wczytaj(url = PLIK_WNETRZ) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); modele = (await r.json()).modele; return Object.keys(modele).length; }
  /** `opis` — { model, D (opis druku), b (budynek: x, y, obrot, luk), z (podstawa), ziarno, wszystkie — także piętra pod spodem: ciąg budowy ma puste otwory okien }. */
  function dodaj(nr, { model, D, b, z = 0, ziarno = 1, wszystkie = false }) {
    const M = modele && modele[model];
    if (!M || !D.P) { usun(nr); return false; }
    const L = b.luk, k = (nr - 1) * 2;
    miejsca.array[k].set(b.x, b.y, Math.cos(b.obrot), Math.sin(b.obrot)); miejsca.array[k + 1].set(L ? L.kappa : 0, L ? L.yF : 0, z, 0);
    const byl = czynne.get(nr);
    if (byl && byl.model === model && byl.ziarno === ziarno && byl.D.P === D.P) { byl.D = D; byl.wszystkie = wszystkie; }
    else czynne.set(nr, { D, model, ziarno, wszystkie, W: utworzWnetrze(M, { poziomy: D.P.pietra, ziarno, luk: !!L && Math.abs(L.kappa) > 1e-5 }), warstwa: -1 });
    brudne = true;
    return true;
  }
  function usun(nr) { if (czynne.delete(nr)) brudne = true; }
  function klatka(t) {
    for (const q of czynne.values()) { const w = warstwaDruku(q.D, postepDruku(q.D, t)); if (w !== q.warstwa) { q.warstwa = w; brudne = true; } }
    if (!brudne) return;
    brudne = false; pominiete = 0;
    let o = 0;
    for (const [nr, q] of czynne) {
      const O = q.D.P.pietroOd, od = q.wszystkie ? 0 : O[Math.max(0, q.warstwa - 1)], dokad = O[q.warstwa + 1];
      // od góry: gdyby zabrakło miejsca, ginie piętro, którego i tak prawie nie widać
      for (let i = dokad - 1; i >= od; i--) { o = q.W.pietro(i, dane, o, nr); if (q.W.pelne) { pominiete++; break; } }
    }
    ile = o / LICZB_ELEMENTU;
    ig.instanceCount = ile; siatka.visible = ile > 0;
    bufor.clearUpdateRanges();
    if (o) { bufor.addUpdateRange(0, o); bufor.needsUpdate = true; }
  }
  /** Rozgrzewka: dwa elementy daleko poza kadrem; zwraca przywrócenie. */
  function wymusInstancje() {
    const w = siatka.visible, n = ig.instanceCount;
    siatka.visible = true; ig.instanceCount = 2;
    if (!n) { dane.fill(0, 0, 2 * LICZB_ELEMENTU); dane[8] = dane[8 + LICZB_ELEMENTU] = DRUKOW; miejsca.array[(DRUKOW - 1) * 2].set(1e5, 1e5, 1, 0); bufor.needsUpdate = true; }
    return () => { siatka.visible = w; ig.instanceCount = n; };
  }
  return { siatka, wczytaj, dodaj, usun, klatka, wymusInstancje, maModel: (n) => !!(modele && modele[n]), stats: () => ({ budynki: czynne.size, elementy: ile, trojkaty: ile * 12, pominiete }) };
}
