// PALMA NOVA — KADŁUB RINGU PRZY ZAPADLISKU. Bierze gotową siatkę kadłuba (pełnego albo z przerwą na tor) i wycina z niej ujście: ścianę
// kanału, krawężnik i pokład wewnątrz pół elipsy. Brzegi trójkątów liczy dokładnie, więc działa przy każdym podziale wierszy.
// Do tej samej siatki, w tym samym materiale, dokłada podkład: mury za modułami „Podszewka” i zaporą, żeby w szczelinach między modelami
// nie było widać pustego kadłuba, oraz nabrzeże w miejscu dawnego pasażu. Modele miasta stoją przed podkładem i na nim.
import * as THREE from 'three/webgpu';
import { PRZESLA_UJSCIA } from '../../game/miastoB/uklad.js';

/** Podkład stoi tyle za licem muru i tyle pod półką [m]; przód nabrzeża i jego wysokość; szerokość grobli przy lagunie. */
const ZA_MUREM = 14, POD_POLKA = 8, Y_NABRZEZA = -1650, H_NABRZEZA = 19, H_ZA_BASTIONEM = 8, Z_POKLADU = -842, SZER_GROBLI = 62;
/** Kadłub do tej wysokości zostaje: dno kanału i spód ringu. Otwór zaczyna się tuż za płytami dna żeber (y −1185), więc ich nie nacina. */
const Z_DNA = -2690, G_OTWORU = -974, KROKOW = 72;

/** Próg między kanałem a czarną wodą portu [g od, g do]: przód tuż za płytami dna (y −1185), tył już w wodzie. */
const PROG_PORTU = Object.freeze([-982, -971]);

/** Brama Drugiego Dna w murze na promieniu .505 [° elipsy]: środek i połowa otworu (łuk 1500 m z zapasem na węgary). */
const BRAMA_DNA = Object.freeze({ kat: 57, pol: 29 });
/** Obrys otworu w planie (x, g), wypukły, w kierunku rosnącego kąta. */
export function obrysUjscia({ x, g, a, b }, zapas = 0) {
  const w = [[x + a + zapas, G_OTWORU], ...Array.from({ length: KROKOW + 1 }, (_, i) => { const k = Math.PI * i / KROKOW; return [x + (a + zapas) * Math.cos(k), g + (b + zapas) * Math.sin(k)]; }), [x - a - zapas, G_OTWORU]];
  return w;
}

/** Odejmuje od trójkątów (narożniki { x, g, z, d: numer narożnika i wagi }) wypukły obszar planu: zwraca wielokąty na zewnątrz. */
function odejmij(wielokat, obrys) {
  const wynik = [];
  let reszta = wielokat;
  for (let i = 0; i < obrys.length && reszta.length > 2; i++) {
    const [ax, ag] = obrys[i], [bx, bg] = obrys[(i + 1) % obrys.length], nx = -(bg - ag), ng = bx - ax;      // w lewo od krawędzi, czyli do środka
    const dl = Math.sqrt(nx * nx + ng * ng);
    if (dl < 1e-6) continue;
    const od = (p) => ((p.x - ax) * nx + (p.g - ag) * ng) / dl, zew = [], wew = [];
    for (let k = 0; k < reszta.length; k++) {
      const p = reszta[k], q = reszta[(k + 1) % reszta.length], a = od(p), b = od(q);
      if (a >= 0) wew.push(p); if (a <= 0) zew.push(p);
      if (a * b < 0) { const f = a / (a - b), m = { x: p.x + (q.x - p.x) * f, g: p.g + (q.g - p.g) * f, w: p.w.map((v, j) => v + (q.w[j] - v) * f) }; wew.push(m); zew.push(m); }
    }
    if (zew.length > 2) wynik.push(zew);
    reszta = wew;
  }
  return wynik;
}

