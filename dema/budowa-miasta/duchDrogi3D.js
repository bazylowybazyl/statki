// Budowa miasta — DUCH DROGI (2026-12-11, decyzja użytkownika: „budowanie drog - pokazuj lekko przezroczysta droge z jej
// katem (obecnie nie widac kata pochylenia/tunelu)”, „wybranie drogi do budowy niech pokaze jej ducha i wysylaj drony
// ktore wybuduja droge”). Jedna siatka dynamiczna, trzy rysunki na niej (materiały TSL budowane raz, rozgrzane):
//  - DUCH: półprzezroczysta jezdnia na PRAWDZIWEJ wysokości (most w górze, tunel pod ziemią) z jaśniejszymi brzegami
//    i pasami biegnącymi od początku do końca, ŚCIANKI od jezdni do poziomu gruntu z poziomymi kreskami co 1 m (kąt
//    pochylni widać na tle kresek) i mocną linią gruntu; bez zapisu głębi.
//  - RENTGEN: to samo słabiej i bez testu głębi tylko pod ziemią (tunel widać przez teren).
//  - POŁOŻONA: nieprzezroczysta świeża nawierzchnia (ścianki — beton) tam, gdzie drony już przeszły — rośnie z czasem
//    budowy w shaderze (`par.y` = chwila położenia wierzchołka, `uCzasD` — zegar budowy), front świeży, ciepły.
// Podgląd narzędzia ma chwilę położenia „nigdy” (1e9): sam duch. Zadanie w kolejce — też duch, w budowie — duch przed
// frontem, nawierzchnia za nim. Koniec zadania: grunt dróg z tą drogą (strona), duch znika.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, float, fract, max, min, mix, positionGeometry, smoothstep, step, uniform, vec3 } from 'three/tsl';

/** Wygląd: krycie jezdni, ścianek, kresek; nawierzchnia, beton i żar frontu (luminancja > 1). */
export const DUCH_DROGI = Object.freeze({
  jezdnia: 0.5, brzeg: 0.9, pasy: 0.45, sciana: 0.28, kreska: 0.55, grunt: 1.0, rentgen: 0.45,
  zJezdni: 0.18, zPolozonej: 0.07, nigdy: 1e9,
  asfalt: [0.055, 0.056, 0.06], beton: [0.42, 0.41, 0.39], zar: [1.0, 0.6, 0.28], mocZaru: 3.0, stygniecie: 1.5
});

