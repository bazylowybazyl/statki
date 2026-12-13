import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, cos, dot, exp, float,
  floor, fract, ivec2, ivec3, length, max, min, mix, normalize, positionGeometry, pow, reflect,
  sin, smoothstep, sqrt, texture3D, textureLoad, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { acesGry } from '../../src/3d/tsl/kolorGry.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';
import { chmury3D, cienChmur, POGODA } from './chmury.js';
import { BRZEG, N, SKALE, TAU, fract as ulamek, pierscienie, zasieg } from './pole.js';

const jedenMinus = x => float(1).sub(x);
const sat = x => clamp(x, 0, 1);
const moc = (x, n) => pow(sat(x), n);
const wektor = () => uniform(new THREE.Vector3());

function tekstury(p) {
  const pola = new THREE.DataTexture(p.mapa, p.w, p.h, THREE.RGBAFormat, THREE.FloatType);
  const odcinki = new THREE.DataTexture(p.rzeki, p.w, p.h);
  const szum = new THREE.Data3DTexture(p.noise, N, N, N);
  szum.format = THREE.RGBAFormat;
  for (const t of [pola, odcinki, szum]) t.needsUpdate = true;
  return { pola, odcinki, szum, chmury: cloudNoiseTexture() };
}

function odlegloscRzeki(tex, xy, adres) {
  const cell = floor(xy.add(0.5)).toVar();
  const brzeg = float(1).toVar();
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const start = cell.add(vec2(a, b));
    const kod = floor(textureLoad(tex, adres(start)).mul(255).add(0.5)).toVar();
    const dir = kod.xy.sub(1), od = xy.sub(start);
    const t = sat(dot(od, dir).div(max(dot(dir, dir), 1))).toVar();
    const koniec = floor(kod.w.div(16));
    const styczna = mix(kod.w.sub(koniec.mul(16)).sub(7), float(7).sub(koniec), t).div(7);
    const luk = styczna.add(sin(t.mul(TAU)).mul(0.2)).mul(t).mul(jedenMinus(t));
    const delta = od.sub(dir.mul(t)).add(vec2(dir.y, dir.x.negate()).mul(luk));
    brzeg.assign(min(brzeg, kod.z.greaterThan(0).select(length(delta).sub(kod.z.mul(0.001)), 1)));
  }
  return brzeg;
}

// Szum na kierunku globu, bez szwów południka i biegunów. Pochodne interpolacji
// dają normalną nawet wtedy, gdy trójkąt blisko obiektywu pokrywa wiele pikseli.
function oktawa(tex, wsp) {
  const c = floor(wsp).toVar(), f = fract(wsp).toVar();
  const t = f.mul(f).mul(vec3(3).sub(f.mul(2))).toVar();
  const sciana = dz => texture3D(tex, ivec3(c.add(vec3(0, 0, dz))).bitAnd(ivec3(N - 1))).setSampler(false).toVar();
  const a = sciana(0), b = sciana(1);
  const v = mix(a, b, t.z).toVar();
  const interp = w => mix(mix(w.x, w.y, t.x), mix(w.z, w.w, t.x), t.y);
  const pochodna = vec3(mix(v.y.sub(v.x), v.w.sub(v.z), t.y),
    mix(v.z.sub(v.x), v.w.sub(v.y), t.x), interp(b.sub(a))).mul(f).mul(jedenMinus(f)).mul(6);
  return vec4(pochodna, interp(v)).toVar();
}

