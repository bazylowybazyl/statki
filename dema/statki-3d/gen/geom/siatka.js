// Generator statków 3D — pisarz siatki (czysty moduł: bez three, bez DOM, działa w Node).
//
// Zamienia ściany i bryły (`bryla.js`) na części geometrii z kontraktu (`kontrakt.js`, typ Czesc):
//   pos / nor / idx / dane, PŁASKIE normalne — wierzchołki nie są współdzielone między ścianami (twarde krawędzie);
//   bryły obrotowe i rury niosą normalne per wierzchołek (gładko po obwodzie).
// Części grupują się po (warstwa, materiał): strona skleja z nich po jednej siatce na parę. Opis może podać `nosnik` —
// warstwę, z którą część jedzie w rozbiorze (żar dyszy z silnikiem, lampka burty z kadłubem); wtedy część jest osobna.
//
// dane (4 liczby na wierzchołek): x = ton płyty (−1…1), y = AO (tu 1; wypełnia `wypieczAO`), z = id płyty
// (≥ 0; 0 = nie płyta), w = rodzaj lica (LICO).
// dane2 (4 liczby na wierzchołek) — UKŁAD PŁYTY (kontrakt, typ Czesc): x, y = współrzędne wzoru (u, v) w j.,
// z = odległość od krawędzi płyty (j.; DALEKO_OD_KRAWEDZI = brak), w = ziarno wzoru (≥ 1; 0 = bez układu — materiał
// rzutuje wzór sam z pozycji i normalnej). Ściany poziome: (u, v) w układzie płyty (oś u = główna krawędź); ściany
// boczne: u = współrzędna płyty wzdłuż ściany, v = z. Lustro burty KOPIUJE dane2, więc burta odbita ma wzór lustrzany
// do wzorcowej (ta sama płyta, to samo ziarno), a id płyty (`dane.z`) zostaje osobne.

import { WARSTWY, MATERIALY, DALEKO_OD_KRAWEDZI } from '../kontrakt.js';
import { podzielSiatkowo, podzielRame, podzielOsiowo } from './bryla.js';
import { cosSin, linieObrysu } from './wielokat.js';

const RAMA_DOMYSLNA = 10;      // szerokość pasa przy krawędzi płyty dzielonego dokładnie (obwódka materiału leży bliżej)

class Bufor {
  constructor(warstwa, material, nosnik) {
    this.warstwa = warstwa;
    this.material = material;
    this.nosnik = nosnik || null;
    this.pos = new Float32Array(3 * 256);
    this.nor = new Float32Array(3 * 256);
    this.dane = new Float32Array(4 * 256);
    this.dane2 = new Float32Array(4 * 256);
    this.idx = new Uint32Array(3 * 256);
    this.nV = 0;
    this.nI = 0;
  }

  zapewnij(dv, di) {
    const v = this.nV + dv;
    if (v * 3 > this.pos.length) {
      let p = this.pos.length / 3;
      while (p < v) p *= 2;
      const pos = new Float32Array(p * 3); pos.set(this.pos.subarray(0, this.nV * 3)); this.pos = pos;
      const nor = new Float32Array(p * 3); nor.set(this.nor.subarray(0, this.nV * 3)); this.nor = nor;
      const dane = new Float32Array(p * 4); dane.set(this.dane.subarray(0, this.nV * 4)); this.dane = dane;
      const dane2 = new Float32Array(p * 4); dane2.set(this.dane2.subarray(0, this.nV * 4)); this.dane2 = dane2;
    }
    const i = this.nI + di;
    if (i > this.idx.length) {
      let p = this.idx.length;
      while (p < i) p *= 2;
      const idx = new Uint32Array(p); idx.set(this.idx.subarray(0, this.nI)); this.idx = idx;
    }
  }

