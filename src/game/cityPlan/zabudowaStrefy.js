// Plan miasta — ZABUDOWA STREFY: wypełnianie JEDNEJ strefy zabudowy (dowolny zamknięty obrys z `ksztalty.js`)
// budynkami z katalogu rzutów. Wynik zależy tylko od strefy, ziarna i katalogu — zmiana jednej strefy nie przestawia
// innych (city builder: gracz rysuje strefę, miasto ją zabudowuje). Czysty JS, bez three, DOM i Math.random.
//
// Kolejność:
//  1. SIATKA — kwartał oczka planu (`strefa.siatka.oczka`), który w całości mieści się w strefie (strefa regularna —
//     pełny prostokąt bloku — kończy się tutaj: wynik co do pozycji jak kwartały oczek dotąd).
//  2. NAROŻNIKI — na ostrym wypukłym narożniku obrysu budynek narożny (najbardziej kwadratowy rzut, który wchodzi).
//  3. PIERZEJA — wzdłuż każdego pierścienia obrysu (zewnętrznego i otworów) budynki styczne do krawędzi pod dowolnym
//     kątem: front na cięciwie łuku (na krawędzi albo tuż za nią, gdy łuk wklęsły), szerokość z katalogu — najszerszy
//     rzut, który wchodzi, potem węższe; po budynku przerwa `szczelina`. Łuk jest śledzony cięciwami bez schodków.
//  4. WNĘTRZE — kolejne rzędy na obrysie odsuniętym o głębokość rzędu (drugi rząd, wieże w środku).
//  Reszta strefy (węższa niż najmniejszy rzut) to bruk warstwy gruntu — nie trawa.
import { naWielokaty, odsuniecie, prostokatWKsztalcie, odlKsztaltu, poleKsztaltu, ramkaKsztaltu } from './ksztalty.js';

