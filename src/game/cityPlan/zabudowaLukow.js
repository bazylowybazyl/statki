// Plan miasta — ZABUDOWA ŁUKAMI: wypełnianie JEDNEJ strefy (dowolny kształt z `ksztalty.js`) PIERZEJĄ GIĘTĄ. Elementy
// pierzei to proste szeregi kamienic (modele z kupionego generatora, `pz-<długość>-<klasa>`), które miasto wygina po
// linii zabudowy (`giecieBudynkow.js`): łuku ronda, kole, elipsie, prostej i zaokrąglonym narożniku. Kolejne rzędy
// stoją na obrysie strefy odsuniętym w głąb o głębokość rzędu i ulicę wewnętrzną — w kole i elipsie to pierścienie
// współśrodkowe (osiedle okrągłe). Środek, który zostaje, dostaje wieże. Wynik zależy tylko od strefy, ziarna
// i katalogów (city builder: zmiana jednej strefy nie przestawia innych). Czysty JS, bez three, DOM i Math.random.
//
// Kolejność dla rzędu k (k = 0 — obrys strefy):
//  1. LINIA ZABUDOWY: pierścienie obrysu (wnętrze po lewej). Wierzchołek ze skrętem ≥ `naroze` to naroże: wypukłe
//     dostaje łuk zaokrąglenia (promień `promien`, styczne nie dalej niż 45% sąsiednich boków), wklęsłe (i zbyt
//     ostre) przerywa linię. Łuki samego kształtu (koło, elipsa, rondo) są w obrysie gęsto — linia idzie po nich.
//  2. ELEMENTY wzdłuż linii (od początku biegu; bieg zamknięty — od miejsca z haszu): klasa wysokości z haszu wg rzędu,
//     długości od preferowanej w dół; element pasuje, gdy wygięty front (okrąg przez początek, środek i koniec
//     odcinka linii) odstaje od linii ≤ `odchylka`, gięcie nie ściska tyłu poniżej `sciskTylu` (wypukłe) ani nie
//     rozciąga ponad `rozciagTylu` (wklęsłe), rzut leży w strefie i nie dotyka innych (łańcuchy czworokątów, SAT).
//     Po elemencie przerwa `szczelina`; gdy nic nie wchodzi — krok `krok` dalej.
//  3. RZĄD NASTĘPNY: obrys odsunięty o (największa głębokość elementu postawionego w rzędzie + `pas`); koniec, gdy rząd
//     nic nie postawił albo po `rzedyMaks` rzędach.
//  4. ŚRODEK: wieże z katalogu (największa najpierw) na kratce wzdłuż osi strefy, z odstępem `szczelinaWiez`.
import { naWielokaty, odsuniecie, odlKsztaltu, ramkaKsztaltu, prostokatWKsztalcie, poleKsztaltu } from './ksztalty.js';
import { wygnijDoSwiata, lancuchRzutu, KAPPA_ZERO } from './giecieBudynkow.js';

const DEG = Math.PI / 180;

/** Parametry zabudowy łukami [m, rad]. */
export const ZABUDOWA_LUKOW = Object.freeze({
  szczelina: 0.3, krok: 3, naroze: 22 * DEG, ostreNaroze: 140 * DEG, promien: Object.freeze([28, 42]), styczna: 0.45,
  odchylka: 1.2, wystaje: 0.3, sciskTylu: 0.34, rozciagTylu: 2.3, pas: 12, rzedyMaks: 5, zapas: 0.25, probka: 4, ogniwo: 8,
  probnik: 5, probnikGlebokosc: 6, brama: 18, bramaCo: 420, lukWklesly: 0.15, klasyZapasowe: Object.freeze(['w', 'n', 'h']),
  krokSrodka: 12, szczelinaWiez: 4, tolObrysu: 0.05, tolRzedu: 0.12,
  // udział klas wysokości w rzędzie: 0 — pierzeja ulicy (głównie kamienice wysokie, część niskich i wież), 1 — pierścień
  // wewnętrzny (wieże),
  // dalsze — na przemian; klasa bez elementu, który wchodzi, ustępuje następnej z listy
  klasyRzedow: Object.freeze([Object.freeze({ w: 0.55, n: 0.25, h: 0.2 }), Object.freeze({ h: 0.7, w: 0.3 }), Object.freeze({ h: 0.5, w: 0.5 }), Object.freeze({ w: 0.6, h: 0.4 })])
});

/** Hasz 0…1 (bez Math.random). */
function h01(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function ziarnoNapisu(s) { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } return h | 0; }

