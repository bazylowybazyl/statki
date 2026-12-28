// Budowa miasta — KOMÓRKI ZABUDOWY w obrazie (interfejs gry, nie debug): komórki przy drogach — wolne jasnym konturem,
// malowane barwą typu strefy. Jedna siatka na stronę drogi (klucz = podpis obrazu strony z modułu: geometria
// i malowanie — przerysowuje się tylko strona, która się zmieniła), wspólny materiał TSL (nieoświetlony, przezroczysty,
// bez zapisu głębi): barwa i krycie wypełnienia z atrybutu `kolor`, kontur z atrybutu `uvk` (u wzdłuż kolumny, v w głąb
// rzędu, 0…1) przez pochodne ekranu — linia ~1 px przy każdym zbliżeniu, gaśnie, gdy komórka ma mniej niż kilka pikseli.
// Jasność poniżej progu bloomu. Boki komórek wzdłuż drogi idą przez wierzchołki krawędzi chodnika (łuki gładko).
import * as THREE from 'three/webgpu';
import { attribute, float, fwidth, max, min, mix, smoothstep, vec3 } from 'three/tsl';
import { punktStrony } from '../../src/game/cityBuilder/komorkiBudowy.js';
import { STREFY_BUDOWY, TYP_KODU } from '../../src/game/cityBuilder/katalogBudowy.js';

const Z = 0.5;
/** Krycie wypełnienia: wolna komórka, malowana. */
const KRYCIE = Object.freeze({ wolna: 0.035, malowana: 0.3 });
const WOLNA = Object.freeze([0.85, 0.9, 1.0]);

