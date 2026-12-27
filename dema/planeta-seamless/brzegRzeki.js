// Drobny rumosz i drewno z tych samych płatów co głazy. Kotwice w double,
// przepisanie względem okna tylko przy jego odświeżeniu.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, dot, fract, length, max, mix, normalize, positionGeometry,
  smoothstep, step, texture, uv, varyingProperty, vec2, vec3
} from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { N, OSIE, SKALE, probka, smooth } from './pole.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';
import { mapaPodloza } from './podloze.js';
import { barwaProfilu, doswietl } from './profil.js';
import { geometriaPnia } from './pnieRzeki.js';

const PNIE = 128, KAMIENIE = 4096;
const atrybut = n => new THREE.InstancedBufferAttribute(new Float32Array(4 * n), 4);

// Ta sama liniowo filtrowana tekstura co atlas(4,3) i atlas(8,3) w pikselu
// gruntu. Przy brzegu pierwsza warstwa potrafi odsunąć wodę o kilkanaście
// metrów od osi z pola wysokości. Próbkujemy istniejące bajty bez odczytu GPU.
function plama(dane, s, i, kanal) {
  const o = OSIE[i], k = 3 / SKALE[i], r = 2 * (s.x * o[0] + s.y * o[1] + s.z * o[2]);
  const x = (s.x - r * o[0]) * k - 0.5, y = (s.y - r * o[1]) * k - 0.5, z = (s.z - r * o[2]) * k - 0.5;
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z);
  const fx = x - a, fy = y - b, fz = z - c, maska = N - 1;
  const x0 = (a & maska) * 4 + kanal, x1 = ((a + 1) & maska) * 4 + kanal;
  let t = 0;
  for (let j = 0; j < 2; j++) for (let l = 0; l < 2; l++) {
    const w = 4 * N * (((b + j) & maska) + N * ((c + l) & maska));
    t += (dane[w + x0] * (1 - fx) + dane[w + x1] * fx) * (j ? fy : 1 - fy) * (l ? fz : 1 - fz);
  }
  return t / 255;
}

// Otoczaki mają wspólne wierzchołki. Trzy nierówne pierścienie i dwa
// bieguny dają 23 wierzchołki na kamień przy 42 trójkątach.
function otoczak() {
  const geo = new THREE.InstancedBufferGeometry();
  const pozycje = [0, 0, -0.75], indeks = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7 + j * 0.26, r = (j === 1 ? 1 : 0.69) + 0.06 * Math.sin(i * 83 + j);
    pozycje.push(Math.cos(a) * r, Math.sin(a) * r * 0.91, (j - 1) * 0.51 + 0.08 * Math.cos(a * 2));
    const k = 1 + j * 7 + i, l = 1 + j * 7 + (i + 1) % 7;
    if (j === 0) indeks.push(0, l, k);
    else indeks.push(k - 7, l - 7, k, k, l - 7, l);
    if (j === 2) indeks.push(k, l, 22);
  }
  pozycje.push(-0.09, 0.11, 0.74);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
  geo.setIndex(indeks);
  geo.computeVertexNormals();
  geo.setAttribute('sciana', geo.attributes.normal);
  geo.setAttribute('korzen', atrybut(KAMIENIE));
  return geo;
}

function siatka(geo, mat, nazwa, offset) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = nazwa;
  mesh.userData.offset = offset.value;
  geo.instanceCount = 0;
  mesh.visible = mesh.matrixAutoUpdate = mesh.frustumCulled = false;
  return mesh;
}