/**
 * Zabudowa strefy łukami. `strefa` = { id, ksztalt, siatka?: { u } }. `pierzeje` — elementy do gięcia:
 * [{ klocek, klasa: 'n' | 'w' | 'h', dl, gl, yF, xMin, xMax }] (dl, gl — gabaryt prostego rzutu, yF — front, xMin…xMax —
 * zasięg wzdłuż frontu), `wieze` — rzuty prostokątne [{ klocek, dl, gl }]. Wynik: { budynki: [{ id, klocek, x, y,
 * obrot, dl, gl, rola: 'pierzeja' | 'wnetrze', rzad, luk?: { kappa, yF, xMin, xMax } }], liczby } — (x, y, obrot) jak
 * rekord instancji: środek prostego rzutu i kierunek osi x modelu; `luk` — gięcie (`giecieBudynkow.js`).
 * `front` (kształt, opcjonalnie; city builder `src/game/cityBuilder/`) — rząd 0 stoi tylko na tych kawałkach linii
 * zabudowy, które leżą w kształcie `front` (pas wzdłuż dróg strefy): pierzeja patrzy na ulicę, nie na tył pasa strefy
 * ani na granicę z sąsiednią strefą. Bez `front` — wynik jak dotąd (bit w bit).
 */
export function zabudujStrefeLukami(strefa, { ziarno = 0, pierzeje = [], wieze = [], kwartal = null, parametry = ZABUDOWA_LUKOW, rzedyMaks, liczby: zLiczbami = true, front = null } = {}) {
  const P = parametry;
  const K = strefa.ksztalt;
  const budynki = [];
  const zs = ziarnoNapisu(String(strefa.id ?? '')) ^ (ziarno | 0);
  const indeks = new IndeksRzutow(48);

  // 0. SIATKA (strefa z oczkami planu i `kwartal` = { klocek, dl, gl }): kwartały oczek w całości w strefie, jak
  //    `zabudujStrefe` — pierzeja gięta obchodzi je (test kolizji); strefa regularna kończy się tutaj
  if (strefa.siatka && kwartal) {
    const [ux, uy] = strefa.siatka.u, obrotU = Math.atan2(uy, ux);
    for (const [x, y] of strefa.siatka.oczka) {
      if (!strefa.regularna && !prostokatWKsztalcie(K, x, y, obrotU, kwartal.dl - 0.2, kwartal.gl - 0.2, 0)) continue;
      budynki.push({ id: budynki.length, klocek: kwartal.klocek, x: r2(x), y: r2(y), obrot: +obrotU.toFixed(5), dl: kwartal.dl, gl: kwartal.gl, rola: 'siatka', rzad: 0 });
      indeks.dodaj(prostokat4(x, y, obrotU, kwartal.dl, kwartal.gl));
    }
    if (strefa.regularna) return { budynki, liczby: zLiczbami ? liczbyStrefy(K, budynki, naWielokaty(K, { tol: P.tolObrysu }), P) : null };
  }
  const R = rzedyMaks ?? P.rzedyMaks;
  const G = pierzeje.reduce((m, e) => Math.max(m, e.gl), 0);
  const klasy = new Map();
  for (const e of pierzeje) { if (!klasy.has(e.klasa)) klasy.set(e.klasa, []); klasy.get(e.klasa).push(e); }
  for (const l of klasy.values()) l.sort((p, q) => q.dl - p.dl || p.klocek.localeCompare(q.klocek));
  const pierscienie0 = [];

  // BRAMY osiedla okrągłego: gdy obrys zewnętrzny strefy to jeden bieg zamknięty BEZ NAROŻY (koło, elipsa), z jego
  // środka wychodzą promieniste przejścia szerokości `brama` (liczba z obwodu) — wolne od zabudowy przez wszystkie
  // pierścienie i środek (ulice do placu w środku osiedla). Wielokąt z zaokrąglonymi narożami to też jeden bieg
  // zamknięty, ale bram nie dostaje (`gladki`): kwartał z kamienic miał przez nie trzy przejścia i rozpadał się na kawałki
  if (pierzeje.length && P.brama > 0) {
    let zewn = null;
    try { zewn = naWielokaty(K, { tol: P.tolObrysu }).filter((r) => r.zewn); } catch { zewn = []; }
    if (zewn.length === 1) {
      const biegi = liniaZabudowy(zewn[0].p, P);
      if (biegi.length === 1 && biegi[0].zamkniety && biegi[0].gladki) {
        const p = zewn[0].p;
        let cx = 0, cy = 0; for (const q of p) { cx += q[0]; cy += q[1]; } cx /= p.length; cy /= p.length;
        let rMax = 0; for (const q of p) rMax = Math.max(rMax, Math.hypot(q[0] - cx, q[1] - cy));
        const n = Math.max(3, Math.min(6, Math.round(biegi[0].L / P.bramaCo)));
        const a0 = h01(zs, 5101) * 2 * Math.PI;
        for (let k = 0; k < n; k++) {
          const a = a0 + (2 * Math.PI * k) / n, ux = Math.cos(a), uy = Math.sin(a), h = P.brama / 2;
          const kx = cx + ux * (rMax + 30), ky = cy + uy * (rMax + 30);
          indeks.dodaj([[cx - uy * h, cy + ux * h], [cx + uy * h, cy - ux * h], [kx + uy * h, ky - ux * h], [kx - uy * h, ky + ux * h]]);
        }
      }
    }
  }

  let d = 0;
  for (let rzad = 0; rzad < R && pierzeje.length; rzad++) {
    const Kr = d > 0 ? odsuniecie(K, d) : K;
    let pierscienie;
    try { pierscienie = naWielokaty(Kr, { tol: rzad ? P.tolRzedu : P.tolObrysu }); } catch { break; }
    if (!pierscienie.length) break;
    if (rzad === 0) pierscienie0.push(...pierscienie);
    const przed = budynki.length;
    const wagi = P.klasyRzedow[Math.min(rzad, P.klasyRzedow.length - 1)];
    pierscienie.forEach((r, kp) => {
      const biegi = front && rzad === 0 ? biegiFrontu(liniaZabudowy(r.p, P, P.narozaUlic ? narozeUlic(front) : null), front) : liniaZabudowy(r.p, P);
      biegi.forEach((bieg, kb) => wypelnijBieg(bieg, rzad, kp * 64 + kb, wagi));
    });
    if (budynki.length === przed) break;
    // następny rząd: najgłębszy element POSTAWIONY w tym rzędzie + ulica wewnętrzna (nie najgłębszy w katalogu — megaramię
    // MEGA o 48 m odsuwało drugi pierścień kwartału z kamienic tak daleko, że nic się już nie mieściło)
    let glRzedu = 0;
    for (let i = przed; i < budynki.length; i++) glRzedu = Math.max(glRzedu, budynki[i].gl);
    d += (glRzedu || G) + P.pas;
  }

  // ŚRODEK: wieże na kratce wzdłuż osi strefy (największa najpierw)
  if (wieze.length) {
    const r = ramkaKsztaltu(K);
    const os = strefa.siatka ? Math.atan2(strefa.siatka.u[1], strefa.siatka.u[0]) : 0;
    const c = Math.cos(os), sn = Math.sin(os);
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, Rm = Math.hypot(r.x1 - r.x0, r.y1 - r.y0) / 2;
    const wg = wieze.slice().sort((p, q) => q.dl * q.gl - p.dl * p.gl || p.klocek.localeCompare(q.klocek));
    for (const kl of wg) {
      for (let a = -Rm; a <= Rm; a += P.krokSrodka) for (let b = -Rm; b <= Rm; b += P.krokSrodka) {
        const x = cx + a * c - b * sn, y = cy + a * sn + b * c;
        const q = prostokat4(x, y, os, kl.dl, kl.gl);
        if (indeks.koliduje(q, P.szczelinaWiez)) continue;
        if (!prostokatWKsztalcie(K, x, y, os, kl.dl, kl.gl, 0)) continue;
        budynki.push({ id: budynki.length, klocek: kl.klocek, x: r2(x), y: r2(y), obrot: +os.toFixed(5), dl: kl.dl, gl: kl.gl, rola: 'wnetrze', rzad: 99 });
        indeks.dodaj(q);
      }
    }
  }
  return { budynki, liczby: zLiczbami ? liczbyStrefy(K, budynki, pierscienie0, P) : null };

  // — wypełnienie jednego biegu linii zabudowy elementami pierzei
  function wypelnijBieg(bieg, rzad, nrBiegu, wagi) {
    const L = bieg.L;
    if (L < 8) return;
    const pt = bieg.zamkniety ? (s) => punktNa(bieg, ((s % L) + L) % L) : (s) => punktNa(bieg, s);
    let s = bieg.zamkniety ? h01(zs, 7700 + rzad, nrBiegu) * L : 0;
    const koniec = bieg.zamkniety ? s + L : L;
    const najkrotszy = pierzeje.reduce((m, e) => Math.min(m, e.dl), Infinity);
    const glMin = pierzeje.reduce((m, e) => Math.min(m, e.gl), Infinity);
    let licznik = 0;
    while (s + najkrotszy <= koniec + 1e-6) {
      // PRÓBNIK: początek odcinka (pierwsze `probnik` m linii, głębokość najpłytszego elementu) zajęty — każdy element
      // zaczynający się tu i tak koliduje; krok dalej bez dopasowywania kandydatów
      {
        const A = pt(s), B = pt(s + P.probnik);
        const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, g = Math.min(glMin - 1, P.probnikGlebokosc);
        const q = [[A[0] + nx * 0.5, A[1] + ny * 0.5], [B[0] + nx * 0.5, B[1] + ny * 0.5], [B[0] + nx * g, B[1] + ny * g], [A[0] + nx * g, A[1] + ny * g]];
        if (indeks.koliduje(q, P.zapas)) { s += P.krok; continue; }
      }
      const h = h01(zs, rzad * 4099 + nrBiegu * 131, licznik++);
      const kolejnosc = kolejnoscKlas(wagi, h, P.klasyZapasowe);
      const hDl = h01(zs ^ 0x5bd1e995, rzad * 977 + nrBiegu, licznik);
      let postawiony = null;
      for (const kl of kolejnosc) {
        const lista = klasy.get(kl);
        if (!lista) continue;
        // preferowana długość z haszu: najpierw elementy nie dłuższe od niej (malejąco), potem dłuższe
        const pref = lista[Math.floor(hDl * lista.length) % lista.length].dl;
        const kand = lista.filter((e) => e.dl <= pref).concat(lista.filter((e) => e.dl > pref).reverse());
        for (const e of kand) {
          if (s + e.dl > koniec + 1e-6) continue;
          const b = sprobuj(e, s, pt, bieg.zamkniety ? null : L, rzad === 0);
          if (b) { postawiony = b; break; }
        }
        if (postawiony) break;
      }
      if (postawiony) {
        const { e, b, quady } = postawiony;
        budynki.push({
          id: budynki.length, klocek: e.klocek, x: r2(b.x), y: r2(b.y), obrot: +b.obrot.toFixed(5), dl: e.dl, gl: e.gl,
          rola: rzad === 0 ? 'pierzeja' : 'wnetrze', rzad, luk: { kappa: +b.kappa.toFixed(7), yF: e.yF, xMin: e.xMin, xMax: e.xMax }
        });
        for (const q of quady) indeks.dodaj(q);
        s += e.dl + P.szczelina;
      } else s += P.krok;
    }
  }

  // — element `e` od długości s linii: wygięcie z okręgu przez trzy punkty, ściśnięcie, odchyłka, kolizje, zawieranie
  function sprobuj(e, s, pt, Lotw, zawieranie) {
    const sMid = s - e.xMin;
    const A = pt(s), M = pt(sMid), E = pt(s + e.dl);
    const kr = okragTrzechPunktow(A, M, E);
    let kappa = kr.kappa, tx, ty;
    if (kappa === 0) { const l = Math.hypot(E[0] - A[0], E[1] - A[1]) || 1; tx = (E[0] - A[0]) / l; ty = (E[1] - A[1]) / l; }
    else {
      // styczna w M: prostopadła do promienia, zgodna z kierunkiem biegu (A → E)
      const rx = M[0] - kr.cx, ry = M[1] - kr.cy, rl = Math.hypot(rx, ry) || 1;
      tx = -ry / rl; ty = rx / rl;
      if (tx * (E[0] - A[0]) + ty * (E[1] - A[1]) < 0) { tx = -tx; ty = -ty; }
    }
    if (kappa > 0 && 1 - kappa * e.gl < P.sciskTylu) return null;
    if (kappa < 0 && 1 - kappa * e.gl > P.rozciagTylu) return null;
    const nx = -ty, ny = tx;
    const b = { x: M[0] - nx * e.yF, y: M[1] - ny * e.yF, obrot: Math.atan2(ty, tx), kappa, yF: e.yF, xMin: e.xMin, xMax: e.xMax, gl: e.gl };
    if (Lotw !== null && (s < -1e-6 || s + e.dl > Lotw + 1e-6)) return null;
    const n = Math.max(2, Math.ceil((e.xMax - e.xMin) / P.probka));
    const w = [0, 0];
    // (a) odchyłka frontu od linii zabudowy — tania (sama łamana)
    for (let i = 0; i <= n; i++) {
      const x = e.xMin + ((e.xMax - e.xMin) * i) / n;
      wygnijDoSwiata(x, e.yF, b, w);
      const L = pt(sMid + x);
      if (Math.hypot(w[0] - L[0], w[1] - L[1]) > P.odchylka) return null;
    }
    // (b) kolizje z postawionymi (indeks czworokątów)
    const quady = lancuchRzutu(b, P.ogniwo);
    for (const q of quady) if (indeks.koliduje(q, P.zapas)) return null;
    // (c) zawieranie w strefie (funkcja odległości kształtu — najdroższe, na końcu): front nie wychodzi dalej niż
    //     `wystaje` (chodnik i jezdnia za linią), środek i tył w strefie. Tylko rząd 0: dalsze rzędy stoją na obrysie
    //     odsuniętym w głąb o głębokość rzędu i ulicę, front odstaje ≤ odchyłka — są w strefie z samej budowy
    if (zawieranie) {
      const yPrzod = e.yF + 1.5, ySrodek = e.yF + e.gl * 0.5, yTyl = e.yF + e.gl - 0.3;
      for (let i = 0; i <= n; i++) {
        const x = e.xMin + ((e.xMax - e.xMin) * i) / n;
        wygnijDoSwiata(x, e.yF, b, w);
        if (odlKsztaltu(K, w[0], w[1]) > P.wystaje) return null;
        // tył w każdej próbce, przód i środek co drugą (rzut między nimi jest wąski — 23 m)
        wygnijDoSwiata(x, yTyl, b, w);
        if (odlKsztaltu(K, w[0], w[1]) > -0.02) return null;
        if (i & 1) continue;
        wygnijDoSwiata(x, yPrzod, b, w);
        if (odlKsztaltu(K, w[0], w[1]) > -0.02) return null;
        wygnijDoSwiata(x, ySrodek, b, w);
        if (odlKsztaltu(K, w[0], w[1]) > -0.02) return null;
      }
    }
    return { e, b, quady };
  }
}

