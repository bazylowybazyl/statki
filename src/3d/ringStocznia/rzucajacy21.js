// MIASTO RINGU 21 DLA MAPY SŁOŃCA (`src/3d/slonce/mapaSlonca.js`): biblioteka brył, warunek „czy budynek stoi” i lista na kawałek
// paska. Egzemplarz rysunku to 32 trójkąty modelu, więc jeden rozkaz rysuje domy, wieże i pałace naraz.
//
// Rekord budynku (32 bajty: miejsce, skala, kwaternion osi) jest liczony raz, gdy pasek pierwszy raz sięgnie jego komórki planu,
// względem początku okresu planu. Każdy budynek ma dwa miejsca w buforze: dla okresu parzystego i nieparzystego. Kawałek kolumn przy
// Słońcu 30° zahacza o trzy okresy (27,6 km mapy to 55 km ringu), ale ta sama komórka planu wraca dopiero po 73,7 km, więc miejsc
// wystarcza. Początki okresów są cztery, a numer początku niesie para rysunku. Gdyby zabrakło, `licz.poza` rośnie (ma być zero).
// Pasek na skraju okna sięga ok. 25 nowych komórek naraz (1–2,5 ms). W locie liczy je wcześniej `naprzod`, po kilka na wolną klatkę.
//
// AGENT: `stoi` powtarza warunki z `metropolia21.js` (`artykulacja`, `miasto`) — zmiana tam idzie i tutaj. Zgodności pilnuje
// `tests/ring21CienSloncaMiasto.test.mjs`, który porównuje listę z prawdziwymi listami miasta. Domy z DACHU tarasu nie wchodzą:
// dach to osobny arkusz i zostaje przy dawnym cieniu (`cienSlonca21.js`).
import { StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { If, cross, floor, fract, instanceIndex, select, storage, uint, uniform, vec2, vec3, vertexIndex } from 'three/tsl';
import katalog from '../haloRing/terraNova/katalog.json' with { type: 'json' };
import { POCZATKI, TROJKATY } from '../haloRing/terraNova/modele.js';
import { PLAN_TN as P, pasmo21, przekrojMiasta21, typWiezy21, wPorcie21, zgiecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { scalZakresy, zbierzZakres, zbierzZakresy } from '../zakresyWysylki.js';
import { ramaMiasta21 } from './daneDzielnic21.js';

const { abs, ceil, cos, floor: wDol, max, min, sin, sqrt } = Math;
const TYPOW = 320, KAWALEK = 32, PUSTY = -1;
const KOLUMN = 64, WIERSZY = 32, KOMOREK = KOLUMN * WIERSZY, BOK = P.L / KOLUMN;   // komórki planu 576 m
const PAR = 1 << 17;                                                               // egzemplarzy na kawałek paska
const POCZATKOW = 4;                                                               // okresów planu w jednym kawałku
const SCALAJ = 1024;                                                               // [liczb] taka przerwa między zmianami idzie na kartę razem z nimi

/** Nazwa modelu z Blendera dla numeru bryły (jak `blok` w `metropolia21.js`). */
const nazwaModelu = (t) => t < 270 ? 'Wieza-' + (t - 256) : t < 280 ? 'Arkadia-' + (t - 270) : t < 290 ? 'Pierzeja-' + (t - 280) : t < 300 ? 'Skwer-' + (t - 290) : 'Pawilon-' + (t - 300);
/** Duże budynki z siatek ringu (`wczytajPrzesla21(…).siatki`): numer bryły → [daleki, pełny]. Geometria jest już w metrach. */
export function blokiZSiatek(siatki) {
  const poNazwie = new Map(siatki.map((m) => [m.name, m.geometry])), bloki = new Map();
  for (let t = 256; t < TYPOW; t++) {
    const n = 'RingStocznia:21:' + nazwaModelu(t), pelny = poNazwie.get(n), daleki = poNazwie.get(n + '-LOD');
    if (pelny && daleki) bloki.set(t, [daleki, pelny]);
  }
  return bloki;
}

/**
 * `tn2` — wypiek domów (`wczytajModele`; gdy materiał domów wgrał go już na kartę, bierze ten sam bufor), `bloki` — mapa numer bryły →
 * [geometria daleka, pełna] w metrach. Postać: 0 daleka, 1 średnia, 2 pełna.
 */
export function bibliotekaCienia21(tn2, bloki) {
  const od = new Uint32Array(3 * TYPOW), trojkatow = new Uint32Array(3 * TYPOW), promien = new Float32Array(TYPOW), wysokosc = new Float32Array(TYPOW), duzy = new Uint8Array(TYPOW);
  const zmierz = (t, v, i0, n) => { for (let i = 0; i < n; i++) { const k = 4 * (i0 + i); promien[t] = max(promien[t], sqrt(v[k] * v[k] + v[k + 1] * v[k + 1])); wysokosc[t] = max(wysokosc[t], v[k + 2]); } };
  for (let t = 0; t < katalog.length; t++) for (let l = 0; l < 3; l++) {
    od[3 * t + l] = POCZATKI[l] + t * TROJKATY[l] * 3; trojkatow[3 * t + l] = TROJKATY[l];
    zmierz(t, tn2.dane, od[3 * t + l], TROJKATY[l] * 3);
  }
  const ile = (g) => g.index ? g.index.count : g.attributes.position.count;
  let n = 0;
  for (const para of bloki.values()) for (const g of para) n += ile(g);
  const dane = new Float32Array(4 * max(1, n));
  n = 0;
  for (const [t, para] of bloki) {
    para.forEach((g, k) => {
      const p = g.attributes.position, m = ile(g);
      for (let i = 0; i < m; i++) { const j = g.index ? g.index.getX(i) : i, o = 4 * (n + i); dane[o] = p.getX(j); dane[o + 1] = p.getY(j); dane[o + 2] = p.getZ(j); }
      for (const l of k ? [1, 2] : [0]) { od[3 * t + l] = n; trojkatow[3 * t + l] = m / 3; }
      zmierz(t, dane, n, m);
      n += m;
    });
    duzy[t] = 1;
  }
  const wspolny = tn2.biblioteka?.value;
  return { domy: wspolny instanceof StorageBufferAttribute ? wspolny : new StorageBufferAttribute(tn2.dane, 4), duze: new StorageBufferAttribute(dane, 4), od, trojkatow, promien, wysokosc, duzy };
}

/** Czy budynek okresu `k` o miejscu `j` w planie (`domy`, 8 pól na działkę) stoi na ulicy. Bez listy odłączonych (`montaz`). */
export function stoi21({ domy: d, orbita: o, u }) {
  const pas = {};
  const przejscie = (s, t, r) => {
    if (t < 10100 || t > 17200 || (t > 11900 && t < 15210) || zgiecie21(u, s) < .095) return false;
    const g = pasmo21(u, s, t < 14300 ? 0 : 1, pas);
    return abs(g.t - t) < 247 * g.w + r;
  };
  return (k, j) => {
    const typ = d[j + 3], s = k * u.okres + d[j] * u.skala, t = d[j + 1];
    if (typ < 0) return false;
    if (typ >= 256 && (typ < 280 || (typ >= 290 && typ < 300))) {
      const skwer = typ >= 290, palac = typ >= 270 && !skwer;
      return !wPorcie21(o, s, t, palac ? 905 : skwer ? 230 : 125) && !przejscie(s, t, skwer ? 223 : 138);
    }
    if (wPorcie21(o, s, t, d[j + 4] * .55) || przejscie(s, t, d[j + 4] * .56)) return false;
    // Połowa rozpiętości wzdłuż ringu razem z obrotem (`obrysyDzialek`): dom na krawędzi przerwy znika w całości.
    return !o.przerwa || !wPrzerwie21(o, s, abs(cos(d[j + 2])) * d[j + 4] * .5 + abs(sin(d[j + 2])) * d[j + 5] * .5 + .5);
  };
}

/** Osie X i Z (jednostkowe, prostopadłe; Y = Z × X) → kwaternion w `q` od miejsca `i`. */
function kwaternion(xx, xy, xz, zx, zy, zz, q, i) {
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx, slad = xx + yy + zz;
  let a, b, c, w;
  if (slad > 0) { const s = .5 / sqrt(slad + 1); w = .25 / s; a = (yz - zy) * s; b = (zx - xz) * s; c = (xy - yx) * s; }
  else if (xx > yy && xx > zz) { const s = 2 * sqrt(1 + xx - yy - zz); w = (yz - zy) / s; a = .25 * s; b = (yx + xy) / s; c = (zx + xz) / s; }
  else if (yy > zz) { const s = 2 * sqrt(1 + yy - xx - zz); w = (zx - xz) / s; a = (yx + xy) / s; b = .25 * s; c = (zy + yz) / s; }
  else { const s = 2 * sqrt(1 + zz - xx - yy); w = (xy - yx) / s; a = (zx + xz) / s; b = (zy + yz) / s; c = .25 * s; }
  q[i] = a; q[i + 1] = b; q[i + 2] = c; q[i + 3] = w;
}

/**
 * Rzucające dla `mapaSlonca.ustawRzucajace` (bez `grunt`). `domy` — działki planu, `montaz` — rejestr adresów (`obecny`, `rewizja`,
 * `dzialka`), `postac` — postać domów na poziom mapy: ta, którą w tym pasie widać (dach dalszej postaci stoi gdzie indziej i sam
 * siebie by zacieniał).
 */
export function rzucajacy21({ domy: d, orbita: o, u, montaz, biblioteka, postac = [2, 2, 1, 0] }) {
  const rama = ramaMiasta21(o, u), stoi = stoi21({ domy: d, orbita: o, u }), ile = d.length / 8;
  // Budynki ułożone komórkami planu, kolumna po kolumnie (lot wzdłuż ringu dolicza kolumnę): poczatek[c] … poczatek[c + 1] to rekordy komórki.
  const poczatek = new Uint32Array(KOMOREK + 1), komorka = (j) => min(KOLUMN - 1, max(0, wDol(d[j] / BOK) % KOLUMN)) * WIERSZY + min(WIERSZY - 1, max(0, wDol(d[j + 1] / BOK)));
  let n = 0;
  for (let i = 0; i < ile; i++) if (d[8 * i + 3] >= 0) { poczatek[komorka(8 * i) + 1]++; n++; }
  for (let c = 0; c < KOMOREK; c++) poczatek[c + 1] += poczatek[c];
  const dzialka = new Uint32Array(n), miejsce = poczatek.slice();
  for (let i = 0; i < ile; i++) if (d[8 * i + 3] >= 0) dzialka[miejsce[komorka(8 * i)]++] = 8 * i;

  const rek = new StorageBufferAttribute(new Float32Array(2 * n * 8), 4), R = rek.array, pary = new StorageBufferAttribute(new Uint32Array(2 * PAR), 2), T = pary.array;
  const typ = new Int16Array(2 * n).fill(PUSTY);
  // Komórki dwóch okresów: numer okresu, dla którego są policzone, i ich prostopadłościan w osiach sceny względem początku okresu.
  const okres = new Int32Array(2 * KOMOREK).fill(-0x7fffffff), pudlo = new Float32Array(6 * 2 * KOMOREK), wys = new Float32Array(2 * KOMOREK), wGore = new Float32Array(3 * 2 * KOMOREK), uzyta = new Uint32Array(2 * KOMOREK);
  const kolumnaS = new Int32Array(2 * KOLUMN).fill(-0x7fffffff), srodek = new Float32Array(3 * 2 * KOMOREK);
  // Początki okresów względem oka, pod numerem okresu modulo 4 (`nrOkresu` mówi, który okres tam teraz leży).
  const start = new Float64Array(3 * POCZATKOW), nrOkresu = new Int32Array(POCZATKOW), uStart = Array.from({ length: POCZATKOW }, () => uniform(new Vector3())), poz = {};
  const licz = { komorki: 0, rekordy: 0, obciete: 0, budynki: 0, poza: 0 };
  let rewizja = montaz?.rewizja ?? 0, wypisanych = 0, noweRekordy = false;
  const kolumny = new Int32Array(2);

  const poczatekOkresu = (k, cel) => { const kat = o.kat - k * u.okres / o.r; cel.x = o.r * cos(kat); cel.y = o.r * sin(kat); return cel; };
  const okr = { x: 0, y: 0 };

  function policzKomorke(k, c) {
    const strona = k & 1, m = strona * KOMOREK + c, q = 6 * m;
    okres[m] = k; wys[m] = 0;
    pudlo[q] = pudlo[q + 1] = pudlo[q + 2] = Infinity; pudlo[q + 3] = pudlo[q + 4] = pudlo[q + 5] = -Infinity;
    poczatekOkresu(k, okr); rama.poczatek(okr.x, okr.y);
    rama.punkt(k * u.okres + (wDol(c / WIERSZY) + .5) * BOK * u.skala, (c % WIERSZY + .5) * BOK, 0, poz, 0);
    wGore[3 * m] = poz.nx; wGore[3 * m + 1] = poz.ny; wGore[3 * m + 2] = poz.nz;
    const od = strona * n + poczatek[c], doo = strona * n + poczatek[c + 1];
    for (let i = od; i < doo; i++) {
      const j = dzialka[i - strona * n];
      typ[i] = PUSTY;
      if (!stoi(k, j) || (montaz && !montaz.obecny(montaz.dzialka(k, j / 8)))) continue;
      const t0 = d[j + 3], t = t0 >= 256 && t0 < 262 ? typWiezy21(u, k, d[j], d[j + 1], t0) : t0;
      if (!biblioteka.trojkatow[3 * t]) continue;
      const wieza = t0 >= 256 && (t0 < 280 || (t0 >= 290 && t0 < 300)), pierzeja = t0 >= 280 && t0 < 290;
      rama.punkt(k * u.okres + d[j] * u.skala, d[j + 1], wieza ? (t0 >= 270 && t0 < 280 ? -1 : -2) : -.27, poz, d[j + 2]);
      const sx = pierzeja ? min(1.05, d[j + 4] / 95) : 1, sy = pierzeja ? min(1.32, d[j + 5] / 59) : 1, h = biblioteka.wysokosc[t], r = biblioteka.promien[t] * max(sx, sy), z = 8 * i;
      typ[i] = t;
      R[z] = poz.x; R[z + 1] = poz.y; R[z + 2] = poz.z;
      R[z + 3] = wDol(sx * 1000 + .5) + sy / 4;   // dwie skale w jednej liczbie: tysięczne x i ćwierć y
      kwaternion(poz.ax, poz.ay, poz.az, poz.nx, poz.ny, poz.nz, R, z + 4);
      const a = poz.nx * h, b = poz.ny * h, e = poz.nz * h;
      pudlo[q] = min(pudlo[q], poz.x - r + min(0, a)); pudlo[q + 1] = min(pudlo[q + 1], poz.y - r + min(0, b)); pudlo[q + 2] = min(pudlo[q + 2], poz.z - r + min(0, e));
      pudlo[q + 3] = max(pudlo[q + 3], poz.x + r + max(0, a)); pudlo[q + 4] = max(pudlo[q + 4], poz.y + r + max(0, b)); pudlo[q + 5] = max(pudlo[q + 5], poz.z + r + max(0, e));
      wys[m] = max(wys[m], h);
      licz.rekordy++;
    }
    zbierzZakresy(rek, 8 * od, 8 * (doo - od));
    licz.komorki++; noweRekordy = true;
  }
  /** Środki komórek kolumny planu `kol` (liczonej po całym obwodzie): do odsiewu, zanim policzy się jej budynki. */
  function policzKolumne(kol) {
    const k = wDol(kol / KOLUMN), c = kol - k * KOLUMN, m = (k & 1) * KOLUMN + c;
    kolumnaS[m] = kol;
    poczatekOkresu(k, okr); rama.poczatek(okr.x, okr.y);
    for (let w = 0; w < WIERSZY; w++) {
      const q = 3 * ((k & 1) * KOMOREK + c * WIERSZY + w);
      rama.punkt((kol + .5) * BOK * u.skala, (w + .5) * BOK, 0, poz, 0);
      srodek[q] = poz.x; srodek[q + 1] = poz.y; srodek[q + 2] = poz.z;
    }
  }

  const NAJWYZSZY = max(...biblioteka.wysokosc), NAJSZERSZY = max(...biblioteka.promien), PROMIEN_KOMORKI = BOK * .75 + NAJSZERSZY + 40;
  // Budynki dolnego arkusza stoją między ulicą a końcem pionowej ściany tarasu.
  const DOL = P.poziom - 10, GORA = przekrojMiasta21({}, 1, P.W).z + NAJWYZSZY;
  /** Kolumny planu, z których cokolwiek może trafić w kawałek: jego rogi na wysokości ulic i szczytu tarasu, przeliczone na obwód. */
  function zakresKolumn(W) {
    if (montaz && montaz.rewizja !== rewizja) { rewizja = montaz.rewizja; okres.fill(-0x7fffffff); }
    const { A, B, L, a0, a1, b0, b1 } = W, Lz = max(.05, L[2]), R0 = sqrt(W.x * W.x + W.y * W.y), kc = W.x / R0, ks = W.y / R0, sOka = (o.kat - Math.atan2(W.y, W.x)) * o.r, zapas = PROMIEN_KOMORKI + W.zapas;
    let sOd = Infinity, sDo = -Infinity;
    for (let r = 0; r < 8; r++) {
      const a = r & 1 ? a1 : a0, b = r & 2 ? b1 : b0, z = (r & 4 ? GORA : DOL) - W.z, w = (z - a * A[2] - b * B[2]) / Lz;
      const x = a * A[0] + b * B[0] + w * L[0], y = a * A[1] + b * B[1] + w * L[1], s = sOka + (x * ks - y * kc);   // łuk rośnie zgodnie z ruchem wskazówek
      sOd = min(sOd, s); sDo = max(sDo, s);
    }
    kolumny[0] = wDol((sOd - zapas) / (BOK * u.skala)); kolumny[1] = wDol((sDo + zapas) / (BOK * u.skala));
    nrOkresu.fill(-0x7fffffff);
  }
  /** Miejsce początku okresu `k` względem oka; −1, gdy zajął je okres leżący cztery dalej. */
  function wezPoczatek(k, W) {
    const nr = k & (POCZATKOW - 1);
    if (nrOkresu[nr] === k) return nr;
    if (nrOkresu[nr] !== -0x7fffffff) { licz.poza++; return -1; }
    poczatekOkresu(k, okr);
    start[3 * nr] = okr.x - W.x; start[3 * nr + 1] = okr.y - W.y; start[3 * nr + 2] = -W.z; nrOkresu[nr] = k;
    return nr;
  }
  /** Czy niepoliczona jeszcze komórka `q` może sięgnąć kawałka. */
  function wZasiegu(q, nr, W) {
    const { A, B } = W, r = PROMIEN_KOMORKI + NAJWYZSZY + W.zapas, x = srodek[3 * q] + start[3 * nr], y = srodek[3 * q + 1] + start[3 * nr + 1], z = srodek[3 * q + 2] + start[3 * nr + 2];
    const a = x * A[0] + y * A[1] + z * A[2], b = x * B[0] + y * B[1] + z * B[2];
    return a + r >= W.a0 && a - r <= W.a1 && b + r >= W.b0 && b - r <= W.b1;
  }
  const rzucajace = {
    wierzcholkow: 3 * KAWALEK, najdalej: 0, licz, biblioteka, stoi, pary, rek, start: uStart.map((q) => q.value),   // start: początki okresów względem oka, pod numerem okresu modulo 4
    /** Budynki z ostatniej listy: okres planu, działka, model, rekord (testy). */
    lista(egzemplarzy) {
      const w = new Map();
      for (let q = 0; q < egzemplarzy; q++) { const i = T[2 * q + 1], strona = i >= n ? 1 : 0; if (w.has(i)) continue; const j = dzialka[i - strona * n]; w.set(i, { k: okres[strona * KOMOREK + komorka(j)], j, typ: typ[i], i }); }
      return [...w.values()];
    },
    /** Budynki, które dotykają kawałka paska `W` (`wycinek` w `mapaSlonca.js`) → liczba egzemplarzy; `najdalej` — droga wzdłuż
     *  promienia od ziemi do najwyższego dachu w okolicy, z której półcień sięga kawałka. */
    wypisz(W) {
      wypisanych++;
      zakresKolumn(W);
      const { A, B, L, a0, a1, b0, b1, zapas } = W, wzor = postac[W.poziom], k0 = kolumny[0], k1 = kolumny[1];
      let m = 0, naj = 0;
      for (let kol = k0; kol <= k1; kol++) {
        const k = wDol(kol / KOLUMN), strona = k & 1, c = kol - k * KOLUMN, nrStartu = wezPoczatek(k, W), p0 = 3 * nrStartu;
        if (nrStartu < 0) continue;
        const sa = start[p0] * A[0] + start[p0 + 1] * A[1] + start[p0 + 2] * A[2], sb = start[p0] * B[0] + start[p0 + 1] * B[1] + start[p0 + 2] * B[2];
        if (kolumnaS[strona * KOLUMN + c] !== kol) policzKolumne(kol);
        for (let w = 0; w < WIERSZY; w++) {
          const kom = c * WIERSZY + w, q = strona * KOMOREK + kom;
          if (poczatek[kom] === poczatek[kom + 1]) continue;
          if (okres[q] !== k) {
            if (!wZasiegu(q, nrStartu, W)) continue;
            if (uzyta[q] === wypisanych) { licz.poza++; continue; }   // miejsce zajął ten sam budynek dwa okresy wcześniej
            policzKomorke(k, kom);
          }
          if (!(wys[q] > 0)) continue;
          const g = 6 * q, x0 = pudlo[g], y0 = pudlo[g + 1], z0 = pudlo[g + 2], x1 = pudlo[g + 3], y1 = pudlo[g + 4], z1 = pudlo[g + 5];
          const am = (A[0] > 0 ? x0 : x1) * A[0] + (A[1] > 0 ? y0 : y1) * A[1] + (A[2] > 0 ? z0 : z1) * A[2] + sa, aM = (A[0] > 0 ? x1 : x0) * A[0] + (A[1] > 0 ? y1 : y0) * A[1] + (A[2] > 0 ? z1 : z0) * A[2] + sa;
          if (aM < a0 - zapas || am > a1 + zapas) continue;
          const bm = (B[0] > 0 ? x0 : x1) * B[0] + (B[1] > 0 ? y0 : y1) * B[1] + (B[2] > 0 ? z0 : z1) * B[2] + sb, bM = (B[0] > 0 ? x1 : x0) * B[0] + (B[1] > 0 ? y1 : y0) * B[1] + (B[2] > 0 ? z1 : z0) * B[2] + sb;
          if (bM < b0 - zapas || bm > b1 + zapas) continue;
          naj = max(naj, wys[q] / max(.1, wGore[3 * q] * L[0] + wGore[3 * q + 1] * L[1] + wGore[3 * q + 2] * L[2]));
          if (aM < a0 || am > a1 || bM < b0 || bm > b1) continue;
          uzyta[q] = wypisanych;
          for (let i = strona * n + poczatek[kom], doo = strona * n + poczatek[kom + 1]; i < doo; i++) {
            const t = typ[i];
            if (t < 0) continue;
            const z = 8 * i, X = R[z], Y = R[z + 1], Z = R[z + 2], qx = R[z + 4], qy = R[z + 5], qz = R[z + 6], qw = R[z + 7], h = biblioteka.wysokosc[t], r = biblioteka.promien[t] * 1.32;
            const nx = 2 * (qx * qz + qw * qy) * h, ny = 2 * (qy * qz - qw * qx) * h, nz = (1 - 2 * (qx * qx + qy * qy)) * h;
            // Ściana tarasu odwrócona od Słońca: jej domy wiszą na promieniu nad innym gruntem, na który dziś nie rzucają cienia.
            if (nx * L[0] + ny * L[1] + nz * L[2] <= 0) continue;
            const a = X * A[0] + Y * A[1] + Z * A[2] + sa, ha = nx * A[0] + ny * A[1] + nz * A[2];
            if (a + r + max(0, ha) < a0 || a - r + min(0, ha) > a1) continue;
            const b = X * B[0] + Y * B[1] + Z * B[2] + sb, hb = nx * B[0] + ny * B[1] + nz * B[2];
            if (b + r + max(0, hb) < b0 || b - r + min(0, hb) > b1) continue;
            const l = 3 * t + wzor, tr = biblioteka.trojkatow[l], czesci = ceil(tr / KAWALEK), baza = biblioteka.od[l], glowa = (biblioteka.duzy[t] ? 0x80000000 : 0) | (nrStartu << 29);
            if (m + czesci > PAR) { licz.obciete++; continue; }
            for (let e = 0; e < czesci; e++, m++) {
              T[2 * m] = (glowa | ((min(KAWALEK, tr - e * KAWALEK) - 1) << 24) | (baza + 3 * KAWALEK * e)) >>> 0;
              T[2 * m + 1] = i;
            }
            licz.budynki++;
          }
        }
      }
      for (let p = 0; p < POCZATKOW; p++) uStart[p].value.fromArray(start, 3 * p);
      if (noweRekordy) { scalZakresy(rek, SCALAJ); noweRekordy = false; }   // samo sortowanie listy to śmieci na klatkę
      zbierzZakres(pary, 0, 2 * m);
      this.najdalej = naj * 1.02 + 6;
      return m;
    },
    /** Liczy najwyżej `ile` komórek, których będzie potrzebował kawałek `W`. Zwraca, ile policzyło (mniej niż `ile` — gotowe). */
    naprzod(W, ile) {
      zakresKolumn(W);
      let n = 0;
      for (let kol = kolumny[0]; kol <= kolumny[1]; kol++) {
        const k = wDol(kol / KOLUMN), strona = k & 1, c = kol - k * KOLUMN, nr = wezPoczatek(k, W);
        if (nr < 0) continue;
        if (kolumnaS[strona * KOLUMN + c] !== kol) policzKolumne(kol);
        for (let kom = c * WIERSZY; kom < (c + 1) * WIERSZY; kom++) {
          const q = strona * KOMOREK + kom;
          if (okres[q] === k || poczatek[kom] === poczatek[kom + 1] || !wZasiegu(q, nr, W)) continue;
          policzKomorke(k, kom);
          if (++n === ile) return n;
        }
      }
      return n;
    }
  };
  /** TSL: wierzchołek egzemplarza względem oka, w osiach sceny. Wierzchołki ponad liczbę trójkątów kawałka schodzą się w punkt. */
  rzucajace.punkt = () => {
    const para = storage(pary, 'uvec2', PAR).toReadOnly().setName('cien21Pary').element(instanceIndex).toVar();
    const dom = storage(biblioteka.domy, 'vec4', biblioteka.domy.count).toReadOnly().setName('cien21Domy'), duze = storage(biblioteka.duze, 'vec4', biblioteka.duze.count).toReadOnly().setName('cien21Duze');
    const rekordy = storage(rek, 'vec4', rek.count).toReadOnly().setName('cien21Rekordy');
    const v = vec3(0).toVar(), nr = para.x.bitAnd(uint(0xffffff)).add(uint(vertexIndex)).toVar(), w = uint(vertexIndex).lessThan(para.x.shiftRight(uint(24)).bitAnd(uint(31)).add(uint(1)).mul(uint(3)));
    v.assign(vec3(0));
    If(w, () => { If(para.x.shiftRight(uint(31)).equal(uint(1)), () => { v.assign(duze.element(nr).xyz); }).Else(() => { v.assign(dom.element(nr).xyz); }); });
    const a = rekordy.element(para.y.mul(uint(2))).toVar(), q = rekordy.element(para.y.mul(uint(2)).add(uint(1))).toVar();
    v.xy.mulAssign(vec2(floor(a.w).div(1000), fract(a.w).mul(4)));
    const t = cross(q.xyz, v).mul(2).toVar();
    const okresu = (bit, a, b) => select(para.x.shiftRight(uint(bit)).bitAnd(uint(1)).equal(uint(1)), a, b);
    return a.xyz.add(okresu(30, okresu(29, uStart[3], uStart[2]), okresu(29, uStart[1], uStart[0]))).add(v).add(t.mul(q.w)).add(cross(q.xyz, t));
  };
  return rzucajace;
}