/** `U` — uniformy strony (`uNoc`). Zwraca { grupa, ustaw, klatka, rozgrzewka, materialy, stats }. */
export function utworzDuchaDrog({ U }) {
  const D = DUCH_DROGI;
  const uCzasD = uniform(0), uCzasS = uniform(0);
  const maksV = 65536, maksI = 196608;
  const pos = new Float32Array(maksV * 3), par = new Float32Array(maksV * 4), kol = new Float32Array(maksV * 4);
  const idx = new Uint32Array(maksI);
  const g = new THREE.BufferGeometry();
  const aP = new THREE.BufferAttribute(pos, 3), aR = new THREE.BufferAttribute(par, 4), aK = new THREE.BufferAttribute(kol, 4), aI = new THREE.BufferAttribute(idx, 1);
  g.setAttribute('position', aP); g.setAttribute('par', aR); g.setAttribute('kolor', aK); g.setIndex(aI);
  g.setDrawRange(0, 0);

  const P = attribute('par', 'vec4'), K = attribute('kolor', 'vec4');
  const polozone = step(P.y, uCzasD);                    // 1 — drony już tu przeszły
  const zw = positionGeometry.z;
  /** Wzór ducha (jezdnia: brzegi, pasy biegnące wzdłuż; ścianka: kreski co 1 m i linia gruntu) → krycie 0…1. */
  const wzor = () => {
    const s = P.x, rodz = P.z, w = P.w;
    const brzeg = smoothstep(0.78, 0.95, abs(w));
    const pasy = step(0.72, fract(s.sub(abs(w).mul(3.0)).div(7.0).sub(uCzasS.mul(0.45))));
    const jezdnia = float(D.jezdnia).add(pasy.mul(D.pasy)).add(brzeg.mul(D.brzeg)).min(1.0);
    const fz = fract(zw.add(0.5)).sub(0.5).abs();          // odległość do całego metra
    const kreska = float(1.0).sub(smoothstep(0.03, 0.07, fz));
    const grunt = float(1.0).sub(smoothstep(0.06, 0.16, abs(zw)));
    const sciana = float(D.sciana).add(kreska.mul(D.kreska)).add(grunt.mul(D.grunt)).min(1.0);
    return mix(jezdnia, sciana, rodz);
  };
  const mDuch = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mDuch.name = 'budowa: duch drogi';
  mDuch.forceSinglePass = true;
  mDuch.colorNode = K.rgb;
  mDuch.opacityNode = Fn(() => wzor().mul(K.a).mul(float(1.0).sub(polozone)))();
  const mRentgen = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  mRentgen.name = 'budowa: duch drogi (pod ziemią)';
  mRentgen.forceSinglePass = true;
  mRentgen.colorNode = K.rgb;
  mRentgen.opacityNode = Fn(() => wzor().mul(K.a).mul(D.rentgen).mul(float(1.0).sub(polozone)).mul(step(zw, -0.25)))();
  const mPolozona = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mPolozona.name = 'budowa: droga położona przez drony';
  mPolozona.maskNode = polozone.greaterThan(0.5);
  mPolozona.colorNode = mix(vec3(...D.asfalt), vec3(...D.beton), P.z);
  const wiek = max(uCzasD.sub(P.y), 0.0);
  mPolozona.emissiveNode = vec3(...D.zar).mul(D.mocZaru).mul(float(1.0).sub(smoothstep(0.0, D.stygniecie, wiek)))
    .mul(float(1.0).sub(P.z)).mul(mix(float(0.7), float(1.0), U.uNoc));
  mPolozona.roughnessNode = mix(float(0.55), float(0.85), min(wiek.div(8.0), 1.0));
  mPolozona.metalnessNode = float(0.0);

  const grupa = new THREE.Group();
  grupa.name = 'budowa: duch drogi i drogi w budowie';
  const siatki = [[mPolozona, 'położona', 1], [mDuch, 'duch', 7], [mRentgen, 'duch pod ziemią', 8]].map(([m, n, ro]) => {
    const s = new THREE.Mesh(g, m);
    s.name = `budowa: droga — ${n}`;
    s.renderOrder = ro;
    s.frustumCulled = false;
    s.matrixAutoUpdate = false;
    s.updateMatrix(); s.updateMatrixWorld(true);
    grupa.add(s);
    return s;
  });
  siatki[0].receiveShadow = true;

  let nv = 0, ni = 0;
  const v = (x, y, z, s, tB, rodz, w, c) => {
    if (nv >= maksV) return -1;
    pos[nv * 3] = x; pos[nv * 3 + 1] = y; pos[nv * 3 + 2] = z;
    par[nv * 4] = s; par[nv * 4 + 1] = tB; par[nv * 4 + 2] = rodz; par[nv * 4 + 3] = w;
    kol[nv * 4] = c[0]; kol[nv * 4 + 1] = c[1]; kol[nv * 4 + 2] = c[2]; kol[nv * 4 + 3] = c[3];
    return nv++;
  };
  const t = (a, b, c) => { if (a < 0 || b < 0 || c < 0 || ni + 3 > maksI) return; idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; };

  /**
   * Wstęga drogi wzdłuż łamanej `p` [[x, y, z]] o połowie szerokości `pol`: jezdnia (+ zJezdni) i dwie ścianki do gruntu.
   * `tB(s)` → chwila położenia punktu w odległości s (podgląd — `nigdy`).
   */
  function wstega(p, pol, c, tB) {
    if (p.length < 2) return;
    let s = 0, pop = null;
    for (let i = 0; i < p.length; i++) {
      if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const x = p[i][0], y = p[i][1], z = p[i][2] || 0, tb = tB(s);
      // na gruncie — tuż nad nim (bez migotania z gruntem), most i tunel — na swojej wysokości
      const zj = z + (tb >= D.nigdy ? D.zJezdni : D.zPolozonej);
      const L0 = v(x - nx * pol, y - ny * pol, zj, s, tb, 0, -1, c), L1 = v(x + nx * pol, y + ny * pol, zj, s, tb, 0, 1, c);
      const SL0 = v(x - nx * pol, y - ny * pol, zj, s, tb, 1, 0, c), SL1 = v(x - nx * pol, y - ny * pol, 0, s, tb, 1, 0, c);
      const SP0 = v(x + nx * pol, y + ny * pol, zj, s, tb, 1, 0, c), SP1 = v(x + nx * pol, y + ny * pol, 0, s, tb, 1, 0, c);
      if (pop) {
        t(pop[0], pop[1], L1); t(pop[0], L1, L0);
        // ścianki tylko tam, gdzie droga odchodzi od gruntu (płaska — zerowe, pomijane)
        if (Math.abs(z) > 0.3 || Math.abs(pop[6]) > 0.3) { t(pop[2], pop[3], SL1); t(pop[2], SL1, SL0); t(pop[4], pop[5], SP1); t(pop[4], SP1, SP0); }
      }
      pop = [L0, L1, SL0, SL1, SP0, SP1, z];
    }
  }

  /**
   * Obraz: `podglad` [{ p, pol, c }] — duch drogi narzędzia; `zadania` [{ p, pol, c, tB(s) }] — drogi zamówione (w kolejce
   * i w budowie). Przepisuje siatkę (tylko przy zmianie — ruch kursora, nowe zadanie, start dronów).
   */
  function ustaw({ podglad = [], zadania = [] } = {}) {
    nv = 0; ni = 0;
    const nigdy = () => D.nigdy;
    for (const q of zadania) wstega(q.p, q.pol, q.c, (s) => Math.min(D.nigdy, q.tB(s)));
    for (const q of podglad) wstega(q.p, q.pol, q.c, nigdy);
    aP.clearUpdateRanges(); aR.clearUpdateRanges(); aK.clearUpdateRanges(); aI.clearUpdateRanges();
    if (nv) { aP.addUpdateRange(0, nv * 3); aR.addUpdateRange(0, nv * 4); aK.addUpdateRange(0, nv * 4); }
    if (ni) aI.addUpdateRange(0, ni);
    aP.needsUpdate = true; aR.needsUpdate = true; aK.needsUpdate = true; aI.needsUpdate = true;
    g.setDrawRange(0, ni);
  }
  /** Klatka: zegar budowy dróg `tD` [s] i czas ściany `tS` [s] (bieg pasów). */
  function klatka(tD, tS) { uCzasD.value = tD; uCzasS.value = tS; }
  /** Rozgrzewka: odcinek mostu i tunelu daleko poza kadrem, połowa położona; zwraca przywrócenie. */
  function rozgrzewka() {
    const c = [1, 1, 1, 0.5];
    uCzasD.value = 5;
    ustaw({ zadania: [{ p: [[1e5, 1e5, 6], [1e5 + 60, 1e5, 6], [1e5 + 120, 1e5, -12]], pol: 5, c, tB: (s) => s / 20 }] });
    return () => { uCzasD.value = 0; ustaw({}); };
  }
  const stats = () => ({ wierzcholki: nv, trojkaty: ni / 3, rysunki: ni ? 3 : 0 });
  return { grupa, ustaw, klatka, rozgrzewka, materialy: [mDuch, mRentgen], stats };
}
