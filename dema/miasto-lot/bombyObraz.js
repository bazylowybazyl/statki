// Lot Bellatorem nad miastem — OBRAZ WYBUCHÓW BOMB (TSL): kula ognia, kula plazmy, ślad na gruncie, światło wybuchu,
// zniekształcenie obrazu (fala) i błysk w poście strony. Efekty od zera (zlecenie 2026-12-06: „nowa bomba nuklearna,
// a inna plazmowa”; nie z obrazu Supernowej gry).
//
//  - KULA OGNIA (atom): sfera z „wrzącą” powierzchnią (fraktalny szum 3D płynący w górę i na zewnątrz, guzy
//    w wierzchołku), barwa z temperatury (biel → żółć → pomarańcz → czerwień, brzeg chłodniejszy), stygnie w ciemny dym
//    od plam szumu i znika, gdy przejmują ją kłęby grzyba (`bomby.js`). Mieszanie premultiplied — świeci i zasłania.
//  - KULA PLAZMY: czyste światło (addytywnie): ostry, jasny brzeg (fresnel), cienkie włókna wyładowań biegnące od środka
//    (grzbiety szumu w kierunkach od środka — bez wirów i spiral), białe jądro; elektryczny błękit i biel.
//  - ŚLAD NA GRUNCIE (kwad na gruncie, nad płytami): atom — pogorzelisko (popiół w środku, płytka niecka z wałem,
//    smugi promieniste od fali, tlące się żarzenie gasnące ~25 s); plazma — szklisty krater: misa (cieniowana od słońca
//    z profilu wysokości), stopiona skała biało-żółta → pomarańcz → czerwone pęknięcia → ciemne szkło (~15 s).
//  - ŚWIATŁO: jedno PointLight w scenie od startu (moc 0 — zestaw świateł w kluczu każdego materiału; dodane później
//    przebudowałoby wszystko rozgrzane), bez cienia.
//  - POST: do 4 źródeł fali — SAMA REFRAKCJA (bez świecących okręgów: uwaga użytkownika o falach), pierścień na gruncie
//    (elipsa pochylenia kamery) albo w powietrzu (koło), implozja (soczewka do środka); błysk — dodane światło i mnożnik.
import * as THREE from 'three/webgpu';
import {
  Fn, If, uniform, float, vec2, vec3, vec4, max, min, mix, smoothstep, exp, abs, normalize, length, clamp, dot, pow, sqrt, atan, sin, cos,
  positionLocal, normalLocal, normalView, positionGeometry, mx_noise_float, mx_fractal_noise_float, texture, screenUV,
} from 'three/tsl';
import { mieszaniePremul } from './efektyDymu.js';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';

/** Pule obiektów obrazu (jednocześnie trwające wybuchy). */
export const OBRAZ_BOMB = Object.freeze({ kul: 3, sladow: 6, zrodelFali: 4 });

/** Uniform per obiekt: wartość z `object.userData[klucz]` przy każdym rysunku (jeden graf, wiele obiektów). */
const uObiektu = (klucz, d = 0) => uniform(d).onObjectUpdate(({ object }) => object.userData[klucz] ?? d);

/**
 * Rampa temperatury (0…1) — ciało czarne uproszczone: ciemna czerwień → pomarańcz → żółć → biel.
 * Zwraca węzeł vec3 (bez HDR — jasność mnoży wywołujący).
 */
const rampa = (T) => {
  const c = vec3(mix(vec3(0.05, 0.008, 0.002), vec3(0.62, 0.07, 0.012), smoothstep(0.0, 0.3, T))).toVar();
  c.assign(mix(c, vec3(1.0, 0.33, 0.05), smoothstep(0.28, 0.55, T)));
  c.assign(mix(c, vec3(1.0, 0.68, 0.24), smoothstep(0.52, 0.76, T)));
  c.assign(mix(c, vec3(1.0, 0.94, 0.82), smoothstep(0.74, 0.95, T)));
  return c;
};

