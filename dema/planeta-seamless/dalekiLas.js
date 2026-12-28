// Las za zasięgiem obrazków drzew, liczony w pikselu gruntu. Korony stoją
// na kracie pni związanej z planetą i mają rozmiary oraz barwy buków
// z zestawu. Promień widzenia przechodzi przez kolejne kolumny kraty od
// strony oka. Nie powstaje żadna geometria ani praca po stronie procesora.
// Czas rośnie z liczbą obrotów pętli, warunki w jej wnętrzu go nie skracają.
import * as THREE from 'three/webgpu';
import {
  Break, Continue, If, Loop, abs, clamp, dot, exp, exp2, float, floor, int, length, log2, max, min, mix, normalize, pow, smoothstep, sqrt, step, uint,
  uniform, vec2, vec3, vec4
} from 'three/tsl';
import { barwaStanu, polmrok } from './gestyLas.js';
import { DALEKI_LAS } from './roslinnosc.js';

// Odstęp pni w zagajniku: płat 63 m niesie siatkę 4 × 4 buków.
export const KOMORKA = 15.75;
// Krata zawija się co 4096 komórek. Zagajnik to 4 × 4 komórki.
const OKRES = 4096;
// Korona buka przy skali 1 (manifest zestawu): środek, promień, pół wysokości.
const SRODEK = 9.9, PROMIEN = 5.9, POLOWA = 4.7;
const SKALA_MIN = 0.73, SKALA_ZMIANA = 0.71, SKALA_SR = SKALA_MIN + SKALA_ZMIANA / 2;
const SZCZYT = (SRODEK + POLOWA) * (SKALA_MIN + SKALA_ZMIANA);
// Średnia barwa liści w atlasie obrazków, liniowo.
const LISC = [0.110, 0.199, 0.027];
// Gęstość pni razy π · promień korony. Pomnożona przez drugą półoś rzutu
// korony na grunt daje oczekiwaną liczbę koron na drodze promienia.
const krycieKoron = komorka => Math.PI * PROMIEN * SKALA_SR ** 2 / komorka ** 2, KRYCIE = krycieKoron(KOMORKA);
const KOLUMNY = 8;
// Marsz zaczyna się pod wierzchołkami najwyższej ćwierci drzew. Wyżej
// promień prawie nigdy nie trafia w koronę.
const START = 17.5;
// Pierwszy obrazek znika na 0,69 zasięgu, ostatni na jego końcu.
const POCZATEK = 0.69;
export const POCZATEK_KORON = POCZATEK * DALEKI_LAS;
// Udział liści widzianych od tyłu korony, z map normalnych obrazków.
const TYL = 0.22;
// Poniżej tego udziału zagajników łąka zostaje bez koron.
const PROG = 0.05;

const fract01 = x => x.sub(floor(x));
const zm = (typ, wartosc) => {
  const z = typ(0).toVar();
  z.assign(wartosc);
  return z;
};

// PCG, jak hash() three. Wejście i wynik w u32.
function pcg(ziarno) {
  const stan = zm(uint, ziarno.mul(uint(747796405)).add(uint(2891336453)));
  const slowo = zm(uint, stan.shiftRight(stan.shiftRight(uint(28)).add(uint(4))).bitXor(stan).mul(uint(277803737)));
  return slowo.shiftRight(uint(22)).bitXor(slowo);
}
const los = ziarno => float(pcg(ziarno)).mul(1 / 2 ** 32);

/** Ziarno lasu, którego piksel nie rozdziela na korony: siła zmierzona na obrazkach drzew przy granicy i odstęp pni w pikselach, od którego słabnie. */
const ZIARNO = { sila: 1.3, od: 0.9 };
/**
 * Mnożnik jasności średniej barwy koron, wokół 1. Średnia sama jest gładką plamą i na granicy obrazków widać było koniec lasu.
 * Losy leżą na kratach pni przypiętych do planety, każda następna dwa razy rzadsza, a cztery próbki na długości piksela dają tyle rozrzutu, ile
 * kilka koron widocznych naraz, i przy ruchu kamery zmieniają się po jednej. `wzdluz` i `poprzek` jak w `dalekieKorony`.
 */