/** `geo` — siatka kadłuba w osiach grupy ringu, `M` — { uklad, cx, cy, r, kat } z `korpusOrbity21`, `barwy` — role i emisja. */
export function kadlubZUjsciem(geo, M, barwy) {
  const { uklad: U, cx, cy } = M, Z = U.dane.zapadlisko, H = U.dane, obrys = obrysUjscia(Z), P0 = geo.attributes.position.array, C0 = geo.attributes.color.array, I0 = geo.index.array, w = {};
  const poz = [], kol = [], ind = [], zostaje = [];
  const n0 = P0.length / 3, plan = new Float64Array(n0 * 2);
  for (let i = 0; i < n0; i++) { U.naPlan(P0[3 * i] - cx, P0[3 * i + 1] - cy, 0, w); plan[2 * i] = w.x; plan[2 * i + 1] = w.g; }
  const xa = Z.x - Z.a, xb = Z.x + Z.a, gb = Z.g + Z.b;
  let wyciete = 0;
  for (let i = 0; i < I0.length; i += 3) {
    const v = [I0[i], I0[i + 1], I0[i + 2]], x = v.map((j) => plan[2 * j]), g = v.map((j) => plan[2 * j + 1]);
    const blisko = Math.max(...v.map((j) => P0[3 * j + 2])) > Z_DNA && Math.max(...x) > xa && Math.min(...x) < xb && Math.max(...g) > G_OTWORU && Math.min(...g) < gb && Math.max(...x) - Math.min(...x) < 60000;
    if (!blisko) { zostaje.push(...v); continue; }
    const kawalki = odejmij(v.map((_, k) => ({ x: x[k], g: g[k], w: [0, 1, 2].map((q) => (q === k ? 1 : 0)) })), obrys);
    wyciete++;
    for (const p of kawalki) for (let k = 1; k + 1 < p.length; k++) {
      const t = [p[0], p[k], p[k + 1]], q = t.map((r) => [0, 1, 2].map((c) => r.w.reduce((s, m, j) => s + m * P0[3 * v[j] + c], 0)));
      const e = [0, 1, 2].map((c) => q[1][c] - q[0][c]), f = [0, 1, 2].map((c) => q[2][c] - q[0][c]), pole = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
      if (pole < 1) continue;
      for (const r of q) { ind.push(n0 + poz.length / 3); poz.push(...r); kol.push(C0[4 * v[0]], C0[4 * v[0] + 1], C0[4 * v[0] + 2], C0[4 * v[0] + 3]); }
    }
  }
  const odPodkladu = ind.length;
  // ── Podkład: czworokąty w planie, normalna w stronę `ku` ──
  const punkt = (x, g, h) => { U.naRing(x, g, h, w); return [w.x + cx, w.y + cy, w.z]; };
  const plyta = (a, b, c, d, ku, rola) => {
    const q = [a, b, c, d].map((p) => punkt(...p)), k = punkt(a[0] + ku[0], a[1] + ku[1], a[2] + ku[2]), e = [0, 1, 2].map((i) => q[1][i] - q[0][i]), f = [0, 1, 2].map((i) => q[2][i] - q[0][i]);
    const n = (e[1] * f[2] - e[2] * f[1]) * (k[0] - q[0][0]) + (e[2] * f[0] - e[0] * f[2]) * (k[1] - q[0][1]) + (e[0] * f[1] - e[1] * f[0]) * (k[2] - q[0][2]);
    if (n < 0) q.reverse();
    const [rgb, em] = barwy[rola], v = n0 + poz.length / 3;
    for (const r of q) { poz.push(...r); kol.push(...rgb, em); }
    ind.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  const S = [[Z.x + Z.a, Z.g - 360], ...Array.from({ length: KROKOW + 1 }, (_, i) => { const k = Math.PI * i / KROKOW; return [Math.cos(k), Math.sin(k)]; })];
  let gora = H_NABRZEZA;
  Z.pietra.forEach(([q, dol], nr) => {
    const p = (i) => (i < 0 ? [Z.x + Z.a * q + ZA_MUREM, G_OTWORU] : i > KROKOW ? [Z.x - Z.a * q - ZA_MUREM, G_OTWORU] : [Z.x + (Z.a * q + ZA_MUREM) * S[i + 1][0], Z.g + (Z.b * q + ZA_MUREM) * S[i + 1][1]]);
    for (let i = -1; i <= KROKOW; i++) {
      const [a, b] = [p(i), p(i + 1)], ku = [Z.x - (a[0] + b[0]) / 2, Z.g - (a[1] + b[1]) / 2 + (i < 0 || i === KROKOW ? 0 : 1), 0];
      // Otwory, za którymi stoi wnętrze: Brama Drugiego Dna w dolnym murze i wlot kolejki w Kurtynie. W rowie pod Kołem półki nad murem nie ma.
      const kat = 180 * (i + .5) / KROKOW;
      if ((nr === 3 && Math.abs(kat - BRAMA_DNA.kat) < BRAMA_DNA.pol) || (nr === 0 && Math.abs(kat - Z.kurtyna[0] * 180 / Math.PI) < 90 / KROKOW)) continue;
      const szczyt = nr ? Math.min(gora, ...[a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].map(([x, g]) => U.woda.dnoZapadu(Z.x + (x - Z.x) * 1.02, Z.g + (g - Z.g) * 1.02) ?? gora)) : gora;
      if (szczyt <= dol) continue;
      plyta([...a, dol - POD_POLKA], [...b, dol - POD_POLKA], [...b, szczyt], [...a, szczyt], ku, nr < 2 ? 'pomostC' : 'glebiaC');
    }
    gora = dol;
  });
  // Nabrzeże w miejscu pasażu [x od, x do, g przodu, g tyłu, wierzch h]: pod groblą przy lagunie (przed nią stoi przód dawnego pasażu), za
  // bastionem zachodnim niżej niż jego tarasy, przy ujściu cały pas do linii tarasu. Za ujściem stoi bastion i dawny pasaż.
  const y = (v) => -2160 - v, gP = y(Y_NABRZEZA), krawedz = H.grobla.g + SZER_GROBLI, hDna = Z_POKLADU + 419, bastion = U.miejsce((PRZESLA_UJSCIA[0] - 1) * U.orbita.krok);
  for (const [x0, x1, g0, g1, h] of [[U.pas[0], bastion, H.grobla.g + 2, krawedz, H_NABRZEZA], [bastion, H.grobla.x[1], gP, krawedz, H_ZA_BASTIONEM], [H.grobla.x[1], xa, gP, 4, H_NABRZEZA]]) {
    const n = Math.ceil((x1 - x0) / 946);
    for (let i = 0; i < n; i++) {
      const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n;
      plyta([a, g0, hDna], [b, g0, hDna], [b, g0, h], [a, g0, h], [0, -1, 0], 'metalC');
      plyta([a, g0, h], [b, g0, h], [b, g1, h], [a, g1, h], [0, 0, 1], 'pomostC');
    }
  }
  // Czoła nabrzeża przy otworze: ściana kanału jest tam otwarta, więc widać grubość pokładu.
  for (const [x, ku, h] of [[xa, 1, H_NABRZEZA], [xb, -1, 0]]) plyta([x, gP, hDna], [x, 4, hDna], [x, 4, h], [x, gP, h], [ku, 0, 0], 'metalC');
  // Próg portu: czarna woda dna leży 24 m nad płytami kanału. Bez ściany w tej szczelinie widać było planetę pod ringiem.
  const hW = H.lustroDna, [g0, g1] = PROG_PORTU, hD = Z_DNA - 20 + 419;
  for (let i = 0; i < 8; i++) {
    const a = xa - 40 + (xb - xa + 80) * i / 8, b = xa - 40 + (xb - xa + 80) * (i + 1) / 8;
    plyta([a, g0, hD], [b, g0, hD], [b, g0, hW + 3], [a, g0, hW + 3], [0, -1, 0], 'metalC');
    plyta([a, g0, hW + 3], [b, g0, hW + 3], [b, g1, hW + 3], [a, g1, hW + 3], [0, 0, 1], 'pomostC');
    plyta([a, g1, hW - 4], [b, g1, hW - 4], [b, g1, hW + 3], [a, g1, hW + 3], [0, 1, 0], 'pomostC');
    plyta([a, g0 - .4, hW - 3], [b, g0 - .4, hW - 3], [b, g0 - .4, hW - 1], [a, g0 - .4, hW - 1], [0, -1, 0], 'lampkaC');
  }

  const nowa = new THREE.BufferGeometry(), poz1 = new Float32Array(P0.length + poz.length), kol1 = new Float32Array(C0.length + kol.length), ind1 = new Uint32Array(zostaje.length + ind.length);
  poz1.set(P0); poz1.set(poz, P0.length); kol1.set(C0); kol1.set(kol, C0.length); ind1.set(zostaje); ind1.set(ind, zostaje.length);
  nowa.setAttribute('position', new THREE.BufferAttribute(poz1, 3)); nowa.setAttribute('color', new THREE.BufferAttribute(kol1, 4)); nowa.setIndex(new THREE.BufferAttribute(ind1, 1));
  Object.assign(nowa.userData, geo.userData, { ujscieB: { wyciete, brzeg: [zostaje.length, zostaje.length + odPodkladu], podklad: [zostaje.length + odPodkladu, ind1.length] } });
  nowa.computeVertexNormals(); nowa.computeBoundingSphere();
  geo.dispose();
  return nowa;
}
