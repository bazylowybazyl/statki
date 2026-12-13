// NOWA GRA (krok 1, 2026-12-13): obraz okrętów na szkielecie w Core3D — kopia `dema/statki-szkielet/obraz/partia.js` (demo zostaje
// bez zmian, ocenia w nim użytkownik). Zmiany względem dema opisane w `src/3d/okretySzkielet/obrazOkretow.js` i regule `gra-3d`.
// Demo „okręt na szkielecie z płytami” — OBRAZ PŁYT I CZĘŚCI W PARTIACH (TSL, three r183 WebGPU).
//
// Jedna siatka na okręt (wszystkie materiały GLB; numer materiału w atrybucie `obj`, parametry PBR w tablicy uniformów). Wierzchołek: pozycja spoczynkowa (rama P0),
// normalna, barwa (unorm8), identyfikator obiektu (`obj`), wagi skórowania do 6 punktów mocowania (`skinA`, `skinB`
// unorm8). Pozy obiektów w JEDNYM buforze storage (`StorageBufferAttribute`, 9 × vec4 na obiekt: wiersze R | t, 6 reszt
// w układzie obiektu) — wspólnym dla wszystkich materiałów; strona wysyła tylko zmieniony zakres obiektów.
// Wierzchołek: v' = R (v + Σ w_k r_k / Σ w_k) + t, normalna R n (gięcie nie obraca normalnej — płyty wygięte o kilka
// jednostek na 30 j. długości). Grupa siatek wisi w RAMIE M (macierz grupy = poza ciała głównego, `ramaM`).
// Graf raz na okręt (tablica PBR i bufor póz są węzłami okrętu).
import * as THREE from 'three/webgpu';
import { Fn, attribute, cos, cross, dot, float, int, length, max, normalGeometry, normalLocal, normalize, positionGeometry, select, sin, storage, uniform, uniformArray, varying, vec3, vec4 } from 'three/tsl';
import { LOT_FLOAT, POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { zUgieciem } from './drganiaTSL.js';
import { naprawTrojkaty } from '../../okrety-szkielet/obraz/naprawaTrojkatow.js';

const VEC4_NA_OBIEKT = POZA_FLOAT / 4;
const VEC4_LOTU = LOT_FLOAT / 4;
/** Cień płyt w locie (przełącznik strony, wspólny dla okrętów): 0 — wszystkie (jak dotąd), 1 — tylko duże
 *  (rozmiar ≥ `CIEN_DUZE_OD`), 2 — żadne. Tylko pass mapy cienia (`castShadowPositionNode`); obraz bez zmian. */
export const CIEN_LOTU = { tryb: uniform(0), duzeOd: uniform(30) };
/** Numer obiektu i materiału w jednym atrybucie `obj` (float32, dokładny do 2²⁴): obiekt + materiał · OBJ_MAT. */
export const OBJ_MAT = 8192;

export class PartiePlyt {
  /**
   * @param partie   `partieZGlb(...).partie`
   * @param poza     Float32Array (StanPlyt.poza)
   * @param nOb      liczba obiektów
   * @param opcje    { typ: M.typ (1 — część; cofnięcie pod płyty), naprawa: false — geometria GLB bez naprawy trójkątów (A/B) }
   */
  constructor(partie, poza, nOb, lot = new Float32Array(nOb * LOT_FLOAT), drg = null, opcje = {}) {
    this.nOb = nOb;
    this.drg = drg;                                         // postacie drgań kadłuba (sprężystość) — płyty przypięte
    // LOT płyt na karcie (12-09): rekord startowy na obiekt (`StanPlyt.lot`, 5 × vec4), wysyłany tylko przy zdarzeniu
    // (oderwanie, odbicie, rozbicie, kopnięcie); poza w locie z czasu klatki i ramy obrazu okrętu (uniformy)
    this.atrLot = new THREE.StorageBufferAttribute(lot, 4);
    this.atrLot.name = 'statkiSzkielet/lot';
    this.wezelLot = storage(this.atrLot, 'vec4', nOb * VEC4_LOTU).toReadOnly().setName('lotPlyt');
    this.uT = uniform(0);                                   // czas klatki − baza czasu rekordów [s]
    this.uRmT = uniform(new THREE.Matrix3());               // Rᵀ ramy obrazu okrętu (świat → rama grupy)
    this.uPm = uniform(new THREE.Vector3());                // początek ramy obrazu − kotwica rekordów
    this._zakresyLotu = [];
    this.atrPoz = new THREE.StorageBufferAttribute(poza, 4);
    this.atrPoz.name = 'statkiSzkielet/pozy';
    this.wezelPoz = storage(this.atrPoz, 'vec4', nOb * VEC4_NA_OBIEKT).toReadOnly().setName('pozyPlyt');
    this._zakres = { start: 0, count: 0 };
    this.atrPoz.clearUpdateRanges = function () { this.updateRanges.length = 0; };
    this.grupa = new THREE.Group();
    this.grupa.name = 'płyty i części';
    this.grupa.matrixAutoUpdate = false;
    // JEDNA siatka na okręt (12-09, optymalizacja: 12–25 partii po materiale × scena i cień = do 140 rysunków na 4 okręty,
    // ~15–25 µs procesora każdy): wszystkie partie w jednej geometrii, numer materiału w atrybucie `obj` (obiekt +
    // materiał · OBJ_MAT), parametry PBR materiałów GLB (barwa, metaliczność, chropowatość, emisja) w tablicy uniformów —
    // ten sam wzór cieniowania co materiał na partię (barwa × barwa wierzchołka, emisja × barwa wierzchołka).
    if (nOb >= OBJ_MAT) throw new Error(`płyty: ${nOb} obiektów — więcej niż OBJ_MAT (${OBJ_MAT})`);
    let nW = 0, nI = 0;
    for (const P of partie) { nW += P.pos.length / 3; nI += P.idx.length; }
    const pos = new Float32Array(nW * 3), nor = new Float32Array(nW * 3), col = new Uint8Array(nW * 4), skA = new Uint8Array(nW * 4), skB = new Uint8Array(nW * 4);
    const obj = new Float32Array(nW), idx = new Uint32Array(nI);
    const tab = [], emisyjne = [];
    let w0 = 0, i0 = 0;
    partie.forEach((P, m) => {
      const n = P.pos.length / 3;
      pos.set(P.pos, w0 * 3); nor.set(P.nor, w0 * 3); col.set(P.col, w0 * 4); skA.set(P.skinA, w0 * 4); skB.set(P.skinB, w0 * 4);
      for (let k = 0; k < n; k++) obj[w0 + k] = P.obj[k] + m * OBJ_MAT;
      for (let t = 0; t < P.idx.length; t++) idx[i0 + t] = P.idx[t] + w0;
      w0 += n; i0 += P.idx.length;
      const gm = P.material, pbr = gm.pbrMetallicRoughness || {};
      const bc = pbr.baseColorFactor || [0.6, 0.6, 0.6, 1];
      const em = gm.emissiveFactor || [0, 0, 0];
      const es = gm.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
      tab.push(new THREE.Vector4(bc[0], bc[1], bc[2], pbr.metallicFactor ?? 0), new THREE.Vector4(em[0] * es, em[1] * es, em[2] * es, pbr.roughnessFactor ?? 0.6));
      emisyjne.push(em[0] + em[1] + em[2] > 0);
    });
    // AGENT: NAPRAWA TRÓJKĄTÓW (zgłoszenie 12-10, `naprawaTrojkatow.js`): rozdarte n-kąty, duplikaty w jednej płaszczyźnie
    // (żar silników na stali), części pod płyty — tylko obraz; dane trafień bez zmian. `?naprawa=0` — surowy GLB (A/B).
    let G = { pos, nor, col, skA, skB, obj, idx };
    this.naprawa = null;
    if (opcje.naprawa !== false) {
      const t0 = performance.now();
      const r = naprawTrojkaty(G, { objMat: OBJ_MAT, emisyjny: (mt) => !!emisyjne[mt], typ: opcje.typ || null });
      G = r.g; this.naprawa = { ...r.stat, ms: Math.round(performance.now() - t0) };
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(G.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(G.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(G.col, 4, true));
    g.setAttribute('skinA', new THREE.BufferAttribute(G.skA, 4, true));
    g.setAttribute('skinB', new THREE.BufferAttribute(G.skB, 4, true));
    g.setAttribute('obj', new THREE.BufferAttribute(G.obj, 1));
    g.setIndex(new THREE.BufferAttribute(G.idx, 1));
    // obiekty ruszają się dowolnie (w locie daleko od okrętu) — bez cullingu po kuli geometrii
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.tabelaMat = uniformArray(tab, 'vec4').setName('pbrPlyt');
    const m = this._materialWspolny();
    // gra (Core3D): mapa otoczenia tylko płyt (`otoczenie.js`) — przed pierwszą kompilacją (tekstura w kluczu materiału)
    if (opcje.envMap) { m.envMap = opcje.envMap; m.envMapIntensity = opcje.envMapIntensity ?? 1; }
    const sm = new THREE.Mesh(g, m);
    sm.name = 'płyty (wszystkie materiały)';
    sm.frustumCulled = false;
    sm.castShadow = true; sm.receiveShadow = true;
    this.grupa.add(sm);
    this.siatki = [sm]; this.materialy = [m];
  }

  /** Materiał wszystkich partii: parametry PBR z tablicy po numerze materiału z atrybutu `obj` (etap wierzchołków). */
  _materialWspolny() {
    const m = new THREE.MeshStandardNodeMaterial();
    m.name = 'statkiSzkielet/plyty';
    m.side = THREE.DoubleSide;     // części otwarte (wyloty dysz, spody skrzynek) — jak `doubleSided` w GLB
    m.map = null; m.alphaMap = null;
    const kolor = attribute('color', 'vec4');
    const mat = int(attribute('obj', 'float')).div(OBJ_MAT);
    const a = varying(this.tabelaMat.element(mat.mul(2)), 'vPbrA'), b = varying(this.tabelaMat.element(mat.mul(2).add(1)), 'vPbrB');
    m.colorNode = vec4(a.xyz.mul(kolor.rgb), 1.0);
    m.metalnessNode = a.w;
    m.roughnessNode = b.w;
    m.emissiveNode = b.xyz.mul(kolor.rgb);
    m.positionNode = this._pozycja(false);
    m.castShadowPositionNode = this._pozycja(true);
    return m;
  }

  // wierzchołek po pozie i wygięciu obiektu (graf wklejany na materiał; węzeł bufora wspólny)
  _pozycja(cien) {
    const P = this.wezelPoz;
    return Fn(() => {
      const o = int(attribute('obj', 'float')).mod(OBJ_MAT).mul(VEC4_NA_OBIEKT).toVar();
      const wa = vec4(attribute('skinA', 'vec4')).toVar();
      const wb = vec4(attribute('skinB', 'vec4')).toVar();
      const s = float(max(wa.x.add(wa.y).add(wa.z).add(wa.w).add(wb.x).add(wb.y), 1e-4)).toVar();
      const d = vec3(P.element(o.add(3)).xyz.mul(wa.x)).toVar();
      d.addAssign(P.element(o.add(4)).xyz.mul(wa.y));
      d.addAssign(P.element(o.add(5)).xyz.mul(wa.z));
      d.addAssign(P.element(o.add(6)).xyz.mul(wa.w));
      d.addAssign(P.element(o.add(7)).xyz.mul(wb.x));
      d.addAssign(P.element(o.add(8)).xyz.mul(wb.y));
      const v = vec3(positionGeometry.add(d.div(s))).toVar();
      const r0 = vec4(P.element(o)).toVar(), r1 = vec4(P.element(o.add(1))).toVar(), r2 = vec4(P.element(o.add(2))).toVar();
      const n = vec3(normalGeometry).toVar();
      const nA = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)).toVar();
      const pA0 = vec3(dot(r0.xyz, v).add(r0.w), dot(r1.xyz, v).add(r1.w), dot(r2.xyz, v).add(r2.w));
      // płyta przypięta gnie się z kadłubem — przy odciętej części nie (znacznik w w pierwszej reszty, `plyty.js`)
      const pA = vec3(this.drg ? zUgieciem(pA0, this.drg, float(1.0).sub(P.element(o.add(3)).w)) : pA0).toVar();
      // obiekt W LOCIE: p(t) = p0 + v (t − t0), q(t) = obrót o ω (t − t0) · q0 (jak `StanPlyt._wChwili`), wierzchołek
      // Rw (v − środek) + p, do ramy grupy: Rmᵀ (· − pm)
      const L = this.wezelLot, ol = int(attribute('obj', 'float')).mod(OBJ_MAT).mul(VEC4_LOTU).toVar();
      const L0 = vec4(L.element(ol)).toVar(), L1 = vec4(L.element(ol.add(1))).toVar(), L2 = vec4(L.element(ol.add(2))).toVar();
      const L3 = vec4(L.element(ol.add(3))).toVar(), L4 = vec4(L.element(ol.add(4))).toVar();
      const dt = float(this.uT.sub(L0.w)).toVar();
      const pw = vec3(L0.xyz.add(L1.xyz.mul(dt))).toVar();
      const w = vec3(L3.xyz).toVar(), wl = float(length(w)).toVar();
      const a = float(wl.mul(dt).mul(0.5)).toVar();
      const sa = float(select(wl.greaterThan(1e-9), sin(a).div(max(wl, 1e-9)), dt.mul(0.5))).toVar();
      const dw = float(cos(a)).toVar(), dv = vec3(w.mul(sa)).toVar();
      const bw = float(L2.x).toVar(), bv = vec3(L2.yzw).toVar();
      const q = vec4(dw.mul(bw).sub(dot(dv, bv)), dv.mul(bw).add(bv.mul(dw)).add(cross(dv, bv))).toVar();
      const qn = vec4(q.div(max(length(q), 1e-12))).toVar();
      const qw = float(qn.x).toVar(), qv = vec3(qn.yzw).toVar();
      const obroc = (r) => r.add(cross(qv, cross(qv, r).add(r.mul(qw))).mul(2.0));
      const pL = vec3(this.uRmT.mul(obroc(v.sub(L4.xyz)).add(pw).sub(this.uPm))).toVar();
      const nL = vec3(this.uRmT.mul(obroc(n))).toVar();
      const lec = L1.w.greaterThan(0.5).and(L1.w.lessThan(1.5)), rozb = L1.w.greaterThan(1.5);
      normalLocal.assign(normalize(select(lec, nL, nA)));
      // rozbity — trójkąty zwinięte do punktu
      if (!cien) return select(lec, pL, select(rozb, vec3(0.0), pA));
      // pass cienia: płyta w locie bez cienia wg przełącznika (tryb 2 — żadna, tryb 1 — mniejsze niż próg)
      const bezCienia = lec.and(CIEN_LOTU.tryb.greaterThan(1.5).or(CIEN_LOTU.tryb.greaterThan(0.5).and(L4.w.lessThan(CIEN_LOTU.duzeOd))));
      return select(bezCienia.or(rozb), vec3(0.0), select(lec, pL, pA));
    })();
  }

  /** Wysyłka zmienionych obiektów [lo, hi) — jeden zakres na klatkę. */
  wyslij(lo, hi) {
    if (hi <= lo) return 0;
    const a = this.atrPoz, z = this._zakres;
    z.start = lo * POZA_FLOAT; z.count = (hi - lo) * POZA_FLOAT;
    a.updateRanges.length = 0; a.updateRanges.push(z);
    a.needsUpdate = true;
    return hi - lo;
  }

  /**
   * Rekordy lotu do wysyłki: lista obiektów (n) albo wszystko. Do 48 obiektów — osobne zakresy, więcej — jeden zakres
   * od najmniejszego do największego.
   */
  wyslijLot(lista, n, wszystko) {
    const a = this.atrLot;
    if (!n && !wszystko) return 0;
    a.updateRanges.length = 0;
    if (wszystko) { a.needsUpdate = true; return this.nOb; }
    const Z = this._zakresyLotu;
    if (n <= 48) {
      for (let i = 0; i < n; i++) { const z = Z[i] || (Z[i] = { start: 0, count: 0 }); z.start = lista[i] * LOT_FLOAT; z.count = LOT_FLOAT; a.updateRanges.push(z); }
    } else {
      let lo = Infinity, hi = -1;
      for (let i = 0; i < n; i++) { const o = lista[i]; if (o < lo) lo = o; if (o > hi) hi = o; }
      const z = Z[0] || (Z[0] = { start: 0, count: 0 }); z.start = lo * LOT_FLOAT; z.count = (hi - lo + 1) * LOT_FLOAT; a.updateRanges.push(z);
    }
    a.needsUpdate = true;
    return n;
  }
  /** Czas i rama obrazu dla lotu na karcie: czasObrazu − baza, Rᵀ ramy, początek ramy − kotwica (podwójna precyzja na CPU). */
  ustawLot(czasObrazu, tBazy, rama, kotwica) {
    this.uT.value = czasObrazu - tBazy;
    const R = rama.R;
    this.uRmT.value.set(R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]);
    this.uPm.value.set(rama.pos[0] - kotwica[0], rama.pos[1] - kotwica[1], rama.pos[2] - kotwica[2]);
  }

  /** Rama M → macierz grupy (pos, R wierszami, sh). */
  ustawRame(rama) {
    const R = rama.R, s = rama.sh, m = this.grupa.matrix;
    // świat = pos + R (p + sh) → macierz [R | pos + R sh]
    const tx = rama.pos[0] + R[0] * s[0] + R[1] * s[1] + R[2] * s[2];
    const ty = rama.pos[1] + R[3] * s[0] + R[4] * s[1] + R[5] * s[2];
    const tz = rama.pos[2] + R[6] * s[0] + R[7] * s[1] + R[8] * s[2];
    m.set(R[0], R[1], R[2], tx, R[3], R[4], R[5], ty, R[6], R[7], R[8], tz, 0, 0, 0, 1);
    this.grupa.matrixWorldNeedsUpdate = true;
  }
}

