// Generator statków 3D — ETAP 1: MASY (czysty moduł: bez three, bez DOM, działa w Node).
//
// Masy to opis objętości okrętu jako zbioru BRYŁ WYPUKŁYCH: każda ma wypukły obrys w rzucie, płaski spód i jedną
// płaszczyznę wierzchu (płaską albo pochyłą połać). To tylko dane — z nich następny etap stawia szkielet-kratownicę
// (klatka po krawędziach i ścianach każdej masy), potem systemy w środku i płyty pancerza na wierzchu.
//
// Okręt opisuje TABELA (`tabelaPancernikaTN.js`): rzut w pikselach wzorca (= ułamki L i W), wysokości w poziomach
// specyfikacji. `masyZTabeli` przelicza ją przez spec i dokłada to, czego potrzebuje szkielet:
//  - wspólne wierzchołki: wierzchołek sąsiada leżący w środku cudzej krawędzi jest do niej dopisywany, więc każda
//    ściana boczna ma najwyżej jednego sąsiada w rzucie, a sąsiednie masy mają te same punkty (wspólne słupy);
//  - lustro burty (osobne id z polem `lustro`) i masy w osi (jedna symetryczna bryła);
//  - ściany: wierzch, spód i boki z normalną, wielokątem, sąsiadami, podziałem na styk i część odsłoniętą oraz
//    POKRYCIEM części odsłoniętej ('pancerz' | 'otwarte' | 'pasBurty' | 'fartuch' | 'styk' | 'dno').
//
// DLA SZKIELETU (pilnują testy `tests/statki3dMasy.test.mjs`): punkty rzutu sąsiadów są identyczne bit w bit; w jednym
// punkcie rzutu wierzchy sąsiadów są równe (z dokładnością zaokrągleń — płaszczyzny dwóch połaci liczą się osobno, więc
// węzły sklejaj z tolerancją ~1e-3 j.) albo różnią się o co najmniej 2 j.; żadna część ściany nie jest paskiem niższym
// niż 2 j.; połać kończy się na stałej wysokości (krawędź okapu równoległa do zawiasu).
//
// Układ okrętu: +X dziób, +Y lewa burta, +Z góra; obrysy przeciwnie do zegara.

import { normalizujSpec, poziomySpec, LICO } from '../kontrakt.js';
import { pole, srodek, przytnijPolplaszczyzna, przytnijWielokatem } from '../geom/wielokat.js';
import { pryzma, plaszczyznaSpadku, objetosc } from '../geom/bryla.js';
import { TABELA_PANCERNIKA_TN } from './tabelaPancernikaTN.js';

const TOL_PUNKTU = 1e-6;       // px wzorca: punkty bliższe sklejają się w jeden
const TOL_NA_KRAWEDZI = 1e-6;  // px wzorca: punkt „leży na krawędzi” (tabela liczy styki z przecięć prostych — dokładnie)
const BLISKO = 2.0;            // px wzorca: punkt bliżej krawędzi niż to, a nie na niej → uwaga (podejrzenie drzazgi)
const MIN_SZER = 8;            // j.: najmniejsza szerokość masy
const MIN_KRAWEDZ = 4;         // j.: krawędź obrysu krótsza → uwaga (ściana-drzazga)
const EPS_POLA = 1e-6;

// ───────────────────────────────────────────── geometria pomocnicza

/** Wysokość płaszczyzny [nx, ny, nz, d] nad punktem (x, y). */
export function zNaPlaszczyznie(pl, x, y) {
  return (pl[3] - pl[0] * x - pl[1] * y) / pl[2];
}

/** Wysokość wierzchu masy nad punktem (x, y). */
export function wysokoscGory(masa, x, y) {
  return zNaPlaszczyznie(masa.gora, x, y);
}

/** Czy punkt (x, y) leży w rzucie masy (brzeg wliczony z tolerancją). */
export function wRzucieMasy(masa, x, y, eps = 1e-6) {
  const w = masa.obrys;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < -eps) return false;
  }
  return true;
}

