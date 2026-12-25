// Rumowiska i martwe drzewa dzielą pole gruntu, materiał oraz atlas cienia.
// Każda bryła ma lokalny układ XYZ w metrach, Z w górę.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, dot, exp, float, fract, length, max, mix, normalize, positionGeometry,
  sin, smoothstep, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { mapaPodloza } from './podloze.js';
import { barwaProfilu, doswietl, zakurz } from './profil.js';
import { TAU, fract as ulamek } from './pole.js';
import { LIMIT, okno } from './roslinnosc.js';

export const ZASIEG = 1280;
const obrot = 89.31;
const skala = z => 0.53 + 0.83 * z;
const promien = z => 0.88 + 3.9 * z ** 3;

function geometria(poz, cechy, indeks) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute('cechy', new THREE.Float32BufferAttribute(cechy, 4));
  g.setAttribute('korzen', new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4));
  g.setIndex(indeks);
  g.computeVertexNormals();
  g.instanceCount = 1;
  return g;
}

// Bryły łupią się pod różnymi kątami. Niższe fragmenty wyrastają z podstawy
// głównego bloku, więc również na zboczu pozostają z nim w kontakcie.
function rumowisko() {
  const poz = [], cechy = [], indeks = [];
  for (const [j, [dx, dy, r, h]] of BLOKI.entries()) {
    const bryla = new THREE.IcosahedronGeometry(1, j ? 0 : 1);
    const a = bryla.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      const k = r * (1.13 + 0.105 * Math.sin(5.1 * x + 7 * y + 3 * z + 15 * j));
      const u = Math.min(x, 0.73 - 0.14 * y + 0.19 * z), v = Math.max(y, -0.75 - 0.12 * z);
      const w = Math.min(0.82 - 0.21 * x + 0.08 * y, 0.98 + x * 0.65 + y * 0.47, z + 0.18);
      poz.push(dx + k * (u + z * 0.19), dy + k * v * 0.83, k * w * h);
      cechy.push(u + w * 0.32, v + w * 0.79, 0, 0.71 + 0.24 * w + 0.08 * Math.cos(j));
      indeks.push(indeks.length);
    }
    bryla.dispose();
  }
  return geometria(poz, cechy, indeks);
}
const BLOKI = [[0, 0, 1, 1.28], [-0.85, 0.44, 0.68, 0.81], [0.37, -0.78, 0.53, 0.64],
  [-0.82, -0.29, 0.46, 1.14], [0.92, 0.41, 0.43, 0.68], [0.76, -0.54, 0.31, 0.58]];