  /**
   * Wielokąt wypukły → wachlarz trójkątów; `nw` — normalne per wierzchołek (albo null: wszędzie `n`).
   * `uk` — układ płyty przygotowany przez pisarza (albo null: dane2 = bez układu).
   */
  wielokat(w, n, nw, ton, id, lico, uk) {
    const k = w.length;
    if (k < 3) return;
    this.zapewnij(k, (k - 2) * 3);
    const v0 = this.nV;
    // rzut wzoru ściany: pozioma (|n.z| > 0,5) — układ płyty; boczna — oś płyty bliższa kierunkowi ściany i wysokość
    let tryb = 0, zKrawedzia = false;
    if (uk && !nw) {
      if (Math.abs(n[2]) > 0.5) { tryb = 1; zKrawedzia = n[2] > 0 && uk.linie !== null; }
      else tryb = Math.abs(-n[1] * uk.ox + n[0] * uk.oy) >= Math.abs(n[1] * uk.oy + n[0] * uk.ox) ? 2 : 3;
    }
    for (let i = 0; i < k; i++) {
      const p = w[i], q = nw ? nw[i] : n;
      const a = (v0 + i) * 3, b = (v0 + i) * 4;
      this.pos[a] = p[0]; this.pos[a + 1] = p[1]; this.pos[a + 2] = p[2];
      this.nor[a] = q[0]; this.nor[a + 1] = q[1]; this.nor[a + 2] = q[2];
      this.dane[b] = ton; this.dane[b + 1] = 1; this.dane[b + 2] = id; this.dane[b + 3] = lico;
      if (tryb === 0) {
        this.dane2[b] = 0; this.dane2[b + 1] = 0; this.dane2[b + 2] = DALEKO_OD_KRAWEDZI; this.dane2[b + 3] = 0;
        continue;
      }
      const x = p[0] - uk.x0, y = (uk.osiowa && p[1] < 0 ? -p[1] : p[1]) - uk.y0;
      const u = x * uk.ox + y * uk.oy, v = y * uk.ox - x * uk.oy;
      let kr = DALEKO_OD_KRAWEDZI;
      if (zKrawedzia) {
        kr = Infinity;
        for (let j = 0; j < uk.linie.length; j++) {
          const l = uk.linie[j];
          const d = l[2] - l[0] * p[0] - l[1] * p[1];
          if (d < kr) kr = d;
        }
        if (!(kr > 0)) kr = 0; else if (kr > DALEKO_OD_KRAWEDZI) kr = DALEKO_OD_KRAWEDZI;
      }
      this.dane2[b] = tryb === 3 ? v : u;
      this.dane2[b + 1] = tryb === 1 ? v : p[2];
      this.dane2[b + 2] = kr;
      this.dane2[b + 3] = uk.wzor;
    }
    let j = this.nI;
    for (let i = 1; i < k - 1; i++) { this.idx[j++] = v0; this.idx[j++] = v0 + i; this.idx[j++] = v0 + i + 1; }
    this.nV += k; this.nI = j;
  }
}

function sprawdzOpis(o) {
  if (!WARSTWY.includes(o.warstwa)) throw new Error(`pisarz: nieznana warstwa „${o.warstwa}”`);
  if (!MATERIALY[o.material]) throw new Error(`pisarz: nieznany materiał „${o.material}”`);
  if (o.nosnik != null && !WARSTWY.includes(o.nosnik)) throw new Error(`pisarz: nieznany nośnik „${o.nosnik}”`);
}

/**
 * Pisarz siatki: zbiera ściany i bryły w części po (warstwa, materiał).
 * @param {{ podzial?: number }} [opcje]  podzial — domyślne oczko podziału siatkowego ścian płaskich
 *        (0 = bez podziału; patrz `podzielSiatkowo` — punkty zaczepienia AO na dużych płytach)
 *
 * Opis ściany / bryły: { warstwa, material, ton?, idPlyty?, lico?, podzial?, nosnik?, uklad? }.
 *   uklad — układ płyty (kontrakt, typ UkladPlyty): { os?: [ux, uy], poczatek?: [x0, y0], obrys?: wielokąt wypukły XY,
 *           rama?: number, wzor?: number }. Bez `uklad`, ale z `idPlyty` > 0 — układ domyślny (osie okrętu, ziarno
 *           wzoru = id płyty, bez obrysu). Bez obu — dane2 „bez układu” (materiał rzutuje wzór sam).
 *           Z `obrys`: wierzch bryły jest dzielony na ramę (`podzielRame`) i wierzchołki dostają odległość od krawędzi.
 *           Z `osiowa: true` (płyta leżąca na osi okrętu): wzór jest symetryczny względem osi — v liczy się z |y|,
 *           ściany są dzielone płaszczyzną y = 0, oś u = oś okrętu.
 */
