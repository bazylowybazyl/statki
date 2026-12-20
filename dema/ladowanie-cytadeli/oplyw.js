// Gaz wokół Iglicy. Wzdłuż linii prądu układamy wydłużone elementy o gęstości
// Gaussa. W pikselu całkujemy każdy z nich wzdłuż promienia kamery. Jeden
// rysunek, stała geometria w metrach, ruch i rozszerzanie śladu w wierzchołku.
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, uniformArray, varyingProperty, attribute, float, int, vec3, vec4,
  positionGeometry, modelViewMatrix, cameraProjectionMatrix, texture3D,
  abs, cross, dot, fract, length, normalize, sqrt, inverseSqrt, exp, log, mix, step, smoothstep, max, min
} from 'three/tsl';
import { wagaTunelu } from './tunel.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';

const TAU = Math.PI * 2;
const glebokoscLuku = ({ r, p }) => 0.41 * r - p[2];

// Klapa zwęża się przy końcu. Narożniki ramki wystają poza płat, dlatego
// raz przy wczytaniu znajdujemy oba skrajne wierzchołki krawędzi spływu.
function koncowki({ wezel, koniec }) {
  const odwrotna = wezel.matrixWorld.clone().invert();
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  const lewy = koniec.clone(), prawy = koniec.clone();
  lewy.x = -Math.abs(koniec.x);
  prawy.x = Math.abs(koniec.x);
  let l = -Infinity, r = -Infinity;
  wezel.traverse(o => {
    if (!o.isMesh) return;
    m.multiplyMatrices(odwrotna, o.matrixWorld);
    const a = o.geometry.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).applyMatrix4(m);
      const x = p.x * 0.4;
      if (p.z - x > l) { l = p.z - x; lewy.copy(p); }
      if (p.z + x > r) { r = p.z + x; prawy.copy(p); }
    }
  });
  return { wezel, lewy, prawy };
}

