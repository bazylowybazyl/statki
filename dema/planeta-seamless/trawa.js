// Trawa bez granicy zasięgu. Trzy piętra kęp (źdźbła, kępy, szerokie kępy do 3 km), a dalej ten sam kolor, to samo światło
// i ta sama fala wiatru w pikselu gruntu, po horyzont.
//
// Siew liczy procesor (`probka` w podwójnej precyzji), płat po płacie, każdy do stałego miejsca w buforze. Co klatkę kernel
// wybiera kępy z kadru, stawia je na gruncie takim, jak go rysuje siatka z tej odległości, i liczy im światło. Rysunek jest
// pośredni: jeden na piętro.
//
// ŹDŹBŁO ZNIKA SAMO. Każde ma własny los, z odległością rośnie próg, a te, które zostają, są szersze. Dlatego nie ma linii,
// na której maleje cała łąka naraz.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, atomicAdd, atomicStore, attribute, clamp, cos, dot, exp, float, floor, fract, instanceIndex, length, max, mix, normalize,
  sin, smoothstep, step, storage, texture3D, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { mozeBycZielono, probka, smooth, N, SKALE, TAU } from './pole.js';
import { los, plamyLasu, pole, zwarcie } from './roslinnosc.js';
import { barwaProfilu, zabarw } from './profil.js';

const BOK_OKNA = 11, PLATY = BOK_OKNA ** 2;
// Promień okna do boku płatu, jak w `okno` dawnej roślinności: rząd na brzegu powstaje, zanim będzie potrzebny.
const NA_PLAT = 4.48;
/**
 * Piętra trawy.
 * zasieg — koniec okna [m]; odstep — oczko siewu [m]; wejscie — odległości, między którymi piętro przejmuje łąkę;
 * rzednie — [początek, wykładnik]: dalej zostaje (początek / d)^wykładnik kęp; oktawy — cztery skale rzeźby, które siatka gruntu
 * gubi w zasięgu piętra (numery w `SKALE`), drobniejsze od ostatniej liczą się razem z nią; nasada — ile źdźbła tkwi w ziemi [m];
 * chudnie — [od, do, udział]: między tymi odległościami [m] kępa traci źdźbła do tego udziału, a reszta się poszerza;
 * znika — wysokość oka [m], na której piętro przerzedza się do zera (niższe piętra kończą się same, z odległością).
 */
export const PIETRA = [
  { nazwa: 'źdźbła', zasieg: 170, odstep: 2.7, wejscie: null, wyjscie: [48, 168], rzednie: [30, 0.55], oktawy: [9, 10, 11, 12], promien: 2.6, nasada: 0.12, chudnie: [26, 56, 0.27] },
  { nazwa: 'kępy', zasieg: 760, odstep: 6.4, wejscie: [34, 130], wyjscie: [330, 750], rzednie: [190, 0.7], oktawy: [7, 8, 9, 10], promien: 6, nasada: 0.4, chudnie: [130, 260, 0.45] },
  { nazwa: 'szerokie kępy', zasieg: 3200, odstep: 21, wejscie: [270, 690], wyjscie: [1300, 3150], rzednie: [900, 0.9], oktawy: [5, 6, 7, 8], promien: 21, nasada: 0.9, chudnie: [620, 1100, 0.45], znika: [800, 1700] }
];
// Zapis korzenia: [x, y, z, odcień łąki], [cztery oktawy rzeźby], [nachylenie E, N, los, gęstość lasu].
const KORZEN = 3, KEPA = 3;
// Na jakiej części zakresu losów kępa rośnie od zera do pełnej wysokości.
const WZROST = 0.42, ZANIK = 0.25;

const odw = x => float(1).sub(x);
const zm = (typ, wartosc) => { const z = typ(0).toVar(); z.assign(wartosc); return z; };

// ------------------------------------------------------------------------------------------------ wspólne z gruntem

/** Barwa łąki: `siano` 0…1 to odcień wspólny dla kęp i gruntu, `rozrzut` rozmywa próg o różnice między źdźbłami. */
export function barwaLaki(siano, rozrzut = 0) {
  return mix(vec3(0.049, 0.127, 0.023), vec3(0.238, 0.183, 0.055), smoothstep(0.42 - rozrzut, 0.76 + rozrzut, siano));
}

/**
 * Światło na trawie, jedno dla źdźbeł i dla gruntu. `ku` — cosinus kąta między pionem łąki a Słońcem (z nachyleniem),
 * `cien` — ile Słońca przepuszczają chmury, `ray` — kierunek patrzenia. Materiał gruntu sam przyciemnia noc (`noc: false`).
 * AGENT: kolejne źródło światła (wybuchy, strzały) dochodzi tutaj, w tym jednym miejscu.
 */
export function swiatloTrawy(p, u, { ku, cien, ray, noc = true }) {
  const dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05);
  // Źdźbła stoją prawie pionowo, więc nachylenie łąki liczy się słabiej niż na skale. Pod Słońce prześwitują.
  const strona = max(0, mix(u.sun.z, ku, 0.72)).mul(0.84).add(0.26);
  const pod = max(0, dot(ray, u.sun));
  const przeswit = pod.mul(pod).mul(pod).mul(0.42).mul(odw(smoothstep(0.35, 0.95, u.sun.z)));
  const slonce = barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(cien).mul(strona.add(przeswit))
    .mul(smoothstep(-0.08, 0.35, u.sun.z)).mul(1.28);
  const razem = slonce.add(barwaProfilu(p.profil?.rosliny?.otoczenie, [0.191, 0.242, 0.319]));
  return noc ? razem.mul(dzien) : razem;
}

