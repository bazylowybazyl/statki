// CIEŃ WZGÓRZ OD NAJSILNIEJSZEGO WYBUCHU. Jedno światło walki ma mapę 128 × 128 wokół siebie: od jakiej wysokości w danym miejscu
// widać je nad grzbietami. Materiał (`walkaTSL.js`) czyta z niej cztery sąsiednie wartości. Reszta świateł cienia terenu nie rzuca.
//   krok(renderer, …) — procesor, raz na klatkę: które światło ma mapę, kiedy ją przeliczyć i z jaką wagą działa
//   kernele           — `grunt` (wysokość terenu tym samym wzorem, którym powstaje siatka planety) i `cien` (marsz ku światłu)
//   hak()             — dla `natezenieWalki` i `kierunkiWalki`: ile światła wzgórze przepuszcza
//
// UKŁAD MAPY: osie styczne z chwili liczenia (wschód, północ, góra) i początek w oku. Kamera jedzie dalej, a mapa zostaje w miejscu:
// klatka przelicza tylko jej początek względem siatki świateł, w double.
//
// AGENT: `wysokosc(xy)` liczy cały grunt planety, więc kernel ma koszt budowy jak jej wierzchołki. Rozgrzewa go `warm` na ekranie ładowania.
import * as T from 'three/webgpu';
import { Fn, If, Loop, clamp, dot, float, floor, fract, instanceIndex, int, length, max, min, mix, renderGroup, smoothstep, storage, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { GAS_LIGHT_OWNER_BASE } from '../../src/3d/gas/gasVolume.js';

export const BOK = 128;
const GRUPA = 64, KROKI = 30;
const ZRODLO = 22;                    // [m] promień kuli ognia: im dalej od grzbietu, tym szerszy brzeg cienia
const ZASIEG_MAPY = 0.74;             // połowa boku mapy / zasięg światła, dalej zostaje najwyżej 7% jego siły. Przy 0,62 cień wału krateru kończył się widoczną linią
const MIN_ZASIEG = 300, MIN_MOC = 0.8, GASNIE = 0.05;
const NAJSZYBCIEJ = 600;              // [m/s] szybsze światło to pocisk w locie. Prędkość, nie droga na klatkę: przy 240 kl/s pocisk mija 37 m
const RAZEM = [25, 90];               // [m] światła tak blisko siebie mają jedną mapę: do pierwszej liczby cały cień, od drugiej wcale
const PAMIETANYCH = 48;               // świateł pamiętanych do następnej klatki
const ZABUDOWA = 400;                 // [m] ile nad najwyższy szczyt planety mogą wystawać budynki i drzewa
const WEJSCIE = 0.08, WYJSCIE = 0.05; // [s] waga cienia; błysk świeży (do 20 ms) dostaje go od razu, bo nikt go bez cienia nie widział
const CO_ILE = 0.4;                   // [s] kamera się zbliża, a krater rośnie, więc mapa żywego światła odświeża się
const W_RUCHU = 0.05;                 // [s] najczęstsze przeliczanie mapy światła, które jedzie z okrętem
/** Ile światła zostaje w cieniu wzgórza: odbicie od oświetlonych stoków dookoła. */
export const ZOSTAJE = 0.14;

/**
 * `wysokosc(xy)` — TSL: wysokość gruntu [m] w osiach stycznych pod okiem, `xy` w metrach od punktu pod okiem. `R` — promień planety,
 * `szczyt` — jej najwyższe miejsce nad nim [m]; bez nich każde światło uchodzi za takie, które sięga gruntu.
 */
export function cienWzgorz(wysokosc, { R = Infinity, szczyt = Infinity } = {}) {
  const u4 = n => uniform(new T.Vector4(0, 0, 0, 0)).setName(n).setGroup(renderGroup), u3 = n => uniform(new T.Vector3()).setName(n).setGroup(renderGroup);
  const S = { poz: u4('wzgorzaSwiatlo'), O: u4('wzgorzaPoczatek'), E: u3('wzgorzaE'), N: u3('wzgorzaN'), Z: u3('wzgorzaZ') };
  // Światło w układzie mapy (xyz) i połowa boku [m] z chwili liczenia.
  const L = uniform(new T.Vector4(0, 0, 0, 1));
  const teren = new T.StorageBufferAttribute(new Float32Array(BOK * BOK), 1), mapa = new T.StorageBufferAttribute(new Float32Array(2 * BOK * BOK), 2);
  const zapisTerenu = storage(teren, 'float', BOK * BOK).setName('wzgorzaTeren'), H = storage(teren, 'float', BOK * BOK).toReadOnly().setName('wzgorzaTeren');
  const zapisMapy = storage(mapa, 'vec2', BOK * BOK).setName('wzgorzaMapa'), M = storage(mapa, 'vec2', BOK * BOK).toReadOnly().setName('wzgorzaMapa');
  const teksel = () => vec2(int(instanceIndex).mod(int(BOK)), int(instanceIndex).div(int(BOK))).add(0.5).div(BOK).sub(0.5).mul(2).mul(L.w).add(L.xy);
  /** Cztery wartości wokół punktu `q` [teksele] i ich wagi. */
  const dwuliniowo = (bufor, q) => {
    const a = clamp(q.sub(0.5), 0, BOK - 1.001).toVar(), i = floor(a).toVar(), f = fract(a).toVar();
    const w = (x, y) => bufor.element(int(i.x).add(x).add(int(i.y).add(y).mul(BOK)));
    return mix(mix(w(0, 0), w(1, 0), f.x), mix(w(0, 1), w(1, 1), f.x), f.y);
  };

  const grunt = Fn(() => { zapisTerenu.element(instanceIndex).assign(wysokosc(teksel().toVar())); })().compute(BOK * BOK, [GRUPA]).setName('wzgorza_grunt');
  /** x — najniższa wysokość [m w osi mapy], z której widać światło, y — szerokość półcienia [m]. */
  const cien = Fn(() => {
    const P = teksel().toVar(), h0 = H.element(instanceIndex).toVar(), doL = L.xy.sub(P).toVar(), D = max(length(doL), 1).toVar();
    // Światło poniżej gruntu z mapy (wybuch w świeżym kraterze, płytko zakopany błysk) świeci z jego powierzchni, a nie spod ziemi.
    const Lz = max(L.z, dwuliniowo(H, vec2(BOK / 2)).add(3)).toVar();
    const krok = L.w.mul(2 / BOK).toVar(), prog = float(-1e4).toVar(), gdzie = float(0).toVar();
    // Pierwsza próbka stoi półtora teksela dalej: bliższe zbocze pokazuje już normalna gruntu, a z mapy byłoby ziarnem.
    const od = krok.mul(1.5).toVar(), droga = max(0, D.sub(od)).toVar();
    If(droga.greaterThan(krok), () => {
      Loop({ start: int(0), end: int(KROKI), type: 'int', condition: '<', name: 'krokWzgorz' }, ({ krokWzgorz }) => {
        const m = od.add(droga.mul(float(krokWzgorz).add(0.5).div(KROKI))).toVar(), q = m.div(D).toVar();
        const h = dwuliniowo(H, P.add(doL.mul(q)).sub(L.xy).div(L.w).mul(0.5).add(0.5).mul(BOK)).toVar();
        // Wysokość w tym tekselu, z której promień do światła muska przeszkodę.
        const w = h.sub(h0).sub(Lz.sub(h0).mul(q)).div(max(float(1).sub(q), 0.02)).toVar();
        If(w.greaterThan(prog), () => { prog.assign(w); gdzie.assign(m); });
      });
    });
    const polcien = clamp(gdzie.mul(ZRODLO).div(max(D.sub(gdzie), 1)), krok.mul(0.12).add(2), 60);
    zapisMapy.element(instanceIndex).assign(vec2(h0.add(prog), polcien));
  })().compute(BOK * BOK, [GRUPA]).setName('wzgorza_cien');
  const kernele = [grunt, cien], PELNE = [BOK * BOK / GRUPA, 1, 1], PUSTE = [0, 1, 1];
  const ustawGrupy = n => { grunt.count = n; cien.count = n; };

  // ---- procesor ----
  // Światło z mapą: `m*` i `wys` — z chwili liczenia, `polowa` — pół boku mapy [m].
  const s = { czynne: false, gotowe: false, x: 0, y: 0, z: 0, mx: 0, my: 0, mz: 0, zasieg: 0, sila: 0, polowa: 0, odMapy: 0, wys: 0, waga: 0 };
  // Światła poprzedniej klatki: które stoją i od kiedy świecą.
  const spis = () => ({ n: 0, x: new Float64Array(PAMIETANYCH), y: new Float64Array(PAMIETANYCH), z: new Float64Array(PAMIETANYCH), wiek: new Float32Array(PAMIETANYCH), klatek: new Uint32Array(PAMIETANYCH) });
  let dawne = spis(), teraz = spis(), byloOko = false, dox = 0, doy = 0, doz = 0;
  const okoPrzed = { x: 0, y: 0, z: 0 }, O = { x: 0, y: 0, z: 0 }, d = new T.Vector3(), licznik = { map: 0 };
  const rzucaCien = (A, o) => A[o + 3] >= MIN_ZASIEG && A[o + 11] <= -1.5 && !(A[o + 15] >= 0.5 && A[o + 15] < GAS_LIGHT_OWNER_BASE - 0.5);
  const mocSwiatla = (A, o) => Math.max(A[o + 4], A[o + 5], A[o + 6]);
  const zgas = () => { s.czynne = s.gotowe = byloOko = false; dawne.n = 0; s.waga = 0; S.poz.value.w = 0; };
  const norma = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  /** Droga od poprzedniej klatki: w świecie (wybuch) albo względem oka (błysk na okręcie, za którym leci kamera). */
  const droga = (x, y, z) => Math.min(norma(x, y, z), norma(x - dox, y - doy, z - doz));
  /** Światło `i` zostaje przy mapie. Zasięg i siła biorą się z całej grupy w jednym miejscu: receptury zapalają parami jasny błysk i żar. */
  function przypisz(siatka, i) {
    const A = siatka.lights, o = 16 * i;
    s.x = A[o] + siatka.originX; s.y = A[o + 1] + siatka.originY; s.z = A[o + 2]; s.zasieg = s.sila = 0;
    for (let k = 0; k < siatka.count; k++) {
      const q = 16 * k, moc = mocSwiatla(A, q);
      if (moc < GASNIE || !rzucaCien(A, q) || norma(A[q] - A[o], A[q + 1] - A[o + 1], A[q + 2] - A[o + 2]) > RAZEM[0]) continue;
      s.zasieg = Math.max(s.zasieg, A[q + 3]); s.sila = Math.max(s.sila, moc * A[q + 3] * A[q + 3]);
    }
    S.poz.value.set(A[o], A[o + 1], A[o + 2], 0);
  }
  /**
   * Raz na klatkę po zbudowaniu siatki świateł. `oko` — położenie oka w scenie, `wys` — oko nad początkiem osi stycznych [m],
   * `E, N, Z` — te osie w scenie, `dt` [s], `baza` — początek osi nad promieniem planety [m]. Zwraca true, gdy policzyła się mapa.
   */
  function krok(renderer, siatka, oko, wys, E, N, Z, dt, baza = 0) {
    if (!siatka.count || wys > 30000) { zgas(); return false; }
    const t = Math.min(0.05, Math.max(0.004, dt || 0)), skok = NAJSZYBCIEJ * Math.min(0.1, Math.max(0.004, dt || 0)) + 2, A = siatka.lights;
    // Początek osi stycznych to punkt pod okiem: w nich stoi `lok` materiałów i wynik `wysokosc`.
    const ox = oko.x - Z.x * wys, oy = oko.y - Z.y * wys, oz = oko.z - Z.z * wys;
    dox = byloOko ? oko.x - okoPrzed.x : 0; doy = byloOko ? oko.y - okoPrzed.y : 0; doz = byloOko ? oko.z - okoPrzed.z : 0;
    byloOko = true; okoPrzed.x = oko.x; okoPrzed.y = oko.y; okoPrzed.z = oko.z;
    let swoje = -1, blisko = skok, naj = -1, najSila = 0, najWiek = 0, najKlatek = 0;
    teraz.n = 0;
    for (let i = 0; i < siatka.count; i++) {
      const o = 16 * i, moc = mocSwiatla(A, o);
      if (moc < GASNIE || !rzucaCien(A, o)) continue;
      const x = A[o] + siatka.originX, y = A[o + 1] + siatka.originY, z = A[o + 2], sila = moc * A[o + 3] * A[o + 3];
      if (s.czynne) {
        const r = droga(x - s.x, y - s.y, z - s.z);
        if (r < blisko) { blisko = r; swoje = i; }
      }
      if (moc < MIN_MOC || teraz.n >= PAMIETANYCH) continue;
      // Światło wysoko nad planetą nie sięga gruntu, a zabierałoby mapę błyskowi przy ziemi.
      const px = x - ox, py = y - oy, pz = z - oz, wGore = px * Z.x + py * Z.y + pz * Z.z;
      if (wGore + Math.max(0, px * px + py * py + pz * pz - wGore * wGore) / (2 * R) + baza - A[o + 3] > szczyt + ZABUDOWA) continue;
      // Stoi to, co w poprzedniej klatce było obok. Pocisk w locie jest za każdym razem gdzie indziej, więc cienia nie dostaje.
      let przed = -1, najblizej = skok;
      for (let k = 0; k < dawne.n; k++) { const r = droga(x - dawne.x[k], y - dawne.y[k], z - dawne.z[k]); if (r < najblizej) { najblizej = r; przed = k; } }
      const n = teraz.n++, wiek = (przed < 0 ? 0 : dawne.wiek[przed]) + t, klatek = (przed < 0 ? 0 : dawne.klatek[przed]) + 1;
      teraz.x[n] = x; teraz.y[n] = y; teraz.z[n] = z; teraz.wiek[n] = wiek; teraz.klatek[n] = klatek;
      if (przed >= 0 && sila > najSila) { najSila = sila; naj = i; najWiek = wiek; najKlatek = klatek; }
    }
    const zamiana = dawne; dawne = teraz; teraz = zamiana;
    if (swoje >= 0) przypisz(siatka, swoje); else if (s.czynne) { s.czynne = s.gotowe = false; s.waga = 0; }
    let ustepuje = false, swieze = false;
    const o = 16 * naj;
    if (naj >= 0 && (!s.czynne || najSila > 1.5 * s.sila && norma(A[o] + siatka.originX - s.x, A[o + 1] + siatka.originY - s.y, A[o + 2] - s.z) > RAZEM[0])) {
      if (s.czynne && s.waga > 0) ustepuje = true;
      else {
        s.czynne = swieze = true; s.gotowe = false; przypisz(siatka, naj);
        // Nowy błysk dostaje cień od razu, bo nikt go bez cienia nie widział. Świecący od dawna ściemnia zbocza stopniowo.
        s.waga = najKlatek <= 2 ? 1 : Math.max(0, 1 - (najWiek - 0.02) / WEJSCIE);
      }
    }
    if (!s.czynne) { S.poz.value.w = 0; return false; }

    s.odMapy += t;
    const ruch = Math.max(Math.abs(s.x - s.mx), Math.abs(s.y - s.my), Math.abs(s.z - s.mz));
    const licz = !s.gotowe || ruch > 3 * s.polowa / BOK && s.odMapy > W_RUCHU || s.odMapy > CO_ILE || Math.abs(wys - s.wys) > 0.3 * s.wys;
    if (licz) {
      O.x = ox; O.y = oy; O.z = oz;
      S.E.value.copy(E); S.N.value.copy(N); S.Z.value.copy(Z);
      s.gotowe = true; s.odMapy = 0; s.wys = wys; s.mx = s.x; s.my = s.y; s.mz = s.z; s.polowa = ZASIEG_MAPY * s.zasieg;
      d.set(s.x - O.x, s.y - O.y, s.z - O.z);
      L.value.set(d.dot(E), d.dot(N), d.dot(Z), s.polowa);
      ustawGrupy(PELNE); renderer.compute(kernele); licznik.map++;
    }
    if (ustepuje) s.waga = Math.max(0, s.waga - t / WYJSCIE); else if (!swieze) s.waga = Math.min(1, s.waga + t / WEJSCIE);
    S.O.value.set(O.x - siatka.originX, O.y - siatka.originY, O.z, s.waga);
    S.poz.value.w = s.waga > 0 ? s.zasieg : 0;
    return licz;
  }

  /** Człon dla `natezenieWalki` i `kierunkiWalki`: `start` czyta mapę raz na punkt, `przez` mówi, ile dochodzi z danego światła. */
  const hak = () => {
    let zabrane;
    return {
      start(punkt) {
        zabrane = float(0).toVar();
        zabrane.assign(0);
        If(length(S.poz.xyz.sub(punkt)).lessThan(S.poz.w), () => {
          const p = punkt.sub(S.O.xyz).toVar(), q = vec2(dot(p, S.E), dot(p, S.N)).sub(L.xy).div(L.w).toVar();
          const brzeg = max(q.x.abs(), q.y.abs()).oneMinus().toVar();
          If(brzeg.greaterThan(0), () => {
            const c = dwuliniowo(M, q.mul(0.5).add(0.5).mul(BOK)).toVar();
            const widac = smoothstep(c.y.negate(), c.y, dot(p, S.Z).sub(c.x).add(c.y.mul(0.4)));
            zabrane.assign(widac.oneMinus().mul(min(brzeg.mul(5), 1)).mul(S.O.w).mul(1 - ZOSTAJE));
          });
        });
      },
      /** Mapa jest liczona ze środka grupy, więc światło stojące obok zasłania to samo wzgórze, a dalsze coraz mniej. Bez pierwiastka: liczy to każdy wierzchołek liścia. */
      przez(poz) { const od = poz.sub(S.poz.xyz).toVar(); return zabrane.mul(clamp(dot(od, od).mul(-1 / (RAZEM[1] ** 2 - RAZEM[0] ** 2)).add(RAZEM[1] ** 2 / (RAZEM[1] ** 2 - RAZEM[0] ** 2)), 0, 1)).oneMinus(); }
    };
  };
  return { kernele, krok, hak, zgas, stan: s, licznik, L, S, teren, mapa,
    warm(renderer) { ustawGrupy(PUSTE); renderer.compute(kernele); } };
}
