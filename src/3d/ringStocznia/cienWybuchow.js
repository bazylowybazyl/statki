// CIEŃ WYBUCHÓW NA MIEŚCIE RINGU 21. Cztery najsilniejsze światła walki dostają własną mapę w układzie planu: jak wysoko nad gruntem
// sięga cień zabudowy w każdym miejscu wokół światła. Materiał (`swiatloRingu.js: walka`) czyta z niej jedną próbkę na światło.
//   wybuchy.krok(…)          — procesor, raz na klatkę: które światła mają mapę, którą przeliczyć i z jaką wagą działa
//   kernele                  — `miejsce` (światło → plan), `promien` (z każdego teksela do światła) i `mapa` (brzeg cienia bez schodków)
//   wybuchy.odczyt(k, …)     — w materiale: ile mapa wie o punkcie i czy punkt widzi światło, 0…1
// Ten sam promień liczony w pikselu kosztował 1,3–1,6 ms (RTX 5080, 2560 × 1440, 2026-12-22): miasto to kilka milionów pikseli,
// a mapa ma 200 tysięcy tekseli i zmienia się tylko ze światłem.
//
// AGENT: stałe planu (`G`) i `daneOkaPlanu` podaje `odbiciaRingu.js`, żeby ten moduł nie importował kolejnych plików `src/game`.
import * as T from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, clamp, float, floor, instanceIndex, int, ivec2, length, max, min, mix, renderGroup, smoothstep, step, storage,
  texture, textureStore, uniform, uvec2, vec2, vec4
} from 'three/tsl';
import { GAS_LIGHT_OWNER_BASE } from '../gas/gasVolume.js';
import { wysokoscDachu } from './cienDzielnicy.js';
import { miejscePlanu } from './miejscePlanu.js';

export const MIEJSC = 4;              // świateł z mapą naraz
const BOK = 448, GRUPA = 128;
const KROKI = 96;                     // przy połowie tylu co trzeci zasłonięty dach świecił: promień nie dochodził do światła
const ZRODLO = 14;                    // [m] promień kuli ognia: brzeg cienia jest ostry przy ścianie i mięknie z odległością od niej
const NA_KLATKE = 1;                  // map przeliczanych w klatce
const ZASIEG_MAPY = .62;              // połowa boku mapy / zasięg światła: dalej zostaje najwyżej 15% jego siły i stożek nieba
const MIN_ZASIEG = 300, MIN_MOC = .8; // słabsze światła nie dostają mapy: najlżejsze działo ma moc 1, lampa pod kadłubem gracza .5
const OSTRO = .25;                    // najwęższe przejście na brzegu cienia, w częściach rozmycia (ok. 7 m); przy połowie tego widać schodki planu
const GASNIE = .05;                   // światło z mapą trzyma ją do końca: bez niej gasnący błysk rozjaśniałby miejsca w cieniu
const TO_SAMO = 90;                   // [m] tyle światło może się przesunąć między klatkami
const CO_KLATEK = 3;                  // najczęstsze odświeżanie mapy światła w ruchu
const SPOZNIONA = 60;                 // [m] o tyle światło odjechało od swojej mapy: czeka w kolejce razem z nowymi
const WEJSCIE = .08, WYJSCIE = .05;   // [s] waga mapy; światło świeże (do 20 ms) dostaje cień od razu, bo nikt go bez cienia nie widział
const PAMIETANYCH = 96;               // świateł bez mapy pamiętanych do następnej klatki

/** Co ile tekseli mapy (pół boku `polowa` [m]) stoją próbki rozmycia brzegu. Plan ma schodki po 9 m, więc próbki sięgają ok. 10 m
 *  w każdą stronę bez względu na zasięg światła. */
export const krokRozmycia = (polowa) => Math.max(1, Math.min(3, Math.round(5 * BOK / (2 * polowa))));