// Zwężające się konary o wspólnych pierścieniach w załamaniach.
// Rozwidlenia startują wewnątrz pnia. Obłamane końcówki mają przekrój.
function uschleDrzewo() {
  const poz = [], cechy = [], indeks = [], galezie = [];
  function konar(linia, boki) {
    // Łagodne zgięcia w drewnie, ostre zakończenia złamanych gałązek.
    if (boki >= 6) {
      const punkty = [linia[0]];
      for (let j = 1; j < linia.length - 1; j++) {
        const q = linia[j];
        for (const k of [-1, 1]) punkty.push(q.map((v, i) => v * 0.79 + linia[j + k][i] * 0.21));
      }
      punkty.push(linia[linia.length - 1]);
      linia = punkty;
    }
    const os = new THREE.Vector3(), bok = new THREE.Vector3(1, 0, 0), gora = new THREE.Vector3();
    let dl = 0;
    for (let j = 0; j < linia.length; j++) {
      const [x, y, z, r] = linia[j], n = poz.length / 3;
      const a = linia[Math.max(0, j - 1)], b = linia[Math.min(linia.length - 1, j + 1)];
      os.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!j && Math.abs(os.x) > 0.86) bok.set(0, 1, 0);
      gora.crossVectors(os, bok).normalize();
      bok.crossVectors(gora, os);
      if (j) {
        dl += Math.sqrt((x - a[0]) ** 2 + (y - a[1]) ** 2 + (z - a[2]) ** 2);
        galezie.push([a, linia[j]]);
      }
      for (let i = 0; i <= boki; i++) {
        const kat = TAU * i / boki, k = r * (1 + 0.14 * Math.sin(3 * kat + dl * 0.8));
        const u = k * Math.cos(kat), v = k * Math.sin(kat);
        poz.push(x + bok.x * u + gora.x * v, y + bok.y * u + gora.y * v, z + bok.z * u + gora.z * v);
        cechy.push(i / boki, dl * 0.21, 1, Math.min(1, 0.52 + z * 0.22) * (0.83 + 0.15 * Math.cos(5 * kat)));
        if (j && i < boki) {
          const m = n + i, p = m - boki - 1;
          indeks.push(p, p + 1, m, m, p + 1, m + 1);
        }
      }
      if (j === linia.length - 1) for (let i = 1; i < boki - 1; i++) indeks.push(n, n + i, n + i + 1);
    }
  }
  const pien = [[0, 0, -0.95, 0.45], [0, 0, 0.13, 0.42], [-0.13, 0, 0.97, 0.27],
    [0.06, 0.16, 1.75, 0.22], [-0.16, 0.22, 2.64, 0.16], [-0.04, 0.06, 3.42, 0.12],
    [-0.39, 0.12, 4.12, 0.088], [-0.34, 0.24, 4.72, 0.06], [0.08, 0.21, 5.29, 0.035], [0, 0.32, 5.81, 0.013]];
  konar(pien, 10);
  for (let i = 0; i < 6; i++) {
    const r = 0.89 + 0.28 * Math.sin(i * 13.72);
    const x = Math.cos(i * 2.4) * r, y = Math.sin(i * 2.4) * r;
    konar([[0, 0, 0.56, 0.19], [0.43 * x, 0.43 * y, 0.13, 0.15],
      [x - y * 0.24, y + x * 0.24, -0.02, 0.071], [x * 1.31, y * 1.31, -0.35, 0.02]], 5);
  }
  for (let j = 0; j < 8; j++) {
    const a = pien[2 + Math.floor(j * 0.75)], L = (1 - 0.085 * j) * (j === 3 ? 0.64 : 1);
    const phi = j * 2.40 + 0.29, konary = [[a[0], a[1], a[2], L * 0.18]];
    let [x, y, z] = a;
    for (let i = 0; i < 6; i++) {
      const t = phi + 0.42 * Math.sin(i * 4.13 + j);
      x += Math.cos(t) * L * (i < 2 ? 0.48 : 0.55);
      y += Math.sin(t) * L * 0.49;
      z += L * ((i < 2 ? 0.67 : 0.056) + 0.29 * Math.sin(j * 7.7 + 4.2 * i) + 0.048 * j);
      konary.push([x, y, z, L * (0.019 + 0.13 * (1 - i / 5) ** 1.5)]);
    }
    konar(konary, 6);
    for (const i of [2, 4]) {
      const [u, v, w, r] = konary[i], t = phi + (i === 2 ? -0.94 : 1.14);
      const dx = Math.cos(t) * L, dy = Math.sin(t) * L;
      konar([[u, v, w, r * 0.68], [u + dx * 0.43, v + dy * 0.43, w + L * 0.32, r * 0.42],
        [u + dx * 0.58, v + dy * 0.58, w + L * 0.78, r * 0.27],
        [u + dx, v + dy, w + L * (0.8 + 0.38 * Math.sin(j)), 0.009]], 4);
    }
  }
  return { g: geometria(poz, cechy, indeks), galezie };
}