/** Kula ognia: materiał (premultiplied) i siatka-wzór; uniformy z userData: t, jasn, cieplo (0…1), dym (0…1), ziarno. */
function materialKuliOgnia() {
  const uT = uObiektu('t'), uJasn = uObiektu('jasn', 1), uCieplo = uObiektu('cieplo', 1), uDym = uObiektu('dym', 0), uZ = uObiektu('ziarno', 0.3);
  // spód kuli na wysokości gruntu (w jednostkach sfery, z userData.dno): kula przy ziemi rozlewa się po niej jak kopuła,
  // zamiast przecinać grunt ostrą linią
  const uDno = uObiektu('dno', -2);
  const m = new THREE.NodeMaterial();
  m.name = 'Bomba — kula ognia';
  mieszaniePremul(m);
  m.side = THREE.FrontSide;
  // guzy powierzchni: szum 3D płynący na zewnątrz (pozycja na jednostkowej sferze + czas)
  m.positionNode = Fn(() => {
    const p = vec3(positionLocal).toVar('koP');
    const g = float(mx_noise_float(p.mul(2.3).add(vec3(uZ.mul(17), uZ.mul(5), uT.mul(-0.9))))).toVar('koG');
    const q = vec3(p.mul(float(1).add(g.mul(0.075)))).toVar('koQ');
    q.z.assign(max(q.z, uDno));
    return q;
  })();
  m.fragmentNode = Fn(() => {
    const n = vec3(normalize(normalView)).toVar('koN');
    const ndv = float(clamp(abs(n.z), 0, 1)).toVar('koNdv');
    const p = vec3(normalize(positionLocal)).toVar('koPl');
    // wrzenie: fraktalny szum 3D płynący w górę (z) i na zewnątrz
    const turb = float(mx_fractal_noise_float(p.mul(3.1).add(vec3(uZ.mul(11), uZ.mul(3), uT.mul(-1.15))), 4, 2.0, 0.55, 0.5).add(0.5)).toVar('koTurb');
    const drob = float(mx_noise_float(p.mul(9.0).add(vec3(0, uZ.mul(7), uT.mul(-2.3)))).mul(0.5).add(0.5)).toVar('koDrob');
    // temperatura: środek tarczy gorętszy, brzeg chłodniejszy; plamy z szumu
    const T = float(clamp(uCieplo.mul(mix(float(0.72), float(1.0), ndv)).add(turb.sub(0.5).mul(0.5)).add(drob.sub(0.5).mul(0.16)), 0, 1)).toVar('koT');
    const E = vec3(rampa(T).mul(uJasn).mul(T.mul(0.75).add(0.25))).toVar('koE');
    // stygnięcie w dym: od plam chłodnego szumu, z udziałem uDym
    const dym = float(smoothstep(0.32, 0.7, uDym.add(float(0.55).sub(turb).mul(0.7)))).toVar('koDym');
    const kDym = vec3(vec3(0.075, 0.06, 0.05).mul(mix(float(0.6), float(1.2), ndv))).toVar('koKd');
    const rgb = vec3(mix(E, kDym, dym)).toVar('koRgb');
    // krycie: miękki brzeg tarczy, zanik przy końcu (przejmują kłęby)
    const a = float(smoothstep(0.0, 0.3, ndv).mul(float(1).sub(smoothstep(0.65, 1.0, uDym)))).toVar('koA');
    return vec4(rgb.mul(a), a);
  })();
  return m;
}