/**
 * Kolejność klas z wag i haszu: klasa wylosowana najpierw, potem reszta malejąco wg wagi, na końcu klasy zapasowe
 * (`zapasowe`, spoza wag — gdy żaden element wag nie wchodzi; poziomy zabudowy ograniczają je do swoich klas).
 */
function kolejnoscKlas(wagi, h, zapasowe = ['w', 'n', 'h']) {
  const k = Object.keys(wagi);
  let s = 0; for (const x of k) s += wagi[x];
  let t = h * s, pierwsza = k[k.length - 1];
  for (const x of k) { t -= wagi[x]; if (t < 0) { pierwsza = x; break; } }
  const reszta = k.filter((x) => x !== pierwsza).sort((p, q) => wagi[q] - wagi[p]);
  return [pierwsza, ...reszta, ...zapasowe.filter((x) => !(x in wagi))];
}

/**
 * Linia zabudowy pierścienia `p` (wnętrze po lewej): biegi [{ P, cum, L, zamkniety, gladki? }] — łamane po obrysie z łukami
 * zaokrąglenia w narożach wypukłych; naroża wklęsłe i zbyt ostre (albo bez miejsca na łuk) przerywają linię. `gladki` —
 * pierścień bez żadnego naroża (koło, elipsa).
 */
