// KADŁUB RINGU TERRA NOVY Z PRZERWĄ na tor szybkiego ruchu. Zastępuje `geometriaKorpusu` z `portyC.js` tylko wtedy, gdy ring ma
// przerwę (`korpus.przerwa` z `orbita21.js`); liczby krawędzi, otworów i rampy daje `src/game/ringStocznia/krawedziePrzerwy21.js`.
// Wszystko idzie do jednej siatki w barwach i kodach świecenia makiety, więc materiał i rysunek zostają te same.
//
//   kadlub     powłoka bez odcinka przerwy i z otworami w dnie kanału nad rampą i zjazdem pustych platform oraz obie ściany kadłuba z otworami na portale czół
//   miasto     ściany w przekroju tarasu i pasaży nad pokładem
//   wnetrze    płyty dna przy otworze rampy, ślepe szyby pasów bocznych miasta A i kadłub miasta B od środka, z grodzią za końcem
//              toru: bez nich przez portale widać by było niebo, bo powłoka ma tylko zewnętrzną stronę
import * as THREE from 'three/webgpu';
import { DNO_KANALU_21 } from '../../game/ringStocznia/krawedziePrzerwy21.js';

/** Numer pola profilu, które jest poziomym pokładem od strony kosmosu (bok 1950…10 600 m): z własną siatką (`src/3d/lewa21/poklad.js`) kadłub je oddaje. */
export const polePokladu = (profil) => profil.findIndex((p, j) => { const q = profil[(j + 1) % profil.length]; return p[1] === q[1] && p[0] > 0 && p[0] < 2500 && q[0] > 10000; });
/** Spód pokładu widziany z wnętrza kadłuba: pasy między wykopami szyn, pod płytą. Ostatni sięga krawędzi pokładu, która zmienia bok wzdłuż ringu (`brzeg21.js`), i kończy się `skraj` metrów przed nią. */
const POD_POKLADEM = Object.freeze({ z: -880, skraj: 40, pasy: [[1950, 2350], [3450, 4440], [5130, Infinity]] });

/** Ściany krawędzi stoją za czołami miast z Blendera (`assets/terra-nova/tor21/brama-*`, `klif-*`): gładkie i ciemne, żeby w szczelinach
 *  między bryłami czoła nic nie świeciło. Domykają bryłę miasta także wtedy, gdy czoła jeszcze się wczytują. */
const ROLA_SCIANY = 'glebiaC';

