// NOWA GRA — KULISTA FALA UDERZENIOWA (TSL, warstwa zniekształceń DIST): sama refrakcja, bez świecącego obrysu
// (decyzja użytkownika o falach — pamięć `shockwave-style`). Prośba użytkownika 2026-12-15: „w grze była fajna
// refrakcja / fala uderzeniowa — potrzebuję też taką fajną falę uderzeniową, tylko kulistą, w grze”. Demo lotu nad
// miastem (`dema/miasto-lot/bombyObraz.js`, `post.fala`) rysowało falę jako PIERŚCIEŃ w ekranie (koło w powietrzu,
// elipsa na gruncie) z profilem x·e^(−x²); tu fala jest KULĄ w świecie 3D oglądaną kamerą perspektywy.
//
// JAK: siatka kuli (strona tylna — jeden fragment na piksel, także gdy kamera jest w środku) na warstwie
// `FX_DISTORT_LAYER` pisze przesunięcie w px bufora (RG, osie sceny: x w prawo, y w górę; B = A = 0) do
// `Core3D.distortionTarget`, a „uber” próbkuje scenę z p − o (reguła `core3d`, „Zniekształcenia”). W każdym pikselu
// promień z oka przez kulę: odległość b środka kuli od promienia (w przestrzeni widoku, małe liczby — środek z
// `modelViewMatrix`, składanej w double), a z niej przesunięcie = −dT/db, gdzie T(b) to grubość powłoki przebita
// promieniem (gęstsza przestrzeń frontu fali). Powłoka [R − w/2, R + w/2] o miękkich brzegach:
//   T(b) = 2 · (sq(Ro² − b²) − sq(Ri² − b²)),  sq(X) = √(½(X + √(X² + e²))) — wygładzone √max(X, 0),
//   −dT/db = 2b · (sq(Xo) / h(Xo) − sq(Xi) / h(Xi)),  h(X) = √(X² + e²),
// liczone w postaci bez znoszenia się liczb (X < 0: ½(X + h) = ½e² / (h − X)). Wynik: ostry pierścień tuż za brzegiem
// kuli (obraz rozsuwa się na zewnątrz), słabsza odwrotna fala tuż przed nim i delikatne ściśnięcie w całym kole — kula
// czyta się jako bryła z każdej strony (wolna kamera pod Altem). Rodzaj KULA (implozja plazmy): gęstość gaussowska
// w całej kuli, T(b) ∝ e^(−b²/s²) → przesunięcie ∝ (b/s)·e^(−(b/s)²) — soczewka (znak amplitudy ujemny = do środka).
// Kierunek w ekranie: składowe xy wektora od środka kuli do najbliższego punktu promienia (przestrzeń widoku: x w prawo,
// y w górę — osie sceny warstwy DIST). Szum na kuli (kierunek w świecie, ziarno wybuchu) lekko zmienia siłę — front nie
// jest idealnie gładki. Bez testu głębi (cel DIST nie ma głębi): okręt PRZED kulą też się łamie — przyjęte.
// Wartości per fala w `userData` (onObjectUpdate) — jeden graf, jeden pipeline na wszystkie fale.
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, float, vec3, vec4, max, sqrt, exp, select, normalize, length, dot, mix, clamp,
  positionLocal, positionView, modelViewMatrix, cameraWorldMatrix, varyingProperty, mx_noise_float,
} from 'three/tsl';
import { FX_DISTORT_LAYER } from '../fx/fxFrame.js';

export const FALA_KULISTA = Object.freeze({
  /** siatek w puli (fal naraz; więcej — najstarsze wybuchy bez fali) */
  ile: 8,
  /** rozmycie brzegów powłoki: Δb ≈ miekkosc · w */
  miekkosc: 0.35,
  /** promień rysowanej kuli: powłoka R + zapas · w, kula (gauss) zapasKuli · s; ÷ wpisanie ścian ikosaedru */
  zapas: 2.8, zapasKuli: 2.6, wpisanie: 0.975,
  rodzaj: Object.freeze({ POWLOKA: 0, KULA: 1 }),
  /** 1 / max(x·e^(−x²)) — szczyt profilu kuli = 1 */
  normaKuli: 2.331643981597124,
  /** próbek profilu powłoki przy liczeniu normy (szczyt = 1) */
  probkiNormy: 160,
});

/** sq(X) / h(X) — iloraz z pochodnej wygładzonego √max(X, 0) (postać bez znoszenia się liczb). */
function ilorazSq(X, e) {
  const h = Math.sqrt(X * X + e * e);
  const s2 = X >= 0 ? 0.5 * (X + h) : (0.5 * e * e) / (h - X);
  return Math.sqrt(s2) / h;
}