function kora(p, u, pogoda, offset, korony, zasieg) {
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.name = 'Rzeka — powalone drzewa';
  const gdzie = varyingProperty('vec3', 'vPien'), normalna = varyingProperty('vec3', 'vPienN');
  const barwa = varyingProperty('vec3', 'vKora');
  mat.positionNode = Fn(() => {
    const a = attribute('korzen', 'vec4'), os = attribute('osPnia', 'vec4');
    const swiat = a.xyz.add(offset).toVar();
    const baza = vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza)).toVar();
    u.ladowisko?.kamienie?.(baza);
    const d = length(baza.sub(vec3(0, 0, u.wys)));
    const grupa = attribute('losGalezi', 'float');
    const zachowaj = max(step(grupa, 0.5), step(0.39, fract(a.w.mul(grupa.mul(7.31).add(5.1)))));
    // Zanik przy granicy płatu. Zanikające konary zwijają się w całości.
    const sk = os.w.mul(smoothstep(zasieg * 0.68, zasieg, d).oneMinus()).mul(zachowaj);
    const w = positionGeometry, n = attribute('normal', 'vec3');
    const obroc = v => os.xy.mul(v.x).add(vec2(os.y.negate(), os.x).mul(v.y));
    const gr = fract(a.w.mul(37)).mul(0.63).add(0.76);
    const pos = baza.add(vec3(obroc(vec2(w.x, w.y.mul(gr))), w.z.mul(gr).add(os.z.mul(w.x))).mul(sk));
    normalna.assign(vec3(obroc(vec2(n.x.mul(gr).sub(n.z.mul(os.z)), n.y)), n.z));
    barwa.assign(attribute('kolor', 'vec3').mul(mix(vec3(0.57, 0.53, 0.48), vec3(1.38, 1.32, 1.21), a.w))
      .mul(smoothstep(-0.14, 0.34, w.z).mul(0.57).add(0.43)));
    gdzie.assign(pos);
    return pos;
  })();
  mat.colorNode = Fn(() => {
    const faktura = texture(mapaPodloza(), uv().mul(vec2(5.6, 0.41))).toVar();
    const n = normalize(normalna.add(vec3(faktura.rg.sub(0.5).mul(0.55), 0)));
    const albedo = barwa.mul(faktura.b.mul(1.35).add(0.32));
    const sw = max(0, dot(n, u.sun)).mul(pogoda.cien(gdzie)).mul(1.38);
    const barwy = p.profil?.kamienie;
    const osw = doswietl(barwaProfilu(barwy?.otoczenie, [0.168, 0.188, 0.239]), n, u.sun.z, barwy)
      .add(barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(sw));
    const kolor = albedo.mul(osw).mul(smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05))
      .mul(korony.probkuj(gdzie).mul(0.82).oneMinus());
    return pogoda.widok(gdzie, kolor, pogoda.walka?.bryla({ lok: gdzie, n, barwa: albedo, reszta: kolor }));
  })();
  return mat;
}