/** Część wielokąta po jednej stronie prostej `os` = c (`znak` +1: większe). Przecięcie liczy się od tego samego końca krawędzi, więc sąsiednie pola mają wspólne punkty. */
function przytnij(w, os, c, znak) {
  const wynik = [];
  for (let i = 0; i < w.length; i++) {
    const a = w[i], b = w[(i + 1) % w.length], da = (a[os] - c) * znak, db = (b[os] - c) * znak;
    if (da >= 0) wynik.push(a);
    if (da * db >= 0) continue;
    const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a], f = (c - p[os]) / (q[os] - p[os]);
    const x = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    x[os] = c;
    wynik.push(x);
  }
  return wynik;
}
const pole = (w) => { let s = 0; for (let i = 0; i < w.length; i++) { const a = w[i], b = w[(i + 1) % w.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

function trojkaty(w) {
  const v = w.filter((p, i) => { const q = w[(i + 1) % w.length]; return p[0] !== q[0] || p[1] !== q[1]; });
  if (v.length < 3 || Math.abs(pole(v)) < 1e-3) return [];
  if (pole(v) < 0) v.reverse();
  return THREE.ShapeUtils.triangulateShape(v.map((p) => new THREE.Vector2(p[0], p[1])), []).map((f) => f.flatMap((i) => v[i]));
}

/** Ściana w obrysie wielokąta z prostokątnymi otworami [{ rola, t: trójkąty }]: proste przez krawędzie otworów dzielą ją na pola. */
function polaSciany(obrys, otwory) {
  let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [y, z] of obrys) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const Y = new Set([y0, y1]), Z = new Set([z0, z1]), wynik = [];
  for (const [a, b, c, d] of otwory) { Y.add(a); Y.add(b); Z.add(c); Z.add(d); }
  const osie = (s, a, b) => [...s].filter((x) => x >= a && x <= b).sort((p, q) => p - q), ys = osie(Y, y0, y1), zs = osie(Z, z0, z1);
  for (let i = 1; i < ys.length; i++) {
    const kolumna = przytnij(przytnij(obrys, 0, ys[i - 1], 1), 0, ys[i], -1), y = (ys[i - 1] + ys[i]) / 2;
    if (kolumna.length > 2) for (let j = 1; j < zs.length; j++) {
      const z = (zs[j - 1] + zs[j]) / 2;
      if (otwory.some(([a, b, c, d]) => y > a && y < b && z > c && z < d)) continue;
      const t = trojkaty(przytnij(przytnij(kolumna, 1, zs[j - 1], 1), 1, zs[j], -1));
      if (t.length) wynik.push({ rola: ROLA_SCIANY, t });
    }
  }
  return wynik;
}

/** Bufor czworokątów i trójkątów w układzie (łuk, bok, z). Prawoskrętny jak scena: łuk × bok = góra. */
class Budowa {
  constructor(n, naScene, barwy) { this.poz = new Float32Array(n * 3); this.kolor = new Float32Array(n * 4); this.ind = []; this.v = 0; this.naScene = naScene; this.barwy = barwy; }
  punkt(s, y, z, rola) {
    const [rgb, emisja] = this.barwy[rola], v = this.v++;
    this.naScene(s, y, z, this.poz, 3 * v);
    this.kolor.set(rgb, 4 * v); this.kolor[4 * v + 3] = emisja;
    return v;
  }
  /** Czworokąt [s, y, z] × 4 po obwodzie, odwrócony tak, żeby patrzył w stronę `ku` (składowe w tym samym układzie). */
  plyta(a, b, c, d, ku, rola) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = (e[1] * f[2] - e[2] * f[1]) * ku[0] + (e[2] * f[0] - e[0] * f[2]) * ku[1] + (e[0] * f[1] - e[1] * f[0]) * ku[2];
    const v = [a, ...(n < 0 ? [d, c, b] : [b, c, d])].map((p) => this.punkt(p[0], p[1], p[2], rola));
    this.ind.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  /** Pola ściany (`polaSciany`) w przekroju `s`, zwrócone ku rosnącemu (+1) albo malejącemu łukowi. */
  sciana(pola, s, zwrot) {
    for (const { rola, t: lista } of pola) for (const t of lista)
      for (const i of ((t[2] - t[0]) * (t[5] - t[1]) - (t[3] - t[1]) * (t[4] - t[0])) * zwrot > 0 ? [0, 2, 4] : [0, 4, 2]) this.ind.push(this.punkt(s, t[i], t[i + 1], rola));
  }
}

export function geometriaKadlubaPrzerwy({ profil, punkty, n, przerwa: P, bezPokladu = false }, barwy) {
  const poklad = bezPokladu ? polePokladu(profil) : -1;
  const k = profil.length, obrys = profil.map(([y, z]) => [y, z]), { luk, krawedzie, rampy, klapa, studnie, szyby, wnetrze } = P, dno = profil.findIndex((p, j) => p[1] === -2700 && profil[(j + 1) % k][1] === -2700);
  if (dno < 0 || luk.length !== n) throw new Error('Kadłub z przerwą: niezgodny profil albo wiersze');
  const sciany = krawedzie.map((e) => ({ e, kadlub: polaSciany(obrys, e.otwory), nad: e.nadPokladem.map((w) => polaSciany(w, [])) }));
  const grodz = [{ rola: 'glebiaC', t: trojkaty(obrys) }], ile = (pola) => pola.reduce((s, q) => s + q.t.length, 0);
  const trojkatow = sciany.reduce((s, q) => s + ile(q.kadlub) + q.nad.reduce((a, w) => a + ile(w), 0), ile(grodz));
  const wB = luk.findIndex((s) => s === wnetrze);
  if (wB < 0) throw new Error('Kadłub z przerwą: brak wiersza na końcu toru');
  const naScene = (s, y, z, t, i) => { const a = P.kat - s / P.r; t[i] = P.cx + (P.r + y) * Math.cos(a); t[i + 1] = P.cy + (P.r + y) * Math.sin(a); t[i + 2] = z; };
  const klucz = (s) => (s >= krawedzie[1].s - 1000 ? s : s + 1e9), wA = P.wnetrzeA ? luk.findIndex((s) => klucz(s) >= klucz(P.wnetrzeA.od)) : n;
  const b = new Budowa((n - 1 + wB + (n - Math.min(n, wA))) * k * 4 + 5 * trojkatow + 3000, naScene, barwy), zakresy = {};
  const koniecCzesci = (nazwa, od) => { zakresy[nazwa] = [od, b.ind.length]; return b.ind.length; };

  // Powłoka: ta sama kolejność wierzchołków co w `geometriaKorpusu`, tylko bez zamknięcia pierścienia.
  const nadRampa = (i) => { const s = (luk[i] + luk[i + 1]) / 2; return luk[i + 1] > luk[i] && rampy.some((q) => s > q.od && s < q.do); };
  const pas = (i, j, rola, odSrodka) => {
    const q = (j + 1) % k, A = i * k, B = A + k, v = b.v, [rgb, emisja] = barwy[rola];
    for (let m = 0; m < 4; m++, b.v++) {
      const p = 3 * ((m === 0 || m === (odSrodka ? 1 : 3) ? A : B) + (m === 0 || m === (odSrodka ? 3 : 1) ? j : q)), d = 3 * b.v, e = 4 * b.v;
      b.poz[d] = punkty[p]; b.poz[d + 1] = punkty[p + 1]; b.poz[d + 2] = punkty[p + 2];
      b.kolor[e] = rgb[0]; b.kolor[e + 1] = rgb[1]; b.kolor[e + 2] = rgb[2]; b.kolor[e + 3] = emisja;
    }
    b.ind.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) if (j !== poklad && (j !== dno || !nadRampa(i))) pas(i, j, profil[j][2], false);
  for (const { e, kadlub } of sciany) b.sciana(kadlub, e.s, e.zwrot);
  let od = koniecCzesci('kadlub', 0);
  for (const { e, nad } of sciany) for (const w of nad) b.sciana(w, e.s, e.zwrot);
  od = koniecCzesci('miasto', od);

  // Płyty dna: żebra nad otworem rampy tracą swoje, a sięgają poza otwór, więc resztę dna kładziemy tu.
  const D = DNO_KANALU_21;
  for (const [s0, s1, strona] of rampy.flatMap((q) => q.plyty)) {
    b.plyta([s0, -D.pol, D.wierzch], [s1, -D.pol, D.wierzch], [s1, D.pol, D.wierzch], [s0, D.pol, D.wierzch], [0, 0, 1], 'szynaC');
    const s = strona > 0 ? s1 : s0;
    b.plyta([s, -D.pol, D.spod], [s, D.pol, D.spod], [s, D.pol, D.wierzch], [s, -D.pol, D.wierzch], [strona, 0, 0], 'ramaC');
  }
  // Dno nad studniami nawy: z kanału płyta jak wszędzie, od spodu jej nie ma, więc przez latarnię widać niebo i ściany kanału.
  for (const [s0, s1] of studnie) b.plyta([s0, -D.pol, D.wierzch], [s1, -D.pol, D.wierzch], [s1, D.pol, D.wierzch], [s0, D.pol, D.wierzch], [0, 0, 1], 'szynaC');
  // Ślepe szyby pasów bocznych w kadłubie miasta A: cztery ściany do środka, linia światła na bokach, dno na końcu.
  for (const { s, zwrot, dl, y0, y1, z0, z1, obudowa = 0 } of szyby) {
    const kroki = Math.ceil(dl / 946), x = (i) => s - zwrot * dl * i / kroki, lampa = (z0 + z1) / 2;
    for (let i = 0; i < kroki; i++) {
      const p = x(i), q = x(i + 1);
      b.plyta([p, y0, z0], [q, y0, z0], [q, y1, z0], [p, y1, z0], [0, 0, 1], 'szynaC');
      b.plyta([p, y0, z1], [q, y0, z1], [q, y1, z1], [p, y1, z1], [0, 0, -1], 'glebiaC');
      for (const [y, ku] of [[y0, 1], [y1, -1]])
        for (const [a, c, rola] of [[z0, lampa - 14, 'szynaC'], [lampa - 14, lampa + 14, 'bielC'], [lampa + 14, z1, 'glebiaC']])
          b.plyta([p, y, a], [q, y, a], [q, y, c], [p, y, c], [0, ku, 0], rola);
    }
    const q = x(kroki);
    // W nawie tunelu pod miastem szyb jest widoczny z zewnątrz: płaszcz z pasem światła i ściana czołowa z wrotami.
    if (obudowa) {
      const Y0 = y0 - obudowa, Y1 = y1 + obudowa, Z1 = z1 + obudowa, koniec = q - zwrot * obudowa, lampa = z0 + 260;
      for (let i = 0; i < kroki; i++) {
        const p = i ? x(i) : s, r = i === kroki - 1 ? koniec : x(i + 1);
        b.plyta([p, Y0, Z1], [r, Y0, Z1], [r, Y1, Z1], [p, Y1, Z1], [0, 0, 1], 'ramaC');
        for (const [y, ku] of [[Y0, -1], [Y1, 1]]) for (const [a, c, rola] of [[z0, lampa - 9, 'szynaC'], [lampa - 9, lampa + 9, 'bielC'], [lampa + 9, Z1 - 60, 'metalC'], [Z1 - 60, Z1, 'ramaC']]) b.plyta([p, y, a], [r, y, a], [r, y, c], [p, y, c], [0, ku, 0], rola);
      }
      const M = 70; for (const [ya, yb, za, zb, rola] of [[Y0, Y1, z0, Z1, 'ramaC'], [Y0 + M, Y1 - M, z0, Z1 - M, 'szynaC']]) { const dx = rola === 'szynaC' ? -zwrot * 2 : 0; b.plyta([koniec + dx, ya, za], [koniec + dx, yb, za], [koniec + dx, yb, zb], [koniec + dx, ya, zb], [-zwrot, 0, 0], rola); }
      const sr = (Y0 + Y1) / 2; b.plyta([koniec - zwrot * 4, sr - 5, z0], [koniec - zwrot * 4, sr + 5, z0], [koniec - zwrot * 4, sr + 5, Z1 - M], [koniec - zwrot * 4, sr - 5, Z1 - M], [-zwrot, 0, 0], 'turkusC');      // szczelina wrót
    }
    // Na końcu szybu kurtyna śluzy: statki pasów bocznych pojawiają się i znikają w jej ciemnym polu.
    for (const [m, rola, dx] of [[0, 'szynaC', 0], [40, 'turkusC', 2], [58, 'glebiaC', 4]]) b.plyta([q + zwrot * dx, y0 + m, z0 + m], [q + zwrot * dx, y1 - m, z0 + m], [q + zwrot * dx, y1 - m, z1 - m], [q + zwrot * dx, y0 + m, z1 - m], [zwrot, 0, 0], rola);
  }
  // Szyb pod klapą, z której wynurzają się platformy kolejki: posadzka, strop poza otworem, boki z linią światła i kurtyna śluzy z tyłu.
  {
    // Z tunelem pod miastem szyb kończy się na jego stropie i nie ma posadzki ani kurtyny: platformy wynurzają się z toru głównego.
    const { od: s0, do: s1, pol: y, otwor, otwarta } = klapa, z0 = otwarta ? P.stropTunelu : klapa.dno, z1 = D.spod - 1, lampa = (z0 + z1) / 2, kroki = Math.ceil((s1 - s0) / 946), x = (i) => s0 + (s1 - s0) * i / kroki;
    for (let i = 0; i < kroki; i++) {
      const p = x(i), q = x(i + 1);
      if (!otwarta) b.plyta([p, -y, z0], [q, -y, z0], [q, y, z0], [p, y, z0], [0, 0, 1], 'szynaC');
      for (const ku of [1, -1]) for (const [a, c, rola] of [[z0, lampa - 16, 'szynaC'], [lampa - 16, lampa + 16, 'bielC'], [lampa + 16, z1, 'glebiaC']]) b.plyta([p, -ku * y, a], [q, -ku * y, a], [q, -ku * y, c], [p, -ku * y, c], [0, ku, 0], rola);
    }
    for (const [p, q] of [[s0, otwor.od], [otwor.do, s1]]) b.plyta([p, -y, z1], [q, -y, z1], [q, y, z1], [p, y, z1], [0, 0, -1], 'glebiaC');
    b.plyta([s1, -y, z0], [s1, y, z0], [s1, y, z1], [s1, -y, z1], [-1, 0, 0], 'szynaC');
    if (otwarta) b.plyta([s0, -y, z0], [s0, y, z0], [s0, y, z1], [s0, -y, z1], [1, 0, 0], 'szynaC'); else
    for (const [m, rola, dx] of [[0, 'szynaC', 0], [40, 'turkusC', 2], [58, 'glebiaC', 4]]) b.plyta([s0 + dx, m - y, z0 + m], [s0 + dx, y - m, z0 + m], [s0 + dx, y - m, z1 - m], [s0 + dx, m - y, z1 - m], [1, 0, 0], rola);
  }
  // Kadłub miasta B od środka. Za szybkim tunelem bez ścian i dna kanału: studnie nawy i rampa wychodzą przez nie w górę.
  const kanal = (j) => { const a = profil[j], q = profil[(j + 1) % k]; return Math.abs(a[0]) < 1700 && Math.abs(q[0]) < 1700; };
  for (let i = 0; i < wB; i++) for (let j = 0; j < k; j++) if (luk[i + 1] <= P.nawa || !kanal(j)) pas(i, j, 'glebiaC', true);
  b.sciana(grodz, wnetrze, -1);
  // To samo pod miastem A, od grodzi za portem do Bramy. Spód pokładu ma szczeliny tam, gdzie schodzą szyny i windy.
  if (P.wnetrzeA) {
    const brzeg = (polePokladu(profil) + 1) % k, doBrzegu = (i, y) => { if (y < Infinity) return y; const p = 3 * (i * k + brzeg); return Math.hypot(punkty[p] - P.cx, punkty[p + 1] - P.cy) - P.r - POD_POKLADEM.skraj; };
    for (let i = wA; i < n - 1; i++) {
      const nawa = luk[i] > luk[n - 1] || luk[i] < P.wnetrzeA.nawa;
      for (let j = 0; j < k; j++) if (j !== polePokladu(profil) && (!nawa || !kanal(j))) pas(i, j, 'glebiaC', true);
      if (luk[i + 1] > luk[i]) for (const [y0, y1] of POD_POKLADEM.pasy) b.plyta([luk[i], y0, POD_POKLADEM.z], [luk[i + 1], y0, POD_POKLADEM.z], [luk[i + 1], doBrzegu(i + 1, y1), POD_POKLADEM.z], [luk[i], doBrzegu(i, y1), POD_POKLADEM.z], [0, 0, -1], 'glebiaC');
    }
    b.sciana(grodz, luk[wA], 1);
  }
  koniecCzesci('wnetrze', od);

  if (3 * b.v > b.poz.length) throw new Error('Kadłub z przerwą: za mały bufor');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(b.poz.slice(0, 3 * b.v), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(b.kolor.slice(0, 4 * b.v), 4));
  geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(b.ind), 1));
  geo.userData.czesciPrzerwy = zakresy;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