/** Podmuch 0…1 w punkcie `delta` (metry od oka w osiach planety). Ta sama fala kołysze źdźbła i rozjaśnia daleki grunt. */
export function podmuch(tex, u, adresOktawy, delta) {
  const q = adresOktawy(u, delta, 6).div(N).mul(6);
  const a = texture3D(tex.chmury, q.add(vec3(u.czas.mul(0.0105), 0, u.czas.mul(0.0062))), float(0)).r;
  return smoothstep(0.3, 0.72, a);
}
/** Bujność 0…1: płaty wyższej i niższej trawy co kilkanaście metrów. Strzępi też brzegi suchych łat. */
export function bujnosc(tex, u, adresOktawy, delta) {
  return smoothstep(0.34, 0.68, texture3D(tex.chmury, adresOktawy(u, delta, 8).div(N).mul(5), float(0)).g);
}
export const strzepy = b => b.sub(0.5).mul(0.17);
/** Runo pod drzewami: zieleńsze i w półcieniu. `las` 0…1 — gęstość lasu w tym miejscu. */
export const wLesie = { odcien: las => las.mul(-0.2), jasnosc: las => odw(las.mul(0.45)) };
/** Jasność łąki w podmuchu: pochylone źdźbła pokazują jaśniejszy spód. */
export const wPodmuchu = g => g.sub(0.4).mul(0.21).add(1);

// ------------------------------------------------------------------------------------------------ siew

// Jedno oczko siatki: te same warunki wzrostu co `zasiej` dla dawnej trawy. `plamy` — suma plam lasu w tym miejscu.
function gestoscLaki(p, s, plamy) {
  s.las = 0;
  if (s.teren < 9 || s.brt < 0.0016 || s.lodowiec > 0.27 || s.snieg > 0.82) return 0;
  const cieplo = s[1] - (s.h - s[0] + Math.max(0, s[0] - 1250) * (0.35 / 1.35)) * 0.00016;
  const susza = s.susza - s.oaza, woda = Math.max(s[2], s.oaza * 0.65);
  const laka = smooth(0.22, 0.48, cieplo) * smooth(0.17, 0.42, woda) * (1 - smooth(0.1, 0.76, susza));
  const kepy = s.kanion > 0 && s.stoliwo < 32 ? s.kanion * 0.12 * smooth(0.26, 0.77, pole(p, s, 6)) : 0;
  const sitowie = s.tundra > 0.15 ? s.tundra * 0.32 * smooth(0.15, 0.66, pole(p, s, 7)) : 0;
  const klimat = Math.max(laka * (1 - s.tundra), kepy, sitowie);
  s.las = Math.max(zwarcie(p, s, plamy) * (1 - s.tundra), s.oaza * 0.63);
  return klimat && klimat * (1 - 0.46 * s.las);
}

/**
 * Okno piętra: 11 × 11 płatów wokół kamery na siatce równoleżników. Płat ma stałe miejsce w buforze i własny początek
 * w podwójnej precyzji, więc lot nie przepisuje niczego, co już stoi.
 */
