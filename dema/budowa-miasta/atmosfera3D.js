// ODŁOŻONE (decyzja użytkownika 2026-12-11: „trzeba to zrobic porzadnie… cala fizyke… przebjanie sie przez chmure, powietrze
// nie paski a prawdziwe wolumetryczne… na pozniej”) — strona budowy NIE ładuje tego modułu; materiał na później
// (próba etapu 2, arkusz `.tmp/budowa-miasta/planeta/arkusze/etap2-atmosfera-do-budowy.jpg`; reżyseria faz 4–5 —
// `ladowanieModelu.js` z `atmosfera: true`).
// Budowa miasta — WEJŚCIE CYTADELI W ATMOSFERĘ (fazy 4–5 sceny kinowej, scena miasta wysoko nad terenem miejsca):
//  - ŻAR OSŁONY (materiał statku, `uOslona`) i FALA UDERZENIOWA pod osłoną: spłaszczona półkula pod podstawą, jasny
//    brzeg (fresnel), żar biało-pomarańczowy;
//  - PŁASZCZ PLAZMY: stożek wokół kadłuba — płomienie (szum płynący w górę, wzdłuż kadłuba), najjaśniejsze przy podstawie
//    i na brzegach sylwetki, gasną ku koronie;
//  - ISKRY: drugi, szerszy stożek z rzadkimi jasnymi smugami pędzącymi w górę;
//  - SMUGI Z KOŃCÓW KLAP (faza 5): cztery wstęgi od końca każdej klapy w górę (opływ), zwrócone do kamery;
//  - WARSTWA CHMUR: płaszczyzna 90 km na wysokości ~3,5 km (szum fraktalny, miękki brzeg) — statek i kamera przebijają ją.
// Wszystko TSL, addytywne emitery HDR > 1, jeden graf na rodzaj, sterowanie uniformami; widoczne tylko w czasie
// lądowania (rozgrzewka razem ze sceną). Bez `Math.random`.
import * as THREE from 'three/webgpu';
import { abs, dot, exp, float, floor, fract, mix, normalView, sin, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl';

export const ATMOSFERA = Object.freeze({
  /** Płaszcz plazmy: promień dołu / góry [m], wysokość [m]; iskry: to samo. */
  plaszcz: [178, 96, 300], iskry: [235, 120, 520],
  /** Fala pod osłoną: promień [m], głębokość [m]. */
  fala: [200, 85],
  // (warstwy addytywne nakładają się — każda ciemna; biel tylko w rdzeniu fali pod osłoną)
  plazma: [2.6, 0.75, 0.22], bialy: [4.0, 2.6, 1.5],
  chmury: Object.freeze({ z: 3500, bok: 90000, skala: 1 / 4200 })
});

const hasz = (p) => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453));
const szum = (p) => {
  const i = floor(p), f = fract(p);
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0));
  return mix(mix(hasz(i), hasz(i.add(vec2(1, 0))), u.x), mix(hasz(i.add(vec2(0, 1))), hasz(i.add(vec2(1, 1))), u.x), u.y);
};
const fbm = (p) => szum(p).mul(0.5).add(szum(p.mul(2.03).add(vec2(5.2, 1.3))).mul(0.3)).add(szum(p.mul(4.1).add(vec2(1.7, 9.2))).mul(0.2));

/** Stożek otwarty z ∈ [0, 1] (przed skalą), uv.x — obwód, uv.y — 0 dół … 1 góra. */
function stozek(rDol, rGora, segm = 64) {
  const g = new THREE.CylinderGeometry(rGora, rDol, 1, segm, 16, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
}
const addytywny = (nazwa) => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  m.name = nazwa;
  return m;
};

/**
 * Efekty wejścia. Zwraca { statek (grupa — dziecko grupy statku), swiat (grupa w świecie: chmury, smugi klap), U,
 * klatka({ plazma, iskry, smugi, chmury, czas, koncowki, kamera }), rozgrzewka() }.
 */
