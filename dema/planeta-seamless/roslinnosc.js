// Płaty na równoleżnikach sfery. Liczba płatów w pasie jest całkowita,
// dzięki czemu po przejściu przez południk wracają te same rośliny.
// Pozycja pnia jest liczona raz, w podwójnej precyzji. Dopiero po odjęciu
// początku okna przekazujemy ją do GPU.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, dot, length, max, mix, normalize, positionGeometry, sin, smoothstep, float,
  Discard, cross, floor, fract, step, texture, uniform, uv, varyingProperty, vec2, vec3, vec4,
  atan, exp, uniformArray, int
} from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { lustroKoryta, mozeBycSucho, mozeBycZielono, probka, smooth, TAU, SKALE, OSIE, szum } from './pole.js';
import { mapaPodloza } from './podloze.js';
import { barwaProfilu, doswietl, zabarw, zakurz } from './profil.js';
import { brzegRzeki } from './brzegRzeki.js';

export function los(i) {
  i = Math.imul(i ^ (i >>> 16), 0x7feb352d);
  i = Math.imul(i ^ (i >>> 15), 0x846ca68b);
  return ((i ^ (i >>> 16)) >>> 0) / 4294967296;
}

export function pole(p, s, i) {
  const a = OSIE[i], l = SKALE[i], t = 2 * (s.x * a[0] + s.y * a[1] + s.z * a[2]);
  return szum(p.noise, (s.x - t * a[0]) / l, (s.y - t * a[1]) / l, (s.z - t * a[2]) / l);
}

// Te same skale wilgotności i plam lasu co w materiale powierzchni.
export function zwarcie(p, s, plamy = plamyLasu(p, s)) {
  const rzadko = p.profil?.rosliny?.rzadko ?? 0;
  return smooth(0.45 + rzadko, 0.64 + rzadko, plamy + (s[2] - 0.5) * 0.47);
}
// Sama suma plam zmienia się łagodnie (najmniejsza skala 65 m), więc gęsty siew może ją interpolować.
export function plamyLasu(p, s) {
  return pole(p, s, 5) * 0.55 + pole(p, s, 6) * 0.30 + pole(p, s, 7) * 0.15
    + (pole(p, s, 2) - 0.5) * 0.54 + (pole(p, s, 3) - 0.5) * 0.33 - (pole(p, s, 4) - 0.5) * 0.26;
}

const BOK = 13;
export const LAS = 920, DALEKI_LAS = 6900, TRAWA = 172, KEPY = TRAWA * 5;
const RUNO = 54, KRZEWINKI = 294;
const PELNY_BUK = 180, PODZIAL_LASU = 4;
export const LIMIT = 11 ** 2 * (Math.ceil(BOK / PODZIAL_LASU) * PODZIAL_LASU) ** 2;
export const RUMOSZ = 112;
const MIN_SKALA = 0.105, ZMIANA_SKALI = 1.16;
// Względne położenia buków w zagajniku w metrach, wspólne dla atlasu i modeli.
const UKLAD = Array.from({ length: 16 }, (_, i) => ({
  x: (i % 4 - 1.5 + los(i + 11) - 0.5) * 16,
  y: (Math.floor(i / 4) - 1.5 + los(i + 56) - 0.5) * 16,
  z: los(i * 13 + 19)
}));
// Małe kępy i ich odległa reprezentacja rosną wokół tych samych punktów.
const TRAWNIK = Array.from({ length: 25 }, (_, i) => ({
  x: (i % 5 - 2.5 + los(i + 24)) * (KEPY / (4.48 * BOK * 5)),
  y: (Math.floor(i / 5) - 2.5 + los(i + 133)) * (KEPY / (4.48 * BOK * 5)),
  z: los(i + 77) * 0.21 - 0.105
}));
function kolejnosc(bok) {
  const pol = (bok - 1) / 2;
  return Array.from({ length: bok * bok }, (_, i) => ({
    x: i % bok - pol, y: Math.floor(i / bok) - pol
  })).sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y);
}
const BLISKO = kolejnosc(11), DALEKO = kolejnosc(19);
function korzen(dane, n, s, R, ziarno) {
  const r = 1 + s.h / R;
  dane[n] = s.x * r;
  dane[n + 1] = s.y * r;
  dane[n + 2] = s.z * r;
  dane[n + 3] = ziarno;
  return n + 4;
}