/**
 * Przesunięcie (bez normy) dla promienia w odległości b od środka kuli: −dT/db powłoki o promieniu R i grubości w
 * (lustro CPU shadera — norma i testy). Dodatnie — obraz w tym miejscu przesuwa się od środka.
 */
export function zgiecieFali(b, R, w, miekkosc = FALA_KULISTA.miekkosc) {
  const Ro = R + 0.5 * w, Ri = Math.max(0, R - 0.5 * w);
  const e = Math.max(1e-6, 2 * miekkosc * Ro * w);
  const b2 = b * b;
  return 2 * b * (ilorazSq(Ro * Ro - b2, e) - ilorazSq(Ri * Ri - b2, e));
}

/** Norma profilu powłoki: 1 / największe |zgiecieFali| po b (szczyt przesunięcia = amplituda). */
export function normaPowloki(R, w, miekkosc = FALA_KULISTA.miekkosc) {
  const N = FALA_KULISTA.probkiNormy, b1 = R + 0.5 * w + 6 * miekkosc * w;
  let mx = 0;
  for (let i = 1; i <= N; i++) {
    const v = Math.abs(zgiecieFali((b1 * i) / N, R, w, miekkosc));
    if (v > mx) mx = v;
  }
  return mx > 1e-9 ? 1 / mx : 0;
}

/** Uniform per obiekt: wartość z `object.userData[klucz]` przy każdym rysunku. */
const uObiektu = (klucz, d = 0) => uniform(d).onObjectUpdate(({ object }) => object.userData[klucz] ?? d);

/** Materiał fali (warstwa DIST): uniformy z userData — R, w, amp [px, znak = kierunek], norma, rodzaj, szum, ziarno. */
export function materialFaliKulistej() {
  const uR = uObiektu('R', 100), uW = uObiektu('w', 10), uAmp = uObiektu('amp', 0), uNorma = uObiektu('norma', 1);
  const uRodzaj = uObiektu('rodzaj', 0), uSzum = uObiektu('szum', 0), uZiarno = uObiektu('ziarno', 0);
  const vC = varyingProperty('vec3', 'vFalaKulistaSrodek');
  const m = new THREE.NodeMaterial();
  m.name = 'Bomby — fala kulista (DIST)';
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = false;
  m.lights = false;
  m.fog = false;
  m.side = THREE.BackSide;
  m.forceSinglePass = true;
  // warstwa DIST sumuje przesunięcia (ujemne też) — bez alfy (wzór `gpuFx._distMaterial`)
  m.premultipliedAlpha = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneFactor;
  // środek kuli w przestrzeni widoku (macierz składana na CPU w double — `highPrecision`)
  m.positionNode = Fn(() => {
    vC.assign(modelViewMatrix.mul(vec4(0.0, 0.0, 0.0, 1.0)).xyz);
    return positionLocal;
  })();
  m.fragmentNode = Fn(() => {
    const c = vec3(vC).toVar('fkC');
    const d = vec3(normalize(positionView)).toVar('fkD');
    // od środka kuli do najbliższego punktu promienia (prostopadle do promienia), odległość b
    const perp = vec3(d.mul(dot(c, d)).sub(c)).toVar('fkPerp');
    const b2 = float(dot(perp, perp)).toVar('fkB2');
    const b = float(sqrt(b2)).toVar('fkB');
    // POWŁOKA: −dT/db z wygładzonym √max(X, 0)
    const R = float(max(uR, 1e-3)).toVar('fkR');
    const Ro = float(R.add(uW.mul(0.5))).toVar('fkRo');
    const Ri = float(max(R.sub(uW.mul(0.5)), 0.0)).toVar('fkRi');
    const e = float(max(Ro.mul(uW).mul(2.0 * FALA_KULISTA.miekkosc), 1e-6)).toVar('fkE');
    const e2h = float(e.mul(e).mul(0.5)).toVar('fkE2h');
    const iloraz = (X, nazwa) => {
      const h = float(sqrt(X.mul(X).add(e.mul(e)))).toVar(`fkH${nazwa}`);
      const s2 = float(select(X.greaterThanEqual(0.0), X.add(h).mul(0.5), e2h.div(max(h.sub(X), 1e-12)))).toVar(`fkS${nazwa}`);
      return sqrt(s2).div(max(h, 1e-12));
    };
    const Xo = float(Ro.mul(Ro).sub(b2)).toVar('fkXo');
    const Xi = float(Ri.mul(Ri).sub(b2)).toVar('fkXi');
    const powloka = float(b.mul(2.0).mul(iloraz(Xo, 'o').sub(iloraz(Xi, 'i')))).toVar('fkPow');
    // KULA (gauss, s = R): (b/s)·e^(−(b/s)²)
    const x = float(b.div(R)).toVar('fkX');
    const kula = float(x.mul(exp(x.mul(x).negate()))).toVar('fkKula');
    const prof = float(mix(powloka, kula, clamp(uRodzaj, 0.0, 1.0))).toVar('fkProf');
    // szum na kuli: kierunek od środka w świecie (obrót kamery; |v| ≤ 1, w środku 0 — bez normalize zera)
    const kier = vec3(cameraWorldMatrix.mul(vec4(perp, 0.0)).xyz.div(max(b, 1e-3))).toVar('fkKier');
    const n = float(mx_noise_float(kier.mul(2.3).add(vec3(uZiarno.mul(13.1), uZiarno.mul(7.7), uZiarno.mul(3.3))))).toVar('fkN');
    const sila = float(prof.mul(uNorma).mul(uAmp).mul(float(1.0).add(uSzum.mul(n)))).toVar('fkSila');
    // kierunek w ekranie: xy w przestrzeni widoku (osie sceny DIST)
    const dl = float(max(length(perp.xy), 1e-4)).toVar('fkDl');
    return vec4(perp.xy.div(dl).mul(sila), 0.0, 0.0);
  })();
  return m;
}

