// Budowa miasta — CYTADELA ZASTĘPCZA (etap 1; model z Blendera i lądowanie — etap 3): COKÓŁ — kwadrat ze ściętymi
// narożami (stan `cytadela`: bok, ścięcie; wysokość `CYTADELA.wysokosc`) z czterema PORTALAMI (bramy E, N, W, S:
// wnęka głęboka jak `glebokoscBramy`, szeroka jak pas początku drogi + 6 m — rośnie z klasą dołączonej drogi), na nim
// wieża (trzon zwężający się ku górze z pierścieniami doków — most ziemia–kosmos, iglica z latarnią). Jezdnia początku
// drogi w portalu to grunt (`gruntMiasta`), bryła ma tylko ściany, strop i tył wnęki.
// Materiały TSL (jedno źródło świateł nocy: `U.uNoc` budynków): cokół — beton z fugami paneli, płyta górna z kratką
// lądowisk, ramy portali i listwa krawędzi — emiter HDR, tył wnęki — ciepłe światło tunelu.
// Zmiana szerokości portali (`ustawBramy`) podmienia geometrię o tym samym układzie atrybutów — bez nowego pipeline'u.
import * as THREE from 'three/webgpu';
import { Fn, attribute, float, fract, mix, positionLocal, smoothstep, step, vec3, abs, max } from 'three/tsl';

/** Profil wieży (promień, wysokość nad płytą cokołu) [m] — LatheGeometry wokół osi Z po obrocie. */
const PROFIL = [
  [0, 0], [112, 0], [112, 6], [104, 9], [104, 18], [88, 22], [66, 26], [58, 60], [54, 120], [60, 128], [60, 134], [50, 140],
  [46, 210], [54, 218], [54, 224], [40, 230], [34, 300], [44, 308], [44, 313], [28, 320], [16, 360], [6, 395], [2, 420], [0, 420]
];
/** Portal: wysokość wnęki [m], rama (szerokość pasa ramy) [m]. */
const PORTAL = Object.freeze({ wysokosc: 10, rama: 1.2 });
/** Rodzaje powierzchni cokołu (atrybut `cRodzaj`). */
const RC = Object.freeze({ sciana: 0, plyta: 1, rama: 2, tylWneki: 3, wneka: 4 });

/**
 * Geometria cokołu: ośmiokąt `c` (bok, ścięcie; środek w 0, 0), wysokość `h`, portale w bokach E / N / W / S
 * o szerokości `szer[brama]` i głębokości `c.glebokoscBramy`. Atrybuty: position, normal, cRodzaj.
 */