function zasiej(p, plat, i, j, kolumny, pasy, rodzaj, s, podzial, brzegi) {
  // Bliski płat drzew to ćwiartka w każdej osi tego samego płatu
  // zagajników. Zmienia się dokładność próbkowania wysokości pni.
  const ix = Math.floor(i / podzial), iy = Math.floor(j / podzial);
  const runo = rodzaj === 'runo', trawa = rodzaj === 'trawa' || runo, kamienie = rodzaj === 'rumosz';
  const glazy = rodzaj === 'glazy', suszki = rodzaj === 'suszki';
  const krzew = rodzaj === 'krzewinki', rownina = p.profil?.kamienie?.rownina;
  plat.i = i; plat.j = j; plat.n = 0;
  if (brzegi) plat.b.nk = plat.b.np = 0;
  if (!kamienie && !glazy && !suszki &&
    !mozeBycZielono(p, TAU * (i + 0.5) / kolumny, Math.PI * ((j + 0.5) / pasy - 0.5))) return false;
  const sol = krzew ? 451727 : runo ? 71391 : trawa ? 84275 : kamienie ? 321133 : glazy ? 528913 : suszki ? 713029 : 0;
  const pocz = Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ sol;
  const rozrzut = trawa && !runo ? 0.29 : 0.8;
  const x0 = Math.floor(i % podzial * BOK / podzial), x1 = Math.floor((i % podzial + 1) * BOK / podzial);
  const y0 = Math.floor(j % podzial * BOK / podzial), y1 = Math.floor((j % podzial + 1) * BOK / podzial);
  let n = 0, nadRzeka = false;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = x + y * BOK;
    const id = pocz + 11 * k;
    if ((glazy || suszki) && los(id + 2) >= (glazy ? rownina?.glazy ?? 0.42 : 0.036)) continue;
    const lon = TAU * (ix + (x + 0.5 + rozrzut * (los(id) - 0.5)) / BOK) * podzial / kolumny;
    const lat = Math.PI * ((iy + (y + 0.5 + rozrzut * (los(id + 1) - 0.5)) / BOK) * podzial / pasy - 0.5);
    if ((glazy || suszki) && !mozeBycSucho(p, lon, lat)) continue;
    if (!nadRzeka || !lustroKoryta(p, lon, lat, s)) probka(p, lon, lat, s);
    if (brzegi && k === 0) {
      nadRzeka = s.rzeka < 0.0016 && s.spadek > 0;
      brzegi.zacznij(plat.b, s);
    }
    // Żwirowe łachy i pojedyncze głazy na progach. Zostają
    // częściowo zanurzone w średnim lustrze przy przejściu fali.
    if (kamienie && s.teren > 1 && s.rzeka < 0.0016 && s.spadek > 0 && s.lodowiec < 0.1) {
      const prog = smooth(0.003, 0.028, s.spadek);
      const brzeg = smooth(-0.00062, 0.0001, s.rzeka);
      const skupisko = smooth(0.36, 0.73, pole(p, s, 9));
      const glaz = los(id + 2) < skupisko * (0.117 * prog + brzeg * 0.7);
      if (brzegi) brzegi.siej(plat.b, s, lon, lat, id, skupisko, glaz);
      if (glaz) {
        n = korzen(plat.dane, n, s, p.R, 0.42 + los(id + 3) * 0.58);
      }
      continue;
    }
    if (brzegi && s.rzeka >= 0.0016 && s.rzeka + plat.b.przes < 0.003 &&
        s.teren > 1 && s.spadek > 0 && s.lodowiec < 0.1)
      brzegi.siej(plat.b, s, lon, lat, id, smooth(0.36, 0.73, pole(p, s, 9)), false);
    if (s.teren < 9 || s.brt < 0.0016 || s.lodowiec > 0.27 || s.snieg > 0.82) continue;
    if (krzew) {
      if (s.tundra < 0.16 || s.brt < 0.009) continue;
      const plama = pole(p, s, 7) * 0.6 + pole(p, s, 8) * 0.4;
      if (los(id + 2) < s.tundra * smooth(0.35, 0.72, plama) * 0.53)
        n = korzen(plat.dane, n, s, p.R, plama * 0.49 + los(id + 3) * 0.51);
      continue;
    }
    if (glazy || suszki) {
      // Na piargach gromadzą się duże odłamy. Wydmy, sól i wilgotny
      // brzeg zostają wolne. Pojedyncze pnie na suchych płaskich łachach.
      const suchy = smooth(0.25, 0.56, s.susza) * (1 - smooth(0.12, 0.88, s.piasek + s.sol + s.oaza));
      if (!suchy || s.stoliwo > 61) continue;
      const skupisko = smooth(0.31, 0.77, pole(p, s, 6) * 0.55 + pole(p, s, 8) * 0.45);
      const piarg = smooth(1, 43, s.stoliwo);
      // Kamienista równina: głazy wszędzie, najgęściej na wałach kraterów. Martwe drzewa tylko tam, gdzie bywa wilgoć.
      const szansa = glazy ? rownina
        ? rownina.glazy * Math.max(0.05 + 0.6 * skupisko * skupisko, smooth(0.4, 5, s.kratery), s.kanion)
        : (0.017 + s.kanion * 0.102 + 0.30 * piarg) * skupisko :
        (0.036 - 0.023 * s.susza) * (1 - piarg) * (0.42 + 0.58 * skupisko) * (rownina ? smooth(0.14, 0.26, s[2]) : 1);
      if (los(id + 2) < suchy * szansa) n = korzen(plat.dane, n, s, p.R, los(id + 3));
      continue;
    }
    const cieplo = s[1] - (s.h - s[0] + Math.max(0, s[0] - 1250) * (0.35 / 1.35)) * 0.00016;
    if (kamienie) {
      const skaly = Math.max(smooth(1150, 2650, s.h), 1 - smooth(0.27, 0.49, cieplo), s.kanion);
      const plamy = pole(p, s, 8) * 0.64 + pole(p, s, 10) * 0.36;
      const pustynia = smooth(0.26, 0.75, s.susza) * (1 - s.oaza);
      const piarg = smooth(2, 72, s.stoliwo);
      const udzial = smooth(0.28, 0.72, plamy) * (0.055 + skaly * 0.86) * (1 - s.piasek) * (1 - s.sol)
        * (1 - pustynia * (rownina?.pustka ?? 0.72) * (1 - piarg)) * (1 - s.tundra * 0.54);
      if (los(id + 2) < udzial) {
        const rozmiar = los(id + 3) * (0.62 + 0.38 * skaly - 0.13 * pustynia * (1 - piarg));
        n = korzen(plat.dane, n, s, p.R, los(id + 4) < pustynia ? -rozmiar : rozmiar);
      }
      continue;
    }
    const susza = s.susza - s.oaza;
    const woda = Math.max(s[2], s.oaza * 0.65);
    const laka = smooth(trawa ? 0.22 : 0.34, 0.48, cieplo) * smooth(0.17, 0.42, woda)
      * (1 - smooth(0.1, trawa ? 0.76 : 0.46, susza));
    const kepy = trawa && s.kanion > 0 && s.stoliwo < 32 ? s.kanion * (runo ? 0.075 : 0.12)
      * smooth(0.26, 0.77, pole(p, s, 6)) : 0;
    const polarne = trawa && s.tundra > 0.15;
    const sitowie = polarne ? s.tundra * (runo ? 0.44 : 0.32) * smooth(0.15, 0.66, pole(p, s, 7)) : 0;
    const klimat = Math.max(laka * (1 - s.tundra), kepy, sitowie);
    if (klimat <= 0) continue;
    const las = Math.max(zwarcie(p, s) * (1 - s.tundra), s.oaza * 0.63);
    const gestosc = klimat * (trawa ? 1 - (runo ? 0.12 : 0.065) * las : 0.014 + 0.97 * las);
    if (los(id + 2) >= gestosc) continue;
    // Odcień łąki jest wspólny dla obu poziomów kęp i gruntu.
    const ziarno = trawa ? Math.min(0.89, 0.11 + 0.78 * (pole(p, s, 7) * 0.6 + pole(p, s, 8) * 0.4)
      + (runo ? (los(id + 3) - 0.5) * 0.32 : 0) + susza * 0.65) : los(id + 3);
    if (podzial === 1) {
      n = korzen(plat.dane, n, s, p.R, polarne ? -ziarno : ziarno);
      continue;
    }
    const a = ziarno * 135.7, skala = trawa ? 1 : 0.76 + ziarno * 0.69;
    const u = Math.sin(a) * skala, v = Math.cos(a) * skala, r = p.R * Math.max(0.00001, Math.cos(lat));
    const rozklad = trawa ? TRAWNIK : UKLAD;
    for (let t = 0; t < rozklad.length; t++) {
      // Prześwity pod koronami powstają pojedynczo, wewnątrz płatu.
      if (trawa && los(id + 11741 + t * 173) < las * 0.42) continue;
      const b = rozklad[t];
      const l = lon + (b.x * u - b.y * v) / r, szer = lat + (b.y * u + b.x * v) / p.R;
      probka(p, l, szer, s);
      if (s.teren < 6 || s.brt < 0.001 || s.snieg > 0.71 || s.lodowiec > 0.27) continue;
      n = korzen(plat.dane, n, s, p.R, ((ziarno + b.z) % 1) * (polarne ? -1 : 1));
    }
  }
  plat.n = n;
  return true;
}

// Trawa nie rzuca cienia poza własnym płatem. Wysyłamy tylko kępy w polu
// widzenia z zapasem na obrót (~0,05 rad), lot o 0,34 boku okna, zmianę
// wysokości i ugięcie źdźbeł. Nie sortujemy bufora przy każdym ruchu.
function kadrTrawy(u, promien) {
  const kamera = u.kamera, obrot = new THREE.Quaternion();
  const macierz = new THREE.Matrix4(), kadr = new THREE.Frustum();
  const kula = new THREE.Sphere(new THREE.Vector3(), promien * 0.17 + (promien === KEPY ? 15 : 4));
  const od = new THREE.Vector3();
  let aspekt = 0, wysokosc = 0;
  function aktualny() {
    return aspekt === kamera.aspect && Math.abs(obrot.dot(kamera.quaternion)) > 0.9997 &&
      Math.abs(wysokosc - u.baza.value - u.wys.value) < promien * 0.03;
  }
  function ustaw() {
    aspekt = kamera.aspect;
    wysokosc = u.baza.value + u.wys.value;
    obrot.copy(kamera.quaternion);
    macierz.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    kadr.setFromProjectionMatrix(macierz, kamera.coordinateSystem);
  }
  function przecina(x, y, z) {
    od.set(x, y, z);
    kula.center.set(od.dot(u.E.value), od.dot(u.N.value), od.dot(u.Z.value) - u.baza.value);
    return kadr.intersectsSphere(kula);
  }
  return { aktualny, ustaw, przecina };
}

