// Okno płatów wokół kamery, wspólne dla trawy (`trawa.js`) i gęstego lasu (`gestyLas.js`). Płaty leżą na równoleżnikach, każdy
// ma stałe miejsce w buforze karty i własny początek w podwójnej precyzji, więc lot nie przepisuje niczego, co już stoi.
// Co rośnie w płacie, decyduje `siew`. Czysta logika: bez karty, sama tablica i zakresy do wysłania.
import * as THREE from 'three/webgpu';
import { TAU } from './pole.js';

export const NR_PLATU = 4096;

/**
 * bok — bok płatu [m]; bokOkna — ile płatów w rzędzie okna (nieparzyste); zasieg [m]; limit — najwięcej rekordów w płacie;
 * rekord — ile vec4 na rekord; wielokrotnosc — liczba kolumn i rzędów jest wielokrotnością tej liczby (płat drobnego okna to
 * wtedy dokładnie część płatu grubszego); siejOd — wysokość oka względem zasięgu, poniżej której okno sieje;
 * odBliskich — `platy` w kolejności od najbliższego, a w = liczba rekordów + NR_PLATU · numer miejsca w buforze: kernel dopisuje wtedy bliskie
 * rośliny pierwsze i zasłaniają one dalsze, zanim te się narysują. Bez tego platy[k] opisuje miejsce k, a w to sama liczba.
 * pulap — wysokość gruntu [m], powyżej której nic nie rośnie.
 * siew(plat, a, o0, krok) → czy płat gotowy. Wołany krok po kroku: krok = 0 zaczyna płat. `plat` = { i, j, kolumny, pasy, n, x, y, z },
 * a — tablica rekordów, o0 — pierwsza liczba płatu. Siew ustawia początek (x, y, z) i liczbę rekordów `n`.
 */