export function liniaZabudowy(p0, P = ZABUDOWA_LUKOW, zaokraglac = null) {
  const p = [];
  for (const q of p0) { const o = p[p.length - 1]; if (!o || Math.hypot(q[0] - o[0], q[1] - o[1]) > 0.02) p.push([q[0], q[1]]); }
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) <= 0.02) p.pop();
  const n = p.length;
  if (n < 3) return [];
  const zakret = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    zakret[i] = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }
  const naroza = [];
  for (let i = 0; i < n; i++) if (Math.abs(zakret[i]) >= P.naroze) naroza.push(i);
  if (!naroza.length) { const b = lamana([...p, p[0]], true); b.gladki = true; return [b]; }   // bez naroży (koło, elipsa)
  const m = naroza.length;
  // krawędzie między narożami (krawędź j: od naroża j do naroża j + 1)
  const kraw = [];
  for (let j = 0; j < m; j++) {
    const i0 = naroza[j], i1 = naroza[(j + 1) % m], pts = [];
    let skret = 0;
    for (let i = i0; ; i = (i + 1) % n) { pts.push(p[i]); if (i !== i0 && i !== i1) skret += zakret[i]; if (i === i1) break; }
    const E = lamana(pts, false);
    E.wklesla = skret < -P.lukWklesly;      // krawędź po łuku wklęsłym (rondo, plac, koło węzła widziane ze strefy)
    kraw.push(E);
  }
  // decyzja w narożu j (koniec krawędzi j − 1, początek krawędzi j): łuk zaokrąglenia albo przerwa. Naroże przy łuku
  // WKLĘSŁYM (rondo) bez zaokrąglenia: łuki obu naroży zjadały krótki łuk ronda (85 m → ~27 m, krócej niż najkrótszy
  // element) i front od strony ronda zostawał pusty — łuk wklęsły to osobny bieg na całej długości
  const luki = new Array(m).fill(null);
  for (let j = 0; j < m; j++) {
    const th = zakret[naroza[j]];
    if (th <= 0 || th > P.ostreNaroze) continue;
    const Ein = kraw[(j - 1 + m) % m], Eout = kraw[j];
    if (Ein.wklesla || Eout.wklesla) continue;
    if (zaokraglac && !zaokraglac(punktNa(Ein, Ein.L - Math.min(24, 0.5 * Ein.L)), punktNa(Eout, Math.min(24, 0.5 * Eout.L)))) continue;
    const tg = Math.tan(th / 2);
    const r = Math.min(P.promien[1], (P.styczna * Math.min(Ein.L, Eout.L)) / tg);
    if (r < P.promien[0]) continue;
    const t = r * tg;
    const T1 = punktNa(Ein, Ein.L - t), T2 = punktNa(Eout, t);
    const d1 = kierunekNa(Ein, Ein.L - t);
    luki[j] = { t, pts: lukStyczny(T1, d1, T2) };
  }
  // biegi: od przerwy do przerwy (bez przerw — jeden bieg zamknięty)
  const start = luki.findIndex((x) => x === null);
  const biegi = [];
  let biez = [];
  const dodajKrawedz = (j) => {
    const E = kraw[j];
    const t0 = luki[j] ? luki[j].t : 0, t1 = luki[(j + 1) % m] ? luki[(j + 1) % m].t : 0;
    const pts = wycinek(E, t0, E.L - t1);
    for (const q of pts) dopisz(biez, q);
  };
  if (start < 0) {
    for (let j = 0; j < m; j++) { for (const q of luki[j].pts) dopisz(biez, q); dodajKrawedz(j); }
    dopisz(biez, biez[0]);
    return [lamana(biez, true)];
  }
  for (let k = 0; k < m; k++) {
    const j = (start + k) % m;
    if (luki[j] === null) {
      if (biez.length > 1) biegi.push(lamana(biez, false));
      biez = [];
    } else for (const q of luki[j].pts) dopisz(biez, q);
    dodajKrawedz(j);
  }
  if (biez.length > 1) biegi.push(lamana(biez, false));
  return biegi;
}

