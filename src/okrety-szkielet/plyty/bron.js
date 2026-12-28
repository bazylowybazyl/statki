// Demo „okręt na szkielecie z płytami” — BROŃ: trafienie w powierzchnię płyt i prawo obrażeń BEZ kasowania węzłów.
// Moduł czysty (bez three i DOM).
//
// TRAFIENIE: promień (rama M) → każdy obiekt (przypięty albo w locie) w swoim układzie spoczynkowym (odwrotność pozy
// R | t) → pudło z zapasem na wygięcie → kandydaci po odległości wejścia → trójkąty po wygięciu
// (Möller–Trumbore), aż następne pudło zaczyna się dalej niż najbliższe trafienie.
//
// PRAWO OBRAŻEŃ (polecenie, pkt 3):
//  - trafiony obiekt POCHŁANIA część energii według klasy (`StanPlyt.pochlanianie`, HP z grubości i wytrzymałości
//    mocowania klasy z plyty.json); HP ≤ 0 → obiekt odpada (oderwany, z kopnięciem wzdłuż pocisku);
//  - RESZTA idzie jako pchnięcie prędkości węzłów w promieniu broni (wgniecenie niesie prawo belek silnika:
//    granica plastyczności, przeciążone belki pękają same — węzły nie giną);
//  - PĘD pocisku (obrażenia × 800, konwencja trafień gry) — impuls na sztywne ciało w punkcie trafienia (pęd celu
//    zachowany; pchnięcie węzłów to ruch względny, który silnik wygasza w obszarze aktywnym);
//  - rakieta: wybuch — obiekty w promieniu dostają obrażenia z opadaniem, węzły — pchnięcie promieniste.
import { BLOK, przygotujLuk, wygnij } from './geometriaTrafien.js';
export { pudlaObiektow } from './geometriaTrafien.js';
import { LUK, POZA_FLOAT, PRZYCZYNA } from './mocowania.js';

/** Rakieta manewrująca detonuje na poszyciu. Do wnętrza dociera tylko część fali, bez przebicia po torze. */
export const FALA_WEWNATRZ = 0.05;

/** Bronie dema (obrażenia jak w tabeli gry: Tempest Mk I 12, Yamato L 450, rakieta 1000). */
export const BRONIE = Object.freeze({
  lekka: Object.freeze({ nazwa: 'lekka (Tempest)', obrazenia: 12, promien: 9, kadencja: 12, rozrzut: 6, wybuch: 0 }),
  ciezka: Object.freeze({ nazwa: 'ciężka (Yamato L)', obrazenia: 450, promien: 26, kadencja: 1.2, rozrzut: 0, wybuch: 0 }),
  rakieta: Object.freeze({ nazwa: 'rakieta', obrazenia: 1000, promien: 40, kadencja: 1, rozrzut: 0, wybuch: 55, falaWewnatrz: FALA_WEWNATRZ })
});
/**
 * Pęd pocisku na jednostkę obrażeń. AGENT: 12-09 użytkownik: „statki lubią wylecieć poza kadr… klikam Yamato we
 * frachtowca i po chwili znika”. Konwencja trafień gry (× 800) przy masach z objętości dawała frachtowcowi (29 tys.)
 * 12 j/s na Yamato (pomiar: 10 strzałów — 110 j/s, 814 j. w 10 s). Skala fizyczna: Yamato ~0,6 j/s na frachtowiec,
 * rakieta ~1,4 j/s (Atlas — ~50 × mniej).
 */
export const PED_NA_OBRAZENIA = 40;
/** Pchnięcie węzłów [masa·j/s] na jednostkę obrażeń, które przeszły przez płytę (strojenie: Yamato L ~ wgniecenie 10–20 j.). */
export const STROJ_BRONI = { pchniecie: 6000, dvMax: 400 };

const _o = new Float64Array(3), _d = new Float64Array(3);
const _tri = new Float64Array(9);