/** Hasz 0…1 (bez Math.random). */
function h01(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Katalog rzutów [m] (dl — wzdłuż frontu, gl — głębokość): kwartał oczka (`siatka` — tylko w kroku 1 i jako duży
 * rzut pierzei na długiej prostej) i wieże kupionego generatora `ccg-wieza-NN` (obrys modelu + 1 m).
 */
export const KATALOG_STREF = Object.freeze([
  Object.freeze({ klocek: 'kwartal', dl: 224, gl: 154, siatka: true }),
  Object.freeze({ klocek: 'ccg-wieza-04', dl: 101, gl: 76 }),
  Object.freeze({ klocek: 'ccg-wieza-03', dl: 79, gl: 33 }),
  Object.freeze({ klocek: 'ccg-wieza-01', dl: 69, gl: 57 }),
  Object.freeze({ klocek: 'ccg-wieza-02', dl: 59, gl: 50 }),
  Object.freeze({ klocek: 'ccg-wieza-05', dl: 51, gl: 51 })
]);

/** Parametry wypełniania [m]: przerwa między budynkami, krok szukania wzdłuż krawędzi, cofnięcia frontu za łuk wklęsły. */
export const ZABUDOWA = Object.freeze({ szczelina: 3, krok: 4, cofniecia: [0.3, 2, 5, 9], ostryNaroznik: 35 * Math.PI / 180, rzedyMaks: 4, front: 6, prostaMaks: 3, krokSrodka: 12 });

/**
 * Zabudowa strefy. `strefa` = { id, ksztalt, regularna?, siatka?: { u: [ux, uy], oczka: [[x, y]…], kwartal: [dl, gl] } }.
 * Wynik: { budynki: [{ id, klocek, x, y, obrot, dl, gl, rola: 'siatka' | 'naroznik' | 'pierzeja' | 'wnetrze', rzad }],
 * liczby: { pole, poleRzutow, pokrycie, obwod, front, budynki } } — `front`: część obwodu z frontem budynku ≤ 6 m.
 */
export function zabudujStrefe(strefa, { ziarno = 0, katalog = KATALOG_STREF, liczby: zLiczbami = true } = {}) {
  const bezLiczb = !zLiczbami;
  const K = strefa.ksztalt;
  const budynki = [];
  const ziarnoStrefy = ziarnoNapisu(String(strefa.id ?? '')) ^ (ziarno | 0);
  const SZ = ZABUDOWA.szczelina;

  // — indeks postawionych rzutów (kratka 100 m) do testu nakładania
  const KOM = 100, kratka = new Map();
  const obb = (x, y, obrot, dl, gl) => {
    const c = Math.cos(obrot), s = Math.sin(obrot);
    return { x, y, c, s, hx: dl / 2, hy: gl / 2, ex: Math.abs(c) * dl / 2 + Math.abs(s) * gl / 2, ey: Math.abs(s) * dl / 2 + Math.abs(c) * gl / 2 };
  };
  const nakladaSie = (g) => {
    const x0 = Math.floor((g.x - g.ex - SZ) / KOM), x1 = Math.floor((g.x + g.ex + SZ) / KOM);
    const y0 = Math.floor((g.y - g.ey - SZ) / KOM), y1 = Math.floor((g.y + g.ey + SZ) / KOM);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const l = kratka.get((cx + 32768) * 65536 + (cy + 32768));
      if (l) for (let q = 0; q < l.length; q++) if (sat(g, l[q], SZ - 1e-6)) return true;
    }
    return false;
  };
  const postaw = (k, x, y, obrot, rola, rzad) => {
    const g = obb(x, y, obrot, k.dl, k.gl);
    budynki.push({ id: budynki.length, klocek: k.klocek, x: r2(x), y: r2(y), obrot: +obrot.toFixed(5), dl: k.dl, gl: k.gl, rola, rzad });
    for (let cx = Math.floor((g.x - g.ex) / KOM); cx <= Math.floor((g.x + g.ex) / KOM); cx++) {
      for (let cy = Math.floor((g.y - g.ey) / KOM); cy <= Math.floor((g.y + g.ey) / KOM); cy++) {
        const kk = (cx + 32768) * 65536 + (cy + 32768);
        let l = kratka.get(kk);
        if (!l) { l = []; kratka.set(kk, l); }
        l.push(g);
      }
    }
  };
  // rzut mieści się w strefie i nie dotyka innych (najpierw tani test nakładania, potem zawieranie z indeksu kształtu)
  // `luz` — kwartał oczka styka się z krawędzią bloku co do milimetra; test zawierania jest zachowawczy o ~0,05 m
  const miesciSie = (k, x, y, obrot, luz = 0) => {
    const g = obb(x, y, obrot, k.dl - luz, k.gl - luz);
    if (nakladaSie(g)) return false;
    return prostokatWKsztalcie(K, x, y, obrot, k.dl - luz, k.gl - luz, 0);
  };

  // 1. SIATKA: kwartały oczek w całości w strefie
  const kwartalSiatki = katalog.find((k) => k.siatka);
  if (strefa.siatka && kwartalSiatki) {
    const [ux, uy] = strefa.siatka.u, obrotU = Math.atan2(uy, ux);
    for (const [x, y] of strefa.siatka.oczka) {
      if (strefa.regularna || miesciSie(kwartalSiatki, x, y, obrotU, 0.2)) postaw(kwartalSiatki, x, y, obrotU, 'siatka', 0);
    }
  }
  if (strefa.regularna) return { budynki, liczby: bezLiczb ? null : liczbyStrefy(K, budynki, null) };

  const rzutyPierzei = katalog.filter((k) => !k.siatka).slice().sort((p, q) => q.dl - p.dl || p.klocek.localeCompare(q.klocek));
  const duzy = kwartalSiatki ? [kwartalSiatki] : [];
  const minGl = Math.min(...rzutyPierzei.map((k) => k.gl));

  // pierścienie (zewnętrzne i otwory): wnętrze strefy po LEWEJ stronie kierunku obiegu
  // (tolerancja jak test zawierania `prostokatWKsztalcie` — ten sam obrys z pamięci kształtu, bez drugiego liczenia)
  const pierscienieKsztaltu = (k) => naWielokaty(k, { tol: 0.05 }).map((r) => lamana(zamknij(r.p)));
  const pierscienie0 = pierscienieKsztaltu(K);

  // 2. NAROŻNIKI: ostry wypukły wierzchołek pierścienia — budynek kwadratowy z frontami na obu bokach
  const kwadratowe = rzutyPierzei.slice().sort((p, q) => Math.abs(p.dl - p.gl) - Math.abs(q.dl - q.gl) || q.dl - p.dl);
  for (const { P } of pierscienie0) {
    const n = P.length - 1;
    for (let k = 0; k < n; k++) {
      const a = P[(k - 1 + n) % n], b = P[k], c = P[(k + 1) % n];
      const t1 = norm(b[0] - a[0], b[1] - a[1]), t2 = norm(c[0] - b[0], c[1] - b[1]);
      const skret = Math.atan2(t1[0] * t2[1] - t1[1] * t2[0], t1[0] * t2[0] + t1[1] * t2[1]);   // > 0: skręt w lewo = wypukły
      if (skret < ZABUDOWA.ostryNaroznik) continue;
      for (const kl of kwadratowe) {
        // budynek wzdłuż boku wychodzącego, róg w wierzchołku, cofnięty od obu boków
        const n2 = [-t2[1], t2[0]];
        let ok = false;
        for (const d of ZABUDOWA.cofniecia) {
          // odsunięcie wzdłuż boku wychodzącego tak, żeby tylny róg (głębokość gl) został po wewnętrznej stronie boku
          // wchodzącego: wzdl ≥ −cos(skręt) · gl / sin(skręt) (kąt prosty — 0, ostry klin — więcej)
          const wzdl = d + 0.5 + Math.max(0, -Math.cos(skret)) * kl.gl / Math.max(0.2, Math.sin(skret));
          const x = b[0] + t2[0] * (wzdl + kl.dl / 2) + n2[0] * (d + kl.gl / 2), y = b[1] + t2[1] * (wzdl + kl.dl / 2) + n2[1] * (d + kl.gl / 2);
          const obrot = Math.atan2(t2[1], t2[0]);
          if (miesciSie(kl, x, y, obrot)) { postaw(kl, x, y, obrot, 'naroznik', 0); ok = true; break; }
        }
        if (ok) break;
      }
    }
  }

  // 3. i 4. PIERZEJA i kolejne rzędy w głąb: rząd k to cięciwy tego samego obrysu z frontem cofniętym o sumę typowych
  // głębokości rzędów wcześniejszych (bez liczenia obrysu kształtu odsuniętego — test zawierania i nakładania
  // odrzuca rzuty, które na łuku wypukłym zachodzą na siebie)
  const pierscienie = pierscienie0;
  let odsuniecieRzedu = 0;
  for (let rzad = 0; rzad < ZABUDOWA.rzedyMaks && pierscienie.length; rzad++) {
    const glebokosci = [];
    pierscienie.forEach((P, kp) => {
      const L = P.L;
      let s = 0;
      let start = Math.floor(h01(ziarnoStrefy, rzad, kp) * 3) * ZABUDOWA.krok;
      for (s = start; s < L - 1;) {
        let postawiono = null;
        const kandydaci = rzad === 0 ? duzy.concat(rzutyPierzei) : rzutyPierzei;
        for (const kl of kandydaci) {
          if (s + kl.dl > L + 1e-6) continue;
          // cięciwa o długości kl.dl od punktu s
          const A = punktNa(P, s), sB = cięciwa(P, s, kl.dl), B = punktNa(P, sB);
          // kwartał (duży rzut) tylko na prostym odcinku krawędzi — na łuku rozbija rytm pierzei
          if (kl.siatka && strzalka(P, s, sB, A, B) > ZABUDOWA.prostaMaks) continue;
          const t = norm(B[0] - A[0], B[1] - A[1]), nn = [-t[1], t[0]];
          const obrot = Math.atan2(t[1], t[0]);
          for (const d0 of ZABUDOWA.cofniecia) {
            const d = d0 + odsuniecieRzedu;
            const x = (A[0] + B[0]) / 2 + nn[0] * (d + kl.gl / 2), y = (A[1] + B[1]) / 2 + nn[1] * (d + kl.gl / 2);
            if (miesciSie(kl, x, y, obrot)) { postawiono = { kl, x, y, obrot, sB }; break; }
          }
          if (postawiono) break;
        }
        if (postawiono) {
          const { kl, x, y, obrot, sB } = postawiono;
          postaw(kl, x, y, obrot, rzad === 0 ? (kl.siatka ? 'siatka' : 'pierzeja') : 'wnetrze', rzad);
          glebokosci.push(kl.gl);
          s = sB + SZ;
        } else s += ZABUDOWA.krok;
      }
    });
    if (!glebokosci.length) break;
    // następny rząd: obrys odsunięty o typową (środkową) głębokość rzędu + przerwa; głębsze rzuty (kwartał) blokują
    // tylko swoje otoczenie — test nakładania
    glebokosci.sort((p, q) => p - q);
    odsuniecieRzedu += glebokosci[Math.floor(glebokosci.length / 2)] + SZ;
  }

  // 5. ŚRODEK: w tym, co zostało, wieże na kratce wzdłuż osi strefy (największy rzut, który wchodzi)
  {
    const r = ramkaKsztaltu(K);
    const os = strefa.siatka ? Math.atan2(strefa.siatka.u[1], strefa.siatka.u[0]) : 0;
    const c = Math.cos(os), sn = Math.sin(os);
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, Rm = Math.hypot(r.x1 - r.x0, r.y1 - r.y0) / 2;
    for (const kl of rzutyPierzei) {
      for (let a = -Rm; a <= Rm; a += ZABUDOWA.krokSrodka) for (let b = -Rm; b <= Rm; b += ZABUDOWA.krokSrodka) {
        const x = cx + a * c - b * sn, y = cy + a * sn + b * c;
        if (miesciSie(kl, x, y, os)) postaw(kl, x, y, os, 'wnetrze', ZABUDOWA.rzedyMaks);
      }
    }
  }
  return { budynki, liczby: bezLiczb ? null : liczbyStrefy(K, budynki, pierscienie0) };
}