/**
 * Naroże między dwiema ULICAMI (`parametry.narozaUlic`, city builder): zaokrągla się tylko tam, gdzie po obu stronach
 * naroża jest front (próbka 24 m od naroża — pas frontu ma 15 m głębokości i zahacza o boczną granicę strefy). Na końcu drogi linia dobiega prosto do granicy strefy — dom nie odkręca się od ulicy.
 */
const narozeUlic = (front) => (A, B) => odlKsztaltu(front, A[0], A[1]) <= 0.05 && odlKsztaltu(front, B[0], B[1]) <= 0.05;

/**
 * Kawałki biegów linii zabudowy, które leżą we `front` (kształt; próbki co 1 m): bieg zamknięty cały we froncie zostaje,
 * reszta dzieli się na biegi otwarte od wejścia do wyjścia z frontu (krótsze niż 8 m odpadają — element i tak się nie
 * zmieści). Dla city buildera: pierzeja tylko wzdłuż dróg strefy.
 */
export function biegiFrontu(biegi, front) {
  const out = [];
  const KROK = 1;
  for (const b of biegi) {
    const L = b.L;
    if (!(L > 0)) continue;
    const n = Math.max(2, Math.ceil(L / KROK));
    const w = new Uint8Array(n + 1);
    let ile = 0;
    for (let i = 0; i <= n; i++) { const p = punktNa(b, (L * i) / n); w[i] = odlKsztaltu(front, p[0], p[1]) <= 0 ? 1 : 0; ile += w[i]; }
    if (ile === n + 1) { out.push(b); continue; }
    if (!ile) continue;
    // przedziały próbek we froncie; bieg zamknięty (okres n próbek) — od pierwszej próbki poza frontem (zawinięcie)
    const okres = b.zamkniety ? n : n + 1;
    const start = b.zamkniety ? w.indexOf(0) : 0;
    let i = 0;
    while (i < okres) {
      if (!w[(start + i) % okres]) { i++; continue; }
      let j = i;
      while (j + 1 < okres && w[(start + j + 1) % okres]) j++;
      let s0 = (L * (start + i)) / n, s1 = (L * (start + j)) / n;
      if (s0 >= L - 1e-9) { s0 -= L; s1 -= L; }
      if (s1 - s0 >= 8) {
        const pts = s1 <= L + 1e-9 ? wycinek(b, s0, Math.min(s1, L)) : wycinek(b, s0, L).concat(wycinek(b, 0, s1 - L).slice(1));
        if (pts.length > 1) out.push(lamana(pts, false));
      }
      i = j + 1;
    }
  }
  return out;
}

