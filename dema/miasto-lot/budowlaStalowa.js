// Lot Bellatorem nad miastem — BUDOWLA POKAZOWA: wieża kratownicowa z panelami fasady (panel „Budowla pokazowa”:
// brak / beton / stal — `?budowla=beton|stal`; bez parametru strona i solver jak dotąd). Pokaz dwóch ulepszeń wiązanych
// wokseli dla budowli (decyzja użytkownika 2026-12-09 „Dokończ pod budowle”, po próbie okrętu na wokselach):
//  - MATERIAŁ: beton albo STAL (`src/3d/woksele/stal.js`: klasy ciągliwe solvera — trwałe wydłużenie, zgniot i zgięcie,
//    zerwanie daleko za granicą; pula z flagą `ciagliwe` tylko na stronie ze stalą),
//  - OBRAZ Z CZĘŚCI: każdy słup, dźwigar, stężenie, pokład i panel fasady to osobna część skórowana do ≤ 4 węzłów
//    ukrytej kratownicy (`plytyOkretu.js` — ten sam moduł co blachy okrętu): części gną się z kratownicą, panel wyrwany
//    kraterem odlatuje w całości, część na oderwanym kawałku jedzie z nim; kostek wokseli i gruzu z kostek nie widać.
// Fizyka jak budynek miasta: szablon z siatki (`szablonBudynku`: pryzmat z mapy dachów, stropy, słupy, fasada, statyka
// pod g, kotwice w gruncie), dopisany do puli solvera miasta przy pierwszym trafieniu albo styku z kadłubem gracza.
// Miejsce: przed dziobem gracza; budynki miasta pod obrysem schowane (`wyczysc`).
import * as THREE from 'three/webgpu';
import { attribute, float, vec3, mix, step, smoothstep, fract, positionGeometry, abs } from 'three/tsl';
import { szablonBudynku } from '../../src/3d/woksele/szablon.js';
import { stalNaWypieku } from '../../src/3d/woksele/stal.js';
import { skorPunktow, plytyModelu } from './szablonOkretu.js';
import { utworzPlytyOkretu } from './plytyOkretu.js';

export const WIEZA = Object.freeze({
  bok: 70, wys: 280, pietro: 20,
  odleglosc: 900,                 // środek wieży przed dziobem gracza
  // trafienie: krater jak budynek, pchnięcie × J, zasięg pchnięcia × rP, rdzeń co najmniej `rdzen` (panel wyrwany, nie dziurka)
  trafienie: Object.freeze({ J: 4, rP: 1.5, rdzen: 0.7, r: 1.2 }),
  zapasPobudki: 60,
});