/** Liczby strefy: pole, pole rzutów, pokrycie, obwód i jego część z frontem budynku w odległości ≤ ZABUDOWA.front. */
function liczbyStrefy(K, budynki, pierscienie) {
  const pole = poleKsztaltu(K);
  const poleRzutow = budynki.reduce((s, b) => s + b.dl * b.gl, 0);
  let obwod = 0, zFrontem = 0;
  for (const P of pierscienie || naWielokaty(K, { tol: 0.4 }).map((r) => lamana(zamknij(r.p)))) {
    const L = P.L;
    obwod += L;
    for (let s = 1; s < L; s += 2) {
      const [x, y] = punktNa(P, s);
      for (const b of budynki) {
        const c = Math.cos(b.obrot), sn = Math.sin(b.obrot);
        const lu = (x - b.x) * c + (y - b.y) * sn, lv = -(x - b.x) * sn + (y - b.y) * c;
        if (Math.hypot(Math.max(0, Math.abs(lu) - b.dl / 2), Math.max(0, Math.abs(lv) - b.gl / 2)) <= ZABUDOWA.front) { zFrontem += 2; break; }
      }
    }
  }
  return {
    pole: Math.round(pole), poleRzutow: Math.round(poleRzutow), pokrycie: pole > 0 ? +(poleRzutow / pole).toFixed(4) : 0,
    obwod: Math.round(obwod), front: obwod > 0 ? +Math.min(1, zFrontem / obwod).toFixed(4) : 0, budynki: budynki.length
  };
}