export function oknoTrawy(p, pietro, zegar) {
  const bok = pietro.zasieg / NA_PLAT, oczek = Math.max(4, Math.round(bok / pietro.odstep)), WSZYSTKIE = oczek + 2;
  const LIMIT = oczek ** 2, pasy = Math.round(p.R * Math.PI / bok);
  const korzenie = new THREE.StorageBufferAttribute(new Float32Array(PLATY * LIMIT * KORZEN * 4), 4);
  const platy = new THREE.StorageBufferAttribute(new Float32Array(PLATY * 4), 4);
  const stan = Array.from({ length: PLATY }, () => ({ i: -1, j: -1, n: 0, x: 0, y: 0, z: 0 }));
  const kolejnosc = Array.from({ length: PLATY }, (_, k) => ({ x: k % BOK_OKNA - 5, y: Math.floor(k / BOK_OKNA) - 5 }))
    .sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y);
  // Skale drobniejsze niż ćwierć oczka siewu to centymetry. Nie warto ich liczyć.
  const ileOktaw = SKALE.findIndex(l => l < pietro.odstep / 4) + 1 || SKALE.length;
  const s = { oktawy: new Float64Array(SKALE.length), ileOktaw };
  // Siatka z ramką jednego oczka: nachylenie łąki bierze się z sąsiadów, także na brzegu płatu.
  const siatka = new Float64Array(WSZYSTKIE ** 2 * 3), kolumnyPasa = j => Math.max(1, Math.round(2 * pasy * Math.sin(Math.PI * (j + 0.5) / pasy)));
  const zasieg2 = (pietro.zasieg / bok + 0.7) ** 2;
  // Szerokie kępy leżą na nachyleniu dużych skal. Drobnych, które gubi siatka, nie ma pod nimi.
  const drobne = pietro.odstep > 15 ? 7 : SKALE.length;
  // Plamy lasu i odcień łąki (najdrobniejsza skala 29 m) liczy rzadsza siatka co `co` oczek, między nimi interpolacja.
  const co = Math.max(1, Math.floor(11 / pietro.odstep)), wezly = Math.ceil(oczek / co) + 1;
  const plamy = new Float64Array(wezly * wezly * 2), q0 = { x: 0, y: 0, z: 0 };
  // Płat w trakcie siewu. Jeden krok to jeden rząd oczek, bo cały płat zabrałby kilka milisekund jednej klatki.
  const tok = { nr: -1, i: -1, j: -1, indeks: 0, kolumny: 1, wezel: 0, y: 0, n: 0, lon: 0, lat: 0, cos: 0 };
  // `dlugosc` nie zawija się na południku zerowym, więc płat zachowuje swoje miejsce także po jego przekroczeniu.
  let brak = PLATY, sx = NaN, sy = 0, sz = 0, dlugosc = NaN;

  const ziarno = (i, j, x, y) => (Math.imul(i * oczek + x, 73856093) ^ Math.imul(j * oczek + y, 19349663)) + 84275 + Math.round(pietro.zasieg);
  const wezel = (x, y, k) => {
    const X = x / co, Y = y / co, ix = Math.min(wezly - 2, Math.floor(X)), iy = Math.min(wezly - 2, Math.floor(Y)), fx = X - ix, fy = Y - iy;
    const o = 2 * (iy * wezly + ix) + k, w = 2 * wezly;
    return (plamy[o] * (1 - fx) + plamy[o + 2] * fx) * (1 - fy) + (plamy[o + w] * (1 - fx) + plamy[o + w + 2] * fx) * fy;
  };

  function zacznij(nr, i, j, kolumny) {
    const q = stan[nr];
    q.i = q.j = -1; q.n = 0;
    tok.nr = nr; tok.i = i; tok.j = j; tok.kolumny = kolumny; tok.y = -1; tok.n = tok.wezel = 0;
    tok.lon = TAU * (i + 0.5) / kolumny; tok.lat = Math.PI * ((j + 0.5) / pasy - 0.5); tok.cos = Math.cos(tok.lat);
    if (!mozeBycZielono(p, tok.lon, tok.lat)) { tok.y = oczek + 1; return; }
    probka(p, tok.lon, tok.lat, s);
    const r0 = 1 + s.h / p.R;
    q.x = s.x * r0; q.y = s.y * r0; q.z = s.z * r0;
  }

  function rzedyWezlow(i, j, kolumny) {
    const kres = Math.min(wezly, tok.wezel + 5);
    for (let y = tok.wezel; y < kres; y++) for (let x = 0; x < wezly; x++) {
      const lon = TAU * (i + x * co / oczek) / kolumny, lat = Math.PI * ((j + y * co / oczek) / pasy - 0.5), o = 2 * (y * wezly + x), r = Math.cos(lat) * p.R;
      q0.x = -Math.cos(lon) * r; q0.y = Math.sin(lat) * p.R; q0.z = Math.sin(lon) * r;
      plamy[o] = plamyLasu(p, q0);
      plamy[o + 1] = pole(p, q0, 7) * 0.6 + pole(p, q0, 8) * 0.4;
    }
    tok.wezel = kres;
  }

  function rzad(nr, i, j, kolumny) {
    const q = stan[nr], a = korzenie.array, o0 = nr * LIMIT * KORZEN * 4, y = tok.y++;
    for (let x = -1; x <= oczek; x++) {
      const id = ziarno(i, j, x, y), g = 3 * ((y + 1) * WSZYSTKIE + x + 1), px = x + 0.5 + 0.84 * (los(id) - 0.5), py = y + 0.5 + 0.84 * (los(id + 1) - 0.5);
      const lon = TAU * (i + px / oczek) / kolumny, lat = Math.PI * ((j + py / oczek) / pasy - 0.5);
      probka(p, lon, lat, s);
      let h = s.h;
      for (let k = drobne; k < ileOktaw; k++) h -= s.oktawy[k];
      siatka[g] = (lon - tok.lon) * tok.cos * p.R; siatka[g + 1] = (lat - tok.lat) * p.R; siatka[g + 2] = h;
      if (x < 0 || y < 0 || x === oczek || y === oczek) continue;
      const gestosc = gestoscLaki(p, s, wezel(px, py, 0));
      if (!gestosc || los(id + 2) >= gestosc) continue;
      const r = 1 + s.h / p.R, o = o0 + tok.n++ * KORZEN * 4, susza = s.susza - s.oaza;
      const siano = Math.min(0.89, 0.11 + 0.78 * wezel(px, py, 1) + susza * 0.65);
      a[o] = s.x * r - q.x; a[o + 1] = s.y * r - q.y; a[o + 2] = s.z * r - q.z;
      a[o + 3] = s.tundra > 0.15 ? -siano : siano;
      let reszta = 0;
      for (let k = pietro.oktawy[3] + 1; k < ileOktaw; k++) reszta += s.oktawy[k];
      for (let k = 0; k < 4; k++) a[o + 4 + k] = s.oktawy[pietro.oktawy[k]] + (k === 3 ? reszta : 0);
      // Miejsce w siatce czeka na nachylenie, które dopisze `zakoncz`, gdy sąsiedzi będą już znani.
      a[o + 8] = g; a[o + 10] = los(id + 3); a[o + 11] = s.las;
    }
  }

  function zakoncz(nr, i, j) {
    const q = stan[nr], a = korzenie.array, o0 = nr * LIMIT * KORZEN * 4, W = 3 * WSZYSTKIE;
    let zostaje = 0;
    for (let k = 0; k < tok.n; k++) {
      const o = o0 + k * KORZEN * 4, g = a[o + 8];
      const ax = siatka[g + 3] - siatka[g - 3], ay = siatka[g + 4] - siatka[g - 2], ah = siatka[g + 5] - siatka[g - 1];
      const bx = siatka[g + W] - siatka[g - W], by = siatka[g + 1 + W] - siatka[g + 1 - W], bh = siatka[g + 2 + W] - siatka[g + 2 - W];
      const wyzn = ax * by - ay * bx, gE = (ah * by - bh * ay) / wyzn, gN = (ax * bh - bx * ah) / wyzn;
      // Na stromiźnie grunt pokazuje skałę.
      if (los(ziarno(i, j, 0, 0) + 31 * k) < smooth(0.62, 1.05, Math.sqrt(gE * gE + gN * gN))) continue;
      const c = o0 + zostaje++ * KORZEN * 4;
      if (c !== o) for (let m = 0; m < 12; m++) a[c + m] = a[o + m];
      a[c + 8] = gE; a[c + 9] = gN;
    }
    q.i = i; q.j = j; q.n = zostaje;
    tok.nr = -1;
    // Osobny zakres na płat: wspólny objąłby też to, co leży w buforze między nimi. Nad łąką, ale poza zasięgiem rysunku,
    // nikt nie wysyła bufora, więc płat zasiany drugi raz poprawia swój czekający zakres, zamiast dopisywać nowy.
    if (!zostaje) return;
    const czeka = korzenie.updateRanges.find(z => z.start === o0);
    if (czeka) czeka.count = Math.max(czeka.count, zostaje * KORZEN * 4);
    else korzenie.addUpdateRange(o0, zostaje * KORZEN * 4);
    korzenie.needsUpdate = true;
  }

  // Jeden krok siewu. Zwraca prawdę, gdy płat jest gotowy.
  function siejKrok(nr, i, j, kolumny) {
    if (tok.nr !== nr || tok.i !== i || tok.j !== j) zacznij(nr, i, j, kolumny);
    else if (tok.wezel < wezly) rzedyWezlow(i, j, kolumny);
    else rzad(nr, i, j, kolumny);
    if (tok.y <= oczek) return false;
    zakoncz(nr, i, j);
    return true;
  }

  /** Dosiewa płaty (od środka, w limicie czasu wspólnym dla roślin) i podaje ich położenie względem kamery. Zwraca: komplet. */
  function ustaw(lon, lat, h, tu) {
    if (h >= pietro.zasieg * 1.6 || tu.h > 5300 || tu[0] < -950) return null;
    const ruch = (tu.x - sx) ** 2 + (tu.y - sy) ** 2 + (tu.z - sz) ** 2;
    if (brak || !(ruch < bok * bok * 0.01)) {
      const skok = !(ruch < bok * bok * 9), puste = h < pietro.zasieg && (skok || brak > PLATY / 4), py = (lat / Math.PI + 0.5) * pasy;
      brak = 0; sx = tu.x; sy = tu.y; sz = tu.z;
      dlugosc = skok || Number.isNaN(dlugosc) ? lon : dlugosc + ((lon - dlugosc) % TAU + 1.5 * TAU) % TAU - TAU / 2;
      // Najpierw rozpoczęty płat, dopóki jest potrzebny. Inaczej w szybkim locie co klatkę zaczynałby się nowy i żaden by nie powstał.
      if (tok.nr >= 0) {
        const px = dlugosc / TAU * tok.kolumny, dx = Math.max(0, tok.indeks - px, px - tok.indeks - 1), dy = Math.max(0, tok.j - py, py - tok.j - 1);
        if (Math.abs(tok.indeks - Math.floor(px)) <= 5 && Math.abs(tok.j - Math.floor(py)) <= 5 && dx * dx + dy * dy <= zasieg2) {
          while (zegar.wolno(puste)) { zegar.plat(); if (siejKrok(tok.nr, tok.i, tok.j, tok.kolumny)) break; }
        }
      }
      for (const { x, y } of kolejnosc) {
        const j = Math.floor(py) + y;
        if (j < 0 || j >= pasy) continue;
        const kolumny = kolumnyPasa(j);
        if (x < -Math.floor(kolumny / 2) || x >= Math.ceil(kolumny / 2)) continue;
        const px = dlugosc / TAU * kolumny, indeks = Math.floor(px) + x;
        const dx = Math.max(0, indeks - px, px - indeks - 1), dy = Math.max(0, j - py, py - j - 1);
        const nr = (j % BOK_OKNA) * BOK_OKNA + ((indeks % BOK_OKNA) + BOK_OKNA) % BOK_OKNA, q = stan[nr];
        const i = ((indeks % kolumny) + kolumny) % kolumny;
        if (q.i === i && q.j === j) continue;
        if (dx * dx + dy * dy > zasieg2) continue;
        for (;;) {
          if (!zegar.wolno(puste)) { brak++; break; }
          zegar.plat();
          const gotowy = siejKrok(nr, i, j, kolumny);
          tok.indeks = indeks;
          if (gotowy) break;
        }
      }
    }
    const a = platy.array;
    okno.korzeni = 0;
    for (let k = 0; k < PLATY; k++) {
      const q = stan[k], o = 4 * k;
      okno.korzeni += q.n;
      a[o] = q.x - tu.x; a[o + 1] = q.y - tu.y; a[o + 2] = q.z - tu.z;
      // Płat, z którego kamera odleciała, zostaje w pamięci, ale leży poza zasięgiem rysunku.
      a[o + 3] = q.n;
    }
    platy.needsUpdate = true;
    return !brak;
  }
  const okno = { korzenie, platy, LIMIT, ustaw, stan, korzeni: 0 };
  return okno;
}