function poleGazu(model, liczbaKlap) {
  const { bok, sciecie } = model.M.podstawa;
  const miejsca = [], osie = [], gaz = [], barwy = [];
  function promien(x, y) {
    const a = Math.abs(x), b = Math.abs(y);
    return Math.min(0.5 * bok / Math.max(a, b), (bok - sciecie) / (a + b));
  }
  function dodaj(x, y, z, klapa, dx, dy, dz, szer, dl, plazma, para, zar, wir, rozpad, tempo = 0) {
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    miejsca.push(x, y, z, klapa);
    osie.push(dx / l, dy / l, dz / l, szer);
    gaz.push(dl, plazma, para, wir);
    barwy.push(zar, rozpad, tempo);
  }

  // Oderwany łuk sprężonego gazu. Okrągły obszar spiętrzenia rozszerza się
  // do ośmiokątnego obrysu podstawy, po czym struga skręca za jej krawędź.
  const dol = -glebokoscLuku(model.dysze.oslona), za = 60;
  for (const halo of [true, false]) {
    const n = halo ? 10 : 30;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, f = 1 - (1 - t) ** 2.45;
      const z = dol + (za - dol) * t * t, dz = 2 * t * (za - dol);
      const m = Math.max(4, Math.ceil(TAU * f * bok * 0.62 / (halo ? 23 : 8)));
      for (let j = 0; j < m; j++) {
        const a = TAU * (j + i * 0.382) / m, x = Math.cos(a), y = Math.sin(a);
        const brzeg = 1.14 * promien(x, y);
        const r = f * (0.57 * bok + (brzeg - 0.57 * bok) * f);
        const dr = 2.45 * (1 - t) ** 1.45 * (0.57 * bok + 2 * (brzeg - 0.57 * bok) * f);
        const dl = Math.sqrt(dr * dr + dz * dz) / n;
        const bokLuku = THREE.MathUtils.smoothstep(t, 0.59, 0.99);
        const zar = 0.99 - 0.32 * t - 0.30 * bokLuku;
        if (halo) {
          dodaj(r * x, r * y, z, 0, dr * x, dr * y, dz, 21, 28, 0.044, 0.012, zar * 0.39, 9, 0.34);
        } else {
          dodaj(r * x, r * y, z, 0, dr * x, dr * y, dz, 5, Math.max(dl * 0.83, 6),
            0.49 - 0.22 * t - 0.11 * bokLuku, 0.046, zar,
            3 + 6 * t + 12 * bokLuku, 0.26 * t + 0.42 * bokLuku);
        }
      }
    }
  }

  // Warstwa ścinania na granicy śladu i zewnętrznego strumienia.
  // Zmienne odstępy wzdłuż śladu. Przy narożach silniejsze pasma wirowe.
  const pasma = 121;
  for (let j = 0; j < pasma; j++) {
    const a = TAU * (j + Math.sin(j * 14.72) * 0.28) / pasma;
    const x = Math.cos(a), y = Math.sin(a), R = promien(x, y);
    const rog = (R / bok - 0.5) * 8;
    const rdzen = Math.sin(j * 24.7 + 0.463 * j * j) > 0.64;
    for (let i = 0; i < 37; i++) {
      const u = (i + 0.5 + 0.4 * Math.sin(55 * j)) / 37;
      const s = 300 * u + 680 * u * u;
      const r = R * (1.14 + 0.11 * (1 - Math.exp(-s / 88)) - 0.36 * u) + (rdzen ? 9 : 0);
      const dr = R * (0.11 / 88 * Math.exp(-s / 88) - 0.36 / (300 + 1360 * u));
      const w = (1 - u) ** 1.6 * (1 + 0.42 * rog);
      const szer = rdzen ? 2.2 + 4.8 * u : 5.7 + 9 * u;
      dodaj(r * x, r * y, za + s, 0, x * dr, y * dr, 1, szer, 11 + 42 * u,
        w * (rdzen ? 0.31 : 0.115), w * (rdzen ? 0.078 : 0.014),
        (rdzen ? 0.56 : 0.34) * (1 - u), 22 + 138 * u, 0.74 + 0.26 * u);
    }
  }

  // Cieńsze, krótsze języki rozgrzanego gazu na styku warstw. Porywane
  // przez wiry odrywają się od łuku w różnych miejscach i pod różnym kątem.
  for (let j = 0; j < 81; j++) {
    const a = j * 2.399963 + 0.072 * Math.sin(j * 3.64);
    const x = Math.cos(a), y = Math.sin(a), R = promien(x, y);
    const dl = 385 + 174 * Math.sin(2.84 * j);
    const start = 46 + 38 * Math.sin(4.53 * j);
    const brzeg = 1.105 * R + 10 * Math.sin(5.33 * j);
    const skos = 0.072 * Math.sin(3.92 * j);
    const zar = 0.69 + 0.087 * Math.cos(1.37 * j);
    for (let i = 0; i < 38; i++) {
      const u = i / 38, s = dl * u;
      const rozwarcie = Math.exp(-s / 69);
      const r = brzeg + 18 * (1 - rozwarcie) + s * skos;
      const dr = skos + (18 / 69) * rozwarcie;
      const w = THREE.MathUtils.smoothstep(u, 0, 0.14) * (1 - u) ** 1.6;
      dodaj(r * x, r * y, start + s, 0, x * dr, y * dr, 1, 1.34 + 1.95 * u, dl / 43,
        w * 0.31, w * 0.014, zar - 0.37 * u, 24 + u * 44, 0.96);
    }
  }

  // Szybkie włókna plazmy. Każde ma własną fazę i pęd wzdłuż śladu,
  // zanika przed końcem toru i wraca do warstwy ścinania pod osłoną.
  for (let j = 0; j < 420; j++) {
    const a = j * 2.399963, x = Math.cos(a), y = Math.sin(a);
    const r = promien(x, y) * (1.15 + 0.076 * Math.sin(j * 7.42));
    const k = 0.5 + 0.5 * Math.sin(j * 17.45);
    dodaj(x * r, y * r, (j * 337.31) % 830, 0, x * 0.047, y * 0.047, 1,
      0.85 + k * 1.65, 14 + k * 24, 0.51, 0, 0.91, 29, 0.28, 0.75 + k * 0.55);
  }

  // Para z obu końców każdej rozłożonej klapy. Jądro wiru i szersza
  // otulina obracają się za krawędzią, skręt przeciwstawny w parze.
  for (let k = 1; k <= liczbaKlap * 2; k++) {
    const znak = k % 2 ? 1 : -1;
    for (let i = 0; i < 42; i++) {
      const u = i / 42, z = 240 * u + 620 * u * u;
      const a = k * 3.9 + znak * u * 13, r = u * 13;
      const x = Math.cos(a), y = Math.sin(a);
      for (const jadro of [false, true]) {
        dodaj(x * r, y * r, z, k, -znak * y * u * 0.17, znak * x * u * 0.17, 1,
          (jadro ? 2.1 : 7) * (1 + u * 2.9), 8 + 30 * u, 0,
          (jadro ? 0.38 : 0.073) * (1 - u) ** 1.65, 0, 1 + 95 * u, 0.19 + 0.81 * u);
      }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  for (const [nazwa, dane, ile] of [
    ['gPunkt', miejsca, 4], ['gOs', osie, 4], ['gGaz', gaz, 4], ['gBarwa', barwy, 3]
  ]) g.setAttribute(nazwa, new THREE.InstancedBufferAttribute(new Float32Array(dane), ile));
  g.instanceCount = miejsca.length / 4;
  return g;
}

function materialGazu(przeplyw, moce, konce, tunel, jony) {
  const szum = cloudNoiseTexture();
  const vPromien = varyingProperty('vec3', 'vGazPromien');
  const vSrodek = varyingProperty('vec3', 'vGazSrodek');
  const vOs = varyingProperty('vec4', 'vGazOs');
  const vGaz = varyingProperty('vec4', 'vGazBarwa');
  const m = new THREE.MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    side: THREE.DoubleSide, forceSinglePass: true
  });
  m.vertexNode = Fn(() => {
    const punkt = attribute('gPunkt', 'vec4'), os = attribute('gOs', 'vec4');
    const gaz = attribute('gGaz', 'vec4'), barwa = attribute('gBarwa', 'vec3');
    const klapa = step(0.5, punkt.w);
    const xz = przeplyw.x, droga = przeplyw.y;
    const wlokno = step(0.01, barwa.z);
    const wiek = fract(punkt.z.add(droga.mul(barwa.z)).div(830)).toVar();
    const z = mix(punkt.z, wiek.mul(830).add(12), wlokno);
    const p = vec3(punkt.xy.mul(wiek.mul(wlokno).mul(0.12).add(1)), z)
      .add(konce.element(int(punkt.w))).toVar();
    // Dolną część łuku przeskaluj od płaszczyzny osłony. Próbkuj gaz
    // już w miejscu przesuniętej fali, także przy zmianie kąta natarcia.
    const skalaZ = mix(przeplyw.z, 1, smoothstep(-3, 5, p.z)).toVar();
    const korpus = vec3(p.x.add(xz.mul(max(z, 0))), p.y, p.z.mul(skalaZ)).toVar();
    const waga = tunel ? wagaTunelu(korpus).toVar() : float(0);
    const pole = tunel ? tunel.gaz(korpus).mul(waga).toVar() : vec4(0);
    const sklad = tunel ? tunel.sklad(korpus).mul(waga).toVar() : vec4(0);
    const vLokalna = tunel ? tunel.ruch(korpus).xyz.sub(tunel.strumien).mul(waga).toVar() : vec3(0);

    // Transport zaburzeń wzdłuż opływu. Szum jest zakotwiczony w bryle
    // gazu i pozostaje w miejscu podczas swobodnego obrotu kamery.
    const uvw = p.sub(pole.xyz.mul(2.8)).mul(vec3(0.0026, 0.0026, 0.00094)).toVar();
    const n = texture3D(szum, uvw.sub(vec3(0, 0, droga.mul(0.00082))), float(0)).toVar();
    const f = texture3D(szum, uvw.mul(2.33).sub(vec3(0, 0, droga.mul(0.00221))), float(0)).toVar();
    const v = texture3D(szum, uvw.mul(vec3(5.2, 5.2, 3.75)).sub(vec3(0, 0, droga.mul(0.00318))), float(0)).toVar();
    const wir = n.rga.sub(0.5).add(f.agr.sub(0.5).mul(0.63)).add(v.arg.sub(0.5).mul(0.27))
      .mul(gaz.w).mul(0.76).toVar();
    const wzor = n.r.mul(0.49).add(f.a.mul(0.32)).add(v.g.mul(0.19));
    const gestosc = mix(1, smoothstep(0.46, 0.61, wzor).mul(2.4), barwa.y)
      .mul(mix(1, smoothstep(0, 0.085, wiek).mul(smoothstep(0.19, 1, wiek).oneMinus()), wlokno)).toVar();
    const czolo = float(1).sub(smoothstep(-30, 70, p.z));
    const unoszenie = pole.xyz.mul(vec3(3.2, 3.2, 1.6)).mul(czolo.oneMinus())
      .mul(smoothstep(80, 320, p.z).mul(0.62).add(1)).toVar();
    const pos = korpus.add(wir).add(unoszenie).toVar();
    const styczna = normalize(os.xyz.mul(vec3(1, 1, skalaZ)).add(vec3(xz.mul(os.z), 0, 0))
      .add(wir.mul(0.003)).add(vLokalna.clamp(-1, 1).mul(0.28))).toVar();

    // Węzeł modelu może też zamieniać metry w jednostki sceny planety.
    const c = modelViewMatrix.mul(vec4(pos, 1)).xyz.toVar();
    const a = modelViewMatrix.mul(vec4(styczna, 0)).xyz.toVar();
    const skala = max(length(a), 1e-8).toVar();
    const kier = a.div(skala).toVar();
    const oko = c.div(max(length(c), 1e-7)).toVar();
    const pop = cross(oko, kier).toVar();
    const zapas = mix(vec3(1, 0, 0), vec3(0, 1, 0), step(0.8, abs(oko.x)));
    const bok = normalize(mix(cross(oko, zapas), pop, step(1e-7, dot(pop, pop)))).toVar();
    const szer = os.w.mul(skala).toVar();
    const rozciagniecie = mix(1, smoothstep(0, 0.16, wiek).mul(0.80).add(0.20), wlokno);
    const dlugosc = gaz.x.mul(rozciagniecie).toVar(), dl = dlugosc.mul(skala).toVar();
    const podluzny = sqrt(mix(szer.mul(szer), dl.mul(dl), dot(pop, pop).saturate())).toVar();
    const nacisk = float(1).sub(xz.mul(p.x).mul(0.013)).clamp(0.5, 1.5);
    const goracy = gaz.y.mul(moce.x).mul(nacisk)
      .mul(float(1).sub(waga.mul(0.26)).add(pole.w.mul(0.69))).toVar();
    const para = gaz.z.mul(mix(moce.y, moce.z, klapa)).toVar();
    const suma = goracy.add(para).toVar();
    const tau = suma.mul(gestosc).toVar();
    // Ogranicz prostokąt do miejsca, gdzie całka przekracza 1/512. Przy
    // pustym strumieniu wszystkie wierzchołki trafiają w jeden punkt.
    const szczyt = tau.mul(dl).div(podluzny);
    const zasieg = sqrt(log(max(1, szczyt.mul(512))).mul(2).min(9));
    const pad = zasieg.mul(min(1.5, dl.mul(2).div(max(length(c), 1e-6)).add(1)));
    const promien = c.add(bok.mul(szer.mul(positionGeometry.x)).add(
      cross(bok, oko).mul(podluzny.mul(positionGeometry.y))).mul(pad)).toVar();
    const splaszczenie = os.w.div(dlugosc).sub(1).toVar();
    vOs.assign(vec4(kier, splaszczenie));
    vSrodek.assign(c.add(kier.mul(dot(c, kier).mul(splaszczenie))).div(szer));
    vPromien.assign(promien);

    const cieplo = barwa.x.add(n.g.sub(0.5).mul(0.35)).add(v.r.sub(0.5).mul(0.37))
      .add(moce.w).add(pole.w.mul(0.14)).add(sklad.x.mul(0.000035))
      .sub(wlokno.mul(wiek).mul(0.55)).saturate().toVar();
    const ogien = mix(vec3(0.94, 0.033, 0.008), vec3(3.8, 0.24, 0.018),
      smoothstep(0.14, 0.65, cieplo));
    const zar = mix(ogien, vec3(6, 2.04, 1.16), smoothstep(0.63, 0.94, cieplo));
    // Wąskie czoło bywa cieńsze od komórki. Na osi używamy wtedy
    // wyniku fali, dalej emisji i stygnącej poświaty porwanych przez wiry.
    const front = smoothstep(12, 110, z).oneMinus().mul(jony);
    const warstwa = max(sklad.w.mul(0.77), smoothstep(20, 350, sklad.y)).toVar();
    const pasma = wlokno.mul(wiek.oneMinus()).mul(jony).mul(0.72);
    const emisja = max(front, max(warstwa, pasma)).mul(nacisk).saturate().toVar();
    const jon = mix(vec3(0.27, 0.28, 1.94), vec3(0.25, 0.85, 4.2), smoothstep(0.27, 0.71, cieplo));
    const bialy = mix(zar, vec3(4.5, 1.9, 0.88), smoothstep(0.02, 0.78, emisja));
    const plazma = mix(bialy, mix(jon, vec3(2.5, 3.9, 6), smoothstep(0.79, 1, cieplo)),
      smoothstep(0.42, 0.96, emisja));
    const rgb = mix(vec3(0.76, 1.03, 1.36), plazma, goracy.div(max(suma, 0.00001)));
    vGaz.assign(vec4(linearDoSrgb(acesGry(rgb)).mul(1.16), tau));
    return cameraProjectionMatrix.mul(vec4(promien, 1));
  })();
  m.fragmentNode = Fn(() => {
    // Po ściśnięciu osi długiej elipsoida staje się kulą. Iloczyn wektorowy
    // daje odległość środka od promienia w jednostkach odchylenia. Odwrotność
    // długości ściśniętego kierunku koryguje drogę przez gaz przy widoku z góry.
    const d = normalize(vPromien).toVar();
    const r = d.add(vOs.xyz.mul(dot(vOs.xyz, d).mul(vOs.w))).toVar();
    const droga = inverseSqrt(max(1e-6, dot(r, r))).toVar();
    const odstep = cross(r, vSrodek).mul(droga).toVar();
    const d2 = dot(odstep, odstep).toVar();
    const tau = vGaz.w.mul(droga).mul(exp(d2.mul(-0.5))).mul(smoothstep(6, 9, d2).oneMinus());
    return vec4(vGaz.xyz, exp(tau.negate()).oneMinus());
  })();
  return m;
}