/** Kula plazmy: czyste światło (addytywnie); uniformy z userData: t, jasn, ziarno. */
function materialKuliPlazmy() {
  const uT = uObiektu('t'), uJasn = uObiektu('jasn', 1), uZ = uObiektu('ziarno', 0.7);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide });
  m.name = 'Bomba — kula plazmy';
  m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.fragmentNode = Fn(() => {
    const n = vec3(normalize(normalView)).toVar('kpN');
    const ndv = float(clamp(abs(n.z), 0, 1)).toVar('kpNdv');
    const p = vec3(normalize(positionLocal)).toVar('kpP');
    // brzeg: cienka, jasna powłoka (fresnel)
    const f = float(float(1).sub(ndv)).toVar('kpF');
    const brzeg = float(pow(f, 3.0).mul(1.1).add(pow(f, 14.0).mul(2.6))).toVar('kpBrzeg');
    // włókna od środka: grzbiety szumu 3D w kierunku punktu (stała wzdłuż promienia → linie biegną od środka do brzegu)
    const n1 = float(mx_noise_float(p.mul(5.5).add(vec3(uZ.mul(13), uT.mul(2.1), uT.mul(-1.7))))).toVar('kpN1');
    const n2 = float(mx_noise_float(p.mul(13.0).add(vec3(uT.mul(-3.3), uZ.mul(7), uT.mul(2.6))))).toVar('kpN2');
    const w1 = float(pow(float(1).sub(abs(n1)), 14.0)).toVar('kpW1');
    const w2 = float(pow(float(1).sub(abs(n2)), 22.0)).toVar('kpW2');
    const wlokna = float(w1.mul(1.0).add(w2.mul(0.6)).mul(smoothstep(0.05, 0.6, ndv).mul(0.6).add(0.4))).toVar('kpWl');
    // jądro i poświata wnętrza (przejrzysta: przez kulę widać miasto — światło, nie bryła)
    const jadro = float(pow(ndv, 8.0).mul(0.55).add(pow(ndv, 1.5).mul(0.1))).toVar('kpJ');
    const blekit = vec3(0.14, 0.36, 1.0), cyjan = vec3(0.38, 0.84, 1.0), biel = vec3(0.9, 0.96, 1.0);
    const c = vec3(blekit.mul(brzeg.mul(0.75).add(0.16)).add(cyjan.mul(wlokna.add(brzeg.mul(0.35)))).add(biel.mul(jadro))).toVar('kpC');
    return vec4(c.mul(uJasn), 1);
  })();
  return m;
}

/**
 * Ślad na gruncie (kwad 2 × 2 na z ≈ 0,3, skala = promień): uniformy z userData: t (od wybuchu), rodzaj (0 atom,
 * 1 plazma), ziarno, misa (promień misy / promień śladu). Mieszanie premultiplied nad gruntem.
 */