function geometriaCokolu(c, h, szer) {
  const H = c.bok / 2, s = c.sciecie, dB = c.glebokoscBramy, hP = PORTAL.wysokosc, rama = PORTAL.rama;
  const pos = [], nor = [], rod = [], idx = [];
  const wierz = (p, n, r) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); rod.push(r); return pos.length / 3 - 1; };
  // czworokąt a b c d (obwód) z normalną n — kolejność trójkątów wg normalnej
  const quad = (a, b, cc, d, n, r) => {
    const i = [a, b, cc, d].map((p) => wierz(p, n, r));
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = cc[0] - a[0], vy = cc[1] - a[1], vz = cc[2] - a[2];
    const zg = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (zg >= 0) idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); else idx.push(i[0], i[2], i[1], i[0], i[3], i[2]);
  };
  // pionowa ściana od punktu A do B (rzut), z0 → z1, normalna pozioma n
  const sciana = (A, B, z0, z1, n, r) => quad([A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [A[0], A[1], z1], [n[0], n[1], 0], r);
  const V = [[H, -H + s], [H, H - s], [H - s, H], [-H + s, H], [-H, H - s], [-H, -H + s], [-H + s, -H], [H - s, -H]];
  const BOKI = { 0: 'E', 2: 'N', 4: 'W', 6: 'S' };
  // płyta górna: wachlarz ze środka (wierzchołki przeciwnie do zegara — przodem w górę)
  const srodek = wierz([0, 0, h], [0, 0, 1], RC.plyta);
  const obw = V.map((A) => wierz([A[0], A[1], h], [0, 0, 1], RC.plyta));
  for (let i = 0; i < 8; i++) idx.push(srodek, obw[i], obw[(i + 1) % 8]);
  for (let i = 0; i < 8; i++) {
    const A = V[i], B = V[(i + 1) % 8];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    const nz = [u[1], -u[0]];                       // na zewnątrz (obieg przeciwnie do zegara)
    const P = (t) => [A[0] + u[0] * t, A[1] + u[1] * t];
    const listwa = (t0, t1) => sciana(P(t0).map((v, k) => v + nz[k] * 0.06), P(t1).map((v, k) => v + nz[k] * 0.06), h - 0.9, h - 0.45, nz, RC.rama);
    const brama = BOKI[i];
    const w = brama ? Math.min(L - 8, szer[brama] || 0) : 0;
    if (!w) { sciana(A, B, 0, h, nz, RC.sciana); listwa(0, L); continue; }
    const t0 = L / 2 - w / 2, t1 = L / 2 + w / 2;
    sciana(A, P(t0), 0, h, nz, RC.sciana);
    sciana(P(t1), B, 0, h, nz, RC.sciana);
    sciana(P(t0), P(t1), hP, h, nz, RC.sciana);    // nadproże
    listwa(0, L);
    // wnęka: boki, strop, tył (wgłąb = −nz)
    const W = (t, d) => [A[0] + u[0] * t - nz[0] * d, A[1] + u[1] * t - nz[1] * d];
    sciana(W(t0, 0), W(t0, dB), 0, hP, u, RC.wneka);
    sciana(W(t1, dB), W(t1, 0), 0, hP, [-u[0], -u[1]], RC.wneka);
    quad([...W(t0, 0), hP], [...W(t1, 0), hP], [...W(t1, dB), hP], [...W(t0, dB), hP], [0, 0, -1], RC.wneka);
    sciana(W(t0, dB), W(t1, dB), 0, hP, nz, RC.tylWneki);
    // rama portalu (pas przed licem): boki i góra
    const R0 = (t, d = -0.08) => [A[0] + u[0] * t - nz[0] * d, A[1] + u[1] * t - nz[1] * d];
    sciana(R0(t0 - rama), R0(t0), 0, hP + rama, nz, RC.rama);
    sciana(R0(t1), R0(t1 + rama), 0, hP + rama, nz, RC.rama);
    sciana(R0(t0), R0(t1), hP, hP + rama, nz, RC.rama);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('cRodzaj', new THREE.Float32BufferAttribute(rod, 1));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingSphere();
  return g;
}

/** Materiał cokołu (TSL): rodzaj z atrybutu `cRodzaj`, noc z `U.uNoc`. */
function materialCokolu(U) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: cokół cytadeli';
  m.map = null;                       // pułapka 17: pass cienia
  const r = attribute('cRodzaj', 'float');
  const jest = (k) => float(1).sub(step(0.5, abs(r.sub(k))));
  const p = positionLocal;
  const fuga = max(step(0.94, fract(p.z.div(4.0))), step(0.985, fract(p.x.add(p.y).div(12.0))));
  const kratka = max(step(0.97, fract(p.x.div(20.0))), step(0.97, fract(p.y.div(20.0))));
  m.colorNode = Fn(() => {
    const sciana = vec3(0.5, 0.51, 0.52).mul(float(1).sub(fuga.mul(0.25)));
    const plyta = vec3(0.3, 0.31, 0.33).mul(float(1).sub(kratka.mul(0.35)));
    const rama = vec3(0.7, 0.72, 0.75), tyl = vec3(0.05, 0.05, 0.06), wneka = vec3(0.13, 0.135, 0.14);
    return sciana.mul(jest(RC.sciana)).add(plyta.mul(jest(RC.plyta))).add(rama.mul(jest(RC.rama)))
      .add(tyl.mul(jest(RC.tylWneki))).add(wneka.mul(jest(RC.wneka)));
  })();
  m.roughnessNode = mix(float(0.62), float(0.3), jest(RC.rama));
  m.metalnessNode = mix(float(0.05), float(0.4), jest(RC.rama));
  m.emissiveNode = Fn(() => {
    const noc = U.uNoc;
    const rama = vec3(0.4, 0.85, 1.0).mul(mix(1.2, 7.0, noc)).mul(jest(RC.rama));
    const tunel = vec3(1.0, 0.72, 0.42).mul(smoothstep(0.0, PORTAL.wysokosc, p.z).mul(0.6).add(0.4)).mul(mix(0.5, 3.2, noc)).mul(jest(RC.tylWneki));
    const plyta = vec3(1.0, 0.8, 0.5).mul(kratka).mul(mix(0.0, 0.35, noc)).mul(jest(RC.plyta));
    return rama.add(tunel).add(plyta);
  })();
  return m;
}