// Wszystkie okna roślin dzielą czas jednej klatki. Rząd płatów, który wchodzi w okno podczas szybkiego lotu, to nawet
// 10 ms próbkowania gruntu, a klatka przy 240 Hz ma 4 ms. Sianie dostaje ćwierć tego, co zajmuje reszta klatki,
// i zawsze co najmniej jeden płat.
export function zegarSiania(teraz = () => performance.now()) {
  let start = 0, koniec = -Infinity, limit = 0, platy = 0, zapisy = 0;
  return {
    nowaKlatka() {
      start = teraz();
      limit = Math.min(5, Math.max(1, (start - koniec) / 4));
      platy = zapisy = 0;
    },
    koniecKlatki() { koniec = teraz(); },
    // Puste okno, które już widać (start, skok), może wziąć więcej, inaczej łąka rosłaby kilka sekund.
    wolno: puste => platy === 0 || teraz() - start < limit * (puste ? 3 : 1),
    plat() { platy++; },
    // Przepisanie okna i jego cienia też kosztuje, więc bez pośpiechu najwyżej jedno na klatkę.
    zapis: () => zapisy++ === 0
  };
}

export function okno(p, mesh, offset, rodzaj, promien, cien, zegar, kadr = null, brzegi = null) {
  const g = mesh.geometry, a = g.attributes.korzen;
  const daleko = promien === DALEKI_LAS;
  const podzial = promien === LAS ? PODZIAL_LASU : promien === TRAWA ? 5 : 1;
  const porzadek = daleko ? DALEKO : BLISKO, szerokosc = daleko ? 19 : 11;
  // Rośliny kończą się na stałej wysokości, kamienie leżą tam, gdzie pozwala profil planety.
  const pulap = (rodzaj === 'rumosz' || rodzaj === 'glazy') && p.profil?.kamienie?.pulap || 5300;
  const plat = Array.from({ length: porzadek.length }, () => ({
    dane: new Float64Array((Math.ceil(BOK / podzial) * podzial) ** 2 * 4), i: -1, j: -1, n: 0, b: brzegi?.plat()
  }));
  const bok = (daleko ? LAS * PODZIAL_LASU : promien) / 4.48;
  const pasy = Math.round(p.R * Math.PI / (bok * podzial)) * podzial;
  const s = brzegi ? { promienNurtu: 0 } : {}, bok2 = bok * bok;
  // Płaty zasiane z zapasem poza zasięgiem zapisu do bufora, żeby rząd na brzegu był gotowy, zanim będzie potrzebny.
  const zasiegSiania = (promien / bok + 0.7) ** 2;
  let x = 0, y = 0, z = 0, sx = 0, sy = 0, sz = 0, brak = porzadek.length, nowe = false, pelne = false, wyslane = false;
  // Najpierw środek okna. `brak` to liczba płatów wokół kamery, które czekają na swoją kolej.
  function siej(lon, lat, rysuj) {
    const puste = rysuj && brak > porzadek.length / 4, py = (lat / Math.PI + 0.5) * pasy;
    brak = 0;
    for (let nr = 0; nr < porzadek.length; nr++) {
      const j = Math.floor(py) + porzadek[nr].y;
      if (j < 0 || j >= pasy) continue;
      const kolumny = kolumnyPasa(j), di = porzadek[nr].x;
      if (di < -Math.floor(kolumny / 2) || di >= Math.ceil(kolumny / 2)) continue;
      const px = lon / TAU * kolumny, indeks = Math.floor(px) + di;
      const dx = Math.max(0, indeks - px, px - indeks - 1), dy = Math.max(0, j - py, py - j - 1);
      if (dx * dx + dy * dy > zasiegSiania) continue;
      const i = ((indeks % kolumny) + kolumny) % kolumny, q = platOkna(indeks, j);
      if (q.i === i && q.j === j) continue;
      if (!zegar.wolno(puste)) { brak++; continue; }
      if (zasiej(p, q, i, j, kolumny, pasy, rodzaj, s, podzial, brzegi)) zegar.plat();
      nowe = true;
    }
  }
  const kolumnyPasa = j => {
    const pas = (Math.floor(j / podzial) + 0.5) * podzial;
    return Math.max(1, Math.round(2 * pasy / podzial * Math.sin(Math.PI * pas / pasy))) * podzial;
  };
  const platOkna = (indeks, j) => plat[(j % szerokosc) * szerokosc + ((indeks % szerokosc) + szerokosc) % szerokosc];
  let zBrzegiem = false;
  return (lon, lat, h, tu) => {
    // Podczas zejścia wypełniaj okno z wyprzedzeniem.
    const rysuj = h < promien;
    if (brzegi) {
      const wl = !!brzegi.wl.value;
      if (zBrzegiem !== wl) { wyslane = false; zBrzegiem = wl; }
      brzegi.widoczne(false);
    }
    if (h >= promien * 2.4 || tu.h > pulap || tu[0] < -950 ||
        (rodzaj === 'krzewinki' && Math.abs(tu.y) < p.R * 0.66)) {
      mesh.visible = false;
      return true;
    }
    if (brak || (tu.x - sx) ** 2 + (tu.y - sy) ** 2 + (tu.z - sz) ** 2 > bok2 * 0.01) {
      siej(lon, lat, rysuj);
      sx = tu.x; sy = tu.y; sz = tu.z;
    }
    if (!rysuj) { mesh.visible = wyslane = false; return !brak; }
    offset.set(x - tu.x, y - tu.y, z - tu.z);
    // Zapisany zestaw starcza na lot o 0,33 boku płatu, a gdy nowe płaty jeszcze się liczą, o 0,55 boku.
    // Niepełny po skoku uzupełnia się z każdym nowym płatem.
    const odsuniecie = offset.lengthSq(), stary = pelne ? !brak && odsuniecie > bok2 * 0.11 : nowe || !brak;
    const teraz = !wyslane || odsuniecie > bok2 * 0.3 || (kadr && !kadr.aktualny());
    if (!teraz && !stary) {
      mesh.visible = g.instanceCount > 0;
      if (zBrzegiem) brzegi.widoczne(true);
      return !brak;
    }
    if (!zegar.zapis() && !teraz) {
      if (zBrzegiem) brzegi.widoczne(true);
      return false;
    }
    x = tu.x; y = tu.y; z = tu.z; offset.set(0, 0, 0);
    if (kadr) kadr.ustaw();
    const rzad = Math.floor((lat / Math.PI + 0.5) * pasy);
    let n = 0;
    const radialna = 1 + tu.h / p.R;
    const ox = x * radialna, oy = y * radialna, oz = z * radialna;
    for (let nr = 0; nr < porzadek.length; nr++) {
      const { x: di, y: dj } = porzadek[nr];
      const j = rzad + dj;
      if (j < 0 || j >= pasy) continue;
      const kolumny = kolumnyPasa(j);
      if (di < -Math.floor(kolumny / 2) || di >= Math.ceil(kolumny / 2)) continue;
      const indeks = Math.floor(lon / TAU * kolumny) + di;
      const i = ((indeks % kolumny) + kolumny) % kolumny;
      const q = platOkna(indeks, j), d = q.dane;
      if (q.i !== i || q.j !== j) continue;
      if (zBrzegiem) brzegi.zbierz(q.b, x, y, z, ox, oy, oz);
      for (let t = 0; t < q.n; t += 4) {
        // Odległość od gruntu pod kamerą, również na wyżynach.
        const dx = d[t] - ox, dy = d[t + 1] - oy, dz = d[t + 2] - oz;
        if (dx * dx + dy * dy + dz * dz > (promien + bok * 0.34) ** 2) continue;
        if (kadr && !kadr.przecina(d[t] - x, d[t + 1] - y, d[t + 2] - z)) continue;
        a.setXYZW(n++, d[t] - x, d[t + 1] - y, d[t + 2] - z, d[t + 3]);
      }
    }
    wyslane = true; nowe = false;
    pelne = !brak;
    mesh.visible = n > 0;
    g.instanceCount = n;
    if (brzegi) { brzegi.wyslij(); brzegi.widoczne(zBrzegiem); }
    if (cien) cien.zapisz(a.array, n, zBrzegiem ? brzegi : null);
    if (n) zbierzZakres(a, 0, n * 4);
    return pelne;
  };
}