function materialSladu(szum, uSlonce, uDzien) {
  const uT = uObiektu('t'), uRodz = uObiektu('rodzaj'), uZ = uObiektu('ziarno', 0.5), uMisa = uObiektu('misa', 0.45);
  const m = new THREE.NodeMaterial();
  m.name = 'Bomba — ślad na gruncie';
  mieszaniePremul(m);
  m.side = THREE.FrontSide;
  m.fragmentNode = Fn(() => {
    const uv = vec2(positionGeometry.xy).toVar('slUv');
    const r = float(length(uv)).toVar('slR');
    const kat = float(atan(uv.y, uv.x)).toVar('slKat');
    const s1 = vec4(texture(szum, uv.mul(0.9).add(vec2(uZ.mul(3.1), uZ.mul(1.7))))).toVar('slS1');
    const s2 = vec4(texture(szum, vec2(kat.mul(0.159).mul(6.0).add(uZ), r.mul(0.35)))).toVar('slS2');
    const s3 = vec4(texture(szum, uv.mul(3.7).add(vec2(uZ.mul(9.1), 0.3)))).toVar('slS3');
    // misa krateru (`krateryGruntu.js`) zostaje odsłonięta: ślad leży wokół niej, od brzegu misy na zewnątrz
    const rm = float(r.div(max(uMisa, 0.05))).toVar('slRm');
    const swiatlo = float(clamp(uSlonce.z, 0.15, 1.0).mul(1.15)).toVar('slSw');
    // krycie: od brzegu misy (wał krateru zachodzi na ślad), poszarpany brzeg zewnętrzny (smugi od fali dalej sięgają)
    const brzeg = float(r.add(s1.r.sub(0.5).mul(0.28)).sub(s2.b.sub(0.5).mul(0.22))).toVar('slBrzeg');
    const a = float(float(1).sub(smoothstep(0.62, 1.0, brzeg)).mul(smoothstep(0.92, 1.12, rm.add(s3.a.sub(0.5).mul(0.2))))).toVar('slA');
    const wyj = vec4(0).toVar('slWyj');
    If(uRodz.lessThan(0.5), () => {
      // ATOM: popiół przy kraterze, spalony grunt, smugi promieniste od fali; tlące się plamy (gasną ~25 s)
      const smugi = float(smoothstep(0.35, 0.8, s2.r).mul(smoothstep(0.25, 0.9, r))).toVar('slSm');
      const popiol = vec3(mix(vec3(0.05, 0.045, 0.04), vec3(0.11, 0.095, 0.08), smoothstep(0.2, 0.75, r).add(s3.g.sub(0.5).mul(0.3)))).toVar('slPop');
      const alb = vec3(popiol.mul(float(1).sub(smugi.mul(0.45)))).toVar('slAlb');
      const zarT = float(exp(uT.div(-7.0)).mul(smoothstep(0.0, 0.4, uT))).toVar('slZt');
      // tlące się punkty: drobny szum (pojedyncze żarzące się miejsca, nie plamy), gęściej przy kraterze
      const drobny = vec4(texture(szum, uv.mul(11.0).add(vec2(uZ.mul(5.3), uZ.mul(2.9))))).toVar('slDr');
      const plamy = float(smoothstep(0.8, 0.95, drobny.b.mul(0.75).add(s3.b.mul(0.25))).mul(float(1).sub(smoothstep(0.2, 0.7, r)))).toVar('slPl');
      const E = vec3(vec3(1.0, 0.3, 0.05).mul(plamy).mul(zarT).mul(3.5)).toVar('slE');
      const kol = vec3(alb.mul(swiatlo).mul(mix(float(0.25), float(1.0), uDzien)).add(E)).toVar('slKol');
      wyj.assign(vec4(kol.mul(a.mul(0.92)), a.mul(0.92)));
    }).Else(() => {
      // PLAZMA: pierścień stopionej skały przy brzegu krateru stygnie (biel → żółć → pomarańcz → czerwone pęknięcia →
      // ciemne szkło), dalej spieczony grunt z pęknięciami
      const cieplo = float(exp(uT.div(-5.0)).mul(0.95).add(0.05)).toVar('slCi');
      const stop = float(float(1).sub(smoothstep(1.0, 1.75, rm))).toVar('slStop');          // stopiona skała przy misie
      const peknij = float(pow(float(1).sub(abs(s3.r.mul(2).sub(1))), 9.0)).toVar('slPk');
      const Tm = float(clamp(cieplo.mul(stop).mul(0.95).add(peknij.mul(0.4).mul(cieplo.add(0.15)).mul(stop.mul(0.7).add(0.3))), 0, 1)).toVar('slTm');
      const E = vec3(rampa(Tm).mul(Tm.mul(Tm).mul(8.0).add(peknij.mul(cieplo.add(0.1)).mul(2.2)))).toVar('slEp');
      // szkło: ciemne, gładkie — odbicie nieba; dalej spieczony grunt
      const szklo = vec3(vec3(0.03, 0.035, 0.045).mul(swiatlo).add(vec3(0.1, 0.13, 0.17).mul(uDzien))).toVar('slSz');
      const spalony = vec3(vec3(0.09, 0.08, 0.075).mul(swiatlo).mul(mix(float(0.25), float(1.0), uDzien))).toVar('slSp');
      const kol = vec3(mix(spalony, szklo, stop).add(E)).toVar('slKolP');
      wyj.assign(vec4(kol.mul(a), a));
    });
    return wyj;
  })();
  return m;
}

/**
 * Obraz bomb: siatki (kule, ślady) w scenie, światło wybuchu, uniformy postu. o: { scena, efekty (`efektyDymu.js` —
 * tekstura szumu), U (uNoc), slonce () → kierunek ku słońcu (świat) }.
 */
