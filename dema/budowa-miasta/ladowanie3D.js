// Budowa miasta na planecie — LĄDOWANIE CYTADELI (scena miasta, start z orbity): wieża cytadeli opada z nieba na
// cokół (hamowanie silnikami), pod nią płomień silników (duszek poświaty + stożek strugi, emiter HDR), przy ziemi pył
// rozchodzący się pierścieniem; po przyziemieniu silniki gasną, pył opada, a początki dróg wysuwają się spod cokołu
// (pas chowania w materiale gruntu — `terenMiejsca3D.ukryjPoczatki`). Skromnie, bez nowych modeli: trzy siatki na TSL,
// grafy budowane raz, rozgrzewane z resztą sceny (widoczne na czas kompilacji), sterowane uniformami.
//
// Przebieg (`LADOWANIE`, czas od startu zejścia w scenie miasta): wysokość h(u) = H0 · (1 − u)^k (szybko, potem coraz
// wolniej), u = t / czas; moc silników rośnie przy ziemi (hamowanie), po przyziemieniu gaśnie; pył od `pylOd` m nad
// gruntem, po przyziemieniu fala do promienia `pylR`; odsłanianie początków dróg po `drogiPo` s od przyziemienia.
import * as THREE from 'three/webgpu';
import { abs, atan, exp, float, fract, floor, length, mix, positionLocal, sin, smoothstep, uniform, uv, vec2, vec3, dot } from 'three/tsl';

export const LADOWANIE = Object.freeze({
  H0: 2600, czas: 7.5, k: 2.4,
  /** Pył: od wysokości [m], promień fali [m], czas fali po przyziemieniu [s]. */
  pylOd: 520, pylR: 950, pylCzas: 3.2,
  /** Silniki: gasną po przyziemieniu [s]; początki dróg: start i czas odsłaniania [s], promień od–do [m]. */
  gasniecie: 1.0, drogiPo: 0.5, drogiCzas: 1.1, drogiR: [130, 240],
  /** Barwa płomienia (liniowo, HDR) i pyłu (liniowo, oświetlony w dzień). */
  plomien: [3.6, 2.0, 1.05], rdzen: [6.0, 5.2, 4.4], pyl: [0.21, 0.185, 0.15]
});

const hasz = (p) => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453));
const szum = (p) => {
  const i = floor(p), f = fract(p);
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0));
  return mix(mix(hasz(i), hasz(i.add(vec2(1, 0))), u.x), mix(hasz(i.add(vec2(0, 1))), hasz(i.add(vec2(1, 1))), u.x), u.y);
};

/**
 * Efekty lądowania przy cytadeli `c` ({ x, y }) z wieżą `wieza` (Mesh — przesuwana w z) na cokole wysokości `hCokolu`.
 * Zwraca { grupa, start(), klatka(t [s] od startu) → { h, faza, przyziemienie }, rozgrzewka() → przywróć, ustawJasnosc }.
 */
