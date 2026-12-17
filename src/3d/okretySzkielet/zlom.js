// Złom w grze. Osobny indeks na okręt, atrybuty i rekordy lotu te same co w kadłubie.
// Sektory służą wyłącznie do odrzucania. Widoczne płyty trafiają do jednego rysunku.
// Nie zmieniamy ani listy oderwań, ani trajektorii i danych trafień rdzenia.
import * as THREE from 'three/webgpu';
import { LOT_FLOAT, POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { LUK } from '../../okrety-szkielet/plyty/mocowania.js';
import { zbierzZakres } from '../zakresyWysylki.js';

const SEKTOR = 512, OKNO = 0.35;
const MIN_PX = 1.5, PELNY_PX = 16;

// Każda płyta dostaje własny uproszczony obrys. LOD całego okrętu scala detale różnych
// płyt, przez co po oderwaniu część z nich nie miałaby żadnego trójkąta.
// Zbijamy wierzchołki z tego samego oktantu do najdalszego od środka, zachowujemy
// połączenia oryginału. Dwustronny materiał pozwala pominąć powtórki o odwrotnej kolejności.
function uprosc(pos, idx, start) {
  const konce = new Int32Array(start.length), dst = new Uint32Array(3 * 56 * (start.length - 1));
  const rogi = new Int32Array(8), odleglosci = new Float64Array(8), widziane = new Int32Array(256);
  const nr = new Uint8Array(pos.length / 3);
  let n = 0;
  for (let o = 0; o + 1 < start.length; o++) {
    const a = start[o], b = start[o + 1];
    if (b - a > 36) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = a; i < b; i++) {
        const j = idx[i] * 3, x = pos[j], y = pos[j + 1], z = pos[j + 2];
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
      }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
      odleglosci.fill(-1);
      for (let i = a; i < b; i++) {
        const v = idx[i], j = v * 3, x = pos[j] - cx, y = pos[j + 1] - cy, z = pos[j + 2] - cz;
        const k = nr[v] = (x > 0 ? 1 : 0) | (y > 0 ? 2 : 0) | (z > 0 ? 4 : 0);
        const d = x * x + y * y + z * z;
        if (d > odleglosci[k]) { odleglosci[k] = d; rogi[k] = v; }
      }
      for (let i = a; i < b; i += 3) {
        const x = nr[idx[i]], y = nr[idx[i + 1]], z = nr[idx[i + 2]];
        if (x === y || x === z || y === z) continue;
        const klucz = (1 << x) | (1 << y) | (1 << z);
        if (widziane[klucz] === o + 1) continue;
        widziane[klucz] = o + 1;
        dst[n++] = rogi[x]; dst[n++] = rogi[y]; dst[n++] = rogi[z];
      }
    }
    // Mała albo rozłączna geometria bez wspólnych ścian między ósemkami.
    if (n === konce[o]) for (let i = a; i < Math.min(a + 36, b); i++) dst[n++] = idx[i];
    konce[o + 1] = n;
  }
  return { tri: dst.slice(0, n), triStart: konce };
}

/** Raz na model, przed przebudową indeksu przez IndeksPlyt. Po fazowaniu zmieniają się numery wierzchołków. */
export function indeksyZlomu(geo, n, objMat) {
  const I = geo.index.array, obj = geo.attributes.obj.array;
  const triStart = new Int32Array(n + 1), tri = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i += 3) triStart[1 + obj[I[i]] % objMat] += 3;
  for (let i = 0; i < n; i++) triStart[i + 1] += triStart[i];
  const k = triStart.slice();
  for (let i = 0; i < I.length; i += 3) {
    const o = obj[I[i]] % objMat, j = k[o]; k[o] += 3;
    tri[j] = I[i]; tri[j + 1] = I[i + 1]; tri[j + 2] = I[i + 2];
  }
  return { pelny: { tri, triStart }, maly: uprosc(geo.attributes.position.array, tri, triStart) };
}

const _m = new THREE.Matrix4();

/** Po synchronizacji macierzy świata, przed passami. Oba kadry dotyczą tej samej klatki. */
export class KadrZlomu {
  constructor() {
    this.gra = new THREE.Frustum();
    this.cien = null;
    this.poprzednieOko = new THREE.Vector3();
    this.obrot = new THREE.Quaternion();
    this.okoCienia = new THREE.Vector3();
    this.obrotCienia = new THREE.Quaternion();
    this.wersja = 0;
  }