// ── geometria pomocnicza ──
const r2 = (v) => Math.round(v * 100) / 100;
function norm(x, y) { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }
function ziarnoNapisu(s) { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } return h | 0; }
/** Pierścień jako zamknięta łamana (ostatni punkt = pierwszy). */
function zamknij(p) {
  const q = p.map(([x, y]) => [x, y]);
  const a = q[0], b = q[q.length - 1];
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9) q.push([a[0], a[1]]);
  return q;
}
/** Łamana z długościami skumulowanymi: { P, cum, L } (punkt po długości — wyszukiwanie binarne). */
function lamana(P) {
  const cum = new Float64Array(P.length);
  for (let k = 1; k < P.length; k++) cum[k] = cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
  return { P, cum, L: cum[P.length - 1] };
}
/** Punkt na łamanej w odległości s od początku. */
function punktNa(R, s) {
  const { P, cum } = R, n = P.length;
  if (s <= 0) return P[0];
  if (s >= cum[n - 1]) return P[n - 1];
  let lo = 1, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
  const l = cum[lo] - cum[lo - 1], t = l > 0 ? (s - cum[lo - 1]) / l : 0;
  return [P[lo - 1][0] + (P[lo][0] - P[lo - 1][0]) * t, P[lo - 1][1] + (P[lo][1] - P[lo - 1][1]) * t];
}
/**
 * Odległość wzdłuż łamanej sB > s, w której cięciwa od punktu s ma długość `w` (pierwsze przecięcie łamanej z kołem
 * o promieniu w wokół punktu s): marsz po wierzchołkach i przecięcie koła z odcinkiem. Brak przecięcia — koniec łamanej.
 */