/** Najmniejsza szerokość wielokąta wypukłego (najmniejsza z odległości najdalszego wierzchołka od prostej krawędzi). */
export function szerokoscWielokata(w) {
  let min = Infinity;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const dl = Math.sqrt(ex * ex + ey * ey);
    if (!(dl > 1e-9)) continue;
    let max = 0;
    for (let k = 0; k < n; k++) {
      const d = Math.abs((w[k][0] - a[0]) * ey - (w[k][1] - a[1]) * ex) / dl;
      if (d > max) max = d;
    }
    if (max < min) min = max;
  }
  return min;
}

/**
 * Odsunięcie obrysu do środka o `d` z ZACHOWANIEM wierzchołków (także współliniowych — `odsun` z geom/wielokat.js
 * je usuwa): wierzchołek jedzie po dwusiecznej tak, żeby obie krawędzie odsunęły się o `d`. Dla makiety (szczeliny
 * między masami) i dla szkieletu (pas wewnątrz ściany).
 */
export function odsunZachowujac(w, d) {
  const n = w.length;
  const wy = new Array(n);
  for (let i = 0; i < n; i++) {
    const p = w[(i + n - 1) % n], q = w[i], r = w[(i + 1) % n];
    let ax = q[0] - p[0], ay = q[1] - p[1], bx = r[0] - q[0], by = r[1] - q[1];
    const la = Math.sqrt(ax * ax + ay * ay), lb = Math.sqrt(bx * bx + by * by);
    ax /= la; ay /= la; bx /= lb; by /= lb;
    // normalne do środka (obieg przeciwny do zegara): (−ey, ex)
    const n1x = -ay, n1y = ax, n2x = -by, n2y = bx;
    const k = 1 + n1x * n2x + n1y * n2y;
    wy[i] = [q[0] + d * (n1x + n2x) / k, q[1] + d * (n1y + n2y) / k];
  }
  return wy;
}

/**
 * Podział ściany bocznej masy na styk z sąsiadem i części odsłonięte. Ściana stoi na krawędzi a → b (obieg masy
 * przeciwny do zegara), od spodu `zDol` do płaszczyzny wierzchu `gora`. Sąsiad (albo null) to masa po drugiej stronie
 * tej samej krawędzi: jego spód i wierzch wyznaczają styk (część wspólna obu ścian), nad nim i pod nim zostaje część
 * odsłonięta. Wynik w układzie okrętu, wielokąty wypukłe w obiegu przeciwnym do zegara patrząc z zewnątrz masy.
 * @param {number[]} a  [x, y]
 * @param {number[]} b  [x, y]
 * @param {number} zDol
 * @param {number[]} gora  płaszczyzna wierzchu [nx, ny, nz, d]
 * @param {{ zDol: number, gora: number[] } | null} sasiad
 * @returns {{ cala: number[][], styk: number[][] | null, nad: number[][] | null, pod: number[][] | null }}
 */
export function podzielSciane(a, b, zDol, gora, sasiad) {
  const ex = b[0] - a[0], ey = b[1] - a[1];
  const dl = Math.sqrt(ex * ex + ey * ey);
  const tA0 = zNaPlaszczyznie(gora, a[0], a[1]), tA1 = zNaPlaszczyznie(gora, b[0], b[1]);
  const sz = [[0, zDol], [dl, zDol], [dl, tA1], [0, tA0]];
  const na3 = (w) => (w && w.length >= 3 && Math.abs(pole(w)) > EPS_POLA
    ? w.map((p) => [a[0] + ex * (p[0] / dl), a[1] + ey * (p[0] / dl), p[1]]) : null);
  const wynik = { cala: na3(sz), styk: null, nad: null, pod: null };
  if (!sasiad) return wynik;
  const tB0 = zNaPlaszczyznie(sasiad.gora, a[0], a[1]), tB1 = zNaPlaszczyznie(sasiad.gora, b[0], b[1]);
  const k = (tB1 - tB0) / dl;
  // styk: z ≥ spód sąsiada i z ≤ wierzch sąsiada
  wynik.styk = na3(przytnijPolplaszczyzna(przytnijPolplaszczyzna(sz, 0, -1, -sasiad.zDol), -k, 1, tB0));
  wynik.nad = na3(przytnijPolplaszczyzna(sz, k, -1, -tB0));
  wynik.pod = na3(przytnijPolplaszczyzna(sz, 0, 1, sasiad.zDol));
  return wynik;
}