  ustaw(cam, wysokosc, slonce, tryb, duzeOd) {
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.gra.setFromProjectionMatrix(_m, cam.coordinateSystem, cam.reversedDepth);
    this.oko = cam.position;
    this.widok = cam.matrixWorldInverse.elements;
    this.f = wysokosc * cam.projectionMatrix.elements[5] / 2;
    this.near = cam.near;
    this.cien = null;
    this.pxCienia = 0;
    this.duzeOd = tryb > 0.5 ? duzeOd : 0;
    if (slonce?.castShadow && tryb < 1.5) {
      const s = slonce.shadow;
      s.updateMatrices(slonce);
      this.cien = s.getFrustum();
      this.pxCienia = s.mapSize.width / (s.camera.right - s.camera.left);
    }
    // Wynik ważny przez okno lotu lub do wyjścia kamery poza zapas użyty w teście sfer.
    // Porównanie z początkiem okna kamery, żeby drobne przesunięcia się nie zgubiły.
    const c = this.cien && slonce.shadow.camera;
    if (this.f !== this.f0 || cam.aspect !== this.aspect || this.duzeOd !== this.duzeOd0 ||
        Math.abs(this.near - this.near0) > this.luz || cam.position.distanceToSquared(this.poprzednieOko) > this.luz * this.luz ||
        Math.abs(cam.quaternion.dot(this.obrot)) < 0.99998 || this.pxCienia !== this.pxCienia0 ||
        (c && (c.position.distanceToSquared(this.okoCienia) > this.luz * this.luz || Math.abs(c.quaternion.dot(this.obrotCienia)) < 0.999999))) {
      this.f0 = this.f; this.aspect = cam.aspect; this.near0 = this.near;
      this.luz = Math.max(1, this.near * 0.1);
      this.duzeOd0 = this.duzeOd; this.pxCienia0 = this.pxCienia;
      this.poprzednieOko.copy(cam.position); this.obrot.copy(cam.quaternion);
      if (c) { this.okoCienia.copy(c.position); this.obrotCienia.copy(c.quaternion); }
      this.wersja++;
    }
  }

  glebia(x, y, z) {
    const m = this.widok, p = this.oko;
    return (p.x - x) * m[2] + (p.y - y) * m[6] + (p.z - z) * m[10];
  }
}

// Sfera sektora zawiera całe odcinki ruchu przez OKNO, również wylot za jego granicę.
// Tabela z adresowaniem otwartym. Bez słowników i obiektów na odłamek w każdej klatce.
class Sektory {
  constructor(n) {
    this.od = -Infinity;
    this.n = 0;
    this.maska = (1 << Math.ceil(Math.log2(2 * n + 1))) - 1;
    this.slot = new Int32Array(this.maska + 1);
    this.x = new Float64Array(n); this.y = new Float64Array(n); this.z = new Float64Array(n);
    this.r = new Float64Array(n); this.rozmiar = new Float64Array(n);
    this.pierwszy = new Int32Array(n); this.nastepny = new Int32Array(n);
  }

  zbuduj(P, wolne, t) {
    const L = P.lot;
    this.od = t; this.n = 0;
    this.slot.fill(-1);
    for (let i = 0; i < wolne.length; i++) {
      const o = wolne[i], b = o * LOT_FLOAT;
      if (L[b + 7] !== 1) continue;
      const dt = t - L[b + 3], vx = L[b + 4], vy = L[b + 5], vz = L[b + 6];
      const x = L[b] + vx * dt, y = L[b + 1] + vy * dt, z = L[b + 2] + vz * dt;
      const ix = Math.floor(x / SEKTOR), iy = Math.floor(y / SEKTOR), iz = Math.floor(z / SEKTOR);
      const cx = (ix + 0.5) * SEKTOR, cy = (iy + 0.5) * SEKTOR, cz = (iz + 0.5) * SEKTOR;
      let h = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & this.maska;
      let k = this.slot[h];
      while (k >= 0 && (this.x[k] !== cx || this.y[k] !== cy || this.z[k] !== cz)) {
        h = (h + 1) & this.maska; k = this.slot[h];
      }
      if (k < 0) {
        k = this.slot[h] = this.n++;
        this.x[k] = cx; this.y[k] = cy; this.z[k] = cz;
        this.pierwszy[k] = -1; this.r[k] = this.rozmiar[k] = 0;
      }
      this.nastepny[o] = this.pierwszy[k]; this.pierwszy[k] = o;
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const ex = dx + vx * OKNO, ey = dy + vy * OKNO, ez = dz + vz * OKNO;
      const r = Math.sqrt(Math.max(dx*dx + dy*dy + dz*dz, ex*ex + ey*ey + ez*ez));
      this.r[k] = Math.max(this.r[k], r + promien(P, o, L[b + 19]));
      this.rozmiar[k] = Math.max(this.rozmiar[k], L[b + 19]);
    }
  }
}