/** Materiał wieży (TSL): jasny metal z pasami okien, krawędzie doków i latarnia — emiter HDR (nocą mocniej). */
function materialWiezy(U) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: cytadela';
  m.map = null;
  const z = positionLocal.z;
  const pasOkien = step(0.55, fract(z.div(4.0))).mul(step(28.0, z)).mul(step(z, 300.0));
  const pierscienDoku = (hh) => float(1.0).sub(smoothstep(0.0, 1.5, abs(z.sub(hh))));
  const dok = pierscienDoku(131.0).add(pierscienDoku(221.0)).add(pierscienDoku(310.0));
  m.colorNode = Fn(() => mix(vec3(0.62, 0.64, 0.66), vec3(0.18, 0.22, 0.27), pasOkien.mul(0.7)))();
  m.roughnessNode = mix(float(0.42), float(0.12), pasOkien);
  m.metalnessNode = float(0.35);
  m.emissiveNode = Fn(() => {
    const noc = U.uNoc;
    const okna = vec3(1.0, 0.82, 0.55).mul(pasOkien).mul(mix(0.05, 1.4, noc));
    const krawedzie = vec3(0.4, 0.85, 1.0).mul(dok.clamp(0.0, 1.0)).mul(mix(2.0, 9.0, noc));
    const latarnia = vec3(1.0, 0.35, 0.2).mul(smoothstep(380.0, 400.0, z)).mul(mix(4.0, 16.0, noc));
    return okna.add(krawedzie).add(latarnia);
  })();
  return m;
}

/**
 * Cytadela w scenie: `c` — stan cytadeli (x, y, bok, sciecie, glebokoscBramy), `wysokosc` cokołu, `szer` — szerokości
 * portali { E, N, W, S } [m]. Zwraca { mesh (grupa), cokol, wieza, ustawBramy(szer) → bool (czy zmiana) }.
 */
export function utworzCytadele({ U, c, wysokosc = 16, szer }) {
  const grupa = new THREE.Group();
  grupa.name = 'cytadela';
  grupa.position.set(c.x, c.y, 0);
  let biez = { ...szer };
  const cokol = new THREE.Mesh(geometriaCokolu(c, wysokosc, biez), materialCokolu(U));
  cokol.name = 'cytadela: cokół';
  cokol.castShadow = true;
  cokol.receiveShadow = true;
  grupa.add(cokol);
  const lathe = new THREE.LatheGeometry(PROFIL.map(([r, h]) => new THREE.Vector2(r, h)), 48);
  lathe.rotateX(Math.PI / 2);          // oś lathe (Y) → Z
  lathe.computeVertexNormals();
  const wieza = new THREE.Mesh(lathe, materialWiezy(U));
  wieza.name = 'cytadela: wieża';
  wieza.position.set(0, 0, wysokosc);
  wieza.castShadow = true;
  wieza.receiveShadow = true;
  grupa.add(wieza);
  grupa.updateMatrixWorld(true);
  return {
    mesh: grupa, cokol, wieza,
    ustawBramy(nowe) {
      if (['E', 'N', 'W', 'S'].every((b) => (nowe[b] || 0) === (biez[b] || 0))) return false;
      biez = { ...nowe };
      const stara = cokol.geometry;
      cokol.geometry = geometriaCokolu(c, wysokosc, biez);
      stara.dispose();
      return true;
    }
  };
}