/** Najwyższe dachy kwadratów 18 m i większych, każdy z marginesem jednego teksela planu (9 m). Bez marginesu promień
 *  przeskakiwałby kwadrat, w który sięga już rozmyty brzeg sąsiedniego domu, i cień miałby zęby. */
export function dachyZMarginesem({ data, width: X, height: Y }, poziomow) {
  const w = X >> 1, h = Y >> 1, c = new Uint8Array(w * h), rzad = new Uint8Array(X + 3);
  for (let j = 0; j < h; j++) {
    const a = X * Math.max(0, 2 * j - 1), b = X * 2 * j, d = b + X, e = X * Math.min(Y - 1, 2 * j + 2);
    for (let i = 0; i < X; i++) { const p = Math.max(data[a + i], data[b + i]), q = Math.max(data[d + i], data[e + i]); rzad[i + 1] = p > q ? p : q; }
    rzad[0] = rzad[X]; rzad[X + 1] = rzad[1];
    for (let i = 0, o = j * w; i < w; i++) { const k = 2 * i, p = Math.max(rzad[k], rzad[k + 1]), q = Math.max(rzad[k + 2], rzad[k + 3]); c[o + i] = p > q ? p : q; }
  }
  const poziomy = [{ data: c, width: w, height: h }];
  while (poziomy.length < poziomow) {
    const z = poziomy[poziomy.length - 1], sz = z.width >> 1, wys = z.height >> 1, m = new Uint8Array(sz * wys);
    for (let y = 0; y < wys; y++) for (let x = 0; x < sz; x++) { const o = 2 * (2 * y * sz + x), g = o + z.width; m[y * sz + x] = Math.max(z.data[o], z.data[o + 1], z.data[g], z.data[g + 1]); }
    poziomy.push({ data: m, width: sz, height: wys });
  }
  return poziomy;
}