function promien(P, o, d) {
  return d * (P.poza[o * POZA_FLOAT + LUK + 3] > 0 ? 4 : 1.5) + 1;
}

const _kula = new THREE.Sphere();

// Indeks ma miejsce na uproszczenie wszystkich płyt i dokładne trójkąty z bliska.
// Geometrie wracają do puli modelu. dispose() pojedynczej kopii zwolniłoby też
// atrybuty kadłuba współdzielone przez resztę okrętów (three r183).
function geometriaZlomu(G, n) {
  const pula = G.pulaZlomu ??= [];
  const g = pula.pop() || new THREE.BufferGeometry();
  if (!g.index) {
    const ile = Math.min(G.geo.index.count, 3 * (56 * n + 65536));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(ile), 1));
  }
  for (const [k, a] of Object.entries(G.geo.attributes)) g.setAttribute(k, a);
  g.boundingSphere = G.geo.boundingSphere;
  g.setDrawRange(0, 0);
  return g;
}

export class ZlomOkretu {
  constructor(P, material) {
    this.P = P;
    this.sektory = new Sektory(P.nOb);
    this.wybor = new Int32Array(P.nOb);
    this.slot = new Int32Array(P.nOb).fill(-1);
    this.brudne = new Int32Array(P.nOb);
    this.brudN = 0;
    this.okno = OKNO * (0.75 + 0.25 * ((P.baza * 41) % 97) / 97);
    this.ile = 0;
    this.srodek = new THREE.Vector3();
    this.siatka = new THREE.Mesh(geometriaZlomu(P.G, P.nOb), material);
    const s = this.siatka;
    s.name = 'złom (płyty w locie)';
    s.castShadow = s.receiveShadow = true;
    s.boundingSphere = new THREE.Sphere();
    s.visible = false;
  }

  uniewaznij() { this.sektory.od = -Infinity; this.brudN = 0; }

  // Zmiana toru dotyczy zwykle kilku płyt. Reszta wciąż mieści się w oknie.
  zmienLot(lista, n, wszystko) {
    if (wszystko || this.brudN + n >= this.brudne.length) { this.uniewaznij(); return; }
    for (let i = 0; i < n; i++) this.brudne[this.brudN++] = lista[i];
  }

  podmienGeometrie(g) {
    const stara = this.siatka.geometry;
    this.siatka.geometry = geometriaZlomu({ geo: g }, this.P.nOb);
    stara.dispose();
    this.uniewaznij();
  }

  zwolnij() { this.P.G.pulaZlomu.push(this.siatka.geometry); }

  aktualizuj(kadr, wolne, poczatek, kotwica) {
    const P = this.P, t = P.u.t.value, S = this.sektory, s = this.siatka;
    if (!wolne.length) { s.visible = false; this.uniewaznij(); return; }
    const X = poczatek.x + kotwica[0], Y = poczatek.y + kotwica[1], Z = poczatek.z + kotwica[2];
    const koniecOkna = t < S.od || t > S.od + this.okno;
    const nowa = koniecOkna || this.kadr !== kadr.wersja ||
      X !== this.x || Y !== this.y || Z !== this.z;
    if (nowa || this.brudN) {
      const ileBylo = this.ile;
      this.zmiana = false;
      if (nowa) {
        this.kadr = kadr.wersja; this.x = X; this.y = Y; this.z = Z;
        this.x0 = this.y0 = this.z0 = Infinity;
        this.x1 = this.y1 = this.z1 = -Infinity;
        this.slot.fill(-1);
        this.ile = 0;
        s.castShadow = false;
        if (koniecOkna || this.brudN || this.zmienioneTory) S.zbuduj(P, wolne, t);
        this.zmienioneTory = false;
        const polowa = (S.od + this.okno - t) * 0.5;
        for (let k = 0; k < S.n; k++) {
          const x = X + S.x[k], y = Y + S.y[k], z = Z + S.z[k], d = S.rozmiar[k];
          const gle = kadr.glebia(x, y, z);
          _kula.center.set(x, y, z);
          _kula.radius = S.r[k] + kadr.luz * 3 + Math.abs(gle) * 0.04 + 64;
          const ekran = d * kadr.f >= MIN_PX * (gle - _kula.radius) && kadr.gra.intersectsSphere(_kula);
          const mapa = d * kadr.pxCienia >= MIN_PX && d >= kadr.duzeOd && kadr.cien.intersectsSphere(_kula);
          if (!ekran && !mapa) continue;
          for (let o = S.pierwszy[k]; o >= 0; o = S.nastepny[o]) this._wybierz(o, kadr, t, polowa, ekran, mapa);
        }
      } else {
        this.zmienioneTory = true;
        const polowa = (S.od + this.okno - t) * 0.5;
        for (let i = 0; i < this.brudN; i++) this._wybierz(this.brudne[i], kadr, t, polowa, true, !!kadr.cien);
      }
      this.brudN = 0;
      s.visible = this.ile > 0;
      if (!s.visible) return;
      this.srodek.set((this.x0 + this.x1) / 2, (this.y0 + this.y1) / 2, (this.z0 + this.z1) / 2);
      s.boundingSphere.radius = 0.5 * Math.sqrt((this.x1 - this.x0) ** 2 + (this.y1 - this.y0) ** 2 + (this.z1 - this.z0) ** 2);
      if (this.zmiana || ileBylo !== this.ile || this.indeksy !== P.G.zlom) {
        this._wypelnij(this.ile, P.G.zlom, P.G.podzial);
        this.indeksy = P.G.zlom;
      }
    }
    // Kula w układzie kotwicy jest ważna do końca okna. Rama okrętu zmienia się co klatkę.
    if (s.visible) s.boundingSphere.center.copy(this.srodek).sub(P.u.pm.value).applyMatrix3(P.u.rmT.value);
  }