export function utworzObrazBomb({ scena, efekty, U, slonce = null, swiatloWScenie = true }) {
  const uDzien = float(1).sub(U.uNoc);
  const uSlonce = uniform(new THREE.Vector3(0.4, 0.3, 0.85)).setName('uBmbSlonce');
  const sfera = new THREE.IcosahedronGeometry(1, 5);
  const matOgien = materialKuliOgnia();
  const matPlazma = materialKuliPlazmy();
  const matSlad = materialSladu(efekty.szum, uSlonce, uDzien);
  const kwad = new THREE.PlaneGeometry(2, 2);
  const nowa = (geo, mat, nazwa, order) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = nazwa;
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = order;
    m.userData = { t: 0, jasn: 1, cieplo: 1, dym: 0, ziarno: 0.5, rodzaj: 0, misa: 0.45, wolna: true };
    scena.add(m);
    return m;
  };
  const kule = [], plazmy = [], slady = [];
  for (let i = 0; i < OBRAZ_BOMB.kul; i++) {
    kule.push(nowa(sfera, matOgien, `Bomba — kula ognia ${i + 1}`, 39));
    plazmy.push(nowa(sfera, matPlazma, `Bomba — kula plazmy ${i + 1}`, 43));
  }
  for (let i = 0; i < OBRAZ_BOMB.sladow; i++) slady.push(nowa(kwad, matSlad, `Bomba — ślad ${i + 1}`, 2));

  // światło wybuchu: stałe w scenie od startu (moc 0), bez cienia; `swiatloWScenie` false (pomiar A/B stałego kosztu
  // światła w materiałach miasta) — obiekt bez sceny
  const swiatlo = new THREE.PointLight(0xffffff, 0, 6000, 2);
  swiatlo.name = 'Bomba — światło wybuchu';
  swiatlo.castShadow = false;
  swiatlo.position.set(0, 0, -1e5);
  if (swiatloWScenie) scena.add(swiatlo);

  // POST: źródła fali (px bufora rysowania): A = (cx, cy, r, szerokość), B = (siła [px], skala pionu, rodzaj, 0)
  const uFA = [], uFB = [];
  for (let k = 0; k < OBRAZ_BOMB.zrodelFali; k++) { uFA.push(uniform(new THREE.Vector4(-1e5, -1e5, 0, 1))); uFB.push(uniform(new THREE.Vector4(0, 1, 0, 0))); }
  const uRes = uniform(new THREE.Vector2(1, 1));
  const uBlysk = uniform(new THREE.Vector4(0, 0, 0, 0));
  /** UV obrazu po refrakcji fal (węzeł do postu strony). */
  const uvPostu = Fn(() => {
    const px = vec2(screenUV.mul(uRes)).toVar('bfPx');
    const off = vec2(0).toVar('bfOff');
    for (let k = 0; k < OBRAZ_BOMB.zrodelFali; k++) {
      const A = uFA[k], B = uFB[k];
      const d = vec2(px.sub(A.xy)).toVar(`bfD${k}`);
      const dp = vec2(d.x, d.y.div(max(B.y, 0.05))).toVar(`bfDp${k}`);          // w płaszczyźnie (pion ÷ cos)
      const dl = float(max(length(dp), 1e-3)).toVar(`bfDl${k}`);
      const kier = vec2(dp.div(dl)).toVar(`bfK${k}`);
      // pierścień: x = (odl − r) / szerokość; profil nieparzysty — przed frontem ściąga na zewnątrz, za nim do środka
      const x = float(dl.sub(A.z).div(max(A.w, 1))).toVar(`bfX${k}`);
      const pierscien = float(x.mul(exp(x.mul(x).negate())).mul(2.33)).toVar(`bfP${k}`);
      // implozja: soczewka do środka w kole r
      const q = float(clamp(dl.div(max(A.z, 1)), 0, 1)).toVar(`bfQ${k}`);
      const implozja = float(q.mul(float(1).sub(q)).mul(float(1).sub(q)).mul(-6.75)).toVar(`bfI${k}`);
      const prof = float(mix(pierscien, implozja, step01(B.z))).toVar(`bfPr${k}`);
      off.addAssign(vec2(kier.x, kier.y.mul(B.y)).mul(prof.mul(B.x)));
    }
    return clamp(screenUV.sub(off.div(uRes)), vec2(0.0005), vec2(0.9995));
  })();
  /** Błysk w poście: kolor liniowy → × (1 + w) + rgb. */
  const blyskPostu = (lin) => lin.mul(uBlysk.w.add(1)).add(uBlysk.xyz);

  const _v = new THREE.Vector3(), _s = new THREE.Vector3();
  let nFal = 0;
  const post = {
    uvPostu, blyskPostu, uFA, uFB, uRes, uBlysk,
    /** Początek klatki postu: rozdzielczość bufora, źródła od zera, błysk od zera. */
    poczatek(renderer) {
      renderer.getDrawingBufferSize(_s2);
      uRes.value.set(_s2.x, _s2.y);
      nFal = 0;
      uBlysk.value.set(0, 0, 0, 0);
    },
    /**
     * Źródło fali w świecie: środek (x, y, z), promień R [m], szerokość frontu [m], siła [px], rodzaj (0 pierścień,
     * 1 implozja), naGruncie (elipsa pochylenia — pion × cos), kamera — rzut środka i skala px / m.
     */
    fala(x, y, z, R, szer, sila, rodzaj, naGruncie, kamera) {
      if (nFal >= OBRAZ_BOMB.zrodelFali || !(sila > 0)) return;
      _v.set(x, y, z).project(kamera);
      const W = uRes.value.x, H = uRes.value.y;
      const cx = (_v.x * 0.5 + 0.5) * W, cy = (0.5 - _v.y * 0.5) * H;
      const pxNaM = W / Math.max(1e-6, kamera.right - kamera.left);
      // pochylenie kamery: kąt między osią widoku a pionem (koło na gruncie → elipsa: pion × cos)
      kamera.getWorldDirection(_s);
      const cosT = Math.max(0.05, Math.abs(_s.z));
      uFA[nFal].value.set(cx, cy, R * pxNaM, Math.max(2, szer * pxNaM));
      uFB[nFal].value.set(sila * (W / 2560), naGruncie ? cosT : 1, rodzaj, 0);
      nFal++;
    },
    /** Błysk: barwa dodana (HDR) i mnożnik obrazu (sumuje się z innymi wybuchami tej klatki). */
    blysk(r, g, b, mnoz) {
      const v = uBlysk.value;
      v.set(v.x + r, v.y + g, v.z + b, Math.min(6, v.w + mnoz));
    },
    /** Koniec klatki: nieużyte źródła wyzerowane. */
    koniec() {
      for (let k = nFal; k < OBRAZ_BOMB.zrodelFali; k++) { uFA[k].value.set(-1e5, -1e5, 0, 1); uFB[k].value.set(0, 1, 0, 0); }
    },
  };
  const _s2 = new THREE.Vector2();

  const wez = (lista) => { const m = lista.find((x) => x.userData.wolna); if (!m) return null; m.userData.wolna = false; m.visible = true; return m; };
  const oddaj = (m) => { if (!m) return; m.userData.wolna = true; m.visible = false; };

  return {
    siatki: [...kule, ...plazmy, ...slady],
    swiatlo, post,
    kulaOgnia: () => wez(kule), kulaPlazmy: () => wez(plazmy), slad: () => wez(slady), oddaj,
    /** Klatka: słońce dla cieniowania misy; wiek śladów na gruncie (stygną od chwili powstania `t0` w zegarze `zegar`). */
    klatka(zegar = 0) {
      if (slonce) uSlonce.value.copy(slonce()).normalize();
      for (const m of slady) if (!m.userData.wolna) m.userData.t = zegar - (m.userData.t0 ?? zegar);
    },
    /** Rozgrzewka pod kurtyną: wszystkie siatki widoczne (pod gruntem, małe). Zwraca przywrócenie. */
    rozgrzewka() {
      const wszystkie = [...kule, ...plazmy, ...slady];
      const stan = wszystkie.map((m) => [m.visible, m.position.clone(), m.scale.clone()]);
      for (const m of wszystkie) { m.visible = true; m.position.set(0, 0, -5000); m.scale.setScalar(1); m.updateMatrixWorld(); }
      const sw = swiatlo.intensity;
      return () => {
        wszystkie.forEach((m, i) => { m.visible = stan[i][0]; m.position.copy(stan[i][1]); m.scale.copy(stan[i][2]); m.updateMatrixWorld(); });
        swiatlo.intensity = sw;
      };
    },
    wyczysc() { for (const m of [...kule, ...plazmy, ...slady]) oddaj(m); swiatlo.intensity = 0; },
  };
}

/** 0 / 1 z liczby rodzaju (0,5 próg) — bez `select` (gałęzie). */
const step01 = (x) => clamp(x.mul(1e4).sub(0.5e4), 0, 1);