// ------------------------------------------------------------------------------------------------ źdźbła

// Jedno źdźbło: [wzdłuż 0…1, strona −1…1, los znikania, odcień], [x, y nasady, kierunek, wysokość], [szerokość, łuk, kłos, runo].
// Czwarta liczba kształtu równa 2 oznacza dalszą, uboższą siatkę. Jej kępy leżą na końcu listy.
// Runo to niskie źdźbła między kępami, tylko do ok. 50 m. Stoją w siatce kępy, więc nie potrzebują własnego siewu.
// Losy rosną w kolejności indeksów, więc rzadsza kępa to po prostu krótszy początek siatki.
function kepka(pietro, nr, dalsza) {
  const a = [], b = [], c = [], indeks = [];
  const zdzblo = (x, y, kat, h, szer, luk, ton, prog, dlugie, klos = false, runo = dalsza ? 2 : 0) => {
    const n = a.length / 4;
    const w = (t, strona, kl = 0) => { a.push(t, strona, prog, ton); b.push(x, y, kat, h); c.push(szer, luk, kl, runo); };
    w(0, -1); w(0, 1);
    // Zgięcia: bliskie źdźbła wyginają się w łuk, dalszym wystarczy trójkąt.
    for (let k = 0; k < dlugie; k++) {
      const t = (k + 1) / (dlugie + 1) * 1.08, m = n + 2 * k;
      w(t, -1); w(t, 1); indeks.push(m, m + 1, m + 2, m + 1, m + 3, m + 2);
    }
    const m = a.length / 4;
    w(1, 0); indeks.push(m - 2, m - 1, m);
    // Kłos: romb na czubku, dłuższy od źdźbła.
    if (klos) { w(0.86, 0, 1); w(0.96, -0.62, 1); w(0.96, 0.62, 1); w(1.15, 0, 1); indeks.push(m + 1, m + 3, m + 2, m + 2, m + 3, m + 4); }
  };
  const ile = [58 * 5, 26 * 7, 24 * 6][nr], kepy = [58, 26, 24][nr], r = [1.98, 4, 13.5][nr];
  for (let k = 0; k < (dalsza ? ile * pietro.chudnie[2] * (1 + ZANIK) : ile); k++) {
    const kp = k % kepy, obieg = Math.floor(k / kepy), kat0 = kp * 2.39996, od = r * Math.sqrt((kp + 0.5) / kepy);
    const s = k * 7 + nr * 1013, kat = obieg * 2.39996 + los(s) * 1.7 + kp;
    const rozstaw = [0.09, 0.42, 1.5][nr] * (0.35 + 0.65 * los(s + 1));
    const x = od * Math.sin(kat0) + rozstaw * Math.cos(kat), y = od * Math.cos(kat0) * 0.94 + rozstaw * Math.sin(kat);
    const wys = [0.32 + 0.44 * los(kp + 357), 0.5 + 0.55 * los(kp + 81) ** 2, 0.62 + 0.6 * los(kp + 19) ** 2][nr] * (0.63 + 0.56 * los(s + 2));
    const szer = [0.009 + 0.017 * los(s + 3), 0.085 + 0.11 * los(s + 3), 0.32 + 0.4 * los(s + 3)][nr];
    zdzblo(x, y, kat, wys, szer, (nr ? 0.27 + 0.52 * los(s + 4) : 0.18 + 0.86 * los(s + 4) ** 1.5) * wys * [1, 0.8, 0.6][nr], los(s + 5) - 0.5, (k + 0.5) / ile,
      nr ? 0 : dalsza ? Number(obieg === 0) : obieg < 3 ? 2 : 1, nr === 0 && obieg === 0 && kp % 9 === 0);
  }
  if (nr === 0 && !dalsza) for (let k = 0; k < 130; k++) {
    const s = 4001 + k * 7, od = 2 * Math.sqrt((k + 0.5) / 130), kat = k * 2.39996 + 1.1, wys = 0.09 + 0.22 * los(s);
    zdzblo(od * Math.sin(kat), od * Math.cos(kat), los(s + 1) * TAU, wys, 0.008 + 0.016 * los(s + 2), (0.4 + 0.5 * los(s + 3)) * wys, los(s + 4) - 0.5, los(s + 5), 0, false, 1);
  }
  const g = new THREE.InstancedBufferGeometry();
  // Materiał czyta tylko trzy poniższe atrybuty. `position` jest tu dla three (liczba wierzchołków).
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(a.length / 4 * 3), 3));
  g.setAttribute('zdzblo', new THREE.Float32BufferAttribute(a, 4));
  g.setAttribute('nasada', new THREE.Float32BufferAttribute(b, 4));
  g.setAttribute('ksztalt', new THREE.Float32BufferAttribute(c, 4));
  g.setIndex(indeks);
  g.instanceCount = 1;
  return g;
}