  _wybierz(o, kadr, t, polowa, ekran, mapa) {
    const P = this.P, L = P.lot, b = o * LOT_FLOAT, rozmiar = L[b + 19], dt = t - L[b + 3] + polowa;
    const px = L[b] + L[b + 4] * dt, py = L[b + 1] + L[b + 5] * dt, pz = L[b + 2] + L[b + 6] * dt;
    _kula.center.set(this.x + px, this.y + py, this.z + pz);
    const r = promien(P, o, rozmiar) + polowa * Math.sqrt(L[b+4] ** 2 + L[b+5] ** 2 + L[b+6] ** 2);
    const gl = kadr.glebia(this.x + px, this.y + py, this.z + pz);
    _kula.radius = r + kadr.luz * 3 + Math.abs(gl) * 0.04;
    const wielkosc = ekran ? rozmiar * kadr.f / Math.max(kadr.near, gl - _kula.radius) : 0;
    const widac = wielkosc >= MIN_PX && kadr.gra.intersectsSphere(_kula);
    _kula.radius += 64;
    const rzuca = mapa && rozmiar >= kadr.duzeOd && rozmiar * kadr.pxCienia >= MIN_PX && kadr.cien.intersectsSphere(_kula);
    let i = this.slot[o];
    if (L[b + 7] !== 1 || (!widac && !rzuca)) {
      if (i >= 0) {
        const ostatni = this.wybor[--this.ile];
        this.wybor[i] = ostatni;
        this.slot[ostatni >> 2] = i;
        this.slot[o] = -1;
        this.zmiana = true;
      }
      return;
    }
    if (rzuca) this.siatka.castShadow = true;
    this.x0 = Math.min(this.x0, px - r); this.y0 = Math.min(this.y0, py - r); this.z0 = Math.min(this.z0, pz - r);
    this.x1 = Math.max(this.x1, px + r); this.y1 = Math.max(this.y1, py + r); this.z1 = Math.max(this.z1, pz + r);
    const blisko = widac && wielkosc >= PELNY_PX;
    const zagieta = blisko && P.G.podzial?.podzielone[o] && P.zagiete[o];
    const kod = 4 * o + (zagieta ? 2 : blisko ? 1 : 0);
    if (i < 0) i = this.slot[o] = this.ile++;
    if (this.wybor[i] === kod) return;
    this.wybor[i] = kod;
    this.zmiana = true;
  }

  _wypelnij(n, A, podzial) {
    const g = this.siatka.geometry, dst = g.index.array;
    let j = 0, rezerwa = dst.length - A.maly.tri.length;
    for (let i = 0; i < n; i++) {
      const kod = this.wybor[i], o = kod >> 2, l = kod & 3;
      let Z = A.maly;
      if (l) {
        const D = l === 2 ? podzial.dokladne : A.pelny;
        const koszt = D.triStart[o + 1] - D.triStart[o] - (Z.triStart[o + 1] - Z.triStart[o]);
        // Bardzo gęste skupisko w zbliżeniu zachowuje wszystkie płyty, przy braku
        // miejsca kolejne biorą tańszy obrys. Bufor nie rośnie w klatce gry.
        if (koszt <= rezerwa) { Z = D; rezerwa -= koszt; }
      }
      const koniec = Z.triStart[o + 1];
      for (let q = Z.triStart[o]; q < koniec; q++) dst[j++] = Z.tri[q];
    }
    g.setDrawRange(0, j);
    zbierzZakres(g.index, 0, j);
  }
}