const N_CIEN = 768;

// Rzut koron i kamieni na płaszczyznę styczną w środku okna. Przesunięcie
// cienia zależy od słońca, sama mapa zmienia się tylko przy zmianie okna.
// `podKorona` — cień tuż pod koroną. Uniform tylko tam, gdzie zmienia go gęsty las (`gestyLas.js`).
export function cienPokrycia(u, promien, kamienie = null, podKorona = 0.31) {
  const daleko = promien === DALEKI_LAS;
  const bokCienia = 2 * promien + (daleko ? 148 : kamienie ? 4 : 36);
  const dane = new Uint8Array(N_CIEN * N_CIEN);
  const t = new THREE.DataTexture(dane, N_CIEN, N_CIEN, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const offset = uniform(new THREE.Vector3()), E = uniform(new THREE.Vector3()), N = uniform(new THREE.Vector3());
  const aktywne = uniform(0);
  // Drugi las (`gestyLas.js`) pisze do tej samej mapy po kawałku i pokazuje ją w całości. Ostatni zestaw dzisiejszego lasu zostaje na powrót.
  const nowa = { dane: null, e: new THREE.Vector3(), n: new THREE.Vector3() }, ostatni = { a: null, n: 0 };
  function zacznij() { (nowa.dane ??= new Uint8Array(N_CIEN * N_CIEN)).fill(0); nowa.e.copy(u.E.value); nowa.n.copy(u.N.value); }
  function korona(x, y, z, promienKorony, sila) {
    const e = nowa.e, b = nowa.n, sk = N_CIEN / bokCienia, r = promienKorony * sk, d = nowa.dane;
    const cx = (x * e.x + y * e.y + z * e.z) * sk + N_CIEN / 2 - 0.5, cy = (x * b.x + y * b.y + z * b.z) * sk + N_CIEN / 2 - 0.5;
    const x1 = Math.min(cx + r, N_CIEN - 1), y1 = Math.min(cy + r, N_CIEN - 1);
    for (let v = Math.max(0, Math.ceil(cy - r)); v <= y1; v++) for (let w = Math.max(0, Math.ceil(cx - r)); w <= x1; w++) {
      const c = Math.min(255, 350 * (1 - ((v - cy) ** 2 + (w - cx) ** 2) / (r * r))) * sila, j = v * N_CIEN + w;
      if (c > d[j]) d[j] = c;
    }
  }
  function zakoncz() { dane.set(nowa.dane); E.value.copy(nowa.e); N.value.copy(nowa.n); t.needsUpdate = true; }
  function przywroc() { if (ostatni.a) zapisz(ostatni.a, ostatni.n); }
  const sk = N_CIEN / bokCienia;
  function odciski(a, n, e, b) {
    for (let i = 0; i < n * 4; i += 4) {
      const x = (a[i] * e.x + a[i + 1] * e.y + a[i + 2] * e.z) * sk + N_CIEN / 2 - 0.5;
      const y = (a[i] * b.x + a[i + 1] * b.y + a[i + 2] * b.z) * sk + N_CIEN / 2 - 0.5;
      const z = a[i + 3];
      const r = (kamienie ? (kamienie[0] + kamienie[1] * z ** 4) * 1.65 :
        daleko ? (0.76 + 0.69 * z) * 42 : (0.73 * z + 0.64) * 7.7) * sk;
      odcisk(x, y, r);
    }
  }
  function odcisk(x, y, r) {
    const minX = Math.max(0, Math.ceil(x - r)), maxX = Math.min(x + r, N_CIEN - 1);
    const maxY = Math.min(y + r, N_CIEN - 1), skala = 350 / (r * r);
    for (let v = Math.max(0, Math.ceil(y - r)); v <= maxY; v++) {
      const sila = 350 - (v - y) ** 2 * skala;
      for (let w = minX; w <= maxX; w++) {
        const c = sila - (w - x) ** 2 * skala;
        const j = v * N_CIEN + w;
        if (c > dane[j]) dane[j] = Math.min(255, c);
      }
    }
  }
  function zapisz(a, n, brzegi = null) {
    ostatni.a = a; ostatni.n = n;
    const e = E.value.copy(u.E.value), b = N.value.copy(u.N.value);
    dane.fill(0);
    odciski(a, n, e, b);
    if (brzegi) {
      const g = brzegi.zwir.geometry, p = brzegi.pnie.geometry;
      odciski(g.attributes.korzen.array, g.instanceCount, e, b);
      const d = p.attributes.korzen.array, os = p.attributes.osPnia.array;
      for (let i = 0; i < p.instanceCount * 4; i += 4) {
        const x = (d[i] * e.x + d[i + 1] * e.y + d[i + 2] * e.z) * sk + N_CIEN / 2 - 0.5;
        const y = (d[i] * b.x + d[i + 1] * b.y + d[i + 2] * b.z) * sk + N_CIEN / 2 - 0.5;
        const r = sk * os[i + 3];
        for (let k = -10; k <= 10; k++) odcisk(x + os[i] * k * 0.5 * r, y + os[i + 1] * k * 0.5 * r, (0.56 - 0.013 * k) * r);
      }
    }
    t.needsUpdate = true;
  }
  // Próbka w stronę Słońca za własną koroną. Tylko dla drzew w bliskiej mapie,
  // jedna para odczytów na drzewo w kernelu wyboru, niezależnie od liczby liści.
  function sasiedzi(lok, skala, gest) {
    const swiat = u.E.mul(lok.x).add(u.N.mul(lok.y)).sub(offset);
    const q = vec2(dot(swiat, E), dot(swiat, N)).div(bokCienia).add(0.5);
    const os = u.sun.xy.div(max(0.05, length(u.sun.xy))).mul(skala.mul(9 / bokCienia));
    const blisko = texture(t, q.add(os), 0).r, dalej = texture(t, q.add(os.mul(1.7)), 0).r;
    const w = aktywne.mul(smoothstep(promien * 0.68, promien * 0.92, length(lok.xy)).oneMinus());
    return mix(gest, max(blisko, dalej.mul(0.72)), w);
  }
  function probkuj(lok, cienie = null) {
    const swiat = u.E.mul(lok.x).add(u.N.mul(lok.y)).sub(offset);
    const q = vec2(dot(swiat, E), dot(swiat, N)).div(bokCienia).add(0.5);
    const slonce = u.sun.xy.mul((kamienie ? 0.29 : 9) / bokCienia).div(max(0.25, u.sun.z));
    const a = texture(t, q, 0).r, b = texture(t, q.add(slonce), 0).r;
    const d = length(lok.sub(vec3(0, 0, u.wys)));
    const sila = daleko ? smoothstep(410, 840, d).mul(0.72) : 1;
    if (cienie) {
      // W prześwicie widać niebo, choć promień słoneczny może trafić w bok korony.
      // Dwa dodatkowe przekroje wydłużają cień o świcie. Wysoki punkt Słońca zbliża je do siebie.
      const bok = max(texture(t, q.add(slonce.mul(0.62)), 0).r, texture(t, q.add(slonce.mul(1.38)), 0).r);
      const slon = smoothstep(0.025, 0.83, max(b, bok.mul(0.82)));
      const niebo = float(1).sub(exp(a.mul(-1.28)));
      const w = smoothstep(promien * 0.55, promien, d).oneMinus().mul(aktywne).mul(sila);
      cienie.assign(max(cienie, vec2(niebo, slon.mul(0.96)).mul(w)));
    }
    return a.mul(kamienie ? 0.5 : podKorona).add(b.mul(kamienie ? 0.43 : 0.63))
      .mul(smoothstep(promien * 0.55, promien, d).oneMinus()).mul(aktywne).mul(sila);
  }
  // Surowy ślad kamieni na dnie, bez przesunięcia od słońca. Nurt korzysta
  // z tego samego okna i zaniku co bryły. Poza oknem nie próbkuj krawędzi.
  function przeszkody(lok, os, bok) {
    const rzut = p => vec2(dot(p, E), dot(p, N)).div(bokCienia);
    const q = rzut(u.E.mul(lok.x).add(u.N.mul(lok.y)).sub(offset)).add(0.5).toVar();
    const wzdloz = rzut(os).toVar(), wBok = rzut(bok).toVar();
    return (za, obok = 0) => texture(t, q.sub(wzdloz.mul(za)).add(wBok.mul(obok)), 0).r;
  }
  return { offset, aktywne, promien, zapisz, probkuj, sasiedzi, przeszkody, zacznij, korona, zakoncz, przywroc };
}

// Kępy trawy i buk z tego samego zestawu z Blendera co w demie miasta.
function roslina(buk, daleka, runo, krzew) {
  const g = new THREE.InstancedBufferGeometry();
  if (buk && daleka) {
    // Grupa drzew w jednym egzemplarzu. Przy tej podziałce są już
    // za małe na osobną geometrię liści i pni.
    const pozycje = [], rogi = [], indeks = [];
    for (let k = 0; k < UKLAD.length; k++) {
      const { x, y, z } = UKLAD[k], n = k * 4;
      for (let i = 0; i < 4; i++) {
        pozycje.push(x, y, z);
        rogi.push(i % 2, i >> 1);
      }
      indeks.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
    g.setIndex(indeks);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(rogi, 2));
  } else if (buk) {
    const geo = buk.geometrie.get(buk.manifest.odmiany[0].lod[1].wezel);
    g.setAttribute('pelny', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    for (const nazwa of ['position', 'color', 'uv', 'normal']) g.setAttribute(nazwa, geo.attributes[nazwa]);
    g.setIndex(geo.index);
  } else {
    const pozycje = [], barwy = [], indeks = [];
    // Ostatni kanał oznacza kłos z bliska, a w dalszych kępach położenie wszerz.
    function wierzch(x, y, z, t, ton, znak = 0) {
      pozycje.push(x, y, z);
      barwy.push(t, ton, Math.max(0, z) ** 2, znak);
    }
    const lisc = (x, y, kat, h, szer, luk, ton, dlugi) => {
      const u = Math.cos(kat), v = Math.sin(kat), dx = u * szer, dy = v * szer;
      const bx = v * luk, by = -u * luk;
      const n = pozycje.length / 3;
      wierzch(x - dx, y - dy, daleka ? -0.31 : -0.11, 0, ton);
      wierzch(x + dx, y + dy, daleka ? -0.31 : -0.11, 0, ton, daleka ? 1 : 0);
      indeks.push(n, n + 1, n + 2);
      if (daleka) {
        wierzch(x + bx - dx * 0.81, y + by - dy * 0.81, h, 1, ton);
        wierzch(x + bx + dx * 0.81, y + by + dy * 0.81, h, 1, ton, 1);
        indeks.push(n + 1, n + 3, n + 2);
        return;
      }
      if (dlugi) {
        wierzch(x + bx * 0.31 - dx * 0.52, y + by * 0.31 - dy * 0.52, h * 0.57, 0.6, ton);
        wierzch(x + bx * 0.31 + dx * 0.52, y + by * 0.31 + dy * 0.52, h * 0.57, 0.6, ton);
        indeks.push(n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
      }
      wierzch(x + bx, y + by, h, 1, ton);
    };
    if (krzew) {
      // Rozłożyste pędy wierzby karłowatej, z krótkimi bocznymi
      // odrostami i parami zaostrzonych listków na różnej wysokości.
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4, r = 0.14 + los(i + 701) * 0.48;
        const x = r * Math.cos(a), y = r * Math.sin(a);
        const h = (0.74 - r * 0.58) * (0.7 + los(i + 555) * 0.48);
        for (let j = 0; j < 3; j++) {
          const k = i * 3 + j, t = 0.48 + 0.26 * j, b = a + 1.65 * (j - 1);
          const u = x * t, v = y * t, l = h * (0.62 + 0.16 * j);
          lisc(u * 0.49, v * 0.49, a + Math.PI / 2, l, 0.014, r * t * 0.51, -2, false);
          for (let m = 0; m < 6; m++) {
            const kat = b + m * 2.4, z = l * (0.55 + m * 0.081), ziarno = los(k * 6 + m);
            const dx = Math.cos(kat) * 0.14, dy = Math.sin(kat) * 0.14;
            const px = u * (0.82 + 0.035 * m), py = v * (0.82 + 0.035 * m);
            const n = pozycje.length / 3;
            wierzch(px, py, z, 0.26, ziarno);
            wierzch(px + dx * 0.55 + dy * 0.31, py + dy * 0.55 - dx * 0.31, z + 0.08, 0.77, ziarno);
            wierzch(px + dx * 0.55 - dy * 0.31, py + dy * 0.55 + dx * 0.31, z + 0.05, 0.69, ziarno);
            wierzch(px + dx, py + dy, z + 0.061 + ziarno * 0.09, 1, ziarno);
            indeks.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
          }
        }
      }
    } else if (daleka) {
      for (let i = 0; i < TRAWNIK.length; i++) {
        const { x, y, z } = TRAWNIK[i];
        for (let j = 0; j < 4; j++) {
          const n = i * 4 + j;
          lisc(x + los(n + 475) * 1.8 - 0.9, y + los(n + 77) * 1.8 - 0.9, n * 2.4,
            0.47 + 0.55 * los(n + 115), 0.37 + 0.38 * los(n + 71), 0.34 + 0.4 * los(n + 888),
            z * 2 + los(n) * 0.4, false);
        }
      }
    } else {
      const ile = runo ? 24 : 46;
      for (let i = 0; i < ile; i++) {
        const kat = i * 2.4, od = Math.sqrt((i + 0.5) / ile);
        const x = Math.sin(kat) * od * (runo ? 0.91 : 2.02), y = Math.cos(kat) * od * (runo ? 0.72 : 1.66);
        const h = (runo ? 0.09 + los(i + 174) * 0.23 : 0.32 + los(i + 357) * 0.44) * (1.22 - 0.52 * od);
        for (let j = 0; j < 4; j++) {
          const n = i * 4 + j, a = n * 2.4, l = h * (0.63 + los(n + 991) * 0.56);
          lisc(x + 0.09 * Math.cos(a), y + 0.09 * Math.sin(a), a, l,
            (runo ? 0.009 : 0.014) + 0.021 * los(n + 11), (0.27 + 0.52 * los(n + 97)) * l,
            los(n + 36) * 0.44 - 0.12, j === 0 && (!runo || i % 2 === 0));
        }
        if (!runo && i % 6 === 0) {
          const dx = Math.cos(kat) * 0.009, dy = Math.sin(kat) * 0.009, z = h * 1.12;
          // Kłos dzieli wierzchołek ze źdźbłem również przy silnym podmuchu.
          lisc(x, y, kat, z, 0.013, 0, 0.22, true);
          const n = pozycje.length / 3 - 1;
          wierzch(x - dx, y - dy, z + 0.04, 0.87, 0.37, 1);
          wierzch(x + dx, y + dy, z + 0.04, 0.87, 0.37, 1);
          wierzch(x, y, z + 0.12, 1, 0.42, 1);
          indeks.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
        }
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pozycje, 3));
    g.setAttribute('barwa', new THREE.Float32BufferAttribute(barwy, 4));
    g.setIndex(indeks);
  }
  const limit = buk && daleka ? DALEKO.length * BOK ** 2 : LIMIT;
  g.setAttribute('korzen', new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4));
  g.instanceCount = 1;
  return g;
}

// Pełne modele dostają tylko pnie z najbliższej części gotowego okna.
// Podział na odmiany i wysyłka buforów wyłącznie po przesunięciu okna.
function najblizszeBuki(buk, mat, g, u) {
  const modele = buk.manifest.odmiany.map(odmiana => {
    const geo = buk.geometrie.get((odmiana.lod[0] ?? odmiana.lod[1]).wezel);
    const kopia = new THREE.InstancedBufferGeometry();
    kopia.setAttribute('pelny', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
    for (const nazwa of ['position', 'normal', 'uv', 'color']) kopia.setAttribute(nazwa, geo.attributes[nazwa]);
    kopia.setIndex(geo.index);
    kopia.setAttribute('korzen', new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4));
    kopia.instanceCount = 1;
    const mesh = new THREE.Mesh(kopia, mat);
    mesh.name = 'Planeta 21 — buk z bliska';
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    return mesh;
  });
  const a = g.attributes.korzen;
  let wersja = -1;
  function ustaw(h) {
    if (h < PELNY_BUK && wersja !== a.version && g.instanceCount) {
      for (let i = 0; i < modele.length; i++) modele[i].geometry.instanceCount = 0;
      const dane = a.array, r = PELNY_BUK + 76;
      for (let i = 0; i < g.instanceCount * 4; i += 4) {
        const x = dane[i], y = dane[i + 1], z = dane[i + 2], k = dane[i + 3];
        const e = u.E.value, n = u.N.value;
        const dx = x * e.x + y * e.y + z * e.z, dy = x * n.x + y * n.y + z * n.z;
        if (dx * dx + dy * dy > r * r) continue;
        const m = modele[Math.floor(k * modele.length) % modele.length].geometry;
        m.attributes.korzen.setXYZW(m.instanceCount++, x, y, z, k);
      }
      for (let i = 0; i < modele.length; i++) {
        const m = modele[i].geometry;
        if (m.instanceCount) zbierzZakres(m.attributes.korzen, 0, m.instanceCount * 4);
      }
      wersja = a.version;
    }
    for (let i = 0; i < modele.length; i++) modele[i].visible = h < PELNY_BUK && g.instanceCount > 0 && modele[i].geometry.instanceCount > 0;
  }
  return { modele, ustaw };
}

// Skala jest wspólna dla modelu i atlasu. Każdy pień zmienia poziom
// w innym miejscu pasa, bez kurczenia korony na granicy dwóch poziomów.
export function poszycie(p, u, buk, pogoda, korony, poziom = 'blisko') {
  const daleka = poziom === 'daleko', runo = poziom === 'runo', krzew = poziom === 'krzewinki';
  const trawa = !buk, zagajnik = buk && daleka;
  const promien = krzew ? KRZEWINKI : runo ? RUNO : trawa ? (daleka ? KEPY : TRAWA) : zagajnik ? DALEKI_LAS : LAS;
  const offset = trawa ? uniform(new THREE.Vector3()) : korony.offset;
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false, side: THREE.DoubleSide });
  mat.name = runo ? 'Planeta 21 — runo' : trawa ? 'Planeta 21 — kępy' : zagajnik ? 'Planeta 21 — zagajniki' : 'Planeta 21 — drzewa';
  if (krzew) mat.name = 'Planeta 21 — krzewinki tundry';
  const gdzie = varyingProperty('vec3', 'vRoslina');
  const kolor = varyingProperty('vec3', 'vListowie');
  const klatka = varyingProperty('vec2', 'vObrazek');
  const oswietlenie = varyingProperty('vec3', 'vSwiatloRoslin');
  const odmiany = zagajnik && uniformArray(buk.manifest.odmiany.map(o =>
    new THREE.Vector4(...o.srodekObrazka, o.bokObrazka)), 'vec4');
  const obroc = (v, cs) => cs.mul(v.x).add(vec2(cs.y.negate(), cs.x).mul(v.y));
  mat.positionNode = Fn(() => {
    const korzen = attribute('korzen', 'vec4'), ziarno = trawa ? korzen.w.abs() : korzen.w;
    const swiat = korzen.xyz.add(offset).toVar();
    const lokalnie = vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza)).toVar();
    if (u.ladowisko) u.ladowisko.rosliny(lokalnie);
    const oko = vec3(0, 0, u.wys);
    const w = positionGeometry;
    const a = ziarno.mul(135.7), cs = vec2(sin(a), sin(a.add(Math.PI / 2)));
    const obrot = obroc(w, cs).toVar();
    if (trawa) {
      const d = length(lokalnie.sub(oko)).toVar();
      const koniec = smoothstep(promien * 0.7, promien, d).oneMinus();
      const waga = daleka ? koniec.mul(smoothstep(85, 145, d)) : koniec;
      const cechy = attribute('barwa', 'vec4');
      const szczyt = cechy.x, ton = ziarno.add(cechy.y.mul(0.39));
      const alpejska = smoothstep(1280, 2800, lokalnie.z.add(u.baza));
      const sucha = smoothstep(runo ? 0.48 : 0.39, 0.79, ton.add(alpejska.mul(0.18)));
      const barwa = mix(vec3(0.049, 0.127, 0.023), vec3(0.248, 0.19, 0.055), sucha);
      const lisc = daleka ? barwa : mix(barwa, vec3(0.36, 0.245, 0.092), cechy.w.mul(0.74));
      // W miarę oddalania pojedyncze nasady mieszają się z kolorem całej kępy.
      const gradient = daleka ? szczyt.mul(0.32).add(0.72) :
        mix(szczyt.mul(0.93).add(0.25), szczyt.mul(0.37).add(0.69), smoothstep(13, 66, d));
      const jas = gradient.mul(cechy.y.mul(0.33).add(0.93));
      if (daleka) oswietlenie.assign(vec3(cechy.w, szczyt, cechy.y));
      kolor.assign(lisc.mul(jas).mul(alpejska.mul(-0.15).add(1)));
      const tundra = krzew ? float(1) : step(0, korzen.w).oneMinus();
      const wrzosy = mix(vec3(0.061, 0.085, 0.023), vec3(0.194, 0.059, 0.021), smoothstep(0.43, 0.86, ton));
      const polarne = krzew ? mix(vec3(0.068, 0.041, 0.023), wrzosy, step(-1, cechy.y)) : wrzosy;
      kolor.assign(mix(kolor, polarne.mul(jas), tundra));
      const os = vec3(...OSIE[8]);
      const faza = swiat.sub(os.mul(dot(swiat, os).mul(2))).div(SKALE[8]).add(u.faza[8]);
      const fala = faza.x.add(faza.z).mul(TAU);
      const wiatr = sin(fala.add(u.czas.mul(2.5))).mul(0.21).add(0.17)
        .add(sin(a.add(u.czas.mul(4.6))).mul(0.09)).mul(cechy.z);
      const xy = obrot.add(vec2(1, 0.36).mul(wiatr));
      const wysokosc = w.z.mul(ziarno.mul(0.71).add(0.69)).mul(alpejska.mul(-0.34).add(1))
        .mul(krzew ? 1 : tundra.mul(-0.43).add(1));
      const pos = lokalnie.add(vec3(xy.mul(step(0.01, waga)), wysokosc.mul(waga).sub(waga.oneMinus().mul(0.32)))).toVar();
      gdzie.assign(pos);
      pogoda.walka?.wierzcholek(pos);
      return pos;
    }

    const typ = zagajnik ? fract(ziarno.add(w.z)).toVar() : ziarno;
    const baza = zagajnik ? lokalnie.add(vec3(obrot.mul(ziarno.mul(0.69).add(0.76)), 0)).toVar() : lokalnie;
    const d = length(baza.sub(oko)).toVar();
    const zmiana = fract(typ.mul(43.17)).mul(305).add(532);
    const rozmiar = typ.mul(0.71).add(0.73);
    const ton = fract(typ.mul(71.93));
    kolor.assign(mix(vec3(0.19, 0.32, 0.53), vec3(0.71, 0.65, 0.46), ton));
    if (zagajnik) {
      const { azymuty, elewacje } = buk.manifest.impostory;
      const odmiana = floor(typ.mul(buk.manifest.odmiany.length));
      const wymiar = odmiany.element(int(odmiana));
      const kat = typ.mul(135.7), os = vec2(sin(kat), sin(kat.add(Math.PI / 2))).toVar();
      const koniec = fract(typ.mul(17.37)).mul(DALEKI_LAS * 0.31).add(DALEKI_LAS * 0.69);
      const widac = step(zmiana, d).mul(step(d, koniec));
      const sr = baza.add(vec3(obroc(wymiar, os), wymiar.z).mul(rozmiar)).toVar();
      const doOka = normalize(oko.sub(sr)).toVar();
      const prawo = normalize(vec3(doOka.y.negate(), doOka.x.add(1e-5), 0)).toVar();
      const gora = cross(doOka, prawo);
      const kolumna = floor(fract(atan(doOka.y, doOka.x).add(kat).sub(Math.PI / 2)
        .div(TAU).add(0.5 / azymuty)).mul(azymuty));
      const rzad = step(0.57, doOka.z).add(step(0.91, doOka.z)).add(odmiana.mul(elewacje.length));
      klatka.assign(vec2(kolumna.add(uv().x), rzad.add(uv().y.oneMinus()))
        .div(vec2(azymuty, buk.manifest.odmiany.length * elewacje.length)));
      const rog = prawo.mul(uv().x.sub(0.5)).add(gora.mul(uv().y.sub(0.5)));
      const pos = sr.add(rog.mul(wymiar.w).mul(rozmiar).mul(widac)).toVar();
      oswietlenie.assign(vec3(os, typ));
      gdzie.assign(pos);
      pogoda.walka?.wierzcholek(sr);
      return pos;
    }
    const poziom = attribute('pelny', 'float');
    const bliski = step(d, fract(typ.mul(17.37)).mul(77).add(97));
    const widac = mix(bliski.oneMinus(), bliski, poziom).mul(step(zmiana, d).oneMinus());
    const cechy = attribute('color', 'vec4');
    const wiatr = sin(a.add(u.czas.mul(1.1))).mul(0.14).add(0.08).mul(w.z.mul(0.071))
      .add(sin(cechy.w.mul(TAU).add(u.czas.mul(3))).mul(cechy.z).mul(0.061));
    const z = w.z.sub(max(0, w.z.negate().add(1)).mul(0.79));
    const pos = lokalnie.add(vec3(obrot.add(vec2(1, 0.33).mul(wiatr)), z).mul(rozmiar).mul(widac)).toVar();
    const normalna = attribute('normal', 'vec3');
    oswietlenie.assign(vec3(obroc(normalna, cs), normalna.z));
    gdzie.assign(pos);
    pogoda.walka?.wierzcholek(pos);
    return pos;
  })();
  mat.colorNode = Fn(() => {
    const dzien = smoothstep(-0.14, 0.18, u.sun.z);
    const dystans = length(gdzie.sub(vec3(0, 0, u.wys))).toVar();
    const albedo = vec3(0).toVar(), strona = float(1).toVar(), wBlysku = {};
    if (zagajnik) {
      const listki = texture(buk.tekstury.imp, klatka).toVar();
      const n = texture(buk.tekstury.impN, klatka).rgb.mul(2).sub(1).toVar();
      Discard(listki.a.lessThan(mix(0.29, 0.14, smoothstep(1400, 5400, dystans))));
      const normalna = normalize(vec3(obroc(n, oswietlenie.xy), n.z));
      strona.assign(max(0, dot(normalna, u.sun).mul(0.85).add(0.15)));
      wBlysku.n = normalna;
      albedo.assign(listki.rgb.mul(kolor));
    } else if (buk) {
      const dane = attribute('color', 'vec4'), rodzaj = step(0.5, dane.y);
      const liscie = texture(buk.tekstury.liscie, uv()).toVar();
      const kora = texture(buk.tekstury.kora, uv()).toVar();
      Discard(liscie.a.lessThan(0.34).and(rodzaj.greaterThan(0.5)));
      const n = normalize(oswietlenie);
      const mu = dot(n, u.sun);
      wBlysku.n = n; wBlysku.liscie = rodzaj;
      strona.assign(max(0, mu.add(rodzaj.mul(0.16))).add(mu.negate().max(0).mul(rodzaj).mul(0.21)));
      const koraPnia = kora.rgb.mul(vec3(0.35, 0.296, 0.24));
      albedo.assign(mix(koraPnia, liscie.rgb.mul(kolor), rodzaj).mul(dane.x.mul(0.62).add(0.38)));
    } else {
      if (daleka) {
        // Kilka przechylonych końcówek na płacie. Z daleka drobne
        // prześwity ustępują niskiemu, ciągłemu obrysowi roślin.
        const x = oswietlenie.x.mul(4.5).add(oswietlenie.z.mul(7)).add(oswietlenie.y.mul(0.46));
        const szpic = fract(x).sub(0.5).abs().mul(0.95).add(fract(floor(x).mul(0.618)).mul(0.18));
        const brzeg = mix(szpic, 0.27, smoothstep(170, 390, dystans));
        Discard(oswietlenie.y.add(brzeg).greaterThan(1.05));
      }
      strona.assign(max(0, u.sun.z).mul(0.84).add(0.26));
      albedo.assign(kolor.mul(korony.probkuj(gdzie).mul(0.77).oneMinus()));
    }
    const sw = pogoda.cien(gdzie);
    const osw = barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(sw).mul(strona).mul(smoothstep(-0.08, 0.35, u.sun.z)).mul(1.28)
      .add(barwaProfilu(p.profil?.rosliny?.otoczenie, [0.191, 0.242, 0.319])).mul(dzien.mul(0.95).add(0.05));
    const ukos = length(gdzie.xy).div(max(1, dystans));
    const gestosc = mix(1 / (20500 * (p.profil?.przejrzystosc ?? 1)), 1 / 155000, smoothstep(0, 9300, u.wys))
      .mul(mix(0.24, 1, smoothstep(0.31, 0.99, ukos)));
    const dal = exp(dystans.negate().mul(gestosc)).oneMinus().mul(0.86);
    const barwa = zabarw(albedo, p.profil?.rosliny?.barwa), kolorRosliny = mix(barwa.mul(osw), barwaProfilu(p.profil?.rosliny?.mgla, [0.35, 0.54, 0.79]).mul(dzien), dal);
    return pogoda.widok(gdzie, kolorRosliny, pogoda.walka?.rosliny({ barwa, reszta: kolorRosliny, ...wBlysku }).mul(dal.oneMinus()));
  })();
  const mesh = new THREE.Mesh(roslina(buk, daleka, runo, krzew), mat);
  mesh.name = mat.name;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const kadr = trawa && u.kamera ? kadrTrawy(u, promien) : null;
  const aktualizuj = okno(p, mesh, offset.value, krzew ? 'krzewinki' : runo ? 'runo' : trawa ? 'trawa' : 'las',
    promien, trawa ? null : korony, u.sianie, kadr);
  const detal = buk && !daleka && najblizszeBuki(buk, mat, mesh.geometry, u);
  function ustaw(lon, lat, wys, s) {
    const gotowe = aktualizuj(lon, lat, wys, s);
    if (detal) detal.ustaw(mesh.visible ? wys : Infinity);
    return gotowe;
  }
  return { mesh, ustaw, modele: detal ? detal.modele : [] };
}