/**
 * Pula fal w grupie właściciela (początek przy kamerze — `position` fali względem niej, małe liczby). Co klatkę:
 * `poczatek()` (wszystkie wolne), potem `ustaw(…)` na każdą falę klatki; `n` — ile fal w tej klatce (warstwa DIST
 * zgłaszana tylko przy n > 0).
 */
export function utworzFaleKuliste(grupa, ile = FALA_KULISTA.ile) {
  // ikosaedr — rysowana kula opisana na kuli fali (ściany wpisane: promień ÷ `wpisanie`)
  const sfera = new THREE.IcosahedronGeometry(1, 3);
  const mat = materialFaliKulistej();
  const siatki = [];
  for (let i = 0; i < ile; i++) {
    const m = new THREE.Mesh(sfera, mat);
    m.name = `Bomby — fala kulista ${i + 1}`;
    m.layers.set(FX_DISTORT_LAYER);
    m.frustumCulled = true;
    m.visible = false;
    m.userData = { R: 100, w: 10, amp: 0, norma: 1, rodzaj: 0, szum: 0, ziarno: 0 };
    grupa.add(m);
    siatki.push(m);
  }
  const P = {
    siatki, n: 0,
    /** Początek klatki: wszystkie fale wolne (niewidoczne). */
    poczatek() {
      for (let i = 0; i < P.n; i++) siatki[i].visible = false;
      P.n = 0;
    },
    /**
     * Fala w tej klatce: środek (lx, ly, lz) względem grupy, promień R, grubość w [j.], amplituda [px bufora; ujemna —
     * do środka], rodzaj (`FALA_KULISTA.rodzaj`), szum (0…~0,3), ziarno. Zwraca false, gdy pula pełna.
     */
    ustaw(lx, ly, lz, R, w, amp, rodzaj = 0, szum = 0, ziarno = 0) {
      if (P.n >= siatki.length || !(R > 0) || !(Math.abs(amp) > 1e-3)) return false;
      const m = siatki[P.n++];
      const u = m.userData;
      const kula = rodzaj === FALA_KULISTA.rodzaj.KULA;
      // KULA: R = s rozkładu Gaussa; w — tylko zastępcze (gałąź powłoki liczy się zawsze, waga 0 — bez skrajnych liczb)
      u.R = R; u.w = kula ? 0.2 * R : Math.max(1e-3, w); u.amp = amp; u.rodzaj = kula ? 1 : 0; u.szum = szum; u.ziarno = ziarno;
      u.norma = kula ? FALA_KULISTA.normaKuli : normaPowloki(R, u.w);
      const Rr = (kula ? R * FALA_KULISTA.zapasKuli : R + FALA_KULISTA.zapas * u.w) / FALA_KULISTA.wpisanie;
      m.position.set(lx, ly, lz);
      m.scale.setScalar(Rr);
      m.visible = true;
      m.updateMatrixWorld();
      return true;
    },
    wyczysc() { for (const m of siatki) m.visible = false; P.n = 0; },
  };
  return P;
}