export function brzegRzeki(p, u, pogoda, offset, korony, zasieg, matKamieni, los) {
  const geo = geometriaPnia(), mat = kora(p, u, pogoda, offset, korony, zasieg);
  const a = atrybut(PNIE), os = atrybut(PNIE);
  geo.setAttribute('korzen', a);
  geo.setAttribute('osPnia', os);
  const pnie = siatka(geo, mat, mat.name, offset);
  const zwir = siatka(otoczak(), matKamieni, 'Rzeka — otoczaki', offset);
  const kam = zwir.geometry.attributes.korzen;
  const krok = Math.PI * p.R / p.h, bok = zasieg / 4.48, koniec = {};
  const wl = u.ladowisko.rzeka.brzegi;
  const dane = cloudNoiseTexture().image.data;
  let nk = 0, np = 0;

  // Ograniczony budżet na płat. Najpierw są składane płaty najbliższe kamerze.
  function plat() {
    return { kam: new Float64Array(4 * 192), pnie: new Float64Array(8 * 4), nk: 0, np: 0, przes: 0 };
  }
  // Najszersza plama ma okres kilku kilometrów. W obrębie jednego płatu
  // wystarczy próbka z narożnika, ale drobniejszą liczymy dla każdego skupiska.
  function zacznij(q, s) {
    q.przes = (plama(dane, s, 5, 0) - 0.47) * 0.008 * (0.12 + 0.88 * smooth(0.001, 0.009, s.promienNurtu));
  }
  function siej(q, s, lon, lat, id, skupisko, glaz) {
    const d = s.rzeka + q.przes;
    if (d < -0.0025 || d > 0.003 || s.jezioro < s.rzeka || s.snieg > 0.72) return;
    const odl = (d + (plama(dane, s, 9, 3) - 0.5) * 0.003 * (0.12 + 0.88 * smooth(0.001, 0.009, s.promienNurtu))) * krok;
    if (odl < -10 || odl > 24) return;
    const pas = smooth(-10, -1, odl) * (1 - smooth(8, 24, odl));
    const gestosc = pas * (0.45 + 0.52 * skupisko);
    const r = 1 + s.h / p.R;
    if (s.tundra < 0.65 && q.np < q.pnie.length && los(id + 6) < gestosc * Math.min(0.11, bok * bok / 19000)) {
      // Dryfujące pnie najczęściej układają się wzdłuż nurtu. Nachylenie
      // tylko w wybranych miejscach, z wysokości gruntu na obu końcach.
      const sk = (0.55 + los(id + 7) * 0.95) * Math.min(1.38, bok / 25);
      const kat = (los(id + 8) - 0.5) * 2.44 + (los(id + 9) < 0.35 ? Math.PI : 0);
      const e = s.nurtE * Math.cos(kat) - s.nurtN * Math.sin(kat);
      const n = s.nurtN * Math.cos(kat) + s.nurtE * Math.sin(kat);
      const dx = 4 * sk * e / (p.R * Math.max(0.0001, Math.cos(lat))), dy = 4 * sk * n / p.R;
      const h1 = probka(p, lon - dx, lat - dy, koniec).h;
      const h2 = probka(p, lon + dx, lat + dy, koniec).h;
      const stok = (h2 - h1) / (8 * sk);
      if (Math.abs(stok) < 0.45 && Math.abs(0.5 * (h1 + h2) - s.h) < sk * 0.35) {
        const d = q.pnie, t = q.np, rp = r + sk * 0.13 / p.R;
        d[t] = s.x * rp; d[t + 1] = s.y * rp; d[t + 2] = s.z * rp; d[t + 3] = los(id + 10);
        d[t + 4] = e; d[t + 5] = n; d[t + 6] = stok; d[t + 7] = sk;
        q.np += 8;
      }
    }
    if (!pas || los(id + 4) > gestosc + (glaz ? 0.25 : 0)) return;
    // Małe kamienie osadzają się też w cieniu większych. W obrębie grupy
    // pozostajemy na stycznej, wraz ze spadkiem lustra wzdłuż nurtu.
    const ile = 1 + Math.floor(los(id + 5) * 3);
    const ex = Math.sin(lon), ez = Math.cos(lon), nx = ez * Math.sin(lat), ny = Math.cos(lat), nz = -ex * Math.sin(lat);
    for (let i = 0; i < ile && q.nk < q.kam.length; i++) {
      const zi = id + 142571 + i * 31, kat = los(zi) * 6.283185307;
      const l = (!i && !glaz) ? 0 : (glaz ? 0.63 : 0.35) + los(zi + 1) * 0.65;
      const e = l * Math.cos(kat), n = l * Math.sin(kat), rr = r - s.spadek * (s.nurtE * e + s.nurtN * n) / p.R;
      const t = q.nk, d = q.kam;
      d[t] = s.x * rr + ex * e + nx * n;
      d[t + 1] = s.y * rr + ny * n;
      d[t + 2] = s.z * rr + ez * e + nz * n;
      d[t + 3] = 0.19 + los(zi + 2) * (!i && !glaz ? 0.81 : 0.52);
      q.nk += 4;
    }
  }

  const zasieg2 = (zasieg + bok * 0.34) ** 2;
  function zbierz(q, x, y, z, ox, oy, oz) {
    let d = q.kam;
    for (let i = 0; i < q.nk && nk < KAMIENIE; i += 4) {
      if ((d[i] - ox) ** 2 + (d[i + 1] - oy) ** 2 + (d[i + 2] - oz) ** 2 < zasieg2)
        kam.setXYZW(nk++, d[i] - x, d[i + 1] - y, d[i + 2] - z, d[i + 3]);
    }
    d = q.pnie;
    for (let i = 0; i < q.np && np < PNIE; i += 8) {
      if ((d[i] - ox) ** 2 + (d[i + 1] - oy) ** 2 + (d[i + 2] - oz) ** 2 >= zasieg2) continue;
      a.setXYZW(np, d[i] - x, d[i + 1] - y, d[i + 2] - z, d[i + 3]);
      os.setXYZW(np++, d[i + 4], d[i + 5], d[i + 6], d[i + 7]);
    }
  }
  function wyslij() {
    geo.instanceCount = np;
    zwir.geometry.instanceCount = nk;
    if (np) { zbierzZakres(a, 0, np * 4); zbierzZakres(os, 0, np * 4); }
    if (nk) zbierzZakres(kam, 0, nk * 4);
    nk = np = 0;
  }
  function widoczne(tak) {
    pnie.visible = tak && geo.instanceCount > 0;
    zwir.visible = tak && zwir.geometry.instanceCount > 0;
  }
  return { pnie, zwir, plat, zacznij, siej, zbierz, wyslij, widoczne, wl };
}