/** Łuk od T1 (styczny do kierunku d1) do T2, punkty co ≤ 2 m (bez T1 i T2 włącznie z końcami). */
function lukStyczny(T1, d1, T2) {
  const nx = -d1[1], ny = d1[0];
  const wx = T2[0] - T1[0], wy = T2[1] - T1[1];
  const mian = 2 * (wx * nx + wy * ny);
  if (Math.abs(mian) < 1e-9) return [T1, T2];
  const rho = (wx * wx + wy * wy) / mian;
  const cx = T1[0] + nx * rho, cy = T1[1] + ny * rho;
  const a0 = Math.atan2(T1[1] - cy, T1[0] - cx);
  let a1 = Math.atan2(T2[1] - cy, T2[0] - cx);
  const kier = rho > 0 ? 1 : -1;
  if (kier > 0) { while (a1 <= a0) a1 += 2 * Math.PI; } else { while (a1 >= a0) a1 -= 2 * Math.PI; }
  const R = Math.abs(rho), nP = Math.max(2, Math.ceil((Math.abs(a1 - a0) * R) / 2));
  const out = [];
  for (let i = 0; i <= nP; i++) { const a = a0 + ((a1 - a0) * i) / nP; out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  return out;
}

// ── liczby strefy ──
function liczbyStrefy(K, budynki, pierscienie, P) {
  const pole = poleKsztaltu(K);
  let poleRzutow = 0;
  for (const b of budynki) {
    if (!b.luk) { poleRzutow += b.dl * b.gl; continue; }
    for (const q of lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, P.ogniwo)) poleRzutow += poleWielokata(q);
  }
  // front: część obwodu z frontem budynku ≤ 6 m (próbki co 2 m, odległość od łańcuchów rzutów)
  const rzuty = budynki.map((b) => (b.luk ? lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, P.ogniwo) : [prostokat4(b.x, b.y, b.obrot, b.dl, b.gl)]));
  let obwod = 0, zFrontem = 0;
  for (const r of pierscienie) {
    const B = lamana([...r.p, r.p[0]], true);
    obwod += B.L;
    for (let s = 1; s < B.L; s += 2) {
      const q = punktNa(B, s);
      let blisko = false;
      for (const qs of rzuty) { for (const c of qs) if (odlPunktuOdWielokata(q, c) <= 6) { blisko = true; break; } if (blisko) break; }
      if (blisko) zFrontem += 2;
    }
  }
  return {
    pole: Math.round(pole), poleRzutow: Math.round(poleRzutow), pokrycie: pole > 0 ? +(poleRzutow / pole).toFixed(4) : 0,
    obwod: Math.round(obwod), front: obwod > 0 ? +Math.min(1, zFrontem / obwod).toFixed(4) : 0, budynki: budynki.length,
    giete: budynki.filter((b) => b.luk && Math.abs(b.luk.kappa) > KAPPA_ZERO).length
  };
}

