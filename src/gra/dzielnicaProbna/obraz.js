// OBRAZ PRÓBNEJ DZIELNICY: składa domy, grunt, meble i drzewa w osiach dzielnicy i raz na klatkę daje im kamerę w tych samych osiach. Bez alokacji w klatce.
import * as THREE from 'three/webgpu';

const { sqrt, max, min, sin, cos, atan, tan } = Math;
/** `macierz` — dzielnica → scena, `M` — materiały, `grunt` — części z `spakujGrunt`. Dalej niż `DALEKO` od środka nie rysuje się nic. */
const DALEKO = 2e5;
/** Od tylu metrów (× skala z pola widzenia) grunt rysuje się bez krawężników: mają 15 cm, czyli ułamek piksela. */
const KRAWEZNIKI = 800;
export function utworzObraz({ domy, meble, drzewa, szyby, sciany = null, grunt, M, macierz }) {
  const siatki = [...domy.siatki, ...(szyby?.siatki ?? [])], ulice = []; for (const s of szyby?.siatki ?? []) s.renderOrder = 4;
  for (const g of grunt) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(g.p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(g.n, 4, true)); q.setAttribute('pow', new THREE.BufferAttribute(g.pow, 4)); q.setAttribute('noc', new THREE.BufferAttribute(g.noc, 4, true)); q.setIndex(new THREE.BufferAttribute(g.idx, 1)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(...g.srodek), g.promien + 1); const s = new THREE.Mesh(q, M.grunt); s.name = 'Próbna dzielnica: ulice i podwórka'; s.renderOrder = 2; s.matrixAutoUpdate = false; s.userData = { x: g.srodek[0], y: g.srodek[1], z: g.srodek[2], r: g.promien, bez: g.bezKonca, ile: g.idx.length }; ulice.push(s); }
  siatki.push(...ulice, ...(sciany?.siatki ?? [])); for (const s of meble?.siatki ?? []) { s.renderOrder = s.name.endsWith('szyby') ? 4 : 1; siatki.push(s); } siatki.push(...(drzewa?.siatki ?? []));
  for (const s of siatki) { s.matrixAutoUpdate = false; s.castShadow = s.receiveShadow = false; s.matrix.copy(macierz); s.matrixWorldNeedsUpdate = true; }
  const e = macierz.elements, E = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0 }, stan = { widac: false }, kam = new THREE.PerspectiveCamera(50, 1.78, 1, 5e4), baza = new THREE.Matrix4(), b = baza.elements; kam.coordinateSystem = THREE.WebGPUCoordinateSystem; let pokaz = true, bez = null;
  const wOsiach = (v, k) => v[0] * e[4 * k] + v[1] * e[4 * k + 1] + v[2] * e[4 * k + 2];
  /** Raz na klatkę: `cam` — kamera klatki gry (położenie w scenie, `przod`, `prawo`, `gora`, pole widzenia). → czy dzielnica jest na obrazie. */
  function ustaw(cam) {
    const dx = cam.position.x - e[12], dy = cam.position.y - e[13], dz = cam.position.z - e[14]; E.x = dx * e[0] + dy * e[1] + dz * e[2]; E.y = dx * e[4] + dy * e[5] + dz * e[6]; E.z = dx * e[8] + dy * e[9] + dz * e[10]; const widac = pokaz && E.x * E.x + E.y * E.y + E.z * E.z < DALEKO * DALEKO && E.z > -400;
    if (widac !== stan.widac) { stan.widac = widac; for (let i = 0; i < siatki.length; i++) siatki[i].visible = widac; } if (!widac) return false; const p = cam.przod, r = cam.prawo, g = cam.gora; E.fx = wOsiach(p, 0); E.fy = wOsiach(p, 1); E.fz = wOsiach(p, 2);
    for (let k = 0; k < 3; k++) { b[k] = wOsiach(r, k); b[4 + k] = wOsiach(g, k); b[8 + k] = -wOsiach(p, k); } kam.position.set(E.x, E.y, E.z); kam.quaternion.setFromRotationMatrix(baza); if (kam.fov !== cam.fov || kam.aspect !== cam.aspect) { kam.fov = cam.fov || 50; kam.aspect = cam.aspect || 1.78; kam.updateProjectionMatrix(); } kam.updateMatrixWorld();
    const wierszy = cam.viewH || 1080, tg = tan(kam.fov * Math.PI / 360), pol = min(1.5, atan(tg * sqrt(1 + kam.aspect ** 2)) + .03), q = min(2.2, .4663 / tg * min(1.6, max(.9, wierszy / 1080)));
    domy.ustaw(E, kam, wierszy, q); meble?.ustaw(E, sin(pol), cos(pol), q, true); if (drzewa) { if (E.z < 7000 && E.x * E.x + E.y * E.y < 2e8) drzewa.ustaw(kam, wierszy); else drzewa.ukryj(); }
    for (let i = 0; i < ulice.length; i++) { const u = ulice[i].userData; ulice[i].geometry.drawRange.count = sqrt((u.x - E.x) ** 2 + (u.y - E.y) ** 2 + (u.z - E.z) ** 2) - u.r > KRAWEZNIKI * q ? u.bez : u.ile; }
    if (bez) for (const s of bez) s.visible = false; return true;
  }
  for (const s of siatki) s.visible = false; return { siatki, ulice, ustaw, stan, oko: E, kam, pokaz(wl) { pokaz = wl; },
    /** Tylko pomiar: chowa jedną część (`domy`, `ulice`, `meble`, `sciany`, `drzewa`, `szyby`), `null` pokazuje wszystko. */
    bezCzesci(co) { bez = co ? { domy: domy.siatki, ulice, meble: meble?.siatki, sciany: sciany?.siatki, drzewa: drzewa?.siatki, szyby: szyby?.siatki }[co] ?? null : null; stan.widac = null; } };
}