// — geometria części: pudło na część (24 wierzchołki, normalne ścian), numer części na wierzchołek
function zbieracz() {
  const pos = [], nor = [], uv = [], mat = [], idx = [], cz = [];
  let nCz = 0;
  const pudlo = (c, ex, ey, ez, hx, hy, hz, m) => {
    const id = nCz++;
    const osie = [[ex, hx], [ey, hy], [ez, hz]];
    for (let a = 0; a < 3; a++) for (const sgn of [1, -1]) {
      const [n, hn] = osie[a], [u, hu] = osie[(a + 1) % 3], [v, hv] = osie[(a + 2) % 3];
      const b = pos.length / 3;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        for (let k = 0; k < 3; k++) pos.push(c[k] + n[k] * hn * sgn + u[k] * hu * su * sgn + v[k] * hv * sv);
        nor.push(n[0] * sgn, n[1] * sgn, n[2] * sgn);
        uv.push((su + 1) / 2, (sv + 1) / 2);
        mat.push(m); cz.push(id);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return id;
  };
  const belka = (A, B, w, h, m) => {
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const L = Math.hypot(d[0], d[1], d[2]);
    const e = d.map((x) => x / L);
    const up = Math.abs(e[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let u = [e[1] * up[2] - e[2] * up[1], e[2] * up[0] - e[0] * up[2], e[0] * up[1] - e[1] * up[0]];
    const lu = Math.hypot(...u); u = u.map((x) => x / lu);
    const v = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
    return pudlo([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], e, u, v, L / 2, w / 2, h / 2, m);
  };
  return { pudlo, belka, wynik: () => ({ position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), mat: new Float32Array(mat), shade: null, index: new Uint32Array(idx), czesc: new Float32Array(cz), nCzesci: nCz }) };
}

/**
 * Wieża kratownicowa (moduł czysty): słupy na siatce 3 × 3 bez środka (odcinek na piętro), dźwigary obwodowe, stężenia
 * po przekątnej przęseł, pokłady (cztery ćwiartki na piętro) i panele fasady (dwa rzędy na piętro, dwa na przęsło)
 * odsunięte od linii słupów (4 górne piętra bez paneli). aMat: 0 — stal konstrukcji, 1 — panel, 2 — pokład. Wynik jak dane pliku modelu + `czesc`.
 */
export function wiezaKratowa({ bok = WIEZA.bok, wys = WIEZA.wys, pietro = WIEZA.pietro } = {}) {
  const Z = zbieracz();
  const h = bok / 2, n = Math.round(wys / pietro);
  const XS = [-h, 0, h];
  const slupy = [];
  for (const x of XS) for (const y of XS) if (x || y) slupy.push([x, y]);
  // obwód: kolejne słupy dookoła (do dźwigarów, stężeń i paneli)
  const obw = [[-h, -h], [0, -h], [h, -h], [h, 0], [h, h], [0, h], [-h, h], [-h, 0]];
  for (let k = 0; k < n; k++) {
    const z0 = k * pietro, z1 = z0 + pietro;
    for (const [x, y] of slupy) Z.belka([x, y, z0], [x, y, z1 - 0.01], 4, 4, 0);
    for (let s = 0; s < 8; s++) {
      const A = obw[s], B = obw[(s + 1) % 8];
      Z.belka([A[0], A[1], z1 - 1.5], [B[0], B[1], z1 - 1.5], 2.5, 3, 0);
      // stężenie: przekątna przęsła na zmianę
      if ((s + k) % 2) Z.belka([A[0], A[1], z0 + 1], [B[0], B[1], z1 - 2], 1.6, 1.6, 0);
      else Z.belka([B[0], B[1], z0 + 1], [A[0], A[1], z1 - 2], 1.6, 1.6, 0);
      // panele fasady: przęsło (35 j.) × piętro → 2 × 2, odsunięte o 2,2 j. na zewnątrz, szczeliny 0,5 j.
      const tx = (B[0] - A[0]) / 2, ty = (B[1] - A[1]) / 2;
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const ex = [(B[0] - A[0]) / L, (B[1] - A[1]) / L, 0];
      const nz = [ey0(A, B, h)[0], ey0(A, B, h)[1], 0];
      if (k >= n - 4) continue;          // górne piętra bez paneli: widać kratownicę
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const cx = A[0] + tx * (a + 0.5), cy = A[1] + ty * (a + 0.5);
        // osie prawoskrętne (ex, normalna, ex × normalna) — inaczej ściany pudła mają odwrócony obieg
        const ez = [ex[1] * nz[2] - ex[2] * nz[1], ex[2] * nz[0] - ex[0] * nz[2], ex[0] * nz[1] - ex[1] * nz[0]];
        Z.pudlo([cx + nz[0] * 2.2, cy + nz[1] * 2.2, z0 + (pietro * (2 * b + 1)) / 4], ex, [nz[0], nz[1], 0], ez, L / 4 - 0.25, 0.35, pietro / 4 - 0.25, 1);
      }
    }
    // pokład: cztery ćwiartki
    for (const [qx, qy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Z.pudlo([qx * h / 2, qy * h / 2, z1 - 0.6], [1, 0, 0], [0, 1, 0], [0, 0, 1], h / 2 - 0.4, h / 2 - 0.4, 0.5, 2);
  }
  return Z.wynik();
}
/** Normalna na zewnątrz ściany przęsła A → B kwadratu o pół boku h. */
function ey0(A, B, h) {
  const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  if (Math.abs(Math.abs(mx) - h) < 1e-6 && Math.abs(A[0] - B[0]) < 1e-6) return [Math.sign(mx), 0];
  return [0, Math.sign(my)];
}

/** Materiał wieży (graf raz): stal konstrukcji, jasne panele z pasami okien, ciemniejsze pokłady. */
function materialWiezy(nazwa) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = nazwa;
  const am = attribute('aMat', 'float');
  const panel = step(0.5, am).mul(float(1).sub(step(1.5, am)));
  const poklad = step(1.5, am);
  const pas = smoothstep(0.42, 0.5, abs(fract(positionGeometry.z.div(5)).sub(0.5)));
  const kPanel = mix(vec3(0.66, 0.69, 0.72), vec3(0.24, 0.3, 0.36), pas.mul(0.7));
  const kolor = mix(mix(vec3(0.34, 0.35, 0.37), kPanel, panel), vec3(0.27, 0.27, 0.29), poklad);
  m.colorNode = kolor;
  m.roughnessNode = mix(mix(float(0.45), mix(float(0.55), float(0.15), pas), panel), float(0.8), poklad);
  m.metalnessNode = mix(mix(float(0.8), float(0.35), panel), float(0.2), poklad);
  m.emissiveNode = vec3(0);
  return m;
}

/**
 * o: { renderer, scena, solver, obraz, dx, material (nakładka puli), stal, start ({ x, y, z, kurs }), zajmijWezly,
 * zwolnijWezly, zajmijSlot, zwolnijSlot, odswiezZakres, wyczysc(x, y, r) — schowanie budynków miasta pod obrysem, uwaga }.
 */
export async function utworzBudowleStalowa(o) {
  const { renderer, scena, solver, obraz, dx } = o;
  const W = WIEZA;
  const t0 = performance.now();
  const d = wiezaKratowa();
  let sz = szablonBudynku({ pozycje: d.position, indeksy: d.index, normalne: null, dx, g: 400, nakladka: o.material, klucz: 'wieza-kratowa' });
  if (o.stal) sz = { ...sz, w: stalNaWypieku(sz.w) };
  sz.z0 = 0;
  const w = sz.w, n = w.n;
  const skor = skorPunktow(sz, d.position);
  const pl = plytyModelu(sz, d, skor);
  const tSz = performance.now() - t0;
  const nazwa = o.stal ? 'wieża stalowa' : 'wieża betonowa';
  const P = utworzPlytyOkretu({ solver, obraz, d, skor, plyty: pl, cap: 2, materialSpi: materialWiezy(`${nazwa} (śpi)`), materialPlyt: materialWiezy(`${nazwa} — części`), nazwa });
  for (const m of P.siatki) scena.add(m);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  geo.setAttribute('aMat', new THREE.BufferAttribute(d.mat, 1));
  geo.setIndex(new THREE.BufferAttribute(d.index, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, P.material);
  mesh.name = `${nazwa} (śpi)`;
  mesh.castShadow = true; mesh.receiveShadow = true;
  scena.add(mesh);

  const b = { x: 0, y: 0, kat: 0, stan: 'spi', od: -1, slot: -1, tPobudki: 0 };
  const h = W.bok / 2 + 3;
  let start = null;
  function ustawStart(st) {
    start = { ...st };
    if (b.stan !== 'spi') return;
    b.x = st.x + Math.cos(st.kurs) * W.odleglosc; b.y = st.y + Math.sin(st.kurs) * W.odleglosc; b.kat = st.kurs;
    mesh.position.set(b.x, b.y, 0); mesh.rotation.set(0, 0, b.kat); mesh.updateMatrixWorld(true);
    o.wyczysc?.(b.x, b.y, h * 1.5);
  }
  ustawStart(o.start ?? { x: 0, y: 0, z: 720, kurs: Math.PI / 2 });

  const AO = obraz.atrybuty;
  const doW = (a, s, c) => { if (c > 0) { a.addUpdateRange(s, c); a.needsUpdate = true; } };
  const stat = { pobudki: 0, trafienia: 0 };
  function obudz() {
    if (b.stan !== 'spi') return b.stan === 'zyje';
    const od = o.zajmijWezly(n);
    if (od < 0) return false;
    const s = o.zajmijSlot();
    const tp = performance.now();
    solver.pula.dopisz(w, { od, x: b.x, y: b.y, kat: b.kat, oi: s.oi, oj: s.oj, og: s.og });
    const dane = AO.dane.array, rama = AO.rama.array, pm = sz.posModelu ?? w.pos;
    const cs = Math.cos(b.kat), sn = Math.sin(b.kat);
    for (let q = 0; q < n; q++) {
      const i = od + q, d0 = 8 * i, r0 = 12 * i;
      dane[d0] = pm[3 * q]; dane[d0 + 1] = pm[3 * q + 1]; dane[d0 + 2] = pm[3 * q + 2]; dane[d0 + 3] = 0;
      dane[d0 + 4] = 127; dane[d0 + 5] = 1; dane[d0 + 6] = 0; dane[d0 + 7] = w.flagi[q];   // kostki niewidoczne
      rama[r0] = cs; rama[r0 + 1] = sn; rama[r0 + 2] = 0; rama[r0 + 3] = 0;
      rama[r0 + 4] = -sn; rama[r0 + 5] = cs; rama[r0 + 6] = 0; rama[r0 + 7] = 0;
      rama[r0 + 8] = 0; rama[r0 + 9] = 0; rama[r0 + 10] = 1; rama[r0 + 11] = 31;            // bez gruzu z kostek
    }
    doW(AO.dane, 8 * od, 8 * n); doW(AO.rama, 12 * od, 12 * n);
    P.dodaj(0, od);
    P.poza(0, { x: b.x, y: b.y, z: 0, kurs: b.kat, vx: 0, vy: 0, om: 0 });
    mesh.visible = false;
    b.stan = 'zyje'; b.od = od; b.slot = s.slot;
    b.tPobudki = performance.now() - tp;
    stat.pobudki++;
    o.odswiezZakres();
    return true;
  }
  const doLok = (x, y, z, out) => {
    const cs = Math.cos(b.kat), sn = Math.sin(b.kat), ex = x - b.x, ey = y - b.y;
    out[0] = cs * ex + sn * ey; out[1] = -sn * ex + cs * ey; out[2] = z;
    return out;
  };
  const _l = [0, 0, 0];
  const wPudle = (x, y, z, m) => { doLok(x, y, z, _l); return Math.abs(_l[0]) <= h + m && Math.abs(_l[1]) <= h + m && _l[2] >= -m && _l[2] <= W.wys + m; };

  function trafienie({ x, y, z, dir = [0, 0, -1], r = 14, J = 60, glebokosc = 0, rodz = 'mala', rdzen = 0.5, rTunelu = 0.8, cofniecie = 0 }) {
    if (!wPudle(x, y, z, dx) && !wPudle(x + dir[0] * dx, y + dir[1] * dx, z + dir[2] * dx, dx)) return null;
    let f = 0;
    if (b.stan === 'spi') { if (!obudz()) return null; f = 1; }
    stat.trafienia++;
    const T = W.trafienie, rr = r * T.r;
    const lista = [];
    const krok = Math.max(0.8 * rr * Math.max(0.5, rTunelu), 0.9 * dx);
    const ile = glebokosc > 0 ? Math.max(1, Math.round(glebokosc / krok)) : 0;
    for (let k = 0; k <= ile; k++) {
      const s = k ? k * krok : -cofniecie * rr;
      lista.push({ f: f + k, nos: -1, x: x + dir[0] * s, y: y + dir[1] * s, z: Math.max(dx * 0.5, z + dir[2] * s), r: k ? rr * rTunelu : rr, rdzen: Math.max(rdzen, T.rdzen), rS: 1, J: k ? 0 : J * T.J, tau: 0.08, rP: 1.4 * rr * T.rP, dz: 0, usunStojace: true, rodz: k ? 'taran' : rodz });
    }
    solver.dodajKratery(lista);
    return { budynek: true, wylot: null, r: rr, kraterow: lista.length };
  }
  /** Promień kursora w śpiącą wieżę (pudło): { t } albo null. */
  function cel(O, D, tMax) {
    if (b.stan !== 'spi') return null;
    const cs = Math.cos(b.kat), sn = Math.sin(b.kat);
    const ox = cs * (O.x - b.x) + sn * (O.y - b.y), oy = -sn * (O.x - b.x) + cs * (O.y - b.y), oz = O.z;
    const dX = cs * D.x + sn * D.y, dY = -sn * D.x + cs * D.y, dZ = D.z;
    let tA = 0, tB = tMax;
    for (const [oo, dd, lo, hi] of [[ox, dX, -h, h], [oy, dY, -h, h], [oz, dZ, 0, W.wys]]) {
      if (Math.abs(dd) < 1e-12) { if (oo < lo || oo > hi) return null; continue; }
      let a = (lo - oo) / dd, c = (hi - oo) / dd;
      if (a > c) { const t = a; a = c; c = t; }
      tA = Math.max(tA, a); tB = Math.min(tB, c);
      if (tA > tB) return null;
    }
    return { t: tA };
  }
  function kadlub(k) {
    if (b.stan === 'usunieta') return false;
    const rk = Math.hypot(k.hx, k.hy) + h * 1.42 + W.zapasPobudki;
    if ((b.x - k.cx) ** 2 + (b.y - k.cy) ** 2 > rk * rk || k.z0 > W.wys + W.zapasPobudki) return false;
    if (b.stan === 'spi') obudz();
    return b.stan === 'zyje';
  }

  return {
    get stal() { return !!o.stal; },
    aktywne: () => b.stan === 'zyje',
    krok() {}, klatka() {}, odczytPedu() {},
    poKroku: (r_) => P.krok(r_),
    rozgrzejKernele: (r_) => P.rozgrzejKernel(r_),
    trafienie, cel, kadlub, obudz, ustawStart,
    trybyPlyt: () => P.tryby(renderer, 0),
    /** Punkt wieży w świecie (lx, ly w układzie wieży, lz od gruntu). */
    punkt(lx = 0, ly = 0, lz = W.wys / 2, out = new THREE.Vector3()) { const cs = Math.cos(b.kat), sn = Math.sin(b.kat); return out.set(b.x + cs * lx - sn * ly, b.y + sn * lx + cs * ly, lz); },
    rozgrzewka() {
      const k = P.rozgrzewka();
      mesh.frustumCulled = false;
      return () => { k(); mesh.frustumCulled = true; };
    },
    odbuduj() {
      if (b.od >= 0) { solver.pula.zwolnij(b.od, n); o.zwolnijWezly(b.od, n); P.usun(0); }
      if (b.slot >= 0) o.zwolnijSlot(b.slot);
      b.stan = 'spi'; b.od = -1; b.slot = -1; mesh.visible = true;
      if (start) ustawStart(start);
      o.odswiezZakres();
    },
    stats: () => ({ material: o.stal ? 'stal' : 'beton', stan: b.stan, wezly: n, czesci: pl.nP, trojkaty: d.index.length / 3, wierzcholki: d.position.length / 3, szablonMs: Math.round(tSz), pobudkaMs: +b.tPobudki.toFixed(2), x: Math.round(b.x), y: Math.round(b.y), ...stat, widok: P.stats() }),
  };
}