// Szczegółowa część może mieć kilka tysięcy trójkątów. Odrzucamy całe grupy
// przed liczeniem wag. Zapas obejmuje każdą resztę, w tym zagięcie brzegu.
function przecinaBlok(A, i, zapas, koniec) {
  let start = 0;
  for (let k = 0; k < 3; k++) {
    const mn = A[i + k] - zapas - _o[k], mx = A[i + k + 3] + zapas - _o[k];
    if (Math.abs(_d[k]) < 1e-12) {
      if (mn > 0 || mx < 0) return false;
      continue;
    }
    const a = mn / _d[k], b = mx / _d[k];
    start = Math.max(start, Math.min(a, b));
    koniec = Math.min(koniec, Math.max(a, b));
    if (start > koniec) return false;
  }
  return true;
}

/**
 * Dane trafień: { pos: Float32Array (wierzchołki w P0), triStart: Int32Array(n + 1), tri: Uint32Array (indeksy
 * wierzchołków, trójki), wagi: Uint8Array (6 na wierzchołek), aabb: Float32Array(n · 6) }.
 */
export function promienWObiekty(stan, dane, ox, oy, oz, dx, dy, dz, wyklucz = null, tMax = 1e9, lista = null, nLista = 0, out = null) {
  // tMax — długość odcinka (pocisk w kroku: dalej nie szuka); lista / nLista — kandydaci z siatki trafień
  // (`walka/trafienia.js`), bez listy — wszystkie obiekty (strzał promieniem dema)
  const n = stan.n, P = stan.poza, A = dane.aabb, dziury = stan.dziury || null, rzazy = stan.rzazy || null;      // atrapy stanu (oprawy grodzi) nie mają dziur
  let kand = promienWObiekty._k;
  if (!kand || kand.t.length < n) kand = promienWObiekty._k = { t: new Float64Array(n), o: new Int32Array(n) };
  let nk = 0;
  const ile = lista ? nLista : n;
  for (let ii = 0; ii < ile; ii++) {
    const o = lista ? lista[ii] : ii;
    if (wyklucz && wyklucz(o)) continue;
    // do układu obiektu: Rᵀ (p − t)
    const b = o * POZA_FLOAT;
    const px = ox - P[b + 3], py = oy - P[b + 7], pz = oz - P[b + 11];
    const lx = P[b] * px + P[b + 4] * py + P[b + 8] * pz, ly = P[b + 1] * px + P[b + 5] * py + P[b + 9] * pz, lz = P[b + 2] * px + P[b + 6] * py + P[b + 10] * pz;
    const kx = P[b] * dx + P[b + 4] * dy + P[b + 8] * dz, ky = P[b + 1] * dx + P[b + 5] * dy + P[b + 9] * dz, kz = P[b + 2] * dx + P[b + 6] * dy + P[b + 10] * dz;
    let t0 = 0, t1 = tMax;
    const a = o * 6, zapas = 0.5 + stan.zapasPozy[o];
    // Ważona suma reszt nigdy nie wyjdzie poza największą z nich.
    let ok = true;
    for (let q = 0; q < 3 && ok; q++) {
      const l = q === 0 ? lx : q === 1 ? ly : lz, k = q === 0 ? kx : q === 1 ? ky : kz;
      const mn = A[a + q] - zapas, mx = A[a + 3 + q] + zapas;
      if (Math.abs(k) < 1e-12) { if (l < mn || l > mx) ok = false; continue; }
      let ta = (mn - l) / k, tb = (mx - l) / k;
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) ok = false;
    }
    if (!ok) continue;
    // wstawienie po t0
    let i = nk++;
    while (i > 0 && kand.t[i - 1] > t0) { kand.t[i] = kand.t[i - 1]; kand.o[i] = kand.o[i - 1]; i--; }
    kand.t[i] = t0; kand.o[i] = o;
  }
  // 1e300, nie `Infinity` (zmienna pętli z literałem Infinity w kodzie zoptymalizowanym trzyma liczbę w pudełku)
  let x0 = 0, y0 = 0, z0 = 0;
  let best = tMax < 1e9 ? tMax : 1e300, bo = -1, bnx = 0, bny = 0, bnz = 0;
  for (let c = 0; c < nk; c++) {
    if (kand.t[c] > best) break;
    const o = kand.o[c], b = o * POZA_FLOAT;
    const px = ox - P[b + 3], py = oy - P[b + 7], pz = oz - P[b + 11];
    _o[0] = P[b] * px + P[b + 4] * py + P[b + 8] * pz; _o[1] = P[b + 1] * px + P[b + 5] * py + P[b + 9] * pz; _o[2] = P[b + 2] * px + P[b + 6] * py + P[b + 10] * pz;
    _d[0] = P[b] * dx + P[b + 4] * dy + P[b + 8] * dz; _d[1] = P[b + 1] * dx + P[b + 5] * dy + P[b + 9] * dz; _d[2] = P[b + 2] * dx + P[b + 6] * dy + P[b + 10] * dz;
    const siatka = P[b + LUK + 3] && dane.zagiete ? dane.zagiete : dane;
    const luk = siatka !== dane;
    if (luk) {
      przygotujLuk(siatka, P, o, b);
      if (!przecinaBlok(siatka.aabb, o * 6, 1e-4, best)) continue;
    }
    const T = siatka.tri, W = !luk && stan.zapasPozy[o] > 1e-5 ? dane.wagi : null;
    const V = luk ? siatka.wygiete : W ? _tri : dane.pos;
    const start = siatka.triStart[o], end = siatka.triStart[o + 1];
    let blok = dane.bloki && siatka.bloki && end - start > BLOK ? siatka.blokStart[o] * 6 : -1;
    let nastepny = blok >= 0 ? start : end;
    for (let t = start; t < end; t += 3) {
      if (t === nastepny) {
        nastepny += BLOK;
        blok += 6;
        if (!przecinaBlok(siatka.bloki, blok - 6, luk ? 1e-4 : stan.zapasPozy[o] + 1e-4, best)) { t += BLOK - 3; continue; }
      }
      let i0 = T[t] * 3, i1 = T[t + 1] * 3, i2 = T[t + 2] * 3;
      if (W) {
        wygnij(dane.pos, W, P, b, T[t], 0, _tri);
        wygnij(dane.pos, W, P, b, T[t + 1], 3, _tri);
        wygnij(dane.pos, W, P, b, T[t + 2], 6, _tri);
        i0 = 0; i1 = 3; i2 = 6;
      }
      const e1x = V[i1] - V[i0], e1y = V[i1 + 1] - V[i0 + 1], e1z = V[i1 + 2] - V[i0 + 2];
      const e2x = V[i2] - V[i0], e2y = V[i2 + 1] - V[i0 + 1], e2z = V[i2 + 2] - V[i0 + 2];
      const hx = _d[1] * e2z - _d[2] * e2y, hy = _d[2] * e2x - _d[0] * e2z, hz = _d[0] * e2y - _d[1] * e2x;
      const det = e1x * hx + e1y * hy + e1z * hz;
      if (det > -1e-9 && det < 1e-9) continue;
      const f = 1 / det;
      const sx = _o[0] - V[i0], sy = _o[1] - V[i0 + 1], sz = _o[2] - V[i0 + 2];
      const u = f * (sx * hx + sy * hy + sz * hz);
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const v = f * (_d[0] * qx + _d[1] * qy + _d[2] * qz);
      if (v < 0 || u + v > 1) continue;
      const tt = f * (e2x * qx + e2y * qy + e2z * qz);
      if (tt <= 1e-4 || tt >= best) continue;
      const a = T[t] * 3, b1 = T[t + 1] * 3, c1 = T[t + 2] * 3, X = dane.pos;
      const xs = (1 - u - v) * X[a] + u * X[b1] + v * X[c1];
      const ys = (1 - u - v) * X[a + 1] + u * X[b1 + 1] + v * X[c1 + 1];
      const zs = (1 - u - v) * X[a + 2] + u * X[b1 + 2] + v * X[c1 + 2];
      if (dziury !== null && dziury.nr[o] && dziury.wewnatrz(o, xs, ys, zs)) continue;     // pocisk leci przez dziurę
      if (rzazy !== null && rzazy.plyta[o] && rzazy.wewnatrz(o, xs, ys, zs)) continue;
      best = tt; bo = o; x0 = xs; y0 = ys; z0 = zs;
      // normalna (układ obiektu) → rama M
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      bnx = P[b] * nx + P[b + 1] * ny + P[b + 2] * nz; bny = P[b + 4] * nx + P[b + 5] * ny + P[b + 6] * nz; bnz = P[b + 8] * nx + P[b + 9] * ny + P[b + 10] * nz;
    }
  }
  if (bo < 0) return null;
  let nx = bnx, ny = bny, nz = bnz;
  if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; }
  const traf = out || {};
  traf.o = bo; traf.t = best; traf.x0 = x0; traf.y0 = y0; traf.z0 = z0;
  traf.x = ox + dx * best; traf.y = oy + dy * best; traf.z = oz + dz * best;
  traf.nx = nx; traf.ny = ny; traf.nz = nz;
  return traf;
}