export function stworzPisarza(opcje = {}) {
  const bufory = new Map();
  const podzialDomyslny = opcje.podzial || 0;
  const uklady = new WeakMap();          // opis.uklad → układ przygotowany (proste obrysu liczone raz)

  /** Układ płyty z opisu: liczby gotowe do zapisu wierzchołków albo null (bez układu). */
  function ukladZ(o) {
    const u = o.uklad;
    if (!u) {
      const id = o.idPlyty || 0;
      return id > 0 ? { ox: 1, oy: 0, x0: 0, y0: 0, linie: null, rama: 0, obrys: null, wzor: id, id, osiowa: false } : null;
    }
    let g = uklady.get(u);
    if (g && g.id === (o.idPlyty || 0)) return g;
    let ox = 1, oy = 0;
    const osiowa = u.osiowa === true;
    if (u.os && !osiowa) {
      const dl = Math.sqrt(u.os[0] * u.os[0] + u.os[1] * u.os[1]);
      if (!(dl > 1e-9)) throw new Error('pisarz: uklad.os ma zerową długość');
      ox = u.os[0] / dl; oy = u.os[1] / dl;
    }
    const wzor = u.wzor == null ? (o.idPlyty || 0) : u.wzor;
    if (!(wzor >= 1) || wzor !== Math.round(wzor)) throw new Error(`pisarz: uklad.wzor musi być liczbą całkowitą ≥ 1 (albo podaj idPlyty), jest ${wzor}`);
    const obrys = u.obrys && u.obrys.length >= 3 ? u.obrys : null;
    g = {
      ox, oy, x0: u.poczatek ? u.poczatek[0] : 0, y0: u.poczatek && !osiowa ? u.poczatek[1] : 0,
      linie: obrys ? linieObrysu(obrys) : null, obrys, rama: obrys ? (u.rama == null ? RAMA_DOMYSLNA : u.rama) : 0,
      wzor, id: o.idPlyty || 0, osiowa,
    };
    uklady.set(u, g);
    return g;
  }

  function bufor(warstwa, material, nosnik) {
    const nos = nosnik && nosnik !== warstwa ? nosnik : null;
    const k = warstwa + '|' + material + (nos ? '|' + nos : '');
    let b = bufory.get(k);
    if (!b) { b = new Bufor(warstwa, material, nos); bufory.set(k, b); }
    return b;
  }

  /**
   * @param {{ w: number[][], n: number[], lico: number, nw?: number[][] }} s
   * @param {{ warstwa: string, material: string, ton?: number, idPlyty?: number, lico?: number, podzial?: number, nosnik?: string, uklad?: object }} o
   *        lico — nadpisuje rodzaj lica ściany; podzial — oczko podziału siatkowego (domyślnie z pisarza);
   *        nosnik — warstwa, z którą część jedzie w rozbiorze (domyślnie własna); uklad — układ płyty (wyżej)
   */
  function dodajSciane(s, o) {
    sprawdzOpis(o);
    pisz(s, o, s.nw ? 0 : (o.podzial == null ? podzialDomyslny : o.podzial), ukladZ(o));
  }

  function pisz(s, o, podzial, uk) {
    const b = bufor(o.warstwa, o.material, o.nosnik);
    const ton = o.ton || 0, id = o.idPlyty || 0;
    const lico = o.lico == null ? s.lico : o.lico;
    if (s.nw) { b.wielokat(s.w, s.n, s.nw, ton, id, lico, null); return; }
    // płyta w osi okrętu: wzór z |y| jest liniowy tylko po jednej stronie osi — ściana dzielona płaszczyzną y = 0
    const polowki = uk && uk.osiowa ? podzielOsiowo(s.w, 1, 0) : null;
    for (let h = 0, nh = polowki ? polowki.length : 1; h < nh; h++) {
      const w = polowki ? polowki[h] : s.w;
      if (!(podzial > 0)) { b.wielokat(w, s.n, null, ton, id, lico, uk); continue; }
      const kawalki = podzielSiatkowo(w, podzial);
      for (let i = 0; i < kawalki.length; i++) b.wielokat(kawalki[i], s.n, null, ton, id, lico, uk);
    }
  }

  /**
   * Bryła albo lista brył → ściany do części. Opis jak w `dodajSciane`.
   * Bryła, która ma choć jedną ścianę z gładkimi normalnymi (`nw`: walec, rura, kopuła, beczka), idzie CAŁA bez
   * podziału siatkowego i bez ramy: ścian gładkich podzielić się nie da (normalne per wierzchołek), a podzielone
   * denko obok niepodzielonego płaszcza dawało styki w T na obwodzie — szczeliny i prześwity tła na krawędziach.
   */
  function dodajBryle(bryla, o) {
    if (Array.isArray(bryla)) { for (let i = 0; i < bryla.length; i++) dodajBryle(bryla[i], o); return; }
    if (!bryla || !bryla.sciany) return;
    sprawdzOpis(o);
    let gladka = false;
    for (let i = 0; i < bryla.sciany.length; i++) if (bryla.sciany[i].nw) { gladka = true; break; }
    const uk = gladka ? null : ukladZ(o);      // bryła gładka: wzór rzutuje materiał (dane2 „bez układu”)
    const podzial = gladka ? 0 : (o.podzial == null ? podzialDomyslny : o.podzial);
    const sciany = uk && uk.obrys && uk.rama > 0 ? podzielRame(bryla, uk.obrys, uk.rama).sciany : bryla.sciany;
    for (let i = 0; i < sciany.length; i++) pisz(sciany[i], o, podzial, uk);
  }

  /** Znacznik stanu — do `dodajLustroY` (wszystko dopisane PO znaczniku zostanie odbite). */
  function znacznik() {
    const z = new Map();
    for (const [k, b] of bufory) z.set(k, { nV: b.nV, nI: b.nI });
    return z;
  }

  /**
   * Lustro burty: dopisuje odbicie (y → −y) geometrii dodanej po znaczniku — trójkąty z odwróconą kolejnością
   * (nie ujemna skala siatki: wyznacznik macierzy świata wchodzi do klucza pipeline'u).
   * @param {Map} znak  wynik `znacznik()`
   * @param {{ idPlus?: number }} [o]  idPlus — dodawane do id płyt odbicia (płyty lustrzane mają własne id).
   *        Układ płyty (dane2) jest KOPIOWANY bez zmian: wzór burty odbitej to lustro wzoru burty wzorcowej.
   */
  function dodajLustroY(znak, o = {}) {
    const idPlus = o.idPlus || 0;
    for (const [k, b] of bufory) {
      const od = znak.get(k) || { nV: 0, nI: 0 };
      const dv = b.nV - od.nV, di = b.nI - od.nI;
      if (dv <= 0) continue;
      b.zapewnij(dv, di);
      const przes = b.nV - od.nV;
      for (let i = 0; i < dv; i++) {
        const s = (od.nV + i) * 3, t = (b.nV + i) * 3, s4 = (od.nV + i) * 4, t4 = (b.nV + i) * 4;
        b.pos[t] = b.pos[s]; b.pos[t + 1] = b.pos[s + 1] === 0 ? 0 : -b.pos[s + 1]; b.pos[t + 2] = b.pos[s + 2];
        b.nor[t] = b.nor[s]; b.nor[t + 1] = b.nor[s + 1] === 0 ? 0 : -b.nor[s + 1]; b.nor[t + 2] = b.nor[s + 2];
        b.dane[t4] = b.dane[s4]; b.dane[t4 + 1] = b.dane[s4 + 1];
        b.dane[t4 + 2] = b.dane[s4 + 2] > 0 ? b.dane[s4 + 2] + idPlus : b.dane[s4 + 2];
        b.dane[t4 + 3] = b.dane[s4 + 3];
        b.dane2[t4] = b.dane2[s4]; b.dane2[t4 + 1] = b.dane2[s4 + 1]; b.dane2[t4 + 2] = b.dane2[s4 + 2]; b.dane2[t4 + 3] = b.dane2[s4 + 3];
      }
      for (let i = 0; i < di; i += 3) {
        const s = od.nI + i, t = b.nI + i;
        b.idx[t] = b.idx[s] + przes; b.idx[t + 1] = b.idx[s + 2] + przes; b.idx[t + 2] = b.idx[s + 1] + przes;
      }
      b.nV += dv; b.nI += di;
    }
  }

  /** Gotowe części: tablice przycięte do rozmiaru, kolejność stała (warstwy z kontraktu, potem materiały). */
  function czesci() {
    const klucze = Object.keys(MATERIALY);
    const lista = [];
    for (const b of bufory.values()) {
      if (b.nI === 0) continue;
      const c = {
        warstwa: b.warstwa, material: b.material,
        pos: b.pos.slice(0, b.nV * 3), nor: b.nor.slice(0, b.nV * 3), idx: b.idx.slice(0, b.nI), dane: b.dane.slice(0, b.nV * 4),
        dane2: b.dane2.slice(0, b.nV * 4),
      };
      if (b.nosnik) c.nosnik = b.nosnik;
      lista.push(c);
    }
    lista.sort((p, q) => (WARSTWY.indexOf(p.warstwa) - WARSTWY.indexOf(q.warstwa)) || (klucze.indexOf(p.material) - klucze.indexOf(q.material)));
    return lista;
  }

  return { dodajSciane, dodajBryle, znacznik, dodajLustroY, czesci };
}