function material(u, pogoda, offset) {
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  const gdzie = varyingProperty('vec3', 'vSuchy'), norm = varyingProperty('vec3', 'vZbocze');
  const dane = varyingProperty('vec4', 'vSloje'), ton = varyingProperty('float', 'vTon');
  mat.positionNode = Fn(() => {
    const a = attribute('korzen', 'vec4'), z = a.w;
    const swiat = a.xyz.add(offset).toVar();
    const baza = vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza)).toVar();
    u.ladowisko?.kamienie?.(baza);
    const d = length(baza.sub(vec3(0, 0, u.wys)));
    const cechy = attribute('cechy', 'vec4'), drzewo = cechy.z;
    const r = mix(z.pow3().mul(3.9).add(0.88), z.mul(0.83).add(0.53), drzewo).toVar();
    const sk = vec3(1, fract(z.mul(31)).mul(0.56).add(0.64), fract(z.mul(83)).mul(0.65).add(0.68)).toVar();
    const wiatr = fract(z.mul(17)).sub(0.5).mul(0.84).mul(drzewo);
    const cs = sin(vec2(Math.PI / 2, 0).add(z.mul(obrot))).toVar();
    const obroc = v => vec3(cs.mul(v.x).add(vec2(cs.y.negate(), cs.x).mul(v.y)), v.z);
    const w = positionGeometry.mul(sk).toVar();
    const pos = obroc(w.add(vec3(w.z.mul(wiatr), 0, 0)));
    const n = attribute('normal', 'vec3').div(sk);
    norm.assign(obroc(n.sub(vec3(0, 0, n.x.mul(wiatr)))));
    gdzie.assign(baza.add(pos.mul(r).mul(smoothstep(ZASIEG * 0.71, ZASIEG, d).oneMinus())));
    dane.assign(vec4(cechy.xy.mul(r).mul(mix(0.67, 1, drzewo)).add(z.mul(11)), drzewo, cechy.w));
    ton.assign(fract(z.mul(109)));
    return gdzie;
  })();
  mat.colorNode = Fn(() => {
    const m = texture(mapaPodloza(), dane.xy).toVar(), drobne = texture(mapaPodloza(), dane.xy.mul(4.7));
    const rysy = m.b.sub(0.5).mul(1.47).add(drobne.b.sub(0.5).mul(0.76)).toVar();
    const barwy = u.profil?.kamienie;
    const n = normalize(norm.add(vec3(m.rg.sub(0.5).mul(0.93), 0)));
    const glaz = zakurz(mix(barwaProfilu(barwy?.glaz?.[0], [0.103, 0.045, 0.028]), barwaProfilu(barwy?.glaz?.[1], [0.386, 0.171, 0.077]), ton), n, barwy);
    const kora = mix(vec3(0.045, 0.025, 0.017), vec3(0.18, 0.122, 0.079), ton);
    const odcien = mix(glaz, kora, dane.z).mul(dane.w).mul(rysy.add(1).max(0.26));
    const sw = max(0, dot(n, u.sun)).mul(pogoda.cien(gdzie)).mul(1.38);
    const osw = doswietl(barwaProfilu(barwy?.otoczenie, [0.164, 0.183, 0.227]), n, u.sun.z, barwy).add(barwaProfilu(u.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(sw));
    const dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05);
    const mgla = exp(length(gdzie.sub(vec3(0, 0, u.wys))).mul(-1 / (18500 * (u.profil?.przejrzystosc ?? 1)))).oneMinus();
    const kolor = mix(odcien.mul(osw), barwaProfilu(u.profil?.kamienie?.mgla, [0.53, 0.46, 0.43]), mgla).mul(dzien);
    return pogoda.widok(gdzie, kolor, pogoda.walka?.bryla({ lok: gdzie, n, barwa: odcien, reszta: kolor }).mul(mgla.oneMinus()));
  })();
  return mat;
}