/** Sztywny model (taran): siatki po materiale z prostym materiałem PBR (barwa × barwa wierzchołka, emisja). */
export function siatkiSztywne(partie, nazwa) {
  const g0 = new THREE.Group();
  g0.name = nazwa;
  const mats = [];
  for (const P of partie) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(P.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(P.col, 4, true));
    g.setIndex(new THREE.BufferAttribute(P.idx, 1));
    // LOD z Blendera bywa bez normalnych (same pozycje) — normalne z trójkątów; ściany ostre: geometria bez indeksu
    if (P.bezNormalnych) { const g2 = g.toNonIndexed(); g2.computeVertexNormals(); g.copy(g2); g2.dispose(); }
    g.computeBoundingSphere();
    const gm = P.material, pbr = gm.pbrMetallicRoughness || {};
    const bc = pbr.baseColorFactor || [0.6, 0.6, 0.6, 1];
    const em = gm.emissiveFactor || [0, 0, 0];
    const es = gm.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    const m = new THREE.MeshStandardNodeMaterial();
    m.name = `statkiSzkielet/taran/${gm.name}`;
    m.side = THREE.DoubleSide; m.map = null; m.alphaMap = null;
    m.metalness = pbr.metallicFactor ?? 0; m.roughness = pbr.roughnessFactor ?? 0.6;
    const kolor = attribute('color', 'vec4');
    m.colorNode = vec4(vec3(bc[0], bc[1], bc[2]).mul(kolor.rgb), 1.0);
    if (em[0] + em[1] + em[2] > 0) m.emissiveNode = vec3(em[0] * es, em[1] * es, em[2] * es).mul(kolor.rgb);
    const s = new THREE.Mesh(g, m);
    s.name = `${nazwa}: ${gm.name}`;
    s.castShadow = true; s.receiveShadow = true;
    g0.add(s); mats.push(m);
  }
  return { grupa: g0, materialy: mats };
}

export { uniform };