function grunt(p, tex, u, v) {
  const R = p.R;
  return Fn(() => {
    const geo = positionGeometry;
    const odleglosc = exp(geo.z.mul(u.log)).sub(1).mul(u.start).toVar();
    const kat = odleglosc.div(R);
    // R*(cos(kąt)-1) wprost zerowałoby krzywiznę w promieniu ponad kilometra.
    const z = sin(kat.mul(0.5)).pow2().mul(-2 * R);
    const lokalne = vec3(geo.xy.mul(sin(kat).mul(R)), z).toVar();
    const przes = u.E.mul(lokalne.x).add(u.N.mul(lokalne.y)).add(u.Z.mul(lokalne.z)).toVar();
    const dir = u.Z.add(przes.div(R)).toVar();
    const lon = atan(dir.z, dir.x.negate().add(1e-12)), lat = atan(dir.y, length(dir.xz));
    const geoXY = vec2(lon.div(TAU), lat.div(Math.PI).add(0.5)).mul(vec2(p.w, p.h)).sub(0.5);
    // Lokalna różnica współrzędnych (w komórkach). Blisko stóp omijamy odejmowanie
    // niemal równych kątów w f32. Na biegunach zostaje dokładny rzut sferyczny.
    const xy0 = u.cell.xy;
    const krok = Math.PI * R / p.h;
    const dxy = lokalne.xy.div(vec2(u.cell.z, 1).mul(krok));
    const geoDelta = geoXY.sub(floor(xy0));
    const delta = vec2(geoDelta.x.sub(floor(geoDelta.x.div(p.w).add(0.5)).mul(p.w)), geoDelta.y);
    const xy = mix(fract(xy0).add(dxy), delta,
      smoothstep(u.cell.z.mul(600), u.cell.z.mul(1800), odleglosc)).toVar();
    const adres = a => {
      const c = a.add(floor(xy0));
      return ivec2(c.x.sub(floor(c.x.div(p.w)).mul(p.w)), clamp(c.y, 0, p.h - 1));
    };
    const ij = floor(xy).toVar(), f = fract(xy).toVar();
    const czytaj = (x, y) => textureLoad(tex.pola, adres(ij.add(vec2(x, y)))).toVar();
    const a = czytaj(0, 0), b = czytaj(1, 0), c = czytaj(0, 1), d = czytaj(1, 1);
    const pole = mix(mix(a, b, f.x), mix(c, d, f.x), f.y).toVar();
    const rzeka = odlegloscRzeki(tex.odcinki, xy, adres);
    const brzeg = smoothstep(0, BRZEG, rzeka).toVar();
    const jakosc = max(odleglosc, u.wys).toVar();
    const amplituda = pole.w.mul(smoothstep(-90, 430, pole.x)).mul(brzeg.mul(0.9).add(0.1)).toVar();
    const relief = float(0).toVar(), nachylenie = vec3(0).toVar();
    for (let i = 0; i < SKALE.length; i++) {
      const l = SKALE[i];
      const n = oktawa(tex.szum, u.faza[i].add(przes.div(l)));
      const w = jedenMinus(smoothstep(l * 26, l * 100, jakosc)).mul(0.19 * l ** 0.94);
      const grzbiet = n.w.mul(2).sub(1);
      relief.addAssign(float(0.28).sub(abs(grzbiet)).mul(w));
      nachylenie.addAssign(n.xyz.mul(w).mul(-2 / l).mul(clamp(grzbiet.mul(12), -1, 1)));
    }
    const h = pole.x.add(relief.mul(amplituda)).sub(jedenMinus(brzeg).mul(24)).toVar();
    const dx = mix(b.x.sub(a.x), d.x.sub(c.x), f.y).div(krok);
    const dy = mix(c.x.sub(a.x), d.x.sub(b.x), f.x).div(krok);
    const n0 = lokalne.div(R).add(vec3(0, 0, 1));
    const spadek = vec3(dot(nachylenie, u.E), dot(nachylenie, u.N), dot(nachylenie, u.Z))
      .mul(amplituda).add(vec3(dx, dy, 0));
    v.warunki.assign(vec4(h, pole.yz, rzeka));
    v.norm.assign(normalize(n0.sub(spadek.sub(n0.mul(dot(n0, spadek))))));
    v.delta.assign(przes);
    const pos = lokalne.add(n0.mul(max(0, h))).sub(vec3(0, 0, u.baza));
    v.pos.assign(pos);
    return pos;
  })();
}