// ───────────────────────────────────────────── tabela → wielokąty wzorca ze wspólnymi punktami

/** Rejestr punktów wzorca: te same współrzędne (z tolerancją) = ten sam numer. */
function rejestrPunktow() {
  const punkty = [];
  const mapa = new Map();
  const klucz = (x, y) => Math.round(x / TOL_PUNKTU / 16) + ':' + Math.round(y / TOL_PUNKTU / 16);
  return {
    punkty,
    numer(p) {
      // sąsiednie kubełki: punkt tuż przy granicy zaokrąglenia
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const k = klucz(p[0] + dx * TOL_PUNKTU * 8, p[1] + dy * TOL_PUNKTU * 8);
        const i = mapa.get(k);
        if (i !== undefined && Math.abs(punkty[i][0] - p[0]) <= TOL_PUNKTU && Math.abs(punkty[i][1] - p[1]) <= TOL_PUNKTU) return i;
      }
      punkty.push([p[0], p[1]]);
      mapa.set(klucz(p[0], p[1]), punkty.length - 1);
      return punkty.length - 1;
    },
  };
}

/** Odległość punktu p od odcinka a–b i parametr rzutu: [odległość, t]. */
function doOdcinka(p, a, b) {
  const ex = b[0] - a[0], ey = b[1] - a[1];
  const d2 = ex * ex + ey * ey;
  const t = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / d2;
  const qx = a[0] + ex * t - p[0], qy = a[1] + ey * t - p[1];
  return [Math.sqrt(qx * qx + qy * qy), t];
}

/**
 * Wielokąty lewej burty (i połówki mas w osi) na wspólnych punktach, z dopisanymi wierzchołkami sąsiadów leżącymi
 * w środku krawędzi. Zwraca też uwagi o punktach „prawie na krawędzi” (błąd tabeli: drzazga albo szczelina).
 */
function wielokatyWzorca(tabela) {
  const rej = rejestrPunktow();
  const uwagi = [];
  const wiersze = tabela.masy.map((m) => {
    if (!m.id || !Array.isArray(m.obrys) || m.obrys.length < 3) throw new Error(`tabela mas: wiersz „${m.id}” bez obrysu`);
    const idx = [];
    for (const p of m.obrys) {
      const i = rej.numer(p);
      if (idx.length && idx[idx.length - 1] === i) continue;
      idx.push(i);
    }
    if (idx.length > 1 && idx[0] === idx[idx.length - 1]) idx.pop();
    return { m, idx };
  });
  const P = rej.punkty;
  // masy stojące na innych (wieża) nie biorą udziału w dopisywaniu: ich punkty nie leżą na cudzych ścianach bocznych
  const boczne = wiersze.filter((w) => !(w.m.dol && typeof w.m.dol === 'object'));
  const uzyte = new Set();
  for (const w of boczne) for (const i of w.idx) uzyte.add(i);
  for (const w of boczne) {
    let zmiana = true;
    while (zmiana) {
      zmiana = false;
      for (let e = 0; e < w.idx.length && !zmiana; e++) {
        const ia = w.idx[e], ib = w.idx[(e + 1) % w.idx.length];
        const a = P[ia], b = P[ib];
        const nowe = [];
        for (const k of uzyte) {
          if (k === ia || k === ib || w.idx.includes(k)) continue;
          const [d, t] = doOdcinka(P[k], a, b);
          if (!(t > 1e-9 && t < 1 - 1e-9)) continue;
          if (d <= TOL_NA_KRAWEDZI) nowe.push({ k, t });
          else if (d < BLISKO) uwagi.push(`punkt (${P[k][0].toFixed(2)}, ${P[k][1].toFixed(2)}) leży ${d.toFixed(3)} px od krawędzi masy „${w.m.id}” — nie na niej`);
        }
        if (nowe.length) {
          nowe.sort((p, q) => p.t - q.t);
          w.idx.splice(e + 1, 0, ...nowe.map((q) => q.k));
          zmiana = true;
        }
      }
    }
  }
  return { wiersze, punkty: P, uwagi: [...new Set(uwagi)] };
}