export function ziarnoLasu(faza, komorka, { pos, doOka, poprzek, wzdluz }) {
  const poziom = zm(float, log2(max(poprzek.mul(2).div(komorka), 1))), dol = zm(float, floor(poziom)), f = zm(float, smoothstep(0, 1, poziom.sub(dol)));
  const g = zm(vec2, faza.add(pos.xy.div(komorka))), krok = zm(vec2, doOka.xy.div(max(length(doOka.xy), 1e-4)).mul(wzdluz.div(komorka).mul(0.25)));
  const suma = vec2(0).toVar();
  for (let l = 0; l < 2; l++) for (let j = 0; j < 4; j++) {
    const p = zm(vec2, g.add(krok.mul(j - 1.5))), c = zm(vec2, floor(p.sub(floor(p.div(OKRES)).mul(OKRES)).div(exp2(dol.add(l)))));
    const h = zm(float, los(uint(c.x).mul(uint(OKRES)).add(uint(c.y)).add(uint(dol.add(l)).mul(uint(1 << 24)))));
    suma[l ? 'y' : 'x'].addAssign(float(1).sub(h.mul(h)));
  }
  const odchylka = dot(suma.mul(0.25).sub(2 / 3), vec2(float(1).sub(f), f)).div(sqrt(f.mul(f).add(float(1).sub(f).pow2())));
  return odchylka.mul(pow(min(1, komorka.mul(ZIARNO.od).div(max(poprzek, 0.01))), 0.8).mul(ZIARNO.sila)).add(1);
}

// `zmienny`: planeta ma dwa lasy do wyboru, dzisiejszy i gęsty (`gestyLas.js`), więc odstęp pni i krycie są uniformami.
/** `staly` — strona miasta: `koniec` to odległość, na której kończą się obrazki. Skraca się, gdy płatu jeszcze nie zasiano. */
export function parametryLasu(zmienny = false, staly = false) {
  const komorka = zmienny ? uniform(KOMORKA) : KOMORKA, krycie = zmienny ? uniform(KRYCIE) : KRYCIE;
  const gesty = zmienny ? uniform(0) : null;
  return { faza: uniform(new THREE.Vector2()), stan: { x: NaN, y: 0, z: 0 }, komorka, krycie, gesty, koniec: staly ? uniform(DALEKI_LAS) : null,
    ustawGesty: zmienny ? (odstep, tak) => { komorka.value = odstep; krycie.value = krycieKoron(odstep); gesty.value = Number(tak); } : null };
}

// Krata leży w osiach wschód–północ pod kamerą. Fazę przesuwamy o drogę
// kamery, więc pnie stoją w miejscu. Po skoku w inne miejsce zostaje.
export function ustawFazeLasu(las, s, E, N) {
  const p = las.stan, f = las.faza.value;
  const dx = s.x - p.x, dy = s.y - p.y, dz = s.z - p.z, komorka = las.komorka.value ?? las.komorka;
  if (dx * dx + dy * dy + dz * dz < 4e8) {
    f.x += (dx * E.x + dy * E.y + dz * E.z) / komorka;
    f.y += (dx * N.x + dy * N.y + dz * N.z) / komorka;
    f.x -= Math.floor(f.x / OKRES) * OKRES;
    f.y -= Math.floor(f.y / OKRES) * OKRES;
  }
  p.x = s.x; p.y = s.y; p.z = s.z;
}