function atmosfera(ray, u) {
  const s = dot(ray, u.sun);
  const blask = moc(s, 7).mul(0.55).add(moc(s, 90).mul(0.4));
  const zenit = mix(vec3(0.38, 0.60, 0.89), vec3(0.012, 0.083, 0.29), pow(sat(ray.z), 0.31));
  const zachod = jedenMinus(smoothstep(-0.035, 0.31, u.sun.z)).mul(jedenMinus(smoothstep(0, 0.63, ray.z)));
  const niebo = mix(zenit, vec3(0.94, 0.34, 0.13), zachod);
  const noc = mix(vec3(0.011, 0.023, 0.055), vec3(0.001, 0.003, 0.009), sat(ray.z));
  return mix(noc, niebo.add(vec3(1.3, 0.71, 0.31).mul(blask)), smoothstep(-0.25, 0.24, u.sun.z));
}

function krajobraz(p, tex, u, v) {
  return Fn(() => {
    const h = v.warunki.x, temp = v.warunki.y, wilg = v.warunki.z, rzeka = v.warunki.w;
    const droga = v.pos.sub(vec3(0, 0, u.wys)).toVar(), dystans = length(droga).toVar();
    const ray = normalize(droga), dir = u.Z.add(v.delta.div(p.R)).toVar();
    const pion = normalize(vec3(dot(dir, u.E), dot(dir, u.N), dot(dir, u.Z))).toVar();
    const slonce = dot(pion, u.sun), dzien = smoothstep(-0.14, 0.18, slonce);
    const atlas = (i, skala, ruch = 0) => {
      const q = u.faza[i].add(v.delta.div(SKALE[i])).div(N).mul(skala);
      return texture3D(tex.chmury, q.add(vec3(ruch, 0, 0)), float(0)).toVar();
    };
    const region = atlas(0, 2), pole = atlas(4, 3), skala = atlas(8, 3);
    const zwir = atlas(12, 9), pyl = atlas(13, 64);
    const detal = (n, l) => mix(0.5, n, jedenMinus(smoothstep(l * 80, l * 380, dystans)));
    const plamy = region.a.sub(0.5).mul(0.55).add(detal(pole.r, 500).sub(0.47).mul(0.52))
      .add(detal(skala.a, 46).sub(0.5).mul(0.28));
    const mikro = detal(skala.g, 20).sub(0.5).mul(0.8).add(detal(zwir.g, 1.4).sub(0.5))
      .add(detal(pyl.b, 0.1).sub(0.5).mul(0.86)).toVar();
    const szorstkosc = mikro.mul(0.12).add(plamy).toVar();
    // Drobniejsze nierówności w świetle. Wygaszenie pasm wraz z odległością zapobiega
    // migotaniu śniegu na zboczach. Próbki mają te same fazy co wysokości siatki.
    const drobiny = (i, start, end) => {
      const n = oktawa(tex.szum, u.faza[i].add(v.delta.div(SKALE[i])));
      return n.xyz.mul(jedenMinus(smoothstep(start, end, dystans)));
    };
    const szlif = drobiny(5, 4000, 36000).add(drobiny(8, 320, 4200))
      .add(drobiny(11, 26, 360)).add(drobiny(13, 5, 60)).toVar();
    const nierownosci = vec3(dot(szlif, u.E), dot(szlif, u.N), dot(szlif, u.Z));
    const sila = smoothstep(0, 1500, h).mul(0.15).add(0.04);
    const normalna = normalize(v.norm.add(nierownosci.mul(sila))).toVar();
    const stok = jedenMinus(dot(normalna, pion)).toVar();
    const suchosc = jedenMinus(smoothstep(0.14, 0.52, wilg.add(szorstkosc.mul(0.55))));
    const las = mix(vec3(0.105, 0.149, 0.05), vec3(0.021, 0.085, 0.044), smoothstep(0.42, 0.85, wilg.add(plamy)));
    const step = mix(las, vec3(0.53, 0.32, 0.142), suchosc);
    const zielen = mix(vec3(0.045, 0.158, 0.055), step, smoothstep(0.005, 0.085, rzeka.add(plamy.mul(0.17))));
    const kamien = mix(vec3(0.074, 0.067, 0.062), vec3(0.275, 0.246, 0.206), sat(szorstkosc.mul(2).add(0.5)));
    const snieg = smoothstep(0.47, 0.625, min(0.72, float(0.4).sub(temp).add(h.div(6700))).sub(stok.mul(2.35)).add(szorstkosc));
    const glazy = smoothstep(0.045, 0.21, stok.add(h.div(17500)).add(szorstkosc.mul(0.26)));
    const skaly = mix(mix(zielen, kamien, glazy), vec3(0.83, 0.88, 0.97), snieg);
    const nurt = rzeka.add(pole.r.sub(0.47).mul(0.008)).add(detal(skala.a, 46).sub(0.5).mul(0.003));
    const piasek = smoothstep(1, 18, min(h, nurt.mul(15500)).add(mikro.mul(4)));
    const albedo = mix(vec3(0.48, 0.37, 0.22), skaly, piasek).mul(max(0.24, szorstkosc.mul(1.1).add(mikro.mul(0.4)).add(1)));
    const cien = cienChmur(tex, u, p.R * 0.001, dir, max(0, h).mul(0.001), slonce);
    const osw = max(0, dot(normalna, u.sun)).mul(cien).mul(1.38);
    const grunt = albedo.mul(vec3(0.097, 0.158, 0.235).add(vec3(1.17, 0.99, 0.77).mul(osw)));
    const woda = max(jedenMinus(smoothstep(-0.6, 0.2, h)), jedenMinus(smoothstep(-0.0004, 0.0004, nurt)));
    const glebia = mix(vec3(0.009, 0.175, 0.177), vec3(0.002, 0.018, 0.061),
      smoothstep(0, 325, max(h.negate(), nurt.mul(-5500))).add(plamy.mul(0.25)).clamp(0, 1));
    const fale = atlas(10, 4, u.czas.mul(0.009)).rgb.sub(0.5).mul(0.28)
      .add(atlas(12, 8, u.czas.mul(-0.06)).rgb.sub(0.5).mul(jedenMinus(smoothstep(50, 900, dystans))).mul(0.32));
    const lustro = normalize(pion.add(fale.mul(jedenMinus(smoothstep(2000, 200000, dystans)))));
    const polysk = dot(reflect(ray, lustro), u.sun);
    const fresnel = moc(dot(ray, lustro).add(1), 4);
    const plycizna = smoothstep(-3, 0, min(h, nurt.mul(17500)));
    const ocean = glebia.mul(slonce.max(0).mul(0.9).add(0.44)).mul(cien)
      .add(vec3(0.36, 0.51, 0.68).mul(fresnel)).add(vec3(1, 0.84, 0.62).mul(moc(polysk, 210)).mul(2));
    const warstwa = mix(grunt, ocean.add(vec3(0.06, 0.068, 0.045).mul(plycizna)), woda);
    const brzask = mix(vec3(0.018, 0.084, 0.195), vec3(0.26, 0.53, 1.04), moc(dot(ray, pion).add(1), 2));
    const limb = moc(dot(ray, pion).add(1), 3);
    const orbita = warstwa.mul(dzien).add(brzask.mul(limb.mul(1.1).add(0.06)).mul(dzien));
    const gestosc = mix(1 / 17500, 1 / 170000, smoothstep(0, 9300, u.wys));
    const mglawica = jedenMinus(exp(dystans.negate().mul(gestosc)));
    const dol = mix(warstwa.mul(mix(vec3(0.034, 0.067, 0.129), vec3(1), dzien)),
      atmosfera(ray, u).mul(vec3(0.62, 0.76, 0.96)), mglawica.mul(0.86));
    const ziemia = mix(dol, orbita, smoothstep(2500, 85000, u.wys));
    return acesGry(max(vec3(0), chmury3D(tex, u, p.R * 0.001, ray, dystans.mul(0.001), ziemia)));
  })();
}

