// Łąka w metrach miasta. Darń i źdźbła korzystają z tych samych pól wilgoci
// i podmuchów. Kamera wybiera tylko płaty widoczne w kadrze, nigdy ich ziarno.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cameraViewMatrix, dot, float, length, max, mix, normalize, positionGeometry,
  sin, smoothstep, texture, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { poleChmur } from './pogoda3D.js';
import { BOK_MASKI, N_MASKI, rzutGruntu } from './maskaTrawy.js';
import { JEDNOSTKI_BRZEGU } from './miejscePlanety.js';

function losowanie(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Okresowy detal podszycia z mipami. R — pole wieloskalowe, G — widok kęp
// z góry, od zacienionego środka do rozświetlonych końcówek.
const N = 512;
function runo() {
  const szum = poleChmur(N), dane = new Uint8Array(N * N * 2), los = losowanie(35781);
  for (let i = 0; i < szum.length; i++) {
    dane[2 * i] = szum[i];
    dane[2 * i + 1] = 50 + 85 * los();
  }
  for (let k = 0; k < 5400; k++) {
    const x = N * los(), y = N * los(), dl = 3 + los() * 9;
    for (let j = 0; j < 11; j++) {
      const a = los() * Math.PI * 2, l = dl * (0.4 + 0.6 * los());
      const u = Math.cos(a) + 0.23, v = Math.sin(a) + 0.09, jas = 90 + 150 * los();
      for (let s = 0; s <= l; s += 0.75) {
        const i = (Math.floor(x + s * u) & (N - 1)), h = (Math.floor(y + s * v) & (N - 1));
        dane[2 * (h * N + i) + 1] = 15 + jas * s / l;
      }
    }
  }
  return dane;
}

export function utworzTrawe({ U, niebo, uvMapy, wypalenie, nA, nP }) {
  const t = new THREE.DataTexture(runo(), N, N, THREE.RGFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  const czas = niebo?.pogoda?.czas ?? float(0);
  const oko = uniform(new THREE.Vector3());
  const pole = (xy, wierzcholek) => {
    const probka = p => wierzcholek ? texture(t, p, float(0)) : texture(t, p);
    const duze = probka(xy.div(187));
    const male = probka(vec2(xy.x.add(xy.y), xy.y.sub(xy.x)).div(42));
    const kepy = probka(xy.div(8.7));
    const szlak = xy.sub(vec2(3.1, 1.19).mul(czas));
    const wiatr = probka(vec2(szlak.x.mul(0.69).add(szlak.y), szlak.y.sub(szlak.x.mul(0.38))).div(vec2(48, 96))).r;
    const sucha = smoothstep(0.36, 0.73, duze.r.mul(0.5).add(male.r.mul(0.34)).add(kepy.r.mul(0.16)));
    const sila = smoothstep(0.37, 0.68, wiatr);
    const gestosc = smoothstep(0.29, 0.62, kepy.r.mul(0.6).add(male.r.mul(0.4)));
    const detal = kepy.g.add(male.g.mul(0.68)).add(duze.g.mul(0.31));
    return { sucha, sila, gestosc, detal };
  };

  // Pola w przestrzeni świata także w kamerze gry. Odcień planety przechodzi
  // przez darń, jaśniejsze pasma biegną zgodnie z kierunkiem wiatru chmur.
  function darn(xy, albedo, udzial, miejska) {
    const { sucha, sila, gestosc, detal } = pole(xy, false);
    // Duże płaty i smugi podszycia pozostają w mipach po uśrednieniu źdźbeł.
    const polana = texture(t, xy.div(794)).r;
    const pas = texture(t, vec2(xy.x.add(xy.y.mul(0.36)), xy.y.sub(xy.x.mul(0.36))).div(vec2(226, 95))).r;
    const d = length(oko.sub(vec3(xy, 0)));
    const dal = smoothstep(18, 176, d);
    const siano = smoothstep(0.32, 0.71, polana.mul(0.58).add(pas.mul(0.42)));
    const odcien = mix(vec3(0.42, 0.69, 0.44), vec3(1.04, 0.87, 0.53), mix(sucha, siano, dal.mul(0.62)));
    const wzor = detal.mul(1.21).add(0.18).mul(gestosc.mul(0.36).add(0.8)).mul(sila.mul(0.29).add(0.85))
      .mul(mix(float(1), pas.mul(0.72).add(0.64), dal));
    const cien = smoothstep(12, 148, d).mul(0.41).add(0.52);
    const kolor = mix(albedo, albedo.mul(odcien).mul(wzor).mul(cien), udzial);
    // Grupy koron i ich cień od strony odsłonecznej mają własne mipmapy.
    // Zostają też pod lasem 3D podczas przerzedzania modeli.
    const grupa = texture(t, xy.div(273)).r;
    const cienGrupy = texture(t, xy.add(U.uSlonce.mul(6)).div(273)).r;
    const podszyt = grupa.sub(cienGrupy).mul(1.42).add(polana.sub(0.5).mul(0.44)).add(0.87).clamp(0.47, 1.24);
    return { kolor, podszyt, trawnik: mix(float(1), wzor, miejska.mul(0.72)) };
  }

  const maska = new THREE.DataTexture(new Uint8Array(N_MASKI * N_MASKI), N_MASKI, N_MASKI, THREE.RedFormat);
  maska.magFilter = maska.minFilter = THREE.LinearFilter;
  maska.needsUpdate = true;
  const okno = uniform(new THREE.Vector2());
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  m.name = 'trawa miasta';
  const kolor = varyingProperty('vec3', 'vTrawa');
  const normalna = varyingProperty('vec3', 'vTrawaN');
  m.positionNode = Fn(() => {
    const plat = attribute('plat', 'vec4'); // środek, obrót × bok
    const lisc = attribute('lisc', 'vec4'); // szerokość, wysokość, jasność, kłos
    const luk = attribute('luk', 'vec2');
    const obroc = v => plat.zw.mul(v.x).add(vec2(plat.w.negate(), plat.z).mul(v.y));
    const bok = length(plat.zw).toVar();
    const xy = plat.xy.add(obroc(positionGeometry.xy)).toVar();
    const h = positionGeometry.z, h2 = h.mul(h);
    const uv = uvMapy(xy).toVar();
    const alb = texture(nA, uv, float(0)).toVar();
    const pk = texture(nP, uv, float(0)).r;
    const podloze = texture(maska, xy.sub(okno).div(BOK_MASKI), float(0)).r;
    const koszona = smoothstep(0.53, 0.95, podloze).oneMinus().toVar();
    const brzeg = alb.a.mul(255 / JEDNOSTKI_BRZEGU).sub(0.5).mul(U.uRama.w);
    const laka = smoothstep(0.04, 0.78, pk).mul(smoothstep(-6.3, -2.7, brzeg).oneMinus()).mul(wypalenie(xy).oneMinus());
    const dal = smoothstep(5, 11, bok);
    const zasieg = bok.mul(mix(float(ZASIEG), float(ZASIEG_DAL), dal));
    const d = length(oko.sub(vec3(xy, 0))).div(zasieg);
    const zanik = smoothstep(0.62, 1, d).oneMinus().mul(mix(float(1), smoothstep(OD, 0.38, d), dal));
    const sk = mix(laka, float(0.29), koszona).mul(smoothstep(0.32, 0.49, podloze)).mul(zanik).toVar();
    const { sucha, sila, gestosc } = pole(xy, true);
    const szelest = sin(dot(xy, vec2(3.7, 1.6)).sub(czas.mul(4.2)).add(lisc.z.mul(2.4)));
    const wiatr = vec2(0.93, 0.36).mul(sila.mul(0.49).add(0.04).add(szelest.mul(0.105)));
    const kier = obroc(luk).div(bok).toVar();
    const pochylenie = kier.add(wiatr).toVar();
    const wys = sk.mul(lisc.y).mul(gestosc.mul(0.87).add(0.59)).mul(dal.mul(0.48).add(1)).toVar();
    const rozwarcie = vec2(kier.y.negate(), kier.x).mul(lisc.x).mul(max(1, bok.mul(dal.mul(0.47).add(0.66))));
    const p = xy.add(pochylenie.mul(h2).mul(wys)).add(rozwarcie.mul(sk));
    const z = h.mul(wys).mul(sila.mul(-0.15).add(1)).add(koszona.mul(0.17)).sub(0.014);

    // Ciemna nasada, jaśniejszy liść i słomiane wiechy. W świetle padającym
    // od tyłu rośnie przepuszczalność końcówek, nadal pod cieniem budynków.
    const slonce = niebo?.U.uKierSlonca ?? vec3(0, 0, 1);
    const podSlonce = max(dot(normalize(vec3(xy, 0).sub(cameraPosition)), slonce), 0);
    const blask = podSlonce.pow(4).mul(h2).mul(1.9);
    const baza = mix(vec3(0.026, 0.086, 0.023), vec3(0.172, 0.155, 0.042), sucha);
    const barwa = mix(baza, alb.rgb, koszona.oneMinus().mul(0.24));
    const koniec = mix(barwa, vec3(0.38, 0.272, 0.11), lisc.w);
    const jas = h.mul(1.35).add(0.34).add(blask).mul(lisc.z).mul(sila.mul(0.21).add(0.91));
    const blisko = koniec.mul(jas).mul(mix(vec3(0.64, 0.78, 0.78), vec3(1.32, 1.13, 0.86), h));
    // Poniżej piksela ciemna nasada miga na tle darni. Uśredniamy światło
    // całej kępy i prostujemy normalną ku powierzchni łąki.
    const kepa = alb.rgb.mul(mix(vec3(0.44, 0.68, 0.38), vec3(1.12, 0.94, 0.53), sucha))
      .mul(h.mul(0.72).add(0.76)).mul(sila.mul(0.29).add(0.86));
    const filtr = smoothstep(48, 204, d.mul(zasieg)).mul(koszona.oneMinus()).mul(0.89);
    kolor.assign(mix(blisko, kepa, filtr));
    normalna.assign(cameraViewMatrix.mul(vec4(pochylenie.mul(mix(0.62, 0.16, filtr)), 1, 0)).xyz);
    return vec3(p, z);
  })();
  m.normalNode = normalize(normalna);
  m.colorNode = kolor;
  m.emissiveNode = kolor.mul(vec3(0.16, 0.19, 0.23)).mul(niebo?.U.uDzien ?? float(1));
  const mesh = new THREE.Mesh(geometriaTrawy(), m);
  mesh.name = m.name;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const dzialki = new Map();
  const klatka = oknoTrawy(mesh, okno.value, maska, U, dzialki, oko.value);
  return { mesh, darn, klatka, dzialki };
}

// Trzy siatki źdźbeł i dwa rzadsze pierścienie kęp w jednym rysunku.
// Okno maski obejmuje najdalszy pierścień z zapasem na ruch i obrót płatu.
const BOKI = [1.22, 2.28, 4.9, 11.6, 22], ZASIEG = 27, ZASIEG_DAL = 21, OD = 0.18;
const PROMIEN = BOKI.at(-1) * ZASIEG_DAL;
const ZAPAS = BOK_MASKI / 2 - PROMIEN - BOKI.at(-1) * 1.5;
const LIMIT = 3 * (2 * ZASIEG + 3) ** 2 + 2 * (2 * ZASIEG_DAL + 3) ** 2;
function geometriaTrawy() {
  const g = new THREE.InstancedBufferGeometry();
  const pozycje = [], lisc = [], luk = [], indeks = [], los = losowanie(57177);
  for (let k = 0; k < 32; k++) {
    const cx = los() - 0.5, cy = los() - 0.5, wzrost = 0.23 + los() * 0.32;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + los(), u = Math.cos(a), v = Math.sin(a);
      const r = 0.012 + 0.116 * los(), x = cx + r * u, y = cy + r * v;
      const klos = i === 0 && los() < 0.22;
      const wys = wzrost * (klos ? 1.62 : 0.55 + 0.62 * los());
      const jas = 0.69 + 0.56 * los(), kat = klos ? 0.18 : 0.22 + 0.46 * los();
      const szer = (klos ? 0.004 : 0.009 + 0.012 * los()) / kat;
      const w = (h, s, zloty = 0) => {
        pozycje.push(x, y, h);
        lisc.push(szer * s, wys, jas, zloty);
        luk.push(u * kat, v * kat);
      };
      let n = pozycje.length / 3;
      w(0, -1); w(0, 1);
      w(0.51, -0.69); w(0.51, 0.69);
      indeks.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
      if (klos) {
        w(0.78, -0.78); w(0.78, 0.78);
        w(0.9, -2.1, 1); w(0.9, 2.1, 1);
        indeks.push(n + 2, n + 3, n + 4, n + 4, n + 3, n + 5);
        indeks.push(n + 4, n + 5, n + 6, n + 6, n + 5, n + 7);
        n += 4;
      }
      w(1, 0, klos ? 1 : 0);
      indeks.push(n + 2, n + 3, n + 4);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  g.setAttribute('lisc', new THREE.Float32BufferAttribute(lisc, 4));
  g.setAttribute('luk', new THREE.Float32BufferAttribute(luk, 2));
  g.setAttribute('plat', new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4));
  g.attributes.plat.setXYZW(0, 0, 0, BOKI[0], 0);
  g.setIndex(indeks);
  g.instanceCount = 1; // obie kamery kompilują materiał pod kurtyną
  return g;
}

function oknoTrawy(mesh, okno, maska, U, dzialki, oko) {
  const g = mesh.geometry, plat = g.attributes.plat, dane = plat.array;
  const frustum = new THREE.Frustum(), mac = new THREE.Matrix4(), poprzednia = new THREE.Matrix4(), kula = new THREE.Sphere();
  let rewizja = -1;
  return (kam, grunt, rozgrzewka, widok) => {
    if (rozgrzewka) { mesh.visible = true; return; }
    // Kamera gry ma umowną wysokość. Dobieramy rozmiar kęp ze skali rzutu.
    if (kam.isPerspectiveCamera) oko.copy(kam.position);
    else if (widok) oko.set(widok.x, widok.y, 460 / widok.zoom);
    else oko.set(0, 0, PROMIEN);
    const { x, y, z } = oko;
    if (!U.uTeren.value || z >= PROMIEN) {
      mesh.visible = false;
      return;
    }
    if (rewizja !== grunt.rewizja || Math.abs(x - okno.x - BOK_MASKI / 2) > ZAPAS || Math.abs(y - okno.y - BOK_MASKI / 2) > ZAPAS) {
      okno.set(Math.round(x / 3) * 3 - BOK_MASKI / 2, Math.round(y / 3) * 3 - BOK_MASKI / 2);
      rzutGruntu(maska.image.data, grunt.siatki, okno.x, okno.y, dzialki);
      maska.needsUpdate = true;
      rewizja = grunt.rewizja;
    }
    mac.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse);
    if (mac.equals(poprzednia)) { mesh.visible = g.instanceCount > 0; return; }
    poprzednia.copy(mac);
    frustum.setFromProjectionMatrix(mac, THREE.WebGPUCoordinateSystem);
    let n = 0;
    for (let k = 0; k < BOKI.length; k++) {
      const bok = BOKI[k], zakres = k < 3 ? ZASIEG : ZASIEG_DAL, r = bok * zakres;
      if (z >= r) continue;
      const ix = Math.floor(x / bok), iy = Math.floor(y / bok);
      const h = Math.sqrt(r * r - z * z) + bok;
      kula.radius = bok + 1.4;
      const wew2 = k < 3 ? 0 : (r * OD - bok) ** 2 - z * z;
      for (let j = iy - zakres - 1; j <= iy + zakres + 1; j++) {
        const cy = (j + 0.5) * bok, dy = cy - y;
        for (let i = ix - zakres - 1; i <= ix + zakres + 1; i++) {
          const cx = (i + 0.5) * bok, dx = cx - x;
          if (dx * dx + dy * dy > h * h || dx * dx + dy * dy < wew2) continue;
          kula.center.set(cx, cy, 0.4);
          if (!frustum.intersectsSphere(kula)) continue;
          const hash = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ k;
          const a = Math.imul(hash ^ (hash >>> 13), 0x85ebca6b) * (Math.PI / 2147483648);
          dane[n++] = cx; dane[n++] = cy;
          dane[n++] = Math.cos(a) * bok; dane[n++] = Math.sin(a) * bok;
        }
      }
    }
    g.instanceCount = n / 4;
    mesh.visible = n > 0;
    zbierzZakres(plat, 0, n);
  };
}