/** Jedna bryła (albo lista brył) → części (skrót na pisarza jednorazowego). */
export function czesciZBryl(bryly, opis) {
  const p = stworzPisarza();
  p.dodajBryle(bryly, opis);
  return p.czesci();
}

// ───────────────────────────────────────────── przekształcenia części (zwracają nowe części)

function kopia(c) {
  const k = { warstwa: c.warstwa, material: c.material, pos: c.pos.slice(), nor: c.nor.slice(), idx: c.idx.slice(), dane: c.dane.slice() };
  if (c.dane2) k.dane2 = c.dane2.slice();
  if (c.nosnik) k.nosnik = c.nosnik;
  return k;
}

/** dane2 „bez układu płyty” dla n wierzchołków (część pisana ręcznie, bez pisarza). */
export function dane2BezUkladu(n) {
  const d = new Float32Array(n * 4);
  for (let i = 2; i < d.length; i += 4) d[i] = DALEKO_OD_KRAWEDZI;
  return d;
}

/** Przesunięcie części (układ płyty jedzie z częścią — wzór się nie zmienia). */
export function przesunCzesc(c, dx, dy, dz) {
  const k = kopia(c);
  for (let i = 0; i < k.pos.length; i += 3) { k.pos[i] += dx; k.pos[i + 1] += dy; k.pos[i + 2] += dz; }
  return k;
}