// pos: punkt gruntu w osiach kamery (z w górę), ray: od oka, stok: normalna
// siatki, poprzek i wzdluz: boki piksela na gruncie w poprzek i wzdłuż
// promienia [m], gestosc: udział zagajników, faktura: plamy jasności
// lasu oglądanego z daleka.
// Wynik: barwa koron pomnożona przez krycie i samo krycie.
export function dalekieKorony(las, { pos, ray, dystans, stok, poprzek, wzdluz, gestosc, drzewostan = null, sun, slonce, otoczenie, faktura }) {
  const wynik = vec4(0).toVar(), { komorka } = las, razy = n => komorka.isNode ? komorka.mul(n) : n * komorka;
  const KONIEC = las.koniec ? max(las.koniec, 1) : DALEKI_LAS;
  const odKonca = zm(float, dystans.div(KONIEC).sub(POCZATEK).div(1 - POCZATEK));
  If(gestosc.greaterThan(PROG).and(odKonca.greaterThan(0)), () => {
    const b = zm(vec3, ray.negate());
    // Przyrost wysokości promienia nad stokiem na metr drogi ku oku.
    const k = zm(float, max(dot(b, stok).div(max(stok.z, 0.3)), 0.01));
    // W obrazku buka około piątej części widocznych liści leży po drugiej
    // stronie korony, z normalną odbitą względem kierunku widzenia. Pod
    // światło to one świecą, ze światłem przygaszają koronę.
    const strona = mu => max(0, mu.mul(0.85).add(0.15));
    const swiatlo = (n, tyl = TYL) => {
      const mu = zm(float, dot(n, sun));
      return mix(strona(mu), strona(mu.sub(dot(n, b).mul(dot(b, sun)).mul(2))), tyl);
    };
    const stan = drzewostan && zm(vec3, mix(vec3(1), barwaStanu(drzewostan), las.gesty));
    const barwa = ton => { const b = vec3(...LISC).mul(mix(vec3(0.19, 0.32, 0.53), vec3(0.71, 0.65, 0.46), ton)); return stan ? b.mul(stan) : b; };
    // Z daleka widać wierzchy koron zwrócone ku oku.
    const srednia = zm(vec3, barwa(0.5).mul(slonce.mul(swiatlo(vec3(b.xy.mul(0.447), 0.894))).add(otoczenie)).mul(faktura));
    // Cień sąsiednich koron, tylko w gęstym lesie. Średnia obejmuje też przerwy między wierzchami.
    const cienSasiadow = las.gesty && zm(float, gestosc.mul(las.gesty));
    if (cienSasiadow) srednia.mulAssign(mix(1, 0.82, cienSasiadow));
    if (las.koniec) srednia.mulAssign(ziarnoLasu(las.faza, komorka, { pos, doOka: b, poprzek, wzdluz }));
    const kk = zm(float, k.mul(k));
    const przekroj = zm(float, sqrt(kk.mul(PROMIEN ** 2 - POLOWA ** 2).add(POLOWA ** 2)).mul(gestosc).mul(las.krycie));
    const wszystko = float(1).sub(exp(przekroj.div(k).negate()));
    // Korony liczymy osobno tylko tam, gdzie piksel je rozdziela: korona ma
    // około dwóch pikseli, a w jednym mieści się najwyżej kilka rzędów pni.
    // Dalej poprawnym obrazem jest ich średnia. Tam też grunt ma najwięcej
    // wywołań shadera na piksel i marsz kosztowałby najdrożej.
    const marsz = zm(float, float(1).sub(smoothstep(0.75, 1.4, poprzek.div(PROMIEN * SKALA_SR)))
      .mul(float(1).sub(smoothstep(razy(2), razy(5), wzdluz))));
    wynik.assign(vec4(srednia, 1).mul(wszystko).mul(clamp(odKonca, 0, 1)));
    If(marsz.greaterThan(0), () => {
      // Oś wiodąca kraty to większa składowa pozioma promienia.
      const zamiana = zm(float, step(abs(b.x), abs(b.y)));
      const g = las.faza.add(pos.xy.div(komorka));
      const bs = zm(vec2, mix(b.xy, b.yx, zamiana)), gs = zm(vec2, mix(g.xy, g.yx, zamiana));
      const kier = zm(float, step(0, bs.x).mul(2).sub(1));
      const nachylenie = zm(float, bs.y.div(kier.mul(max(abs(bs.x), 1e-4))));
      const wejscie = zm(float, gs.x.add(bs.x.mul(START).div(k).div(komorka)));
      const poczatek = zm(float, floor(wejscie).add(kier));
      const xMin = zm(float, min(gs.x, wejscie)), xMax = zm(float, max(gs.x, wejscie));
      const koniec = zm(float, floor(gs.x).sub(kier));
      const liczba = zm(float, abs(poczatek.sub(koniec)).add(1));
      const bb = zm(float, dot(bs, bs));
      const zasieg = zm(float, poprzek.add(PROMIEN * (SKALA_MIN + SKALA_ZMIANA)).pow2());
      // W zasięgu obrazków istnieje tylko część koron, wystarczą ich wierzchy.
      const limit = zm(float, min(liczba, mix(2, KOLUMNY, clamp(odKonca, 0, 1))));
      const zam = zm(int, int(zamiana));
      const rzad = x => gs.y.add(nachylenie.mul(clamp(x, xMin, xMax).sub(gs.x)));
      // Na łące prawie żaden zagajnik nie istnieje. Najpierw kolumny zagajników
      // na drodze promienia (osiem komórek to najwyżej trzy), potem komórki
      // tylko w zajętych.
      const grupa0 = zm(float, floor(poczatek.mul(0.25)));
      const zajete = uint(7).toVar();
      If(gestosc.lessThan(0.5), () => {
        zajete.assign(uint(0));
        Loop(3, ({ i }) => {
          const G = zm(float, grupa0.sub(kier.mul(float(i))));
          const ya = zm(float, rzad(G.mul(4).add(0.5))), yb = zm(float, rzad(G.mul(4).add(3.5)));
          const R = zm(float, floor(floor(min(ya, yb).sub(0.5)).mul(0.25)));
          for (let dr = 0; dr < 2; dr++) {
            const gx = int(mix(G, R.add(dr), zamiana)).bitAnd(int(OKRES / 4 - 1));
            const gy = int(mix(R.add(dr), G, zamiana)).bitAnd(int(OKRES / 4 - 1));
            If(los(uint(gx).mul(uint(OKRES)).add(uint(gy)).add(uint(1 << 30))).lessThanEqual(gestosc), () => {
              zajete.assign(zajete.bitOr(uint(1).shiftLeft(uint(i))));
            });
          }
        });
      });
      // Pętla tylko szuka pierwszej korony na drodze promienia. W każdej
      // kolumnie bryłę liczymy dla jednego pnia, bliższego prostej promienia.
      // Barwę i światło liczymy raz, po pętli.
      const pierwsza = vec4(0).toVar(), wagi = vec2(0).toVar(), zrobione = float(0).toVar();
      Loop(KOLUMNY, ({ i }) => {
        If(float(i).greaterThanEqual(limit).or(zajete.equal(uint(0))), () => { Break(); });
        zrobione.assign(float(i).add(1));
        const kolumna = zm(float, poczatek.sub(kier.mul(float(i))));
        const nr = uint(grupa0.sub(floor(kolumna.mul(0.25))).mul(kier));
        If(zajete.shiftRight(nr).bitAnd(uint(1)).equal(uint(0)), () => { Continue(); });
        // Dwa rzędy najbliższe promieniowi w tej kolumnie, także przy spojrzeniu w dół.
        const wiersz = zm(float, floor(rzad(kolumna.add(0.5)).sub(0.5)));
        const ik = zm(int, int(kolumna)), iw = zm(int, int(wiersz));
        const pien = vec4(0, 0, 0, 0).toVar(), obok = float(1e9).toVar();
        for (let dj = 0; dj <= 1; dj++) {
          const ij = iw.add(int(dj));
          const cx = zm(int, ik.add(ij.sub(ik).mul(zam)).bitAnd(int(OKRES - 1)));
          const cy = zm(int, ij.add(ik.sub(ij).mul(zam)).bitAnd(int(OKRES - 1)));
          const grupa = uint(cx.shiftRight(int(2))).mul(uint(OKRES)).add(uint(cy.shiftRight(int(2)))).add(uint(1 << 30));
          // Jedno losowanie na pień: dwa pola po 10 bitów i jedno 12-bitowe.
          const bity = zm(uint, pcg(uint(cx).mul(uint(OKRES)).add(uint(cy))));
          const ra = float(bity.bitAnd(uint(1023))).mul(1 / 1023);
          const rb = zm(float, float(bity.shiftRight(uint(10)).bitAnd(uint(1023))).mul(1 / 1023));
          const typ = zm(float, float(bity.shiftRight(uint(20))).mul(1 / 4095));
          const q = zm(vec2, vec2(kolumna, wiersz.add(dj)).add(mix(vec2(ra, rb), vec2(rb, ra), zamiana).mul(0.6)).add(0.2)
              .sub(gs).mul(komorka));
          // W zasięgu obrazków ten buk rysuje jeszcze prawdziwy obrazek.
          const obrazek = fract01(typ.mul(17.37)).mul(1 - POCZATEK).add(POCZATEK).mul(KONIEC);
          const jest = los(grupa).lessThanEqual(gestosc)
            .and(dystans.sub(dot(bs, q).div(bb)).greaterThan(obrazek));
          const bok = bs.x.mul(q.y).sub(bs.y.mul(q.x));
          const odleglosc = zm(float, mix(1e9, bok.mul(bok), float(jest)));
          If(odleglosc.lessThan(obok), () => {
            obok.assign(odleglosc);
            pien.assign(vec4(q, typ, rb));
          });
        }
        // Pień dalej od prostej promienia niż największa korona z miękkim brzegiem.
        If(obok.lessThan(bb.mul(zasieg)), () => {
          const skala = zm(float, pien.z.mul(SKALA_ZMIANA).add(SKALA_MIN));
          const a2 = zm(float, skala.mul(skala).mul(PROMIEN * PROMIEN));
          const c2 = zm(float, skala.mul(skala).mul(POLOWA * POLOWA));
          const z = zm(float, skala.mul(SRODEK));
          const A = zm(float, bb.div(a2).add(kk.div(c2)));
          const B = zm(float, dot(bs, pien.xy).div(a2).add(k.mul(z).div(c2)));
          // Kwadrat najmniejszej odległości promienia od środka korony w jej promieniach.
          const f = zm(float, max(0, dot(pien.xy, pien.xy).div(a2).add(z.mul(z).div(c2)).sub(B.mul(B).div(A))));
          const t = zm(float, B.div(A).add(sqrt(max(0, float(1).sub(f)).div(A))));
          const w = clamp(poprzek.div(skala.mul(PROMIEN)), 0.04, 1.5);
          const krycie = zm(float, float(1).sub(smoothstep(float(1).sub(w), w.add(1), sqrt(f))).mul(step(0, t)));
          If(krycie.greaterThan(0.1), () => {
            pierwsza.assign(vec4(pien.xy, t, pien.z));
            wagi.assign(vec2(krycie, pien.w));
          });
        });
        If(wagi.x.greaterThan(0), () => { Break(); });
      });
      const korona = (h, waga, los01) => {
        const skala = zm(float, h.w.mul(SKALA_ZMIANA).add(SKALA_MIN));
        const a2 = skala.mul(skala).mul(PROMIEN * PROMIEN), c2 = skala.mul(skala).mul(POLOWA * POLOWA);
        const x = zm(vec3, vec3(bs.mul(h.z).sub(h.xy).div(a2), k.mul(h.z).sub(skala.mul(SRODEK)).div(c2)));
        const n0 = normalize(vec3(mix(x.xy, x.yx, zamiana), x.z)), n = cienSasiadow ? zm(vec3, n0) : n0;
        return (cienSasiadow ? barwa(fract01(h.w.mul(71.93))).mul(polmrok(n.z, cienSasiadow)) : barwa(fract01(h.w.mul(71.93)))).mul(slonce.mul(swiatlo(n, los01.mul(1.4).add(0.3).mul(TYL))).add(otoczenie)).mul(waga);
      };
      const korony = vec4(0).toVar();
      korony.assign(vec4(korona(pierwsza, wagi.x, wagi.y), wagi.x));
      // Dalej promień biegnie jeszcze przez las do gruntu.
      const reszta = max(0, liczba.sub(zrobione)).mul(komorka).div(max(abs(bs.x), 1e-4));
      const dalej = float(1).sub(exp(przekroj.mul(reszta).div(-SZCZYT))).mul(clamp(odKonca, 0, 1));
      korony.addAssign(vec4(srednia, 1).mul(dalej.mul(float(1).sub(korony.a))));
      wynik.assign(mix(wynik, korony, marsz));
    });
  });
  return wynik;
}