// Odłamy są częściowo zagłębione w zboczu. Płaszczyzny cięcia
// i proporcje łamią symetrię bryły. Wszystkie odłamy to jeden rysunek.
function odlam() {
  const bryla = new THREE.IcosahedronGeometry(1, 1);
  const a = bryla.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    const r = 0.96 + 0.088 * Math.sin(4 * x + 7 * y + 3 * z);
    a.setXYZ(i, r * Math.min(x, 0.77 - 0.26 * z), r * y * 0.82,
      r * Math.min(z, 0.69 + 0.11 * x - 0.29 * y, 0.88 - 0.67 * x + 0.12 * y));
  }
  bryla.computeVertexNormals();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', a);
  g.setAttribute('sciana', bryla.attributes.normal);
  g.setAttribute('korzen', new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4));
  g.instanceCount = 1;
  return g;
}

export const zasiegRumoszu = p => p.profil?.kamienie?.zasieg ?? RUMOSZ;
export const skalaRumoszu = p => p.profil?.kamienie?.skala ?? [MIN_SKALA, ZMIANA_SKALI];

export function rumosz(p, u, pogoda, podstawa, korony) {
  const zasieg = zasiegRumoszu(p), barwy = p.profil?.kamienie, [skalaMin, skalaDuza] = skalaRumoszu(p);
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.name = 'Planeta 21 — rumosz';
  const gdzie = varyingProperty('vec3', 'vKamien'), normalna = varyingProperty('vec3', 'vSciana');
  const powierzchnia = varyingProperty('vec4', 'vOdlam');
  mat.positionNode = Fn(() => {
    const a = attribute('korzen', 'vec4'), z = a.w.abs();
    const swiat = a.xyz.add(podstawa.offset).toVar();
    const baza = vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza)).toVar();
    u.ladowisko?.kamienie?.(baza);
    const d = length(baza.sub(vec3(0, 0, u.wys)));
    const r = z.pow2().pow2().mul(skalaDuza).add(skalaMin)
      .mul(smoothstep(zasieg * 0.56, zasieg, d).oneMinus()).toVar();
    const os = sin(vec2(1.57079633, 0).add(z.mul(491))).toVar();
    const proporcje = vec3(1.07, fract(z.mul(31)).mul(0.53).add(0.63), fract(z.mul(83)).mul(0.84).add(0.41));
    const skos = sin(vec2(1.57079633, 0).add(sin(z.mul(137)).mul(0.73))).toVar();
    const obroc = v => {
      const yz = skos.mul(v.y).add(vec2(skos.y.negate(), skos.x).mul(v.z));
      return vec3(os.mul(v.x).add(vec2(os.y.negate(), os.x).mul(yz.x)), yz.y);
    };
    const w = positionGeometry.mul(proporcje).toVar();
    const lokalnie = obroc(w).toVar();
    const pos = baza.add(lokalnie.mul(r)).toVar();
    const n = normalize(attribute('sciana', 'vec3').div(proporcje));
    normalna.assign(obroc(mix(n, normalize(w), 0.39)));
    gdzie.assign(pos);
    powierzchnia.assign(vec4(w.xy.add(w.z.mul(vec2(0.21, 0.52))).mul(r).add(z.mul(7)),
      smoothstep(-0.3, 0.52, lokalnie.z), fract(z.mul(71)).add(step(0, a.w.negate()))));
    return pos;
  })();
  mat.colorNode = Fn(() => {
    const odlam = texture(mapaPodloza(), powierzchnia.xy.mul(0.83)).toVar();
    const kamien = mix(barwaProfilu(barwy?.bazalt?.[0], [0.083, 0.085, 0.082]), barwaProfilu(barwy?.bazalt?.[1], [0.247, 0.201, 0.145]),
      fract(powierzchnia.w));
    const piaskowiec = mix(barwaProfilu(barwy?.piaskowiec?.[0], [0.107, 0.049, 0.026]),
      barwaProfilu(barwy?.piaskowiec?.[1], [0.38, 0.167, 0.077]), fract(powierzchnia.w));
    const n = normalize(normalna.add(vec3(odlam.rg.sub(0.5).mul(0.74), 0)));
    const albedo = zakurz(mix(kamien, piaskowiec, step(1, powierzchnia.w)), n, barwy)
      .mul(odlam.b.mul(1.55).add(0.225)).mul(powierzchnia.z.mul(0.55).add(0.45));
    const sw = max(0, dot(n, u.sun)).mul(pogoda.cien(gdzie)).mul(1.38);
    const osw = doswietl(barwaProfilu(p.profil?.kamienie?.otoczenie, [0.168, 0.188, 0.239]), n, u.sun.z, barwy).add(barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(sw));
    const dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05);
    const kolorKamienia = albedo.mul(osw).mul(dzien).mul(korony.probkuj(gdzie).mul(0.82).oneMinus());
    return pogoda.widok(gdzie, kolorKamienia, pogoda.walka?.bryla({ lok: gdzie, n, barwa: albedo, reszta: kolorKamienia }));
  })();
  const mesh = new THREE.Mesh(odlam(), mat);
  mesh.name = mat.name;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const brzegi = u.ladowisko?.rzeka?.brzegi ? brzegRzeki(p, u, pogoda, podstawa.offset, korony, zasieg, mat, los) : null;
  return { mesh, pnie: brzegi?.pnie, zwir: brzegi?.zwir,
    ustaw: okno(p, mesh, podstawa.offset.value, 'rumosz', zasieg, podstawa, u.sianie, null, brzegi) };
}