/** Obrót części wokół osi pionowej przez (cx, cy) o kąt w stopniach (przeciwnie do zegara). */
export function obrocCzescZ(c, stopnie, cx = 0, cy = 0) {
  const [co, si] = cosSin(stopnie);
  const k = kopia(c);
  for (let i = 0; i < k.pos.length; i += 3) {
    const x = k.pos[i] - cx, y = k.pos[i + 1] - cy;
    k.pos[i] = cx + x * co - y * si; k.pos[i + 1] = cy + x * si + y * co;
    const nx = k.nor[i], ny = k.nor[i + 1];
    k.nor[i] = nx * co - ny * si; k.nor[i + 1] = nx * si + ny * co;
  }
  return k;
}

/**
 * Lustro burty części (y → −y) z odwróceniem kolejności trójkątów. Układ płyty (dane2) bez zmian — wzór lustrzany.
 * @param {{ idPlus?: number }} [o]  idPlus — dodawane do id płyt (> 0)
 */
export function lustroYCzesci(c, o = {}) {
  const idPlus = o.idPlus || 0;
  const k = kopia(c);
  for (let i = 0; i < k.pos.length; i += 3) {
    if (k.pos[i + 1] !== 0) k.pos[i + 1] = -k.pos[i + 1];
    if (k.nor[i + 1] !== 0) k.nor[i + 1] = -k.nor[i + 1];
  }
  for (let i = 0; i < k.idx.length; i += 3) { const t = k.idx[i + 1]; k.idx[i + 1] = k.idx[i + 2]; k.idx[i + 2] = t; }
  if (idPlus) for (let i = 2; i < k.dane.length; i += 4) if (k.dane[i] > 0) k.dane[i] += idPlus;
  return k;
}

/**
 * Scala części po (warstwa, materiał) — jedna część na parę, kolejność stała (warstwy z kontraktu, potem
 * materiały), wewnątrz pary kolejność wejścia.
 */