export function utworzLadowanie({ c, wieza, hCokolu, czasStrony = () => performance.now() / 1000 }) {
  const L = LADOWANIE;
  const grupa = new THREE.Group();
  grupa.name = 'budowa: lądowanie cytadeli';
  const U = { uMoc: uniform(0), uCzas: uniform(0), uPyl: uniform(0), uPylR: uniform(0), uJasnosc: uniform(1) };

  // płomień: poświata (duszek) pod podstawą wieży
  const mPos = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mPos.name = 'budowa: poświata silników cytadeli';
  {
    const d = uv().sub(0.5).length().mul(2.0);
    mPos.colorNode = mix(vec3(...L.plomien), vec3(...L.rdzen), exp(d.mul(d).mul(-12.0))).mul(U.uMoc);
    mPos.opacityNode = exp(d.mul(-3.2)).mul(float(1).sub(d).max(0.0));
  }
  const poswiata = new THREE.Sprite(mPos);
  poswiata.name = 'budowa: poświata silników';
  poswiata.frustumCulled = false;
  poswiata.renderOrder = 5;

  // struga: stożek pod podstawą (dysza 100 m → 34 m na końcu), addytywny, migotanie z czasu
  const gS = new THREE.CylinderGeometry(100, 34, 1, 48, 6, true);
  gS.rotateX(Math.PI / 2);          // oś y → z (góra stożka = +z = dysza)
  gS.translate(0, 0, -0.5);         // z ∈ [−1, 0]: 0 przy dyszy
  const mS = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  mS.name = 'budowa: struga silników cytadeli';
  {
    const t = positionLocal.z.negate().clamp(0.0, 1.0);
    const kat = atan(positionLocal.y, positionLocal.x.add(1e-3));
    const mig = szum(vec2(kat.mul(5.0), t.mul(7.0).sub(U.uCzas.mul(9.0)))).mul(0.5).add(0.65);
    const wygas = float(1).sub(t).mul(float(1).sub(t));
    mS.colorNode = mix(vec3(...L.rdzen), vec3(...L.plomien), t).mul(U.uMoc).mul(0.55);
    mS.opacityNode = wygas.mul(mig).mul(smoothstep(0.0, 0.08, t));
  }
  const struga = new THREE.Mesh(gS, mS);
  struga.name = 'budowa: struga silników';
  struga.frustumCulled = false;
  struga.renderOrder = 5;

  // pył: dysk na gruncie, fala pierścienia i mgiełka w środku, poszarpany szumem kąta i promienia
  const gP = new THREE.CircleGeometry(1, 96);
  const mP = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mP.name = 'budowa: pył lądowania';
  {
    const r = length(positionLocal.xy);
    const kat = atan(positionLocal.y, positionLocal.x.add(1e-4));
    const n = szum(vec2(kat.mul(9.0).add(3.0), r.mul(7.0).sub(U.uCzas.mul(0.8)))).mul(0.6).add(szum(vec2(kat.mul(23.0), r.mul(19.0))).mul(0.4));
    const front = U.uPylR;
    const fala = smoothstep(front.sub(0.42), front, r).mul(float(1).sub(smoothstep(front, front.add(0.07), r)));
    const srodek = float(1).sub(smoothstep(0.0, front.max(0.05), r)).mul(0.55);
    mP.colorNode = vec3(...L.pyl).mul(n.mul(0.35).add(0.8)).mul(U.uJasnosc);
    mP.opacityNode = fala.add(srodek).mul(n.mul(0.7).add(0.45)).mul(U.uPyl).clamp(0.0, 0.92);
  }
  const pyl = new THREE.Mesh(gP, mP);
  pyl.name = 'budowa: pył lądowania';
  pyl.frustumCulled = false;
  pyl.renderOrder = 4;
  pyl.position.set(c.x, c.y, 0.6);
  pyl.scale.set(L.pylR, L.pylR, 1);
  pyl.updateMatrixWorld();

  grupa.add(pyl, struga, poswiata);
  grupa.visible = false;
  const st = { t: 0, h: 0, faza: 'czeka', przyziemienie: null };

  function ustawWieze(h) {
    wieza.position.z = hCokolu + h;
    wieza.updateMatrixWorld();
    const zDysz = hCokolu + h - 2;
    struga.position.set(c.x, c.y, zDysz);
    poswiata.position.set(c.x, c.y, zDysz - 30);
  }

  return {
    grupa, U, st,
    /** Wieża w górze, efekty widoczne (przed pierwszą klatką zejścia w scenie miasta). */
    start() { st.t = 0; st.faza = 'opada'; st.przyziemienie = null; grupa.visible = true; ustawWieze(L.H0); },
    /**
     * Krok: `t` [s] od startu zejścia w scenie miasta. Zwraca { h, faza: 'opada' | 'przyziemienie' | 'koniec', drogi }
     * — `drogi` = promień odsłonięcia początków dróg [m] albo null (pas wyłączony).
     */
    klatka(t) {
      st.t = t;
      const u = Math.min(1, t / L.czas);
      const h = L.H0 * Math.pow(1 - u, L.k);
      st.h = h;
      ustawWieze(h);
      U.uCzas.value = czasStrony();
      const tp = t - L.czas;
      let moc, drogi = L.drogiR[0];
      if (tp < 0) {
        moc = 0.55 + 0.95 * Math.min(1, Math.max(0, (L.pylOd * 1.4 - h) / (L.pylOd * 1.4)));
        U.uPyl.value = Math.min(1, Math.max(0, (L.pylOd - h) / (L.pylOd - 40))) * 0.75;
        U.uPylR.value = 0.18 + 0.27 * U.uPyl.value;
      } else {
        if (!st.przyziemienie) { st.przyziemienie = true; st.faza = 'przyziemienie'; }
        moc = Math.max(0, 1.5 * (1 - tp / L.gasniecie));
        const f = Math.min(1, tp / L.pylCzas);
        U.uPylR.value = 0.45 + 0.55 * (1 - (1 - f) * (1 - f));
        U.uPyl.value = 0.75 * (1 - f * f) + 0.25 * Math.max(0, 1 - f * 3);
        const dr = Math.min(1, Math.max(0, (tp - L.drogiPo) / L.drogiCzas));
        drogi = L.drogiR[0] + (L.drogiR[1] - L.drogiR[0]) * dr * dr * (3 - 2 * dr);
        if (tp > Math.max(L.pylCzas, L.drogiPo + L.drogiCzas)) { st.faza = 'koniec'; grupa.visible = false; ustawWieze(0); return { h: 0, faza: 'koniec', drogi: null }; }
      }
      U.uMoc.value = moc;
      struga.scale.set(1, 1, 140 + 260 * moc);
      struga.updateMatrixWorld();
      const sp = 210 + 230 * moc;
      poswiata.scale.set(sp, sp, 1);
      poswiata.updateMatrixWorld();
      return { h, faza: st.faza, drogi };
    },
    /** Rozgrzewka: efekty widoczne przy cytadeli (kompilacja w scenie miasta); zwraca funkcję przywracającą. */
    rozgrzewka() {
      grupa.visible = true;
      U.uMoc.value = 1; U.uPyl.value = 0.5; U.uPylR.value = 0.5;
      ustawWieze(0);
      struga.scale.set(1, 1, 200); struga.updateMatrixWorld();
      poswiata.scale.set(300, 300, 1); poswiata.updateMatrixWorld();
      return () => { grupa.visible = false; U.uMoc.value = 0; U.uPyl.value = 0; };
    },
    /** Jasność pyłu (dzień 1, noc ~0,1). */
    ustawJasnosc(v) { U.uJasnosc.value = v; },
    /** Wieża na cokole, efekty ukryte (start „od razu”, powrót z orbity). */
    zakoncz() { st.faza = 'koniec'; grupa.visible = false; ustawWieze(0); }
  };
}