// ── geometria pomocnicza ──
const r2 = (v) => Math.round(v * 100) / 100;
/** Łamana z długościami skumulowanymi: { P, cum, L, zamkniety }. */
function lamana(P, zamkniety) {
  const cum = new Float64Array(P.length);
  for (let k = 1; k < P.length; k++) cum[k] = cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  return { P, cum, L: cum[P.length - 1], zamkniety };
}
function dopisz(l, q) { const o = l[l.length - 1]; if (!o || Math.hypot(q[0] - o[0], q[1] - o[1]) > 0.01) l.push([q[0], q[1]]); }
function indeksOdcinka(R, s) {
  const { cum } = R, n = cum.length;
  let lo = 1, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
  return lo;
}
/** Punkt łamanej w odległości s od początku (poza zakresem — przedłużenie skrajnego odcinka). */
function punktNa(R, s) {
  const { P, cum } = R, n = P.length;
  if (n < 2) return P[0];
  const lo = s <= 0 ? 1 : s >= cum[n - 1] ? n - 1 : indeksOdcinka(R, s);
  const l = cum[lo] - cum[lo - 1], t = l > 0 ? (s - cum[lo - 1]) / l : 0;
  return [P[lo - 1][0] + (P[lo][0] - P[lo - 1][0]) * t, P[lo - 1][1] + (P[lo][1] - P[lo - 1][1]) * t];
}
function kierunekNa(R, s) {
  const { P, cum } = R, n = P.length;
  const lo = s <= 0 ? 1 : s >= cum[n - 1] ? n - 1 : indeksOdcinka(R, s);
  const dx = P[lo][0] - P[lo - 1][0], dy = P[lo][1] - P[lo - 1][1], l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}