/**
 * Nowa trawa sceny. `pomoc` to funkcje sceny: { adresOktawy, odstepSiatki, wagaSiatki, atmosfera, cienChmur(lok) }.
 */
export function nowaTrawa(p, u, tex, pogoda, korony, pomoc) {
  const wlaczona = uniform(0), plany = uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4()), 'vec4');
  const macierz = new THREE.Matrix4(), kadr = new THREE.Frustum(), obiekty = [], jadra = [];

  const pietra = PIETRA.map((pietro, nr) => {
    const okno = oknoTrawy(p, pietro, u.sianie), { LIMIT } = okno, ILE = PLATY * LIMIT;
    const siatki = [kepka(pietro, nr, false), kepka(pietro, nr, true)];
    const rozkaz = new THREE.IndirectStorageBufferAttribute(new Uint32Array(siatki.flatMap(g => [g.index.count, 0, 0, 0, 0])), 1);
    const lista = new THREE.StorageBufferAttribute(new Float32Array(ILE * KEPA * 4), 4);
    siatki.forEach((g, i) => g.setIndirect(rozkaz, 20 * i));
    const korzenie = storage(okno.korzenie, 'vec4', ILE * KORZEN).toReadOnly();
    const platy = storage(okno.platy, 'vec4', PLATY).toReadOnly();
    const zapis = storage(lista, 'vec4', ILE * KEPA), licznik = storage(rozkaz, 'uint', 10).toAtomic();

    // Ile kęp zostaje w tej odległości: wejście piętra, rzednięcie, wyjście.
    const udzial = d => {
      const rzadko = max(float(pietro.rzednie[0]).div(max(d, 1)), 0).min(1).pow(pietro.rzednie[1]);
      let w = rzadko.mul(odw(smoothstep(...pietro.wyjscie, d)));
      if (pietro.wejscie) w = w.mul(smoothstep(...pietro.wejscie, d));
      if (pietro.znika) w = w.mul(odw(smoothstep(...pietro.znika, u.wys)));
      return w;
    };
    // `pow` tylko z dodatnią podstawą: odległość ma dolną granicę 1 m.
    const zeruj = Fn(() => { atomicStore(licznik.element(uint(1)), uint(0)); atomicStore(licznik.element(uint(6)), uint(0)); })().compute(1, [1]);
    zeruj.name = 'trawa: ' + pietro.nazwa + ', zerowanie';
    const wybierz = Fn(() => {
      const nrPlatu = instanceIndex.div(uint(LIMIT)), wPlacie = instanceIndex.mod(uint(LIMIT));
      const plat = zm(vec4, platy.element(nrPlatu));
      If(float(wPlacie).lessThan(plat.w), () => {
        const a = zm(vec4, korzenie.element(instanceIndex.mul(KORZEN)));
        const swiat = zm(vec3, a.xyz.add(plat.xyz));
        const lok = zm(vec3, vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza)));
        const d0 = zm(float, length(lok.sub(vec3(0, 0, u.wys))));
        // Kula kępy w kadrze. Zapas na wiatr i na różnicę wysokości siatki.
        const wKadrze = zm(float, 1);
        for (let i = 0; i < 6; i++) wKadrze.mulAssign(step(-pietro.promien, dot(plany.element(i).xyz, lok).add(plany.element(i).w)));
        If(wKadrze.greaterThan(0).and(d0.lessThan(pietro.zasieg)), () => {
          const b = zm(vec4, korzenie.element(instanceIndex.mul(KORZEN).add(uint(1))));
          const c = zm(vec4, korzenie.element(instanceIndex.mul(KORZEN).add(uint(2))));
          const ile = zm(float, udzial(d0));
          If(c.z.lessThan(ile.mul(1 + WZROST)), () => {
            // Siatka gruntu z daleka nie niesie drobnych nierówności. Kępa schodzi o to, czego pod nią nie narysowano.
            const odstep = zm(float, pomoc.odstepSiatki(length(lok.xy), u));
            for (const [k, os] of ['x', 'y', 'z', 'w'].entries()) {
              lok.z.subAssign(b[os].mul(odw(pomoc.wagaSiatki(SKALE[pietro.oktawy[k]], odstep))));
            }
            if (u.ladowisko?.rosliny) u.ladowisko.rosliny(lok);
            const delta = u.E.mul(lok.x).add(u.N.mul(lok.y));
            const g0 = zm(float, podmuch(tex, u, pomoc.adresOktawy, delta));
            const ku = dot(normalize(vec3(c.x.negate(), c.y.negate(), 1)), u.sun);
            const korona = zm(float, korony.probkuj(lok).mul(0.77).oneMinus());
            const cien = zm(float, pogoda.cien(lok));
            const doKepy = zm(vec3, lok.sub(vec3(0, 0, u.wys))), ray = zm(vec3, doKepy.div(max(length(doKepy), 0.01)));
            const swiatlo = zm(vec3, swiatloTrawy(p, u, { ku, cien, ray }).mul(korona).mul(wLesie.jasnosc(c.w)).mul(wPodmuchu(g0)));
            // Bliskie kępy zajmują listę od początku, dalsze od końca, więc razem zawsze się mieszczą.
            const nrListy = uint(0).toVar();
            If(d0.lessThan(pietro.chudnie[1]), () => { nrListy.assign(atomicAdd(licznik.element(uint(1)), uint(1))); })
              .Else(() => { nrListy.assign(uint(ILE - 1).sub(atomicAdd(licznik.element(uint(6)), uint(1)))); });
            const n = nrListy.mul(uint(KEPA));
            const b0 = zm(float, bujnosc(tex, u, pomoc.adresOktawy, delta)), znak = a.w.greaterThan(0).select(float(1), float(-1));
            zapis.element(n).assign(vec4(lok, znak.mul(clamp(abs(a.w).add(strzepy(b0)).add(wLesie.odcien(c.w)), 0.04, 0.96))));
            zapis.element(n.add(uint(1))).assign(vec4(swiatlo, ile));
            zapis.element(n.add(uint(2))).assign(vec4(c.xy, floor(g0.mul(255)).add(b0.mul(0.996)), c.z));
          });
        });
      });
    })().compute(ILE);
    wybierz.name = 'trawa: ' + pietro.nazwa;

    const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false, side: THREE.DoubleSide });
    mat.name = 'Planeta 21 — nowa trawa, ' + pietro.nazwa;
    const gdzie = varyingProperty('vec3', 'vTrawa'), kolor = varyingProperty('vec3', 'vBarwaTrawy');
    const odczyt = storage(lista, 'vec4', ILE * KEPA).toReadOnly();
    mat.positionNode = Fn(() => {
      const nrKepy = zm(uint, attribute('ksztalt', 'vec4').w.greaterThan(1.5).select(uint(ILE - 1).sub(instanceIndex), instanceIndex)).mul(uint(KEPA));
      const k0 = zm(vec4, odczyt.element(nrKepy)), k1 = zm(vec4, odczyt.element(nrKepy.add(uint(1)))), k2 = zm(vec4, odczyt.element(nrKepy.add(uint(2))));
      const z = attribute('zdzblo', 'vec4'), m = attribute('nasada', 'vec4'), f = attribute('ksztalt', 'vec4');
      const los01 = zm(float, k2.w), siano0 = zm(float, abs(k0.w)), t = z.x;
      const oko = vec3(0, 0, u.wys), d = zm(float, length(k0.xyz.sub(oko)));
      // Los całej kępy i los źdźbła dzielą to samo rzednięcie. Źdźbło rośnie, zanim osiągnie pełny rozmiar.
      const ile = k1.w, bujna = zm(float, fract(k2.z)), g = zm(float, floor(k2.z).div(255));
      const kepa = clamp(ile.mul(1 + WZROST).sub(los01).div(WZROST), 0, 1);
      const niskie = odw(smoothstep(z.z.mul(24).add(18), z.z.mul(24).add(30), d));
      const [od, kres, udzialZdzbel] = pietro.chudnie, zostaje = zm(float, mix(1, udzialZdzbel, smoothstep(od, kres * 0.96, d)));
      const wysokie = clamp(zostaje.mul(1 + ZANIK).sub(z.z).div(ZANIK), 0, 1), runo = f.w.equal(1).select(float(1), float(0));
      const rosnie = zm(float, clamp(kepa.mul(1.6).sub(z.z.mul(0.6)), 0, 1).mul(mix(wysokie, niskie, runo)));
      const a = los01.mul(271.3), cs = zm(vec2, vec2(sin(a), cos(a)));
      const obroc = v => cs.mul(v.x).add(vec2(cs.y.negate(), cs.x).mul(v.y));
      const kier = zm(vec2, obroc(vec2(cos(m.z), sin(m.z))));
      // Wysokość: płaty bujniejszej trawy, a w nich pojedyncze wyższe kępy.
      const wyzsza = fract(los01.mul(53.7)).toVar(), wzrost = mix(0.78, 1.2, bujna).mul(wyzsza.mul(wyzsza).mul(wyzsza).mul(0.75).add(0.86));
      const wysoko = zm(float, m.w.mul(siano0.mul(0.5).add(0.78)).mul(wzrost).mul(rosnie).mul(odw(step(k0.w, 0).mul(0.43))));
      // Szerokość nie schodzi poniżej ok. piksela (kadr 1440 linii), a rzadsza łąka ma szersze źdźbła. Dalsze piętra
      // zaczynają od wąskich, żeby przy wejściu nie było widać większych kęp między drobnymi.
      const blizej = nr ? clamp(d.div([1, 260, 1150][nr]), 0.4, 1) : float(1);
      const szer = max(f.x.mul(blizej).mul(mix(1.35, 1, smoothstep(0.25, 1, ile))).mul(mix(1.9, 1, zostaje.sub(udzialZdzbel).div(1 - udzialZdzbel))), d.mul(0.00034)).mul(smoothstep(0, 0.3, rosnie));
      const wPoprzek = vec2(kier.y.negate(), kier.x);
      const kuOku = zm(vec2, k0.xy.negate().div(max(length(k0.xy), 0.01)));
      const bokiem = vec2(kuOku.y.negate(), kuOku.x);
      const os = zm(vec2, normalize(mix(wPoprzek, bokiem.mul(step(0, dot(bokiem, wPoprzek)).mul(2).sub(1)), 0.55)));
      const nasada = zm(vec2, obroc(m.xy));
      // Pochylenie: własny łuk, podmuch i drobne drżenie. Rośnie z kwadratem wysokości.
      const drzenie = sin(u.czas.mul(4.7).add(los01.mul(91)).add(m.z.mul(3))).mul(0.05);
      const wiatr = vec2(0.94, 0.34).mul(g.mul(0.52).add(0.05).add(drzenie.mul(g.add(0.35)))).mul(wysoko);
      const zgiecie = t.mul(t);
      const xy = zm(vec2, nasada.add(os.mul(z.y).mul(szer).mul(odw(t.mul(0.62)))).add(kier.mul(f.y).mul(rosnie).mul(zgiecie)).add(wiatr.mul(zgiecie)));
      const wys = mix(float(-pietro.nasada), wysoko, t).add(dot(k2.xy, nasada));
      const pos = zm(vec3, k0.xyz.add(vec3(xy, wys)));
      // Ciemna nasada, jasny czubek. Z daleka kępa ma coraz bardziej jeden odcień, żeby nie mrugała.
      const daleko = smoothstep(13, 120, d);
      const jas = mix(mix(t.mul(0.84).add(0.3), t.mul(0.66).add(0.44), daleko), t.mul(0.24).add(0.72), smoothstep(350, 1500, d))
        .mul(z.w.mul(mix(0.34, 0.12, smoothstep(300, 1800, d))).add(1))
        // Z bliska źdźbło jest zaokrąglone: strona bliżej Słońca jaśniejsza.
        .mul(dot(os, u.sun.xy).mul(z.y).mul(odw(smoothstep(20, 70, d))).mul(0.42).add(1));
      const alpejska = smoothstep(1280, 2800, pos.z.add(u.baza));
      // Odcień różni się między kępami bardziej niż wewnątrz jednej.
      const siano = siano0.add(z.w.mul(0.09)).add(sin(a).mul(mix(0.15, 0.05, smoothstep(60, 900, d)))).add(alpejska.mul(0.1));
      const tundra = step(k0.w, 0);
      const wrzosy = mix(vec3(0.061, 0.085, 0.023), vec3(0.194, 0.059, 0.021), smoothstep(0.43, 0.86, siano));
      const barwa = mix(mix(barwaLaki(siano), wrzosy, tundra), vec3(0.36, 0.25, 0.1), f.z.mul(mix(0.8, 0.25, smoothstep(25, 110, d))));
      const ray = pos.sub(oko), dal = zm(float, length(ray));
      kolor.assign(mglaTrawy(p, u, pomoc, zabarw(barwa.mul(jas), p.profil?.rosliny?.barwa).mul(k1.xyz), ray.div(max(dal, 0.01)), dal));
      gdzie.assign(pos);
      return pos;
    })();
    mat.colorNode = Fn(() => pogoda.widok(gdzie, kolor))();
    const meshe = siatki.map((g, i) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = mat.name + (i ? ', dalej' : '');
      mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
      return mesh;
    });
    obiekty.push(...meshe);
    jadra.push(zeruj, wybierz);
    return { okno, meshe, zeruj, wybierz, pietro, rozkaz };
  });

  const doPolicz = [];
  return {
    obiekty, wlaczona, pietra,
    /** Po przełączeniu dawna trawa znika dopiero, gdy najbliższe piętro nowej jest zasiane. */
    gotowa: false,
    /** Raz na klatkę, zamiast okien dawnej trawy. Zwraca `true`, gdy wszystkie potrzebne płaty stoją. */
    ustaw(lon, lat, wys, s) {
      let komplet = true;
      doPolicz.length = 0;
      macierz.multiplyMatrices(u.kamera.projectionMatrix, u.kamera.matrixWorldInverse);
      kadr.setFromProjectionMatrix(macierz, u.kamera.coordinateSystem);
      // `lokalna` kamera stoi w (0, 0, wys) osi E, N, pion.
      for (let i = 0; i < 6; i++) plany.array[i].set(kadr.planes[i].normal.x, kadr.planes[i].normal.y, kadr.planes[i].normal.z, kadr.planes[i].constant);
      for (const q of pietra) {
        const gotowe = q.okno.ustaw(lon, lat, wys, s);
        // Zbocze obok bywa bliżej niż grunt pod okiem, dlatego o niższych piętrach decyduje kernel, z odległości.
        const widac = gotowe !== null && q.okno.korzeni > 0 && wys < (q.pietro.znika?.[1] ?? Infinity);
        for (const m of q.meshe) m.visible = widac;
        if (gotowe === false) komplet = false;
        if (q === pietra[0] && gotowe !== false) this.gotowa = true;
        if (widac) doPolicz.push(q.zeruj, q.wybierz);
      }
      return komplet;
    },
    ukryj() { for (const q of pietra) for (const m of q.meshe) m.visible = false; doPolicz.length = 0; this.gotowa = false; },
    krok: {
      name: 'Planeta 21 — wybór trawy',
      warm({ renderer }) { renderer.compute(jadra); },
      update({ renderer }) { if (doPolicz.length) renderer.compute(doPolicz); }
    }
  };
}

// Ta sama mgła co na gruncie (`krajobraz`), więc daleka kępa nie odcina się od niego.
function mglaTrawy(p, u, pomoc, barwa, ray, dystans) {
  const gestosc = mix(1 / (20500 * (p.profil?.przejrzystosc ?? 1)), 1 / 155000, smoothstep(0, 9300, u.wys))
    .mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(ray.xy))));
  const w = odw(exp(dystans.negate().mul(gestosc))).mul(0.86);
  return mix(barwa, pomoc.atmosfera(ray, u).mul(barwaProfilu(p.profil?.mgla, [0.62, 0.76, 0.96])), w);
}