/** `wysokosc(x, y)` — grunt miasta na prawdziwym terenie [m]. */
export function utworzKomorki({ wysokosc = null } = {}) {
  const z = wysokosc ? (x, y) => Z + 0.3 + wysokosc(x, y) : () => Z;
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.name = 'budowa: komórki';
  material.forceSinglePass = true;
  material.side = THREE.DoubleSide;
  const kolor = attribute('kolor', 'vec4');
  const uvk = attribute('uvk', 'vec2');
  // pochodne wprost z atrybutu, przed jakimkolwiek wyborem (pułapka 15)
  const fu = max(fwidth(uvk.x), float(1e-5)), fv = max(fwidth(uvk.y), float(1e-5));
  const du = min(uvk.x, float(1).sub(uvk.x)).div(fu), dv = min(uvk.y, float(1).sub(uvk.y)).div(fv);
  const linia = float(1).sub(smoothstep(0.4, 1.4, min(du, dv)));
  const zanik = smoothstep(5.0, 12.0, float(1).div(max(fu, fv)));
  const l = linia.mul(zanik);
  material.colorNode = mix(kolor.rgb, vec3(0.92, 0.96, 1.0), l.mul(0.55));
  material.opacityNode = max(kolor.a, l.mul(0.45));

  const grupa = new THREE.Group();
  grupa.name = 'budowa: komórki';
  grupa.visible = false;
  const siatki = new Map();
  let wierzcholki = 0;

  /** Siatka strony `S` (`miasto.komorki.strony[i]`) pod kluczem `klucz`. */
  function dodajStrone(klucz, S) {
    usunStrone(klucz);
    const L = S.geo.linia, sc = L.sc;
    // próbki σ komórek kolumny: brzegi kolumny i wierzchołki krawędzi chodnika między nimi
    const probki = S.geo.kol.map((K) => {
      const ps = [K.s0];
      for (let k = 0; k < sc.length; k++) if (sc[k] > K.s0 + 1e-6 && sc[k] < K.s1 - 1e-6) ps.push(sc[k]);
      ps.push(K.s1);
      return ps;
    });
    let nv = 0, ni = 0;
    S.geo.kol.forEach((K, c) => { for (let j = 0; j < K.ist.length; j++) if (K.ist[j]) { nv += 2 * probki[c].length; ni += 6 * (probki[c].length - 1); } });
    if (!nv) return;
    const pos = new Float32Array(nv * 3), kol = new Float32Array(nv * 4), uv = new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, i = 0;
    S.geo.kol.forEach((K, c) => {
      const ps = probki[c], dS = K.s1 - K.s0 || 1;
      for (let j = 0; j < K.ist.length; j++) {
        if (!K.ist[j]) continue;
        const typ = TYP_KODU[S.kody[c][j]];
        const b = typ ? STREFY_BUDOWY[typ].barwa : WOLNA, a = typ ? KRYCIE.malowana : KRYCIE.wolna;
        const v0 = v;
        for (let q = 0; q < ps.length; q++) {
          const s = ps[q], strona = q === 0 ? 1 : q === ps.length - 1 ? -1 : 0;   // granice kolumny przy narożu zakrętu
          for (const [d, vv] of [[K.D[j], 0], [K.D[j + 1], 1]]) {
            const P = punktStrony(L, S.znak, s, d, strona);
            pos[v * 3] = P.x; pos[v * 3 + 1] = P.y; pos[v * 3 + 2] = z(P.x, P.y);
            kol[v * 4] = b[0]; kol[v * 4 + 1] = b[1]; kol[v * 4 + 2] = b[2]; kol[v * 4 + 3] = a;
            uv[v * 2] = (s - K.s0) / dS; uv[v * 2 + 1] = vv;
            v++;
          }
        }
        for (let q = 0; q < ps.length - 1; q++) {
          const a0 = v0 + 2 * q, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3;
          idx[i++] = a0; idx[i++] = a1; idx[i++] = b1;
          idx[i++] = a0; idx[i++] = b1; idx[i++] = b0;
        }
      }
    });
    const g = new THREE.BufferGeometry();
    // malowana komórka stoi na zabudowanej ziemi: tam nie ma lasu, przez który trzeba by ją pokazać
    g.setAttribute('las', new THREE.BufferAttribute(Float32Array.from({ length: nv }, (_, q) => (kol[q * 4 + 3] < KRYCIE.malowana ? 1 : 0)), 1));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('kolor', new THREE.BufferAttribute(kol, 4));
    g.setAttribute('uvk', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = `komórki ${klucz}`;
    m.renderOrder = 5;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.updateMatrixWorld(true);
    grupa.add(m);
    siatki.set(klucz, m);
    wierzcholki += nv;
  }
  function usunStrone(klucz) {
    const m = siatki.get(klucz);
    if (!m) return;
    grupa.remove(m);
    wierzcholki -= m.geometry.attributes.position.count;
    m.geometry.dispose();
    siatki.delete(klucz);
  }
  /** Grunt zmienił wysokość w ramce { x0, y0, x1, y1 }: komórki, które tam leżą, kładą się na nim od nowa. */
  function zmienionaWysokosc(r) {
    if (!wysokosc || !r) return;
    for (const { geometry: g } of siatki.values()) {
      const { center: c, radius: q } = g.boundingSphere;
      if (c.x + q < r.x0 || c.x - q > r.x1 || c.y + q < r.y0 || c.y - q > r.y1) continue;
      const a = g.attributes.position, p = a.array;
      for (let i = 0; i < p.length; i += 3) p[i + 2] = z(p[i], p[i + 1]);
      a.needsUpdate = true;
    }
  }
  function wyczysc() { for (const k of [...siatki.keys()]) usunStrone(k); }

  /** Rozgrzewka: grupa widoczna z jedną komórką zastępczą na czas kompilacji; zwraca przywrócenie. */
  function rozgrzewka() {
    const bylo = grupa.visible;
    grupa.visible = true;
    const g = new THREE.BufferGeometry();
    g.setAttribute('las', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([1e5, 1e5, Z, 1e5 + 26, 1e5, Z, 1e5 + 26, 1e5 + 26, Z, 1e5, 1e5 + 26, Z]), 3));
    g.setAttribute('kolor', new THREE.BufferAttribute(new Float32Array(16).fill(0.5), 4));
    g.setAttribute('uvk', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    const m = new THREE.Mesh(g, material);
    m.name = 'komórki: rozgrzewka';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.updateMatrixWorld(true);
    grupa.add(m);
    return () => { grupa.remove(m); g.dispose(); grupa.visible = bylo; };
  }

  return {
    grupa, material, dodajStrone, usunStrone, wyczysc, rozgrzewka, zmienionaWysokosc,
    pokaz: (v) => { grupa.visible = !!v; },
    stats: () => ({ strony: siatki.size, wierzcholki, widoczne: grupa.visible })
  };
}