// Dwa rzuty na płaszczyznę styczną w jednym atlasie. Z bliska rysujemy
// osobno poszczególne konary, z daleka wystarczy ślad przy pniu.
function cieniePustyni(u, offset, glazy, drzewa, galezie) {
  const N = 768, blisko = 116, daleko = 2 * ZASIEG + 40;
  const dane = new Uint8Array(2 * N * N);
  const mapa = new THREE.DataTexture(dane, 2 * N, N, THREE.RedFormat);
  mapa.minFilter = mapa.magFilter = THREE.LinearFilter;
  mapa.needsUpdate = true;
  const srodek = uniform(new THREE.Vector3()), aktywne = uniform(0);
  const poprzednie = new THREE.Vector3(), wektor = new THREE.Vector3();
  const a = glazy.geometry.attributes.korzen, b = drzewa?.geometry.attributes.korzen;
  let va = -1, vb = -1;
  function kolo(x, y, r, moc, detal) {
    const sk = N / (detal ? blisko : daleko);
    x = x * sk + N / 2 - 0.5;
    y = y * sk + N / 2 - 0.5;
    r = r * sk + 0.58;
    for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(y + r, N - 1); j++) {
      for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(x + r, N - 1); i++) {
        const k = j * 2 * N + i + (detal ? 0 : N);
        const t = Math.max(0, 1 - ((i - x) ** 2 + (j - y) ** 2) / (r * r));
        dane[k] = Math.max(dane[k], moc * Math.min(1, t * 1.62));
      }
    }
  }
  function aktualizuj() {
    const sun = u.sun.value;
    if (!glazy.visible && !drzewa?.visible) { aktywne.value = 0; return; }
    if (aktywne.value && va === a.version && vb === b?.version &&
        srodek.value.distanceToSquared(offset.value) < 121 && poprzednie.distanceToSquared(sun) < 0.0001) return;
    aktywne.value = 1;
    va = a.version; vb = b?.version;
    srodek.value.copy(offset.value);
    poprzednie.copy(sun);
    dane.fill(0);
    const sx = sun.x / Math.max(0.27, sun.z), sy = sun.y / Math.max(0.27, sun.z);
    for (let typ = 0; typ < 2; typ++) {
      const m = typ ? drzewa : glazy;
      if (!m?.visible) continue;
      const d = (typ ? b : a).array;
      for (let j = 0; j < m.geometry.instanceCount * 4; j += 4) {
        wektor.fromArray(d, j).add(offset.value);
        const x = wektor.dot(u.E.value), y = wektor.dot(u.N.value), z = d[j + 3];
        const r = typ ? skala(z) : promien(z), kat = z * obrot;
        const c = Math.cos(kat) * r, s = Math.sin(kat) * r;
        const szer = 0.64 + ulamek(z * 31) * 0.56, wys = 0.68 + ulamek(z * 83) * 0.65;
        kolo(x, y, r * 1.47, typ ? 63 : 188, false);
        if (Math.abs(x) > 80 || Math.abs(y) > 80) continue;
        if (!typ) {
          for (let i = 0; i < BLOKI.length; i++) {
            const q = BLOKI[i], u = x + c * q[0] - s * q[1] * szer, v = y + s * q[0] + c * q[1] * szer;
            const sk = r * q[2], h = sk * q[3] * wys;
            kolo(u, v, sk * 1.52, 209, true);
            for (let t = 0.25; t <= 1; t += 0.25) kolo(u - sx * h * t, v - sy * h * t, sk * (1.1 - t * 0.55), 214, true);
          }
          continue;
        }
        kolo(x, y, r * 1.44, 170, true);
        const wiatr = (ulamek(z * 17) - 0.5) * 0.84;
        for (let i = 0; i < galezie.length; i++) {
          const p = galezie[i][0], q = galezie[i][1];
          for (let t = 0; t <= 1; t += 0.0625) {
            const h = (p[2] + t * (q[2] - p[2])) * wys;
            if (h < 0) continue;
            const dx = p[0] + t * (q[0] - p[0]) + h * wiatr, dy = (p[1] + t * (q[1] - p[1])) * szer;
            const grubosc = r * (p[3] + t * (q[3] - p[3]));
            kolo(x + dx * c - dy * s - sx * r * h, y + dx * s + dy * c - sy * r * h,
              grubosc, Math.min(220, grubosc * 2350), true);
          }
        }
      }
    }
    mapa.needsUpdate = true;
  }
  function probkuj(lok) {
    const wynik = float(0).toVar();
    If(aktywne.greaterThan(0), () => {
      const delta = offset.sub(srodek);
      const xy = lok.xy.sub(vec2(dot(delta, u.E), dot(delta, u.N))).toVar();
      const d = length(xy).toVar();
      const uv = (bok, x) => xy.div(vec2(bok * 2, bok)).add(vec2(x, 0.5));
      const a = texture(mapa, uv(blisko, 0.25), 0).r, b = texture(mapa, uv(daleko, 0.75), 0).r;
      const w = smoothstep(25, 45, d);
      const z = length(lok.sub(vec3(0, 0, u.wys)));
      wynik.assign(mix(a, b, w).mul(smoothstep(ZASIEG * 0.71, ZASIEG, z).oneMinus()));
    });
    return wynik;
  }
  return { aktualizuj, probkuj };
}

// Obie partie mają identyczne okna. Przesunięcie bazy jest wspólne
// dla pni, bloków i ich cienia także po obrocie kamery na powierzchni.
// Na regolicie nigdy nic nie rosło, zostają same głazy.
export function ostance(p, u, pogoda) {
  const offset = uniform(new THREE.Vector3()), mat = material(u, pogoda, offset);
  const { g, galezie } = p.profil?.regolit ? {} : uschleDrzewo();
  function partia(geo, nazwa, rodzaj) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Planeta 21 — ' + nazwa;
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    return { mesh, ustaw: okno(p, mesh, offset.value, rodzaj, ZASIEG, null, u.sianie) };
  }
  const glazy = partia(rumowisko(), 'głazy', 'glazy'), drzewa = g && partia(g, 'martwe drzewa', 'suszki');
  const cienie = cieniePustyni(u, offset, glazy.mesh, drzewa?.mesh, galezie);
  function ustaw(lon, lat, wys, s) {
    const a = glazy.ustaw(lon, lat, wys, s);
    const b = !drzewa || drzewa.ustaw(lon, lat, wys, s);
    cienie.aktualizuj();
    return a && b;
  }
  return { obiekty: drzewa ? [glazy.mesh, drzewa.mesh] : [glazy.mesh], ustaw, cien: cienie.probkuj };
}