/**
 * Strzał: trafienie `traf` (z `promienWObiekty`, rama M) bronią `bron`, kierunek pocisku (dx, dy, dz) w ramie M
 * (jednostkowy). X — pozycje węzłów w ramie M. Zwraca opis (pochłonięte, reszta, oderwane, węzły pchnięte).
 */
export function strzal(model, stan, X, traf, bron, dx, dy, dz, czas, krater = false) {
  const wynik = { o: traf.o, pochloniete: 0, reszta: 0, oderwane: [], wezly: 0, ped: 0, szyby: 0 };
  const rm = model.ramaM, R = rm.R;
  const doSw = (x, y, z, out) => { out[0] = R[0] * x + R[1] * y + R[2] * z; out[1] = R[3] * x + R[4] * y + R[5] * z; out[2] = R[6] * x + R[7] * y + R[8] * z; return out; };
  const kier = doSw(dx, dy, dz, [0, 0, 0]);
  const pt = model.zRamy(traf.x, traf.y, traf.z, [0, 0, 0]);
  const E = bron.obrazenia;
  // obiekty trafione: bezpośrednio + (rakieta) w promieniu wybuchu z opadaniem
  // traf.o < 0 — trafienie w BELKĘ (bez płyty na drodze): płyty dostają tylko wybuch (bronBelki.js tnie belki)
  const trafione = traf.o >= 0 ? [[traf.o, 1]] : [];
  if (bron.wybuch > 0) {
    const r2 = bron.wybuch * bron.wybuch, M = stan.M;
    for (let o = 0; o < stan.n; o++) {
      if (o === traf.o || stan.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, P = stan.poza, cx = M.srodek[o * 3], cy = M.srodek[o * 3 + 1], cz = M.srodek[o * 3 + 2];
      const mx = P[b] * cx + P[b + 1] * cy + P[b + 2] * cz + P[b + 3] - traf.x;
      const my = P[b + 4] * cx + P[b + 5] * cy + P[b + 6] * cz + P[b + 7] - traf.y;
      const mz = P[b + 8] * cx + P[b + 9] * cy + P[b + 10] * cz + P[b + 11] - traf.z;
      const d2 = mx * mx + my * my + mz * mz;
      if (d2 > r2) continue;
      const f = 1 - Math.sqrt(d2) / bron.wybuch;
      trafione.push([o, 0.55 * f * f]);
    }
  }
  // AGENT: Na torze pocisku zostaje tylko energia po trafieniu bezpośrednim.
  // Fala działa osobno na każdą płytę. Sumowanie jej resztek dawało tym większe
  // przebicie, im więcej drobnych płyt leżało OBOK miejsca uderzenia.
  const odlam = traf.o >= 0 && stan.stan[traf.o] !== 0;
  let reszta = E;
  for (const [o, udzial] of trafione) {
    const e = E * udzial;
    if (stan.stan[o] !== 0) {
      // obiekt w locie: kopnięcie pędem pocisku
      const j = e * PED_NA_OBRAZENIA * 0.05;
      stan.kopnijWolny(o, kier[0] * j, kier[1] * j, kier[2] * j, czas);
      // Odłam w locie nie zatrzymuje pocisku.
      continue;
    }
    const poch = Math.min(stan.hp[o], e * stan.pochlanianie[o]);
    stan.hp[o] -= poch;
    if (poch > 0) stan.odgnij(o, traf.x, traf.y, traf.z, traf.nx, traf.ny, traf.nz,
      e * stan.pochlanianie[o] / stan.hpMax[o], o === traf.o ? traf : null);
    wynik.pochloniete += poch;
    if (o === traf.o) reszta = e - poch;
    // ciężka broń z kraterem (`walka/lamanie.js`): o trafionej płycie decyduje dziura, nie zerwanie w całości
    if (krater && o === traf.o && stan.M.typ[o] === 0 && stan.hp[o] <= 1e-6) { stan.hp[o] = 0.05 * stan.hpMax[o]; continue; }
    if (stan.hp[o] <= 1e-6) {
      // płyta zerwana bronią: leci wzdłuż pocisku (rakieta — od środka wybuchu), szybciej przy dużym nadmiarze
      const nadmiar = e - poch;
      const v = Math.min(90, 10 + nadmiar * 0.12) * (0.7 + 0.6 * stan.los());
      // płyta zerwana trafieniem odskakuje NA ZEWNĄTRZ kadłuba (normalna powierzchni ku strzelcowi) z domieszką kierunku
      // pocisku — wzdłuż pocisku wpadałaby w głąb okrętu i znikała z oczu
      const nw = doSw(traf.nx * 0.8 + dx * 0.25, traf.ny * 0.8 + dy * 0.25, traf.nz * 0.8 + dz * 0.25, [0, 0, 0]);
      const nl = Math.sqrt(nw[0] * nw[0] + nw[1] * nw[1] + nw[2] * nw[2]) || 1;
      let kx = nw[0] / nl, ky = nw[1] / nl, kz = nw[2] / nl;
      if (bron.wybuch > 0 && o !== traf.o) {
        const M = stan.M, P = stan.poza, b = o * POZA_FLOAT, cx = M.srodek[o * 3], cy = M.srodek[o * 3 + 1], cz = M.srodek[o * 3 + 2];
        const rx = P[b] * cx + P[b + 1] * cy + P[b + 2] * cz + P[b + 3] - traf.x;
        const ry = P[b + 4] * cx + P[b + 5] * cy + P[b + 6] * cz + P[b + 7] - traf.y;
        const rz = P[b + 8] * cx + P[b + 9] * cy + P[b + 10] * cz + P[b + 11] - traf.z;
        // wybuch na powierzchni wyrzuca płyty na zewnątrz kadłuba (normalna trafienia) i od środka wybuchu
        const ux = rx * 0.5 + traf.nx * 40, uy = ry * 0.5 + traf.ny * 40, uz = rz * 0.5 + traf.nz * 40;
        const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
        const w = doSw(ux / ul, uy / ul, uz / ul, [0, 0, 0]);
        kx = w[0]; ky = w[1]; kz = w[2];
      }
      if (stan.oderwij(model, o, PRZYCZYNA.BRON, kx * v, ky * v, kz * v, czas)) wynik.oderwane.push(o);
    }
  }
  // szkło pęka też od trafienia obok (wstrząs), nie tylko w samą taflę
  if (stan.szklo !== null) wynik.szyby = stan.szklo.wstrzas(stan, model, traf, bron, kier[0], kier[1], kier[2], czas);
  const burzaca = bron.falaWewnatrz != null;
  wynik.reszta = burzaca ? 0 : reszta;
  // pchnięcie węzłów w promieniu broni (rama M) — prędkość względna, wgniecenie niesie solver belek
  const Rb = Math.max(bron.promien, bron.wybuch * 0.7);
  // Detonacja na lecącym odłamku nadal razi pobliskie płyty i belki falą.
  // Bez styku z kadłubem nie przekazuje mu dodatkowego wgniecenia.
  const wgniecenie = burzaca ? (odlam ? 0 : reszta * bron.falaWewnatrz) : (traf.o >= 0 ? reszta : 0);
  const J = wgniecenie * STROJ_BRONI.pchniecie;
  if (J > 0) {
    const n = model.n, r2 = Rb * Rb;
    let sw = 0;
    const lista = strzal._l || (strzal._l = []), wagi = strzal._w || (strzal._w = []);
    lista.length = 0; wagi.length = 0;
    for (let k = 0; k < n; k++) {
      const x = X[k * 3];
      if (!(x === x)) continue;
      const ex = x - traf.x, ey = X[k * 3 + 1] - traf.y, ez = X[k * 3 + 2] - traf.z;
      const d2 = ex * ex + ey * ey + ez * ez;
      if (d2 > r2) continue;
      const f = 1 - Math.sqrt(d2) / Rb, w = f * f * (3 - 2 * f);
      lista.push(k); wagi.push(w);
      sw += w * model.masy[k];
    }
    if (sw > 0) {
      // pchnięcie węzłów to WGNIECENIE (ruch względny) — pęd obojętny: Σ m·dv oddane ciału sztywnemu przeciwnie
      // (dawniej dokładało drugie tyle pędu co pocisk — Yamato +11 j/s frachtowcowi)
      const _w = strzal._sw || (strzal._sw = [0, 0, 0]);
      for (let q = 0; q < lista.length; q++) {
        const k = lista[q];
        let dv = J * wagi[q] / sw;
        if (dv > STROJ_BRONI.dvMax) dv = STROJ_BRONI.dvMax;
        let ux = dx, uy = dy, uz = dz;
        if (bron.wybuch > 0) {
          // wybuch: wzdłuż pocisku + promieniście od punktu (w głąb kadłuba)
          const ex = X[k * 3] - traf.x, ey = X[k * 3 + 1] - traf.y, ez = X[k * 3 + 2] - traf.z;
          const el = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
          ux = dx * 0.6 + ex / el * 0.4; uy = dy * 0.6 + ey / el * 0.4; uz = dz * 0.6 + ez / el * 0.4;
        }
        const w = doSw(ux * dv, uy * dv, uz * dv, [0, 0, 0]);
        model.pchnij(k, w[0], w[1], w[2]);
        const mk = model.masy[k];
        model.swiat(k, _w);
        if (_w[0] === _w[0]) model.impuls(k, _w[0], _w[1], _w[2], -w[0] * mk, -w[1] * mk, -w[2] * mk);
      }
      wynik.wezly = lista.length;
    }
  }
  // pęd pocisku → sztywne ciało (najbliższy żywy węzeł wybiera ciało)
  let bk = -1, bd = Infinity;
  for (let k = 0; k < model.n; k++) {
    const x = X[k * 3]; if (!(x === x)) continue;
    const d = (x - traf.x) ** 2 + (X[k * 3 + 1] - traf.y) ** 2 + (X[k * 3 + 2] - traf.z) ** 2;
    if (d < bd) { bd = d; bk = k; }
  }
  if (bk >= 0) {
    const p = E * PED_NA_OBRAZENIA;
    model.impuls(bk, pt[0], pt[1], pt[2], kier[0] * p, kier[1] * p, kier[2] * p);
    wynik.ped = p;
  }
  wynik.swiat = pt; wynik.kierunek = kier;
  return wynik;
}