export function scalCzesci(czesci) {
  const grupy = new Map();
  for (let i = 0; i < czesci.length; i++) {
    const c = czesci[i];
    const k = c.warstwa + '|' + c.material + (c.nosnik ? '|' + c.nosnik : '');
    let g = grupy.get(k);
    if (!g) { g = { warstwa: c.warstwa, material: c.material, nosnik: c.nosnik || null, lista: [], nV: 0, nI: 0, zUkladem: false }; grupy.set(k, g); }
    g.lista.push(c); g.nV += c.pos.length / 3; g.nI += c.idx.length;
    if (c.dane2) g.zUkladem = true;
  }
  const klucze = Object.keys(MATERIALY);
  const wynik = [];
  for (const g of grupy.values()) {
    const pos = new Float32Array(g.nV * 3), nor = new Float32Array(g.nV * 3), dane = new Float32Array(g.nV * 4), idx = new Uint32Array(g.nI);
    const dane2 = g.zUkladem ? dane2BezUkladu(g.nV) : null;
    let v = 0, j = 0;
    for (let i = 0; i < g.lista.length; i++) {
      const c = g.lista[i];
      pos.set(c.pos, v * 3); nor.set(c.nor, v * 3); dane.set(c.dane, v * 4);
      if (dane2 && c.dane2) dane2.set(c.dane2, v * 4);
      for (let t = 0; t < c.idx.length; t++) idx[j + t] = c.idx[t] + v;
      v += c.pos.length / 3; j += c.idx.length;
    }
    const s = { warstwa: g.warstwa, material: g.material, pos, nor, idx, dane };
    if (dane2) s.dane2 = dane2;
    if (g.nosnik) s.nosnik = g.nosnik;
    wynik.push(s);
  }
  wynik.sort((p, q) => (WARSTWY.indexOf(p.warstwa) - WARSTWY.indexOf(q.warstwa)) || (klucze.indexOf(p.material) - klucze.indexOf(q.material)));
  return wynik;
}

// ───────────────────────────────────────────── pomiary

/** Pudło wszystkich części: { min: [x, y, z], max: [x, y, z] }. */
export function pudloCzesci(czesci) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let ci = 0; ci < czesci.length; ci++) {
    const p = czesci[ci].pos;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] < min[0]) min[0] = p[i]; if (p[i] > max[0]) max[0] = p[i];
      if (p[i + 1] < min[1]) min[1] = p[i + 1]; if (p[i + 1] > max[1]) max[1] = p[i + 1];
      if (p[i + 2] < min[2]) min[2] = p[i + 2]; if (p[i + 2] > max[2]) max[2] = p[i + 2];
    }
  }
  return { min, max };
}

/** Liczba trójkątów w częściach. */
export function liczTrojkaty(czesci) {
  let n = 0;
  for (let i = 0; i < czesci.length; i++) n += czesci[i].idx.length / 3;
  return n;
}

/** Liczba wierzchołków w częściach. */
export function liczWierzcholki(czesci) {
  let n = 0;
  for (let i = 0; i < czesci.length; i++) n += czesci[i].pos.length / 3;
  return n;
}

/** Objętość ze znakiem zamkniętej siatki części (dodatnia, gdy trójkąty patrzą na zewnątrz). */
export function objetoscCzesci(czesci) {
  let v = 0;
  for (let ci = 0; ci < czesci.length; ci++) {
    const p = czesci[ci].pos, ix = czesci[ci].idx;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
      v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
        + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2])
        + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
    }
  }
  return v / 6;
}

/**
 * Krawędzie bez pary: w siatce zamkniętej każda krawędź trójkąta (a → b) ma dokładnie jedną krawędź (b → a).
 * @returns {number} liczba krawędzi skierowanych bez pary (0 = siatka zamknięta, bez szczelin i styków w T)
 */
export function krawedzieBezPary(czesci) {
  const licznik = new Map();
  const klucz = (p, i) => p[i] + ',' + p[i + 1] + ',' + p[i + 2];
  for (let ci = 0; ci < czesci.length; ci++) {
    const p = czesci[ci].pos, ix = czesci[ci].idx;
    for (let i = 0; i < ix.length; i += 3) {
      const k = [klucz(p, ix[i] * 3), klucz(p, ix[i + 1] * 3), klucz(p, ix[i + 2] * 3)];
      for (let e = 0; e < 3; e++) {
        const a = k[e], b = k[(e + 1) % 3];
        if (a === b) continue;                                   // trójkąt zdegenerowany
        const tam = a + '>' + b, zpowrotem = b + '>' + a;
        const jest = licznik.get(zpowrotem);
        if (jest) { if (jest === 1) licznik.delete(zpowrotem); else licznik.set(zpowrotem, jest - 1); }
        else licznik.set(tam, (licznik.get(tam) || 0) + 1);
      }
    }
  }
  let n = 0;
  for (const v of licznik.values()) n += v;
  return n;
}