function tlo(p, tex, u) {
  const mat = new THREE.MeshBasicNodeMaterial({ depthWrite: false, depthTest: true, toneMapped: false });
  const ekran = varyingProperty('vec2', 'vEkran');
  mat.vertexNode = Fn(() => {
    ekran.assign(positionGeometry.xy);
    return vec4(positionGeometry.xy, 1, 1);
  })();
  mat.colorNode = Fn(() => {
    const lokalny = cameraProjectionMatrixInverse.mul(vec4(ekran, 1, 1)).xyz;
    const ray = normalize(cameraWorldMatrix.mul(vec4(lokalny, 0)).xyz).toVar();
    const kosmos = smoothstep(4000, 95000, u.wys);
    const r = u.wys.add(u.baza).add(p.R);
    const minR = length(ray.xy).mul(r);
    const brzeg = exp(max(0, minR.sub(p.R)).mul(-1 / 46500)).mul(smoothstep(-0.01, 0.07, ray.z.negate()));
    const nad = normalize(vec3(0, 0, 1).sub(ray.mul(ray.z)).add(vec3(1e-6, 0, 0)));
    const blue = vec3(0.105, 0.4, 1.04).mul(brzeg).mul(smoothstep(-0.24, 0.27, dot(nad, u.sun)));
    const smuga = moc(dot(ray, u.sun), 1600).mul(3.5).add(smoothstep(0.99994, 0.99998, dot(ray, u.sun)).mul(40));
    const swiat = u.E.mul(ray.x).add(u.N.mul(ray.y)).add(u.Z.mul(ray.z)).toVar();
    const gw = swiat.mul(720), kom = floor(gw);
    const hash = fract(sin(dot(kom, vec3(113.5, 37.93, 93.17))).mul(43758.5));
    const gwiazdy = smoothstep(0.983, 1, hash).mul(jedenMinus(smoothstep(0.05, 0.46, length(fract(gw).sub(0.5)))));
    const czern = vec3(0.001, 0.002, 0.005).add(vec3(0.51, 0.66, 0.91).mul(gwiazdy));
    const gwiazdyNoca = gwiazdy.mul(jedenMinus(smoothstep(-0.27, -0.05, u.sun.z))).mul(smoothstep(-0.04, 0.3, ray.z));
    const niebo = mix(atmosfera(ray, u).add(gwiazdyNoca), czern.add(blue), kosmos).add(vec3(1, 0.85, 0.67).mul(smuga));
    return acesGry(chmury3D(tex, u, p.R * 0.001, ray, float(p.R * 0.01), niebo));
  })();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  // Głębia gruntu odrzuca przykryte piksele przed kosztownym marszem po niebie.
  mesh.renderOrder = 10;
  return mesh;
}