function cięciwa(R, s, w) {
  const { P, cum, L } = R, n = P.length;
  const A = punktNa(R, s);
  let lo = 1, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m + 1; else hi = m; }
  const w2 = w * w;
  for (let i = lo; i < n; i++) {
    const qx = P[i][0] - A[0], qy = P[i][1] - A[1];
    if (qx * qx + qy * qy < w2) continue;
    // na odcinku (P[i-1] lub A) → P[i]: |A0 + t·d − A| = w, t ∈ [0, 1]
    const p0 = i === lo ? A : P[i - 1];
    const s0 = i === lo ? s : cum[i - 1];
    const ox = p0[0] - A[0], oy = p0[1] - A[1], dx = P[i][0] - p0[0], dy = P[i][1] - p0[1];
    const aa = dx * dx + dy * dy, bb = 2 * (ox * dx + oy * dy), cc = ox * ox + oy * oy - w2;
    const del = Math.max(0, bb * bb - 4 * aa * cc);
    const t = aa > 0 ? Math.min(1, Math.max(0, (-bb + Math.sqrt(del)) / (2 * aa))) : 1;
    return s0 + (cum[i] - s0) * t;
  }
  return L;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** Strzałka łuku łamanej między s0 a s1 względem cięciwy A–B [m] (największa odległość punktu łuku od cięciwy). */
function strzalka(P, s0, s1, A, B) {
  const t = norm(B[0] - A[0], B[1] - A[1]);
  let m = 0;
  for (let s = s0; s <= s1; s += Math.max(2, (s1 - s0) / 24)) {
    const [x, y] = punktNa(P, s);
    m = Math.max(m, Math.abs((x - A[0]) * -t[1] + (y - A[1]) * t[0]));
  }
  return m;
}
/** Czy dwa prostokąty (OBB) są bliżej niż `zapas` (oś rozdzielająca SAT z powiększonymi połowami). */
function sat(g, o, zapas) {
  const dx = o.x - g.x, dy = o.y - g.y;
  for (const [ax, ay] of [[g.c, g.s], [-g.s, g.c], [o.c, o.s], [-o.s, o.c]]) {
    const rg = (g.hx + zapas / 2) * Math.abs(g.c * ax + g.s * ay) + (g.hy + zapas / 2) * Math.abs(-g.s * ax + g.c * ay);
    const ro = (o.hx + zapas / 2) * Math.abs(o.c * ax + o.s * ay) + (o.hy + zapas / 2) * Math.abs(-o.s * ax + o.c * ay);
    if (Math.abs(dx * ax + dy * ay) > rg + ro) return false;
  }
  return true;
}