// ───────────────────────────────────────────── budowa mas

/**
 * Pokrycie części ściany bocznej wystającej NAD sąsiada:
 *  - ściana samego rowu → 'otwarte';
 *  - ściana nadbudówki → 'fartuch' (pancerz boczny), także nad rowem: tylna ściana nadbudówki nad polem rur i czoło
 *    szyi nad rowem osi są na wzorze białymi płytami, nie maszynownią;
 *  - bryła kadłuba z pancerną burtą (`burta: 'fartuch'` w tabeli: blok rufowy, czoło zęba) nad rowem → 'fartuch';
 *  - zwykła bryła kadłuba nad rowem → 'otwarte' (ściana rowu: widać szkielet i systemy);
 *  - nad niższą płytą → 'pancerz' (stopień między płytami).
 */
export function pokrycieNad(masa, sasiad) {
  if (masa.rola === 'row') return 'otwarte';
  if (masa.rola === 'nadbudowka') return 'fartuch';
  if (sasiad.rola === 'row') return masa.pokrycieBurty === 'fartuch' ? 'fartuch' : 'otwarte';
  return 'pancerz';
}

function polePx(P, idx) {
  let s = 0;
  for (let i = 0, n = idx.length; i < n; i++) {
    const a = P[idx[i]], b = P[idx[(i + 1) % n]];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

/**
 * Masy okrętu z tabeli.
 * @param {object} tabela  tabela mas (np. TABELA_PANCERNIKA_TN)
 * @param {Partial<import('../kontrakt.js').Spec>} [specWe]
 * @returns {{ spec: import('../kontrakt.js').Spec, masy: import('../kontrakt.js').Masa[], uwagi: string[],
 *             poziomy: { zKil: number, zDno: number, zPoklad: number, spody: Record<string, number>, krok: number } }}
 *   masy w kolejności tabeli (para burtowa: lewa, potem prawa); `uwagi` — ostrzeżenia o tabeli (puste = czysto)
 */
export function masyZTabeli(tabela, specWe = {}) {
  const spec = normalizujSpec(specWe);
  const poz = poziomySpec(spec);
  const wz = tabela.wzorzec;
  const sx = spec.L / wz.szer, sy = spec.W / wz.wys;
  // spody nazwane tabeli: nazwa → z (zKil + ułamek · H)
  const spody = {};
  for (const [nazwa, ulamek] of Object.entries(tabela.spody || {})) {
    if (nazwa === 'kil' || !Number.isFinite(ulamek) || ulamek < 0) throw new Error(`tabela mas: zły spód nazwany „${nazwa}” (${ulamek})`);
    spody[nazwa] = spec.zKil + ulamek * spec.H;
  }
  const zPoziomu = (p) => (p === 'dno' ? poz.zDno : poz.z(p));

  const { wiersze, punkty, uwagi } = wielokatyWzorca(tabela);
  const nP = punkty.length;
  const naOsi = (i) => Math.abs(punkty[i][1] - wz.osY) <= TOL_PUNKTU;
  // punkty okrętu: lewa burta numer i, prawa i + nP; punkt na osi ma jedną kopię (Y = 0 dokładnie)
  const X = new Float64Array(2 * nP), Y = new Float64Array(2 * nP);
  for (let i = 0; i < nP; i++) {
    const x = (punkty[i][0] - wz.srodekX) * sx;
    const y = naOsi(i) ? 0 : (wz.osY - punkty[i][1]) * sy;
    X[i] = x; Y[i] = y; X[i + nP] = x; Y[i + nP] = y === 0 ? 0 : -y;
  }
  const lustroNr = (i) => (naOsi(i) ? i : i + nP);
  const XY = (i) => [X[i], Y[i]];
  const wOkrecie = (p) => [(p[0] - wz.srodekX) * sx, (wz.osY - p[1]) * sy];

  /** @type {any[]} */
  const masy = [];
  const poId = new Map();

  function dodaj(m, id, nr, strona, lustroId, paraId) {
    const obrys = nr.map(XY);
    if (!(pole(obrys) > 0)) throw new Error(`masa „${id}”: obrys w złym obiegu albo o zerowym polu`);
    let zDol, na = null;
    if (m.dol === 'kil') zDol = spec.zKil;
    else if (typeof m.dol === 'string' && Object.prototype.hasOwnProperty.call(spody, m.dol)) zDol = spody[m.dol];
    else if (m.dol && typeof m.dol === 'object' && m.dol.na) na = strona === 'P' && poId.has(m.dol.na + '-p') ? m.dol.na + '-p' : m.dol.na;
    else throw new Error(`masa „${id}”: nieznany spód ${JSON.stringify(m.dol)}`);
    let gora, pz, polac = null;
    if (typeof m.gora === 'number' || m.gora === 'dno') {
      pz = m.gora === 'dno' ? (poz.zDno - poz.zPoklad) / poz.krok + 1 : m.gora;
      gora = [0, 0, 1, zPoziomu(m.gora)];
    } else if (m.gora && Array.isArray(m.gora.zawias)) {
      pz = m.gora.p === 'dno' ? (poz.zDno - poz.zPoklad) / poz.krok + 1 : m.gora.p;
      const zH = zPoziomu(m.gora.p);
      const naBurte = (q) => (strona === 'P' ? [q[0], -q[1]] : q);
      const h0 = naBurte(wOkrecie(m.gora.zawias[0])), h1 = naBurte(wOkrecie(m.gora.zawias[1]));
      const c = srodek(obrys);
      const ex = h1[0] - h0[0], ey = h1[1] - h0[1];
      let dx = -ey, dy = ex;                                   // prostopadła do zawiasu…
      if ((c[0] - h0[0]) * dx + (c[1] - h0[1]) * dy < 0) { dx = -dx; dy = -dy; }   // …w stronę masy
      const dl = Math.sqrt(dx * dx + dy * dy);
      dx /= dl; dy /= dl;
      let kat;
      if (m.gora.spadekDo) {
        // połać zadana dwiema wysokościami: zawias na poziomie p, punkt `spadekDo.punkt` na poziomie `spadekDo.p`
        // albo na wysokości wierzchu masy `spadekDo.jak` (wcześniejszy wiersz tabeli; prawa burta bierze jej lustro)
        const cel = m.gora.spadekDo;
        const q = naBurte(wOkrecie(cel.punkt));
        const odl = (q[0] - h0[0]) * dx + (q[1] - h0[1]) * dy;
        let zCel;
        if (cel.jak !== undefined) {
          const wzor = poId.get(strona === 'P' && poId.has(cel.jak + '-p') ? cel.jak + '-p' : cel.jak);
          if (!wzor) throw new Error(`masa „${id}”: połać „spadekDo.jak” wskazuje masę „${cel.jak}”, której nie ma wcześniej w tabeli`);
          zCel = zNaPlaszczyznie(wzor.gora, q[0], q[1]);
        } else {
          zCel = zPoziomu(cel.p);
        }
        const spadek = zH - zCel;
        if (!(odl > 1e-6) || !(spadek > 0)) throw new Error(`masa „${id}”: połać „spadekDo” bez spadku w stronę masy`);
        kat = Math.atan2(spadek, odl) * (180 / Math.PI);
      } else {
        kat = m.gora.kat;
      }
      gora = plaszczyznaSpadku(h0[0], h0[1], zH, dx, dy, kat);
      polac = { zawias: [[h0[0], h0[1], zH], [h1[0], h1[1], zH]], kier: [dx + 0, dy + 0], kat };
    } else {
      throw new Error(`masa „${id}”: nieznany wierzch ${JSON.stringify(m.gora)}`);
    }
    const rola = m.rola;
    const masa = {
      id, rola,
      poziom: rola === 'row' ? 0 : Math.max(1, Math.ceil(pz - 1e-9)),
      pz,
      strona, lustro: lustroId, para: paraId,
      obrys, zDol: zDol === undefined ? NaN : zDol, zGora: NaN, zGoraMin: NaN, gora,
      polac, na,
      pokrycieGory: m.pokrycie || (rola === 'row' ? 'otwarte' : 'pancerz'),
      pokrycieBurty: m.burta || (rola === 'row' ? 'otwarte' : rola === 'nadbudowka' ? 'fartuch' : 'pasBurty'),
      dziuraSprite: m.dziuraSprite === true,
      opis: m.opis || '',
      bryla: null, sciany: [],
      _nr: nr,
    };
    masy.push(masa);
    poId.set(id, masa);
  }

  for (const { m, idx } of wiersze) {
    // obieg przeciwny do zegara w układzie okrętu: Y = −py odwraca obieg ekranu
    const lewy = polePx(punkty, idx) > 0 ? idx.slice().reverse() : idx.slice();
    if (m.os) {
      // pół obrysu od osi do osi → pełny wielokąt: lewa połówka + lustro bez punktów na osi
      let start = -1;
      const n = lewy.length;
      for (let i = 0; i < n; i++) if (naOsi(lewy[i]) && naOsi(lewy[(i + 1) % n])) { start = (i + 1) % n; break; }
      if (start < 0) throw new Error(`masa w osi „${m.id}”: obrys nie ma krawędzi na osi (py = ${wz.osY})`);
      const pol = [];
      for (let i = 0; i < n; i++) pol.push(lewy[(start + i) % n]);         // od punktu na osi … do punktu na osi
      const pelny = pol.slice();
      for (let i = pol.length - 2; i >= 1; i--) pelny.push(lustroNr(pol[i]));
      dodaj(m, m.id, pelny, 'os', null, null);
    } else {
      dodaj(m, m.id, lewy, 'L', null, m.id + '-p');
      dodaj(m, m.id + '-p', lewy.map(lustroNr).reverse(), 'P', m.id, m.id);
    }
  }

  // spody mas stojących na innych, wysokości skrajne, bryły
  for (const masa of masy) {
    if (masa.na) {
      const baza = poId.get(masa.na);
      if (!baza) throw new Error(`masa „${masa.id}”: stoi na nieznanej masie „${masa.na}”`);
      if (baza.polac) throw new Error(`masa „${masa.id}”: stoi na połaci „${masa.na}” (spód musi być płaski)`);
      masa.zDol = baza.gora[3] / baza.gora[2];
    }
  }
  for (const masa of masy) {
    let zMin = Infinity, zMax = -Infinity;
    for (const p of masa.obrys) {
      const z = zNaPlaszczyznie(masa.gora, p[0], p[1]);
      if (z < zMin) zMin = z; if (z > zMax) zMax = z;
    }
    masa.zGora = zMax; masa.zGoraMin = zMin;
    if (!(zMin > masa.zDol + 1e-6)) throw new Error(`masa „${masa.id}”: wierzch (${zMin.toFixed(2)}) nie leży nad spodem (${masa.zDol.toFixed(2)})`);
    const lica = { gora: masa.pokrycieGory === 'pancerz' ? LICO.LICO : LICO.DNO, bok: LICO.BOK, dol: LICO.WNETRZE };
    try {
      masa.bryla = masa.polac
        ? pryzma(masa.obrys, masa.zDol, zMax + 1, { gora: masa.gora, lica })
        : pryzma(masa.obrys, masa.zDol, zMax, { lica });
    } catch (e) {
      throw new Error(`masa „${masa.id}”: ${e.message} | obrys ${JSON.stringify(masa.obrys.map((q) => [+q[0].toFixed(3), +q[1].toFixed(3)]))}`);
    }
    masa.objetosc = objetosc(masa.bryla);
    const szer = szerokoscWielokata(masa.obrys);
    if (szer < MIN_SZER) uwagi.push(`masa „${masa.id}”: szerokość ${szer.toFixed(2)} j. < ${MIN_SZER} j.`);
    for (let i = 0, n = masa.obrys.length; i < n; i++) {
      const a = masa.obrys[i], b = masa.obrys[(i + 1) % n];
      const dl = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
      if (dl < MIN_KRAWEDZ) uwagi.push(`masa „${masa.id}”: krawędź ${i} ma ${dl.toFixed(2)} j. < ${MIN_KRAWEDZ} j. (ściana-drzazga)`);
    }
  }

  // sąsiedztwo boczne: krawędź (a → b) jednej masy = krawędź (b → a) drugiej (te same numery punktów)
  const krawedzie = new Map();
  for (let mi = 0; mi < masy.length; mi++) {
    const nr = masy[mi]._nr;
    if (masy[mi].na) continue;
    for (let i = 0, n = nr.length; i < n; i++) {
      const k = nr[i] + '>' + nr[(i + 1) % n];
      if (krawedzie.has(k)) uwagi.push(`krawędź ${k} należy do dwóch mas po tej samej stronie: „${masy[krawedzie.get(k).mi].id}” i „${masy[mi].id}” (masy się nakładają)`);
      krawedzie.set(k, { mi, i });
    }
  }

  // ściany
  for (const masa of masy) {
    const nr = masa._nr, n = nr.length;
    const w3 = (p, z) => [p[0], p[1], z];
    const gornyWielokat = masa.obrys.map((p) => w3(p, zNaPlaszczyznie(masa.gora, p[0], p[1])));
    const nadNia = masy.filter((q) => q.na === masa.id);
    const gn = masa.gora;
    masa.sciany.push({
      rodzaj: 'gora', n: [gn[0], gn[1], gn[2]], wielokat: gornyWielokat,
      sasiedzi: nadNia.map((q) => q.id),
      pokrycie: masa.pokrycieGory,
      // części wierzchu zakryte przez masy stojące na tej (styk); odsłonięta reszta ma pokrycie ściany
      styk: nadNia.map((q) => ({ id: q.id, wielokat: przytnijWielokatem(q.obrys, masa.obrys).map((p) => w3(p, zNaPlaszczyznie(gn, p[0], p[1]))) })),
    });
    masa.sciany.push({
      rodzaj: 'dol', n: [0, 0, -1], wielokat: masa.obrys.slice().reverse().map((p) => w3(p, masa.zDol)),
      sasiedzi: masa.na ? [masa.na] : [],
      pokrycie: masa.na ? 'styk' : 'dno',
      styk: masa.na ? [{ id: masa.na, wielokat: masa.obrys.slice().reverse().map((p) => w3(p, masa.zDol)) }] : [],
    });
    for (let i = 0; i < n; i++) {
      const a = masa.obrys[i], b = masa.obrys[(i + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const dl = Math.sqrt(ex * ex + ey * ey);
      const wpis = masa.na ? undefined : krawedzie.get(nr[(i + 1) % n] + '>' + nr[i]);
      const sasiad = wpis ? masy[wpis.mi] : null;
      const cz = podzielSciane(a, b, masa.zDol, masa.gora, sasiad);
      /** @type {{ strona: string, pokrycie: string, wielokat: number[][] }[]} */
      const odsloniete = [];
      if (!sasiad) {
        odsloniete.push({ strona: 'cala', pokrycie: masa.pokrycieBurty, wielokat: cz.cala });
      } else {
        if (cz.nad) odsloniete.push({ strona: 'nad', pokrycie: pokrycieNad(masa, sasiad), wielokat: cz.nad });
        // pod spodem płytszego sąsiada (kadłub pod skrzydłem): bok kadłuba
        if (cz.pod) odsloniete.push({ strona: 'pod', pokrycie: masa.rola === 'row' ? 'otwarte' : 'pasBurty', wielokat: cz.pod });
      }
      const glowna = odsloniete.find((o) => o.strona !== 'pod') || odsloniete[0] || null;
      masa.sciany.push({
        rodzaj: 'bok', krawedz: i, n: [ey / dl + 0, -ex / dl + 0, 0],
        wielokat: cz.cala,
        sasiedzi: sasiad ? [sasiad.id] : [],
        pokrycie: glowna ? glowna.pokrycie : 'styk',
        styk: sasiad && cz.styk ? [{ id: sasiad.id, wielokat: cz.styk }] : [],
        odsloniete,
      });
    }
  }
  for (const masa of masy) delete masa._nr;

  return {
    spec, masy, uwagi,
    poziomy: { zKil: poz.zKil, zDno: poz.zDno, zPoklad: poz.zPoklad, spody, krok: poz.krok },
  };
}

/**
 * Masy pancernika Terra Novy dla specyfikacji (domyślnej albo podanej).
 * @param {Partial<import('../kontrakt.js').Spec>} [spec]
 */
export function masyPancernika(spec = {}) {
  return masyZTabeli(TABELA_PANCERNIKA_TN, spec);
}

// ───────────────────────────────────────────── pomiary (testy, narzędzie nakładki, makieta)

/** Pole części wspólnej rzutów dwóch mas (j²). */
export function poleWspolneRzutow(a, b) {
  const w = przytnijWielokatem(a.obrys, b.obrys);
  return w.length >= 3 ? Math.abs(pole(w)) : 0;
}

/**
 * Głębokość przenikania dwóch mas: największa wysokość części wspólnej brył nad częścią wspólną rzutów (0 = masy się
 * nie przenikają — także gdy tylko się stykają ścianą albo jedna stoi na drugiej).
 */
export function przenikanie(a, b) {
  const w = przytnijWielokatem(a.obrys, b.obrys);
  if (w.length < 3 || Math.abs(pole(w)) < 1e-4) return 0;
  const zLo = Math.max(a.zDol, b.zDol);
  let max = 0;
  const c = srodek(w);
  const pkt = w.concat([c]);
  for (const p of pkt) {
    const h = Math.min(zNaPlaszczyznie(a.gora, p[0], p[1]), zNaPlaszczyznie(b.gora, p[0], p[1])) - zLo;
    if (h > max) max = h;
  }
  return max;
}

/** Liczba ścian (części odsłoniętych i styków) według pokrycia oraz ich pola (j²). */
export function statystykaPokrycia(masy) {
  const st = {};
  const dodaj = (pokr, w) => {
    if (!st[pokr]) st[pokr] = { liczba: 0, pole: 0 };
    st[pokr].liczba++; st[pokr].pole += pole3(w);
  };
  for (const m of masy) {
    for (const s of m.sciany) {
      if (s.rodzaj === 'bok') {
        for (const o of s.odsloniete) dodaj(o.pokrycie, o.wielokat);
        for (const t of s.styk) dodaj('styk', t.wielokat);
      } else if (s.rodzaj === 'gora') {
        let zakryte = 0;
        for (const t of s.styk) { dodaj('styk', t.wielokat); zakryte += pole3(t.wielokat); }
        if (!st[s.pokrycie]) st[s.pokrycie] = { liczba: 0, pole: 0 };
        st[s.pokrycie].liczba++; st[s.pokrycie].pole += Math.max(0, pole3(s.wielokat) - zakryte);
      } else {
        dodaj(s.pokrycie, s.wielokat);
      }
    }
  }
  for (const k of Object.keys(st)) st[k].pole = Math.round(st[k].pole);
  return st;
}

function pole3(w) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
}