export function utworzOplyw(model, tunel) {
  const grupa = new THREE.Group();
  grupa.name = 'Opływ Cytadeli';
  grupa.visible = false;
  const klapy = model.koncowkiKlap().map(koncowki);
  const punkty = Array.from({ length: 1 + 2 * klapy.length }, () => new THREE.Vector3());
  const konce = uniformArray(punkty, 'vec3');
  const przeplyw = uniform(new THREE.Vector3()), moce = uniform(new THREE.Vector4(0, 0, 0, 0));
  const jony = uniform(0);
  const wzorzec = glebokoscLuku(model.dysze.oslona);
  const gaz = new THREE.Mesh(poleGazu(model, klapy.length), materialGazu(przeplyw, moce, konce, tunel, jony));
  gaz.name = 'Łuk uderzeniowy, plazma i wiry końcowe';
  gaz.frustumCulled = false;
  gaz.renderOrder = 20;
  grupa.add(gaz);
  const odwrotna = new THREE.Matrix4(), lokalna = new THREE.Matrix4();

  function ustaw(s, czas) {
    grupa.visible = s.q > 0 && (s.plazma > 0.0001 || s.smugi > 0.0001);
    if (!grupa.visible && !tunel) return;
    // Prędkość powietrza w lokalnym układzie osłony. +Z biegnie ku koronie.
    const sin = Math.sin(s.pochylenie), cos = Math.cos(s.pochylenie);
    const xz = -(s.vd * cos + s.vh * sin) / Math.max(1, s.vd * sin - s.vh * cos);
    const fala = THREE.MathUtils.smoothstep(s.mach, 0.85, 1.3);
    przeplyw.value.set(xz, s.drogaGazu, THREE.MathUtils.lerp(1, s.odstepFali / wzorzec, fala));
    jony.value = THREE.MathUtils.smoothstep(Math.log10(1 + s.elektrony), 18, 20.1);
    moce.value.set(s.plazma, s.smugi * (1 - s.plazma) * (0.1 + 0.9 * fala),
      s.smugi * s.klapy, Math.min(1, (s.tempFali - s.temp) / 6100) * 0.16 - 0.15);
    if (s.klapy > 0 || tunel) {
      model.grupa.updateWorldMatrix(true, false);
      odwrotna.copy(model.grupa.matrixWorld).invert();
      for (let i = 0; i < klapy.length; i++) {
        const { wezel, lewy, prawy } = klapy[i];
        wezel.updateWorldMatrix(true, false);
        lokalna.multiplyMatrices(odwrotna, wezel.matrixWorld);
        punkty[2 * i + 1].copy(lewy).applyMatrix4(lokalna);
        punkty[2 * i + 2].copy(prawy).applyMatrix4(lokalna);
      }
    }
    tunel?.ustaw(s, czas, xz, s.odstepFali, punkty);
  }
  function rozgrzewka() {
    const stan = grupa.visible;
    grupa.visible = true;
    return () => { grupa.visible = stan; };
  }
  return { grupa, ustaw, rozgrzewka };
}