export function scenaPlanety(p) {
  const tex = tekstury(p);
  const u = { Z: wektor(), E: wektor(), N: wektor(), sun: wektor(), cell: wektor(), faza: SKALE.map(wektor),
    czas: uniform(0), wys: uniform(1), baza: uniform(0), start: uniform(1), log: uniform(1), obloki: uniform(1), pogoda: uniform(new THREE.Vector4(0, 0, 0, 0)) };
  const v = { pos: varyingProperty('vec3', 'vLok'), norm: varyingProperty('vec3', 'vNorm'),
    delta: varyingProperty('vec3', 'vDelta'), warunki: varyingProperty('vec4', 'vWarunki') };
  const { pozycje, indeks } = pierscienie(768, 384);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pozycje, 3));
  geo.setIndex(new THREE.BufferAttribute(indeks, 1));
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.positionNode = grunt(p, tex, u, v);
  mat.colorNode = krajobraz(p, tex, u, v);
  const kula = new THREE.Mesh(geo, mat);
  kula.frustumCulled = false;
  const scena = new THREE.Scene();
  scena.add(kula, tlo(p, tex, u));

  function ustaw(lon, lat, wys, s, sun, czas, chmury, typ = 0) {
    u.Z.value.set(s.x, s.y, s.z).multiplyScalar(1 / p.R);
    u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.sun.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
    u.cell.value.set(ulamek(lon / TAU) * p.w - 0.5, (lat / Math.PI + 0.5) * p.h - 0.5, Math.max(Math.cos(lat), 0.00001));
    for (let i = 0; i < SKALE.length; i++) {
      const l = N * SKALE[i];
      u.faza[i].value.set(ulamek(s.x / l) * N, ulamek(s.y / l) * N, ulamek(s.z / l) * N);
    }
    u.wys.value = wys;
    u.baza.value = s.h;
    u.start.value = wys * 0.12;
    u.log.value = Math.log1p(zasieg(p.R, wys) / u.start.value);
    u.czas.value = czas;
    u.obloki.value = chmury;
    u.pogoda.value.fromArray(POGODA[typ].wagi);
  }
  return { scena, ustaw };
}