/** `mapa` — plan miasta, `dachy` — tekstura z `dachyZMarginesem`, `zMiasta(x, y, z)` — odległość punktu [m, od środka ringu] od miasta. */
export function cienWybuchow({ mapa, dachy, G, zMiasta }) {
  const atlas = new T.StorageTexture(2 * BOK, 2 * BOK);
  atlas.name = 'Terra Nova / cień wybuchów'; atlas.type = T.HalfFloatType; atlas.format = T.RGBAFormat;
  atlas.minFilter = atlas.magFilter = T.LinearFilter; atlas.generateMipmaps = false;
  // Miejsce światła w planie (s, t, wysokość, zgięcie) z chwili liczenia mapy: światło w ruchu mija ją najwyżej o kilka metrów.
  const srodki = new T.StorageBufferAttribute(new Float32Array(4 * MIEJSC), 4);
  const zapis = storage(srodki, 'vec4', MIEJSC).setName('ring21WybuchySrodki'), srodek = storage(srodki, 'vec4', MIEJSC).toReadOnly().setName('ring21WybuchySrodki');
  // Miejsce w siatce świateł i zasięg (0 — bez mapy), barwa i pół boku mapy.
  const u4 = (n, k) => uniform(new T.Vector4(0, 0, 0, 0)).setName(n + k).setGroup(renderGroup);
  const dane = Array.from({ length: MIEJSC }, (_, k) => ({ poz: u4('ring21WybuchPoz', k), barwa: u4('ring21WybuchBarwa', k) }));
  const surowe = storage(new T.StorageBufferAttribute(new Float32Array(4 * BOK * BOK), 4), 'vec4', BOK * BOK).setName('ring21WybuchySurowe');
  const wagi = uniform(new T.Vector4(0, 0, 0, 0)).setName('ring21WybuchWagi').setGroup(renderGroup);
  const U = { nr: uniform(0, 'int'), co: uniform(1, 'int'), swiatlo: uniform(new T.Vector4(0, 0, 0, 0)) };

  const miejsce = Fn(() => { zapis.element(U.nr).assign(miejscePlanu(U.swiatlo.xyz)); })().compute(1).setName('ring21Wybuchy_miejsce');

  /** x — najniższa wysokość nad gruntem, z której widać światło, dla dachów, ścian i wiaduktów (bez domu, w którym stoi teksel);
   *  gdy promieniowi zabrakło kroków, −1 − wysokość: cień, który zdążył znaleźć, jest pewny, a wolna droga nie.
   *  y — widoczność z samego gruntu 0…1, z — szerokość półcienia na gruncie [m], w — teksel leży w obrysie domu. */
  const promien = Fn(() => {
    const H = texture(dachy, vec2(0)), M = texture(mapa, vec2(0)), K = G.KROK;
    const kol = int(instanceIndex).mod(int(BOK)).toVar(), rzad = int(instanceIndex).div(int(BOK)).toVar();
    const C = zapis.element(U.nr).toVar(), punkt = vec2(kol, rzad).add(.5).div(BOK).sub(.5).mul(2).mul(U.swiatlo.w).add(C.xy).toVar();
    const doSwiatla = C.xy.sub(punkt).toVar(), D = max(length(doSwiatla), .1).toVar(), d0 = doSwiatla.div(D).toVar();
    const d = d0.add(step(abs(d0), vec2(1e-5)).mul(2e-5)).toVar();   // marsz dzieli przez kierunek
    // Siatka marszu biegnie przez środki tekseli planu: wysokość dwuliniowa ma załamania właśnie na jej liniach, więc próbka na
    // każdej z nich trafia w krawędź dachu. Próbki w środku pól mijały ją i brzeg cienia miał zęby.
    const P0 = punkt.sub(K / 2).toVar();
    // Na łuku tarasu grunt opada pod prostą do światła: w połowie kilometra o 52 m. `grunt` — jego wysokość nad płaszczyzną
    // miasta, więc promień może zaczynać się i kończyć po obu stronach zagięcia.
    const krzywizna = max(0, C.w).mul(Math.PI / 2 / G.LUK).toVar();
    const grunt = (t) => { const q = clamp(t.sub(G.ZALOM), 0, G.LUK); return krzywizna.mul(q.mul(q).mul(.5).add(max(0, t.sub(G.ZALOM + G.LUK)).mul(G.LUK))); };
    const z0 = grunt(punkt.y).toVar(), wzrost = grunt(C.y).sub(z0).div(D).toVar();
    const obnizenie = (m) => max(0, z0.add(wzrost.mul(m)).sub(grunt(punkt.y.add(d.y.mul(m)))));
    const dach = (m) => {
      const a = M.sample(P0.add(d.mul(m)).add(K / 2).div(vec2(G.L, G.W))).level(min(1.4, m.div(600))).toVar();   // wybuch jest szeroki: cień mięknie z odległością
      return wysokoscDachu(a.a.mul(step(a.a, .085).mul(smoothstep(.25, .4, a.g)).oneMinus()));   // korony parków nie zasłaniają
    };
    /** Skąd widać światło nad przeszkodą `h`, stojącą `m` metrów od teksela. */
    const prog = (h, m) => { const q = min(m.div(D), .999); return h.sub(C.z.mul(q)).div(q.oneMinus()); };
    const ix = int(floor(P0.x.div(K))).toVar(), iy = int(floor(P0.y.div(K))).toVar(), lv = int(0).toVar(), px = int(step(0, d.x)).toVar(), py = int(step(0, d.y)).toVar();
    const od = float(0).toVar();
    // Punkt przed brzegiem siatki (pierwsze pół teksela miasta, promenada nad kanałem) rusza z jej skraju: dotąd nic nie stoi.
    If(P0.y.lessThan(0).and(d.y.greaterThan(0)), () => {
      od.assign(min(P0.y.negate().div(d.y), D)); ix.assign(int(floor(P0.x.add(d.x.mul(od)).div(K)))); iy.assign(int(0));
    });
    const wysoko = float(0).toVar(), nisko = float(0).toVar(), przeszkoda = float(0).toVar(), start = dach(float(0)).toVar(), przed = float(0).toVar();
    // Plan zna obrys i najwyższy dach. Taras domu, cofnięta ściana i nadbudówka leżą w tej bryle, więc promień najpierw z niej
    // wychodzi. Grunt leży w niej przy ścianie, bo obrys jest rozmyty, a wieże bywają od niego węższe. Własny dom zasłania go, gdy
    // dach nad promieniem rośnie albo gdy po kilkudziesięciu metrach promień wciąż jest pod nim (dziedziniec). Bryłę dachu kończy
    // też wyższy dom, który do niej przylega.
    const wBryle = step(3, start).toVar(), podDachem = step(.3, start).toVar();
    przed.assign(start);
    Loop({ start: int(0), end: int(KROKI), type: 'int', condition: '<', name: 'krokCienia' }, () => {
      If(od.greaterThanEqual(D).or(iy.lessThan(0)).or(iy.greaterThanEqual(G.MY)).or(min(wysoko, nisko).greaterThan(900)), () => { Break(); });
      const bok = int(1).shiftLeft(lv).toVar(), kx = ix.shiftRight(lv).toVar(), ky = iy.shiftRight(lv).toVar(), nizej = float(0).toVar();
      const kr = vec2(kx.add(px).mul(bok), ky.add(py).mul(bok)).mul(K).sub(P0).div(d).toVar(), te = min(min(kr.x, kr.y), D).toVar();
      If(lv.greaterThan(int(0)), () => {
        const h = wysokoscDachu(H.load(ivec2(kx.bitAnd(int(G.MX).shiftRight(lv).sub(1)), ky)).level(lv.sub(1)).r).toVar();
        nizej.assign(step(min(wysoko, nisko).add(.3), max(prog(h, od), prog(h, te))));
      }).Else(() => {
        const teraz = dach(te).toVar(), c = clamp(prog(teraz.sub(obnizenie(te)), te), 0, 1000).toVar();
        wBryle.mulAssign(step(start.mul(.4), teraz).mul(step(teraz, start.add(6)))); podDachem.mulAssign(step(teraz, przed.add(.5)).mul(step(.3, teraz))); przed.assign(teraz);
        wysoko.assign(max(wysoko, c.mul(wBryle.oneMinus())));
        const cg = c.mul(max(podDachem.oneMinus(), smoothstep(18, 45, te))).toVar();
        If(cg.greaterThan(nisko), () => { nisko.assign(cg); przeszkoda.assign(te); });
      });
      If(nizej.greaterThan(.5), () => { lv.subAssign(1); }).Else(() => {
        const kraw = int(0).toVar(), k1 = int(0).toVar();
        od.assign(te);
        If(kr.x.lessThan(kr.y), () => {
          k1.assign(ky.mul(bok)); kraw.assign(kx.add(px).mul(bok)); ix.assign(kraw.sub(int(1).sub(px)));
          iy.assign(clamp(int(floor(P0.y.add(d.y.mul(te)).div(K))), k1, k1.add(bok).sub(1)));
        }).Else(() => {
          k1.assign(kx.mul(bok)); kraw.assign(ky.add(py).mul(bok)); iy.assign(kraw.sub(int(1).sub(py)));
          ix.assign(clamp(int(floor(P0.x.add(d.x.mul(te)).div(K))), k1, k1.add(bok).sub(1)));
        });
        If(lv.lessThan(int(G.POZIOMY - 1)).and(kraw.bitAnd(bok.mul(2).sub(1)).equal(int(0))), () => { lv.addAssign(1); });
      });
    });
    If(od.lessThan(D).and(iy.greaterThanEqual(0)).and(iy.lessThan(G.MY)).and(min(wysoko, nisko).lessThanEqual(900)), () => { wysoko.assign(wysoko.add(1).negate()); });
    const polcien = przeszkoda.mul(ZRODLO).div(max(D.sub(przeszkoda), 1)).toVar();
    surowe.element(instanceIndex).assign(vec4(wysoko, smoothstep(.8, clamp(polcien, 2, 4.5).add(.8), nisko).oneMinus(), polcien, step(3, start)));
  })().compute(0, [GRUPA]).setName('ring21Wybuchy_promien');
  /** Widoczność z gruntu jest prawie zero-jedynkowa i ma schodki planu (9 m) i mapy (3–12 m). Rozmycie je zaokrągla, a materiał
   *  wyostrza wynik wokół połowy: `a` — pół szerokości przejścia, małe przy ścianie. Teksele w obrysie domu nie widzą własnych
   *  ścian, więc na sąsiadów spoza obrysu nie wpływają, inaczej światło wyciekałoby spod domu. */
  const zapisMapy = Fn(() => {
    const kol = int(instanceIndex).mod(int(BOK)).toVar(), rzad = int(instanceIndex).div(int(BOK)).toVar(), grunt = float(0).toVar(), pewne = float(0).toVar(), waga = float(0).toVar(), ciemne = float(0).toVar(), polcien = float(0).toVar();
    const B = [1, 4, 6, 4, 1], tu = surowe.element(instanceIndex).toVar(), pozaObrysem = tu.w.oneMinus();
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const x = clamp(kol.add(U.co.mul(i)), int(0), int(BOK - 1)), y = clamp(rzad.add(U.co.mul(j)), int(0), int(BOK - 1));
      const v = surowe.element(y.mul(BOK).add(x)).toVar();
      const w = v.w.mul(pozaObrysem).oneMinus().mul(B[i + 2] * B[j + 2]).toVar(), c = w.mul(v.y.oneMinus()).toVar();
      waga.addAssign(w); grunt.addAssign(v.y.mul(w)); pewne.addAssign(step(0, v.x).mul(w)); ciemne.addAssign(c); polcien.addAssign(c.mul(v.z));
    }
    const wysoko = tu.x, metry = U.swiatlo.w.mul(2 / BOK).mul(float(U.co)).mul(5);
    const brzeg = clamp(polcien.div(max(ciemne, 1e-3)).div(metry), OSTRO, .5);
    textureStore(atlas, uvec2(kol.add(U.nr.bitAnd(int(1)).mul(BOK)), rzad.add(U.nr.shiftRight(int(1)).mul(BOK))), vec4(max(wysoko, wysoko.add(1).negate()), grunt.div(waga), pewne.div(waga), brzeg));
  })().compute(0, [GRUPA]).setName('ring21Wybuchy_mapa');
  const kernele = [miejsce, promien, zapisMapy], PELNA = [BOK * BOK / GRUPA, 1, 1], RAZ = [1, 1, 1], PUSTA = [0, 1, 1];

  // ---- procesor ---- Miejsca trzymają światło między klatkami, bo błysk gaśnie i drży, a jego mapa zostaje ta sama.
  const okoSceny = { x: 0, y: 0, z: 0, jest: false };
  const stan = Array.from({ length: MIEJSC }, () => ({ czynne: false, gotowe: false, x: 0, y: 0, z: 0, zasieg: 0, sila: 0, mx: 0, my: 0, mz: 0, polowa: 0, klatka: 0, od: 0, wiek: 0, waga: 0, ustepuje: false }));
  // Do każdego miejsca cztery najbliższe światła (więcej nie trzeba: pozostałe miejsca zabiorą najwyżej trzy) i ich odległości.
  const bliskie = new Int32Array(MIEJSC * MIEJSC), odleglosci = new Float64Array(MIEJSC * MIEJSC), wzieta = new Int32Array(MIEJSC);
  const kandydat = new Int32Array(MIEJSC), sila = new Float64Array(MIEJSC);
  let widziane = new Float64Array(3 * PAMIETANYCH), teraz = new Float64Array(3 * PAMIETANYCH), ileWidzianych = 0, klatka = 0;
  const licznik = { map: 0 };
  function zgas() { for (let k = 0; k < MIEJSC; k++) { const s = stan[k]; s.czynne = s.gotowe = s.ustepuje = false; s.waga = 0; dane[k].poz.value.w = 0; } wagi.value.set(0, 0, 0, 0); ileWidzianych = 0; }
  // Reflektory i lampy okrętów zostają przy stożku nieba: jest ich kilkadziesiąt i świecą cały czas.
  const rzucaCien = (L, o) => L[o + 3] >= MIN_ZASIEG && L[o + 11] <= -1.5 && !(L[o + 15] >= .5 && L[o + 15] < GAS_LIGHT_OWNER_BASE - .5);
  const mocSwiatla = (L, o) => Math.max(L[o + 4], L[o + 5], L[o + 6]);
  function przypisz(k, siatka, i) {
    const s = stan[k], L = siatka.lights, o = 16 * i, g = siatka.gain.value;
    s.x = L[o] + siatka.originX; s.y = L[o + 1] + siatka.originY; s.z = L[o + 2]; s.zasieg = L[o + 3]; s.sila = mocSwiatla(L, o) * L[o + 3] * L[o + 3];
    dane[k].poz.value.set(L[o], L[o + 1], L[o + 2], 0); dane[k].barwa.value.set(L[o + 4] * g, L[o + 5] * g, L[o + 6] * g, s.polowa);
  }
  /** Które światła klatki mają miejsce na mapę. `x, y` — środek ringu w scenie. */
  function wybierz(siatka, x, y, dt) {
    klatka++;
    const L = siatka.lights, ox = siatka.originX, oy = siatka.originY;
    // 1. Światła z mapą poznaje się po położeniu, od najbliższej pary: silniejszy błysk tuż obok nie przejmuje cudzej mapy.
    odleglosci.fill(TO_SAMO); bliskie.fill(-1); wzieta.fill(-1);
    for (let i = 0; i < siatka.count; i++) {
      const o = 16 * i;
      if (!rzucaCien(L, o) || mocSwiatla(L, o) < GASNIE) continue;
      for (let j = 0; j < MIEJSC; j++) {
        const s = stan[j];
        if (!s.czynne) continue;
        const r = Math.abs(s.x - L[o] - ox) + Math.abs(s.y - L[o + 1] - oy) + Math.abs(s.z - L[o + 2]), a = MIEJSC * j;
        let k = MIEJSC - 1;
        if (r >= odleglosci[a + k]) continue;
        for (; k > 0 && r < odleglosci[a + k - 1]; k--) { odleglosci[a + k] = odleglosci[a + k - 1]; bliskie[a + k] = bliskie[a + k - 1]; }
        odleglosci[a + k] = r; bliskie[a + k] = i;
      }
    }
    for (let n = 0; n < MIEJSC; n++) {
      let j = -1, i = -1, naj = TO_SAMO;
      for (let q = 0; q < MIEJSC * MIEJSC; q++) {
        const m = (q / MIEJSC) | 0, l = bliskie[q];
        if (l < 0 || odleglosci[q] >= naj || wzieta[m] >= 0 || wzieta.includes(l)) continue;
        naj = odleglosci[q]; j = m; i = l;
      }
      if (j < 0) break;
      wzieta[j] = i;
    }
    for (let j = 0; j < MIEJSC; j++) {
      const s = stan[j];
      s.ustepuje = false; s.wiek += dt;
      if (wzieta[j] >= 0) przypisz(j, siatka, wzieta[j]); else { s.czynne = s.gotowe = false; s.waga = 0; }
    }
    // 2. Najsilniejsze z pozostałych, które w poprzedniej klatce stały obok. Pocisk w locie jest co klatkę gdzie indziej, więc
    // zostaje przy stożku nieba: jego mapa byłaby zawsze spóźniona, a zabierałaby kolejkę wybuchom.
    sila.fill(0); kandydat.fill(-1);
    let n = 0;
    for (let i = 0; i < siatka.count; i++) {
      const o = 16 * i;
      if (!rzucaCien(L, o) || mocSwiatla(L, o) < MIN_MOC || wzieta.includes(i)) continue;
      const sx = L[o] + ox, sy = L[o + 1] + oy, sz = L[o + 2], m = mocSwiatla(L, o) * L[o + 3] * L[o + 3];
      if (n < PAMIETANYCH) { teraz[3 * n] = sx; teraz[3 * n + 1] = sy; teraz[3 * n++ + 2] = sz; }
      if (m <= sila[MIEJSC - 1]) continue;
      let stalo = false;
      for (let q = 0; q < ileWidzianych && !stalo; q++) stalo = Math.abs(widziane[3 * q] - sx) + Math.abs(widziane[3 * q + 1] - sy) + Math.abs(widziane[3 * q + 2] - sz) < TO_SAMO;
      if (!stalo || zMiasta(sx - x, sy - y, sz) > L[o + 3]) continue;
      let k = MIEJSC - 1;
      for (; k > 0 && m > sila[k - 1]; k--) { sila[k] = sila[k - 1]; kandydat[k] = kandydat[k - 1]; }
      sila[k] = m; kandydat[k] = i;
    }
    const t = widziane; widziane = teraz; teraz = t; ileWidzianych = n;
    // 3. Wolne miejsca od razu. Zajęte oddaje światło półtora raza słabsze (dwa równe, które drżą, nie zamieniają się co klatkę),
    // ale dopiero gdy jego cień zgaśnie.
    for (let q = 0; q < MIEJSC && kandydat[q] >= 0; q++) {
      let k = -1, wolne = false;
      for (let j = 0; j < MIEJSC && !wolne; j++) {
        const s = stan[j];
        if (!s.czynne) { k = j; wolne = true; } else if (!s.ustepuje && 1.5 * s.sila < sila[q] && (k < 0 || s.sila < stan[k].sila)) k = j;
      }
      if (k < 0) break;
      const s = stan[k];
      if (!wolne && s.waga > 0) { s.ustepuje = true; continue; }
      s.czynne = true; s.gotowe = false; s.waga = 0; s.wiek = dt; s.od = klatka;
      przypisz(k, siatka, kandydat[q]);
    }
  }
  /** Mapy nowych świateł i te, od których światło wyraźnie odjechało, w jednej kolejce od najdawniej obsłużonej: salwa pocisków nie
   *  zatrzyma wybuchu, a seria błysków światła w ruchu. Za nimi reszta świateł w ruchu (ponad półtora teksela) i tych, które wyrosły
   *  ze swojej mapy. */
  function przelicz(renderer, dt) {
    for (let n = 0; n < NA_KLATKE; n++) {
      let k = -1, naj = Infinity;
      for (let j = 0; j < MIEJSC; j++) {
        const s = stan[j];
        if (!s.czynne || (s.gotowe && klatka - s.klatka < CO_KLATEK)) continue;
        const ruch = Math.max(Math.abs(s.x - s.mx), Math.abs(s.y - s.my), Math.abs(s.z - s.mz));
        if (s.gotowe && ruch <= 3 * s.polowa / BOK && ZASIEG_MAPY * s.zasieg <= 1.25 * s.polowa) continue;
        const kolej = !s.gotowe ? s.od - CO_KLATEK : ruch > Math.min(SPOZNIONA, .1 * s.polowa) ? s.klatka : s.klatka + 1e9;
        if (kolej < naj) { naj = kolej; k = j; }
      }
      if (k < 0) break;
      const s = stan[k];
      if (!s.gotowe) s.waga = Math.min(1, Math.max(0, 1 - (s.wiek - .02) / WEJSCIE));
      s.gotowe = true; s.klatka = klatka; s.mx = s.x; s.my = s.y; s.mz = s.z; s.polowa = ZASIEG_MAPY * s.zasieg;
      U.nr.value = k; U.co.value = krokRozmycia(s.polowa); U.swiatlo.value.set(s.x - okoSceny.x, s.y - okoSceny.y, s.z - okoSceny.z, s.polowa);
      miejsce.count = RAZ; promien.count = zapisMapy.count = PELNA; renderer.compute(kernele); licznik.map++;
    }
    for (let k = 0; k < MIEJSC; k++) {
      const s = stan[k];
      if (s.gotowe) s.waga = s.ustepuje ? Math.max(0, s.waga - dt / WYJSCIE) : Math.min(1, s.waga + dt / WEJSCIE);
      dane[k].poz.value.w = s.gotowe && s.waga > 0 ? s.zasieg : 0; dane[k].barwa.value.w = s.polowa; wagi.value.setComponent(k, s.waga);
    }
  }

  return {
    atlas, kernele, stan, U, dane, wagi, srodki, licznik, zgas,
    warm(renderer) { for (const k of kernele) k.count = PUSTA; renderer.compute(kernele); },
    /** Oko kamery renderu w scenie, to samo, z którym idzie `ustawPlanOka`. */
    oko(x, y, z) { okoSceny.x = x; okoSceny.y = y; okoSceny.z = z; okoSceny.jest = true; },
    /** `x, y` — środek ringu w scenie, `dt` [s]. Przy zatrzymanym zegarze waga mapy idzie dalej: cień ma dojść do końca. */
    krok(renderer, siatka, x, y, dt) {
      if (!okoSceny.jest || !siatka.count) return zgas();
      const d = Math.min(.05, Math.max(.004, dt || 0));
      wybierz(siatka, x, y, d); przelicz(renderer, d);
    },
    /** Światło numer k w materiale: { poz, zasieg, barwa }, zasięg 0 — miejsce wolne albo mapa jeszcze niepoliczona. */
    swiatlo: (k) => ({ poz: dane[k].poz.xyz, zasieg: dane[k].poz.w, barwa: dane[k].barwa.xyz }),
    /** Ile mapa k mówi o punkcie planu i czy punkt widzi światło: { ile, widac }, 0…1. `h` — wysokość nad gruntem. `ile` maleje na
     *  brzegu mapy, przy wchodzeniu i schodzeniu cienia i tam, gdzie promień nie doszedł do światła, a cienia nie znalazł. */
    odczyt(k, { s, t, h }) {
      const C = srodek.element(int(k)), polowa = dane[k].barwa.w, ds = s.sub(C.x).toVar();
      ds.subAssign(floor(ds.div(G.L).add(.5)).mul(G.L));
      const uv = vec2(ds, t.sub(C.y)).div(max(polowa, 1).mul(2)).add(.5).toVar(), brzeg = min(min(uv.x, uv.y), min(uv.x.oneMinus(), uv.y.oneMinus()));
      const v = texture(atlas, vec2(0)).sample(clamp(uv, .5 / BOK, 1 - .5 / BOK).add(vec2(k & 1, k >> 1)).mul(.5)).level(0).toVar();
      const widac = mix(smoothstep(v.a.oneMinus().sub(.5), v.a.add(.5), v.g), smoothstep(.5, 5, v.r.sub(h)).oneMinus(), smoothstep(2, 4, h)).toVar();
      return { ile: smoothstep(0, .06, brzeg).mul(max(v.b, widac.oneMinus())).mul(wagi['xyzw'[k]]), widac };
    },
    dispose() { atlas.dispose(); dachy.dispose(); for (const n of kernele) n.dispose(); }
  };
}