/** Punkty łamanej od s0 do s1 (końce włącznie). */
function wycinek(R, s0, s1) {
  if (s1 <= s0) return [];
  const out = [punktNa(R, s0)];
  for (let k = 1; k < R.P.length - 1; k++) if (R.cum[k] > s0 && R.cum[k] < s1) out.push(R.P[k]);
  out.push(punktNa(R, s1));
  return out;
}
/** Okrąg przez trzy punkty: { kappa (ze znakiem: > 0 — skręt w lewo), cx, cy }; współliniowe → kappa 0. */
function okragTrzechPunktow(A, M, E) {
  const ax = M[0] - A[0], ay = M[1] - A[1], bx = E[0] - M[0], by = E[1] - M[1];
  const kr = ax * by - ay * bx;
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), lc = Math.hypot(E[0] - A[0], E[1] - A[1]);
  if (la < 1e-9 || lb < 1e-9 || lc < 1e-9) return { kappa: 0, cx: 0, cy: 0 };
  const kappa = (2 * kr) / (la * lb * lc);
  if (Math.abs(kappa) < KAPPA_ZERO * 4) return { kappa: 0, cx: 0, cy: 0 };
  // środek: przecięcie symetralnych AM i ME
  const d = 2 * (A[0] * (M[1] - E[1]) + M[0] * (E[1] - A[1]) + E[0] * (A[1] - M[1]));
  const a2 = A[0] * A[0] + A[1] * A[1], m2 = M[0] * M[0] + M[1] * M[1], e2 = E[0] * E[0] + E[1] * E[1];
  const cx = (a2 * (M[1] - E[1]) + m2 * (E[1] - A[1]) + e2 * (A[1] - M[1])) / d;
  const cy = (a2 * (E[0] - M[0]) + m2 * (A[0] - E[0]) + e2 * (M[0] - A[0])) / d;
  return { kappa, cx, cy };
}
/** Prostokąt (środek, obrót, wymiary) jako czworokąt. */
function prostokat4(x, y, obrot, dl, gl) {
  const c = Math.cos(obrot), s = Math.sin(obrot), hx = dl / 2, hy = gl / 2;
  return [[x - c * hx + s * hy, y - s * hx - c * hy], [x + c * hx + s * hy, y + s * hx - c * hy], [x + c * hx - s * hy, y + s * hx + c * hy], [x - c * hx - s * hy, y - s * hx + c * hy]];
}
function poleWielokata(q) { let a = 0; for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += q[j][0] * q[i][1] - q[i][0] * q[j][1]; return Math.abs(a) / 2; }
function odlPunktuOdWielokata(p, q) {
  let wew = false, d = Infinity;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const a = q[j], b = q[i];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) wew = !wew;
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    d = Math.min(d, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t));
  }
  return wew ? 0 : d;
}

/** Indeks rzutów: wielokąty wypukłe w kratce, test kolizji SAT z odstępem. */
class IndeksRzutow {
  constructor(kom) { this.kom = kom; this.m = new Map(); }
  _ramka(q) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of q) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; }
  dodaj(q) {
    const [x0, y0, x1, y1] = this._ramka(q), K = this.kom, w = { q, r: [x0, y0, x1, y1] };
    for (let cx = Math.floor(x0 / K); cx <= Math.floor(x1 / K); cx++) for (let cy = Math.floor(y0 / K); cy <= Math.floor(y1 / K); cy++) {
      const k = (cx + 32768) * 65536 + (cy + 32768);
      let l = this.m.get(k); if (!l) { l = []; this.m.set(k, l); } l.push(w);
    }
  }
  koliduje(q, zapas) {
    const [x0, y0, x1, y1] = this._ramka(q), K = this.kom;
    for (let cx = Math.floor((x0 - zapas) / K); cx <= Math.floor((x1 + zapas) / K); cx++) for (let cy = Math.floor((y0 - zapas) / K); cy <= Math.floor((y1 + zapas) / K); cy++) {
      const l = this.m.get((cx + 32768) * 65536 + (cy + 32768));
      if (!l) continue;
      for (const w of l) {
        if (w.r[0] > x1 + zapas || w.r[2] < x0 - zapas || w.r[1] > y1 + zapas || w.r[3] < y0 - zapas) continue;
        if (!rozdzielone(q, w.q, zapas)) return true;
      }
    }
    return false;
  }
}
/** Czy dwa wielokąty wypukłe są rozdzielone odstępem ≥ zapas na którejś osi (normalne boków obu). */
function rozdzielone(A, B, zapas) {
  for (const W of [A, B]) {
    for (let i = 0, j = W.length - 1; i < W.length; j = i++) {
      const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = Math.hypot(ex, ey);
      if (l < 1e-9) continue;
      const ax = -ey / l, ay = ex / l;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of A) { const v = x * ax + y * ay; if (v < a0) a0 = v; if (v > a1) a1 = v; }
      for (const [x, y] of B) { const v = x * ax + y * ay; if (v < b0) b0 = v; if (v > b1) b1 = v; }
      if (a0 - b1 >= zapas || b0 - a1 >= zapas) return true;
    }
  }
  return false;
}