export function oknoPlatow(p, { bok, bokOkna, zasieg, limit, rekord, wielokrotnosc = 1, siejOd = 1.6, pulap = 5300, odBliskich = false }, zegar, siew) {
  const PLATY = bokOkna ** 2, pol = (bokOkna - 1) / 2, grube = Math.round(p.R * Math.PI / (bok * wielokrotnosc)), pasy = grube * wielokrotnosc;
  const dane = new THREE.StorageBufferAttribute(new Float32Array(PLATY * limit * rekord * 4), 4);
  const platy = new THREE.StorageBufferAttribute(new Float32Array(PLATY * 4), 4);
  const stan = Array.from({ length: PLATY }, () => ({ i: -1, j: -1, n: 0, x: 0, y: 0, z: 0, kolumny: 1, pasy, wToku: false, bylo: 0 }));
  const kolejnosc = Array.from({ length: PLATY }, (_, k) => ({ x: k % bokOkna - pol, y: Math.floor(k / bokOkna) - pol }))
    .sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y);
  const porzadek = Uint16Array.from({ length: odBliskich ? PLATY : 0 }, (_, k) => k), daleko = new Float64Array(porzadek.length);
  const kolumnyPasa = j => Math.max(1, Math.round(2 * grube * Math.sin(Math.PI * (Math.floor(j / wielokrotnosc) + 0.5) / grube))) * wielokrotnosc;
  const zasieg2 = (zasieg / bok + 0.7) ** 2;
  // Płat w trakcie siewu. `dlugosc` nie zawija się na południku zerowym, więc płat zachowuje swoje miejsce także po jego przekroczeniu.
  const tok = { nr: -1, i: -1, j: -1, indeks: 0, kolumny: 1, krok: 0 };
  let brak = PLATY, sx = NaN, sy = 0, sz = 0, dlugosc = NaN;

  function krok(nr, i, j, kolumny) {
    const q = stan[nr], o0 = nr * limit * rekord * 4;
    if (tok.nr !== nr || tok.i !== i || tok.j !== j) {
      tok.nr = nr; tok.i = i; tok.j = j; tok.kolumny = kolumny; tok.krok = 0;
      q.n = 0;
    }
    // Do końca siewu płat nie istnieje: ani dla rysunku, ani dla okna.
    q.i = i; q.j = j; q.kolumny = kolumny;
    const bylo = q.bylo;
    const gotowy = siew(q, dane.array, o0, tok.krok++);
    if (!gotowy) { q.i = q.j = -1; q.wToku = true; return false; }
    q.wToku = false;
    tok.nr = -1;
    // Osobny zakres na płat: wspólny objąłby też to, co leży w buforze między nimi. Poza zasięgiem rysunku nikt nie wysyła bufora,
    // więc płat zasiany drugi raz poprawia swój czekający zakres, zamiast dopisywać nowy.
    if (q.n) {
      const czeka = dane.updateRanges.find(z => z.start === o0), ile = q.n * rekord * 4;
      if (czeka) czeka.count = Math.max(czeka.count, ile); else dane.addUpdateRange(o0, ile);
      dane.needsUpdate = true;
    }
    // Pusty płat w miejscu pustego niczego nie zmienia.
    if (bylo || q.n) okno.wersja++;
    q.bylo = q.n;
    return true;
  }

  /** Dosiewa płaty (od środka, w limicie czasu wspólnym dla roślin) i podaje ich położenie względem kamery. Zwraca: komplet, null — za wysoko. */
  function ustaw(lon, lat, h, tu) {
    // Za granią i za głęboką wodą las może stać w zasięgu wzroku, choć pod kamerą nic nie rośnie.
    if (h >= zasieg * siejOd || tu.h > pulap + zasieg * 0.5 || tu[0] < -950 - zasieg * 0.3) return null;
    const ruch = (tu.x - sx) ** 2 + (tu.y - sy) ** 2 + (tu.z - sz) ** 2;
    if (brak || !(ruch < bok * bok * 0.01)) {
      const skok = !(ruch < bok * bok * 9), puste = h < zasieg && (skok || brak > PLATY / 4), py = (lat / Math.PI + 0.5) * pasy;
      brak = 0; sx = tu.x; sy = tu.y; sz = tu.z;
      dlugosc = skok || Number.isNaN(dlugosc) ? lon : dlugosc + ((lon - dlugosc) % TAU + 1.5 * TAU) % TAU - TAU / 2;
      // Najpierw rozpoczęty płat, dopóki jest potrzebny. Inaczej w szybkim locie co klatkę zaczynałby się nowy i żaden by nie powstał.
      if (tok.nr >= 0) {
        const px = dlugosc / TAU * tok.kolumny, dx = Math.max(0, tok.indeks - px, px - tok.indeks - 1), dy = Math.max(0, tok.j - py, py - tok.j - 1);
        if (Math.abs(tok.indeks - Math.floor(px)) <= pol && Math.abs(tok.j - Math.floor(py)) <= pol && dx * dx + dy * dy <= zasieg2) {
          while (zegar.wolno(puste)) { zegar.plat(); if (krok(tok.nr, tok.i, tok.j, tok.kolumny)) break; }
        }
      }
      for (const { x, y } of kolejnosc) {
        const j = Math.floor(py) + y;
        if (j < 0 || j >= pasy) continue;
        const kolumny = kolumnyPasa(j);
        if (x < -Math.floor(kolumny / 2) || x >= Math.ceil(kolumny / 2)) continue;
        const px = dlugosc / TAU * kolumny, indeks = Math.floor(px) + x;
        const dx = Math.max(0, indeks - px, px - indeks - 1), dy = Math.max(0, j - py, py - j - 1);
        const nr = (j % bokOkna) * bokOkna + ((indeks % bokOkna) + bokOkna) % bokOkna, q = stan[nr];
        const i = ((indeks % kolumny) + kolumny) % kolumny;
        if (q.i === i && q.j === j) continue;
        if (dx * dx + dy * dy > zasieg2) continue;
        for (;;) {
          if (!zegar.wolno(puste)) { brak++; break; }
          zegar.plat();
          const gotowy = krok(nr, i, j, kolumny);
          tok.indeks = indeks;
          if (gotowy) break;
        }
      }
    }
    poloz(tu);
    return !brak;
  }
  /** Położenie płatów względem kamery, dla kernela. */
  function poloz(tu) {
    const a = platy.array;
    okno.rekordow = 0;
    if (odBliskich) {
      for (let k = 0; k < PLATY; k++) { const q = stan[k]; daleko[k] = (q.x - tu.x) ** 2 + (q.y - tu.y) ** 2 + (q.z - tu.z) ** 2; }
      // Między klatkami kolejność prawie się nie zmienia, więc proste wstawianie kończy się po jednym przejściu.
      for (let k = 1; k < PLATY; k++) {
        const nr = porzadek[k], d = daleko[nr];
        let m = k - 1;
        for (; m >= 0 && daleko[porzadek[m]] > d; m--) porzadek[m + 1] = porzadek[m];
        porzadek[m + 1] = nr;
      }
    }
    for (let k = 0; k < PLATY; k++) {
      const nr = odBliskich ? porzadek[k] : k, q = stan[nr], o = 4 * k, n = q.wToku ? 0 : q.n;
      okno.rekordow += n;
      // Płat, z którego kamera odleciała, zostaje w pamięci, ale leży poza zasięgiem rysunku.
      a[o] = q.x - tu.x; a[o + 1] = q.y - tu.y; a[o + 2] = q.z - tu.z; a[o + 3] = odBliskich ? n + NR_PLATU * nr : n;
    }
    platy.needsUpdate = true;
  }
  /** Ile pierwszych płatów z `platy` ma środek bliżej niż `r` metrów od kamery (tylko `odBliskich`). */
  function blizejNiz(r) { let k = 0; while (k < PLATY && daleko[porzadek[k]] < r * r) k++; return k; }
  const zaczety = (nr, i, j) => tok.nr === nr && tok.i === i && tok.j === j;
  const okno = { dane, platy, PLATY, LIMIT: limit, REKORD: rekord, ustaw, poloz, blizejNiz, krok, zaczety, stan, pasy, kolumnyPasa, rekordow: 0, wersja: 0 };
  return okno;
}