export function utworzAtmosfere({ c = { x: 0, y: 0 } } = {}) {
  const A = ATMOSFERA;
  const U = { uPlazma: uniform(0), uIskry: uniform(0), uSmugi: uniform(0), uChmury: uniform(0), uCzas: uniform(0), uSlonce: uniform(1) };

  // — fala uderzeniowa pod osłoną (dolna półkula, spłaszczona)
  const gF = new THREE.SphereGeometry(1, 48, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const mF = addytywny('budowa: fala plazmy pod osłoną');
  {
    const nz = abs(normalView.z);
    const brzeg = float(1).sub(nz).mul(float(1).sub(nz));
    const n = szum(vec2(uv().x.mul(24.0), uv().y.mul(6.0).sub(U.uCzas.mul(3.0))));
    mF.colorNode = mix(vec3(...A.plazma), vec3(...A.bialy), brzeg).mul(U.uPlazma).mul(0.3);
    mF.opacityNode = brzeg.mul(0.9).add(nz.mul(0.06)).mul(n.mul(0.4).add(0.7)).mul(U.uPlazma.min(1.0));
  }
  const fala = new THREE.Mesh(gF, mF);
  fala.name = 'budowa: fala plazmy';
  fala.scale.set(A.fala[0], A.fala[0], A.fala[1]);
  fala.position.set(0, 0, 6);

  // — płaszcz plazmy: płomienie wzdłuż kadłuba
  const mP = addytywny('budowa: płaszcz plazmy');
  {
    const y = uv().y, kat = uv().x.mul(Math.PI * 2);
    const n = fbm(vec2(kat.mul(1.9).add(sin(y.mul(3.0)).mul(0.4)), y.mul(5.0).sub(U.uCzas.mul(2.6))));
    const jezyki = smoothstep(0.5, 0.8, n.add(float(1).sub(y).mul(0.22)));
    const nz = abs(normalView.z);
    const sylw = float(1).sub(nz).mul(0.8).add(0.2);
    const zanik = float(1).sub(smoothstep(0.0, 0.65, y));
    mP.colorNode = mix(vec3(...A.plazma), vec3(...A.bialy), float(1).sub(y).mul(n).mul(0.35)).mul(U.uPlazma).mul(0.3);
    mP.opacityNode = jezyki.mul(zanik).mul(sylw).mul(U.uPlazma.min(1.0));
  }
  const plaszcz = new THREE.Mesh(stozek(A.plaszcz[0], A.plaszcz[1]), mP);
  plaszcz.name = 'budowa: płaszcz plazmy';
  plaszcz.scale.set(1, 1, A.plaszcz[2]);
  plaszcz.position.set(0, 0, -20);

  // — iskry: rzadkie jasne smugi pędzące w górę
  const mI = addytywny('budowa: iskry wejścia');
  {
    const y = uv().y, x = uv().x;
    const kom = vec2(floor(x.mul(90.0)), floor(y.mul(14.0).sub(U.uCzas.mul(9.0))));
    const los = hasz(kom);
    const fy = fract(y.mul(14.0).sub(U.uCzas.mul(9.0)));
    const fx = fract(x.mul(90.0));
    const smuga = float(1).sub(smoothstep(0.0, 0.35, abs(fx.sub(0.5)))).mul(smoothstep(0.0, 0.5, fy)).mul(float(1).sub(smoothstep(0.6, 1.0, fy)));
    mI.colorNode = vec3(3.2, 1.7, 0.6).mul(U.uIskry);
    mI.opacityNode = smuga.mul(smoothstep(0.93, 0.99, los)).mul(float(1).sub(y)).mul(U.uIskry.min(1.0));
  }
  const iskry = new THREE.Mesh(stozek(A.iskry[0], A.iskry[1], 96), mI);
  iskry.name = 'budowa: iskry wejścia';
  iskry.scale.set(1, 1, A.iskry[2]);
  iskry.position.set(0, 0, -40);

  const statek = new THREE.Group();
  statek.name = 'budowa: plazma wejścia';
  statek.add(fala, plaszcz, iskry);
  for (const m of statek.children) { m.frustumCulled = false; m.renderOrder = 7; }

  // — smugi z końców klap: wstęgi pionowe (z ∈ [0, 1] wzdłuż smugi), zwrócone do kamery
  const gS = new THREE.PlaneGeometry(1, 1);
  gS.rotateX(Math.PI / 2);
  gS.translate(0, 0, 0.5);
  const mS = addytywny('budowa: smugi klap');
  {
    const y = uv().y, x = uv().x;
    const n = szum(vec2(x.mul(3.0), y.mul(8.0).sub(U.uCzas.mul(6.0))));
    const poprzek = float(1).sub(smoothstep(0.0, 0.5, abs(x.sub(0.5))));
    mS.colorNode = vec3(1.6, 1.7, 1.9).mul(U.uSmugi).mul(mix(1.4, 0.4, y));
    mS.opacityNode = poprzek.mul(float(1).sub(y)).mul(n.mul(0.6).add(0.4)).mul(U.uSmugi.min(1.0)).mul(0.6);
  }
  const smugi = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(gS, mS); m.name = `budowa: smuga klapy ${i}`; m.frustumCulled = false; m.renderOrder = 7; return m; });

  // — warstwa chmur (świat): płaszczyzna, szum fraktalny, miękki brzeg; jasność od słońca
  const mC = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  mC.name = 'budowa: warstwa chmur lądowania';
  {
    const p = uv().mul(A.chmury.bok * A.chmury.skala);
    const n = fbm(p.add(vec2(U.uCzas.mul(0.01), 0)));
    const n2 = fbm(p.mul(3.7).add(vec2(3.1, 7.7)));
    const gest = smoothstep(0.42, 0.72, n.mul(0.75).add(n2.mul(0.25)));
    const brzeg = smoothstep(0.0, 0.08, uv().x).mul(float(1).sub(smoothstep(0.92, 1.0, uv().x))).mul(smoothstep(0.0, 0.08, uv().y)).mul(float(1).sub(smoothstep(0.92, 1.0, uv().y)));
    mC.colorNode = mix(vec3(0.55, 0.58, 0.64), vec3(1.0, 0.98, 0.95), n2).mul(U.uSlonce);
    mC.opacityNode = gest.mul(brzeg).mul(0.92).mul(U.uChmury);
  }
  const chmury = new THREE.Mesh(new THREE.PlaneGeometry(A.chmury.bok, A.chmury.bok), mC);
  chmury.name = 'budowa: warstwa chmur';
  chmury.position.set(c.x, c.y, A.chmury.z);
  chmury.frustumCulled = false;
  chmury.renderOrder = 8;

  const swiat = new THREE.Group();
  swiat.name = 'budowa: atmosfera lądowania';
  swiat.add(chmury, ...smugi);
  statek.visible = false;
  swiat.visible = false;
  const _p = new THREE.Vector3();

  return {
    statek, swiat, U, chmury,
    /**
     * Stan: plazma, iskry, smugi klap (0…~1,4), chmury (0…1), czas [s], `koncowki` — z `koncowkiKlap()` modelu (smugi),
     * `kamera` — pozycja (wstęgi zwrócone do niej), `dl` — długość smug [m], `slonce` — jasność chmur.
     */
    klatka({ plazma = 0, iskry: is = 0, smugi: sm = 0, chmury: ch = 0, czas = 0, koncowki = null, kamera = null, dl = 420, slonce = 1 } = {}) {
      U.uPlazma.value = plazma; U.uIskry.value = is; U.uSmugi.value = sm; U.uChmury.value = ch; U.uCzas.value = czas; U.uSlonce.value = slonce;
      statek.visible = plazma > 0.001 || is > 0.001;
      swiat.visible = sm > 0.001 || ch > 0.001;
      chmury.visible = ch > 0.001;
      smugi.forEach((m, i) => {
        const k = koncowki && koncowki[i];
        m.visible = !!k && sm > 0.001;
        if (!m.visible) return;
        _p.copy(k.koniec);
        k.wezel.localToWorld(_p);
        m.position.copy(_p);
        if (kamera) m.rotation.set(0, 0, Math.atan2(kamera.y - _p.y, kamera.x - _p.x) - Math.PI / 2);
        m.scale.set(9, 1, dl);
        m.updateMatrixWorld();
      });
    },
    /** Rozgrzewka: wszystko widoczne z mocą; zwraca przywrócenie. */
    rozgrzewka() {
      statek.visible = true; swiat.visible = true; chmury.visible = true;
      for (const m of smugi) { m.visible = true; m.position.set(c.x, c.y, 50); m.updateMatrixWorld(); }
      U.uPlazma.value = 1; U.uIskry.value = 1; U.uSmugi.value = 1; U.uChmury.value = 1;
      return () => { statek.visible = false; swiat.visible = false; U.uPlazma.value = 0; U.uIskry.value = 0; U.uSmugi.value = 0; U.uChmury.value = 0; };
    }
  };
}
