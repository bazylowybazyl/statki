// SZEROKI SILNIK MARSA — bryła (metry modelu Olimpu: oś +X ku rufie, Y góra, Z szerokość; ×3 w grze). Zastępuje cztery szczeliny
// w środku rufy. Od dziobu: wręga ze ścianą wtryskiwaczy → płaski kanał plazmy w czterech wielkich cewkach, na widoku z góry i od
// spodu między dźwigarami → gardziel z klinem → wylot z żebrami w ciężkiej ramie. Nad nim i pod nim leżą szczęki na piastach
// z kołami zębatymi: przy hamowaniu obracają się za wylot. Ruch: `src/okrety-szkielet/gondola/szczeki.js`.
import { MAT as M, Kreator } from './kreator.js';
import { STREFY_M as Z } from '../../../okrety-szkielet/gondola/szczeki.js';

/** Części ruchome szerokiego silnika (indeksy w `U.ruch`). */
export const CZESC_M = Object.freeze({ STALA: 0, KLIN: 1, SZCZEKA: 2, ZEBATKA: 3, SILOWNIK: 4, TLOK: 5, RYGIEL: 6, WIRNIK: 8 });
export const S = Object.freeze({
  hz: 133, hy: 68, L: 143,
  piasta: 112, r0: 68, r1: 76, a0: 64, a1: 126,        // szczęka: zawias na osi, promienie i kąty w spoczynku [°]
  obrot: 62 * Math.PI / 180, klinSkok: 11, rygielKat: 0.9,
  dzwigary: Object.freeze([-126, -90, -54, -18, 18, 54, 90, 126]), cewki: Object.freeze([33, 43.5, 54]), gardziel: 80,
  zebatka: Object.freeze({ r: 30.5, m: 7 }), silownik: Object.freeze({ ax: 36, ay: 14, r: 42, a: 120 })
});
/** Wnętrze kanału gazu [x, pół wysokości, pół szerokości, róg]. */
export const KANAL = Object.freeze([[62, 26, 118, 20], [70, 23.5, 117.5, 18], [76, 17, 117, 13], [80, 13.5, 117, 10], [84, 14.5, 117, 11], [91, 21, 118, 15], [100, 32, 120, 20], [108, 41.5, 122, 24], [114, 47, 123, 26]]);
/** Obrys klina [x, pół grubości] w pozycji cofniętej. */
export const KLIN = Object.freeze([[68, 0], [72, 2.4], [80, 6.6], [88, 9.4], [95, 9.8], [103, 7.6], [111, 4.2], [118, 0]]);
const prog = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, K = Math.PI / 180;

export function brylaSzerokiego({ ao = true } = {}) {
  const k = new Kreator(), D = S.dzwigary, pola = D.slice(1).map((v, i) => (v + D[i]) / 2), obie = (fn) => { k.kat(0, () => fn(1)); k.kat(Math.PI, () => fn(-1)); };
  const W = Kreator.wycinek, px = S.piasta;

  // --- wręga czołowa: tym silnik siedzi w ścianie rufy
  k.z({ mat: M.GRAFIT }, () => { k.tarcza(-14, 16, 60, 126, 14); k.tarcza(16, 20, 58, 124, 14, 1.5); });
  k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => k.obiegnij([[12, -9], [25, -9], [25, 1], [23, 3], [14, 3], [12, 1]], Kreator.obwod(65, 131, 20)));
  k.z({ mat: M.ZLOTO }, () => k.obiegnij([[25, -7], [26.4, -7], [26.4, 1.6], [25, 1.6]], Kreator.obwod(65, 131, 20)));
  k.z({ mat: M.STAL }, () => obie(() => { for (let z = -120; z <= 120; z += 10) k.sruba(18.5, z, 67.8, 1.5, 1.1); }));
  // ściana wtryskiwaczy na końcu kanału
  k.z({ mat: M.ZARO, strefa: Z.KOMORA, zar: (x) => 0.35 + 0.35 * prog(20, 27, x) }, () => {
    k.tarcza(20, 27, 25, 118, 18, 1);
    for (let j = -1; j <= 1; j++) for (let i = 0; i < 15; i++) { const z = (i - 7) * 15; k.walec([27, z, j * 15], [30, z, j * 15], 4.2, 2.6, { seg: 12 }); }
  });
  k.z({ mat: M.STAL }, () => { for (let i = 0; i < 14; i++) k.klocek(26.5, 28.4, (i - 6.5) * 15 - 0.8, (i - 6.5) * 15 + 0.8, -24, 24); });

  // --- turbopompy, kolektory, przewody nad i pod kanałem
  obie(() => {
    for (const [i, z] of pola.entries()) {
      if (i % 2) continue;      // co drugie przęsło bez pomp: z góry widać przez nie cewki i plazmę
      const r = 53.5;
      k.z({ mat: M.STAL }, () => { k.walec([18, z, r], [25, z, r], 5.6, 7, { seg: 18 }); k.walec([25, z, r], [27.4, z, r], 8, 8, { seg: 18 }); k.walec([32.4, z, r], [34.4, z, r], 8, 8, { seg: 18 }); k.walec([34.4, z, r], [39, z, r], 5.4, 3.4, { seg: 18 }); });
      k.z({ mat: M.POLER, czesc: CZESC_M.WIRNIK, fz: k.f + Math.atan2(z, r), pr: Math.hypot(z, r) }, () => {
        k.walec([27.4, z, r], [32.4, z, r], 2, 2, { seg: 12 }); k.walec([29.2, z, r], [30.6, z, r], 7.2, 7.2, { seg: 22 });
        for (let j = 0; j < 9; j++) { const f = j * 40 * K; k.walec([30, z + 1.8 * Math.cos(f), r + 1.8 * Math.sin(f)], [30, z + 7 * Math.cos(f + 0.5), r + 7 * Math.sin(f + 0.5)], 1.1, 0.7, { seg: 5 }); }
      });
      k.z({ mat: M.MIEDZ }, () => { for (const t of [-1, 1]) k.rura([k.P(39, z, r), k.P(43, z + 3 * t, r + 0.5), k.P(48, z + 9 * t, r), k.P(58, z + 10 * t, r - 1), k.P(66, z + 9 * t, r - 6), k.P(70, z + 8 * t, r - 16)], 1.7, { odcinki: 5, seg: 9 }); });
      k.z({ mat: M.PRZEWOD }, () => { for (const [t, q] of [[-6, 49.5], [-8.4, 48.8], [7.5, 49.2]]) k.rura([k.P(20, z + t, q), k.P(34, z + t * 1.15, q - 1), k.P(48, z + t * 1.05, q - 0.4), k.P(63, z + t * 1.2, q - 3)], 0.95, { odcinki: 5, seg: 6 }); });
      k.z({ mat: M.LAMPA }, () => k.klocek(60.5, 63, z - 2.6, z + 2.6, 56.6, 57.6));
    }
    k.z({ mat: M.POLER }, () => { k.rura([k.P(24, -122, 44.5), k.P(24, 0, 44.5), k.P(24, 122, 44.5)], 3.2, { odcinki: 1, seg: 12 }); });
  });

  // --- cewki: pełne obwody wokół kanału
  const cewka = (x, w, hy, gr, zw, strefa) => {
    const O = Kreator.obwod(hy, 121.5, 21, 7, 16), luk = (cx, cr, a0, pr) => Array.from({ length: 4 }, (_, i) => [cx + pr * Math.cos(a0 + i / 3 * Math.PI), cr + pr * Math.sin(a0 + i / 3 * Math.PI)]);
    k.z({ mat: M.MIEDZ, strefa, zar: (q, d) => 0.5 * prog(5, 0, d) }, () => {
      const m = Math.max(2, Math.round((w - 1.4) / 1.9)), sz = (w - 1.4) / m, h = (gr - 1.6) / zw, P = [[x - w / 2 + 0.9, 1], [x + w / 2 - 0.9, 1]], L = [];
      for (let i = 0; i < zw; i++) { P.push(...luk(x + w / 2 - 0.9, 1 + (i + 0.5) * h, -Math.PI / 2, h / 2)); L.unshift(...luk(x - w / 2 + 0.9, 1 + (i + 0.5) * h, Math.PI / 2, h / 2)); }
      for (let i = 0; i < m; i++) P.push(...luk(x + w / 2 - 0.7 - (i + 0.5) * sz, gr - 0.7, 0, sz / 2));
      k.obiegnij([...P, ...L], O, { gladko: 62 });
    });
    k.z({ mat: M.STAL, strefa, zar: (q, d) => 0.85 * prog(6, 0, d) }, () => { for (const s of [-1, 1]) k.obiegnij([[x + s * w / 2 - 0.7, -0.4], [x + s * w / 2 + 0.7, -0.4], [x + s * w / 2 + 0.7, 4], [x + s * w / 2 - 0.7, 4]], O); });
    k.z({ mat: M.ZARO, strefa, zar: 0.95 }, () => k.obiegnij([[x - w / 2 + 0.5, -0.8], [x + w / 2 - 0.5, -0.8], [x + w / 2 - 0.5, 1.1], [x - w / 2 + 0.5, 1.1]], O));
    obie(() => { for (const z of D) if (Math.abs(z) < 110) { k.z({ mat: M.GRAFIT }, () => { k.klocek(x - w / 2 - 1.5, x + w / 2 + 1.5, z - 3.4, z + 3.4, hy + gr - 0.6, hy + gr + 2.6, 0.6); for (const s of [-1, 1]) k.klocek(x + s * w / 2 - (s > 0 ? 0 : 1.5), x + s * w / 2 + (s > 0 ? 1.5 : 0), z - 3.4, z + 3.4, hy + 4, hy + gr + 2, 0.3); }); k.z({ mat: M.POLER }, () => { for (const t of [-1.9, 1.9]) k.sruba(x, z + t, hy + gr + 2.6, 1.1, 0.9); }); } });
  };
  for (const x of S.cewki) cewka(x, 5.4, 28, 13, 4, Z.KOMORA);
  cewka(S.gardziel, 11, 25, 17, 5, Z.GARDZIEL);
  // szyny prądowe i ściągi przez wszystkie cewki
  obie(() => { for (const z of pola) { k.z({ mat: M.MIEDZ }, () => k.klocek(29, 74, z - 1.6, z + 1.6, 42.2, 44, 0.4)); k.z({ mat: M.GRAFIT }, () => { for (const x of S.cewki) k.klocek(x - 2, x + 2, z - 2.8, z + 2.8, 40.6, 45, 0.5); }); } });
  obie(() => { for (const z of D) if (Math.abs(z) < 110) k.z({ mat: M.POLER }, () => k.walec([20, z, 47.4], [92, z, 47.4], 1.5, 1.5, { seg: 10 })); });

  // --- gardziel i wylot
  k.z({ mat: M.ZARO, strefa: Z.GARDZIEL, zar: (x, d) => (d < 0.5 ? 1 : 0.4) * (0.3 + 0.7 * prog(24, 3, Math.abs(x - S.gardziel))) }, () => k.kanal(KANAL, 4.6, { proste: 14 }));
  k.z({ mat: M.STAL }, () => obie(() => { for (let z = -114; z <= 114; z += 12) k.wyciagnij([[88, 23.5], [97, 34], [106, 44.5], [113, 50.5], [113, 56], [101, 56], [92, 46], [88, 34]], z - 0.6, z + 0.6); }));
  k.z({ mat: M.ZARO, strefa: Z.ZEBRA, zar: (x) => 0.35 + 0.65 * prog(116, 92, x) }, () => { for (const z of [-105, -75, -45, -15, 15, 45, 75, 105]) k.wyciagnij([[91, -20], [99, -30.5], [108, -41], [114, -46.5], [114, 46.5], [108, 41], [99, 30.5], [91, 20]], z - 1.5, z + 1.5); });
  k.z({ czesc: CZESC_M.KLIN, strefa: Z.KLIN }, () => {
    k.z({ mat: M.ZARO, zar: (x) => 0.35 + 0.65 * prog(70, 84, x) - 0.3 * prog(98, 117, x) }, () => k.wyciagnij([...KLIN, ...KLIN.slice(1, -1).reverse().map(([x, h]) => [x, -h])], -115, 115, { gladko: 40, dt: 14 }));
    k.z({ mat: M.CERAMIKA, zar: 0.8 }, () => obie(() => { for (const x of [84.5, 89, 93.5, 98]) k.klocek(x - 1.1, x + 1.1, -114, 114, 8, 10.6, 0.3); }));
  });
  // rama wylotu: ciężka, z niklową krawędzią i czerwonymi znakami
  { const O = Kreator.obwod(48.5, 124.5, 27, 8, 18);
    k.z({ mat: M.STAL }, () => k.obiegnij([[111, 0], [122, 0], [122, 7.4], [120, 8.4], [111, 8.4]], O));
    k.z({ mat: M.ZLOTO, strefa: Z.WARGI, zar: 0.5 }, () => k.obiegnij([[121.4, -1.2], [123.6, -1.2], [123.6, 2.4], [121.4, 2.4]], O));
    k.z({ mat: M.STAL }, () => obie(() => { for (const z of D) if (Math.abs(z) < 100) k.klocek(109, 121.4, z - 5, z + 5, 55.6, 59, 0.8); }));
    k.z({ mat: M.GRANAT }, () => obie(() => { for (const z of pola) k.klocek(112.4, 120.4, z - 9, z + 9, 56.4, 57.4, 0.3); })); }

  // --- dźwigary i pancerz komory: szerokie przęsła zostają otwarte, z góry widać cewki i plazmę
  obie(() => {
    k.z({ mat: M.GRAFIT }, () => {
      for (const z of D) { k.klocek(22, 68, z - 2.4, z + 2.4, 57.4, 64, 0.4); k.wyciagnij([[22, 58], [30, 58], [44, 50], [44, 48], [22, 48]], z - 1.4, z + 1.4); }
      k.klocek(45.6, 48, -127, 127, 58.6, 61.6, 0.5); k.klocek(64.6, 69, -128, 128, 53, 61, 0.6);
    });
    k.z({ mat: M.STAL }, () => { for (let i = 0; i < pola.length; i++) { const s = i % 2 ? 1 : -1, z = pola[i]; k.walec([27, z - 15.4 * s, 60.6], [45, z + 15.4 * s, 60.6], 0.8, 0.8, { seg: 7 }); k.walec([49, z + 15.4 * s, 60.6], [65, z - 15.4 * s, 60.6], 0.8, 0.8, { seg: 7 }); } });
    k.z({ zdejmij: 1 }, () => {
      for (const [i, z] of D.entries()) {
        const kr = i === 0 || i === D.length - 1, a = kr && i === 0 ? z - 5 : z - 5.4, b = kr && i ? z + 5 : z + 5.4;
        k.z({ mat: M.PANCERZ }, () => { for (const [x0, x1] of [[26.8, 45.6], [46.6, 65.6]]) k.klocek(x0, x1, a, b, 62.4, 68.4, 1.2, { naroze: 1.6 }); });
        k.z({ mat: M.STAL }, () => { for (const x of [30, 42, 50, 62]) for (const t of [a + 1.9, b - 1.9]) k.sruba(x, t, 68.2, 0.8, 0.6); });
        if (i === 2 || i === 5) k.z({ mat: M.GRANAT }, () => k.klocek(27.6, 64.8, z - 1.6, z + 1.6, 68, 68.9, 0.2));
      }
    });
  });
  // boki: pancerne ściany z czerpniami
  for (const s of [-1, 1]) k.kat(s > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { for (const [a, b] of [[-50, -17.6], [-16.4, 16.4], [17.6, 50]]) k.klocek(26.8, 88, a, b, 126.4, 132, 1.3, { naroze: 3 }); });
    k.z({ mat: M.GRAFIT }, () => { k.klocek(24, 112, -50, 50, 122.6, 126.6, 0.5); k.klocek(58, 80, -11, 11, 131, 132.8, 0.4, { naroze: 3 }); });
    k.z({ mat: M.STAL }, () => { for (let i = 0; i < 6; i++) k.plyta([[60 + 3.2 * i, -9], [62 + 3.2 * i, -9], [62 + 3.2 * i, 9], [60 + 3.2 * i, 9]], 132.4, 133.6, 0.7); });
  });

  // --- szczęki: górna w układzie kat(0), dolna w kat(π)
  const J = { czesc: CZESC_M.SZCZEKA, px, pr: 0 }, seg = 10;
  obie(() => k.z({ ...J, fz: k.f }, () => {
    k.z({ mat: M.GRAFIT }, () => k.wyciagnij(W(px, 0, S.r0, 72, S.a0, S.a1, seg), -128, 128, { dt: 32 }));
    k.z({ mat: M.CERAMIKA, strefa: Z.SZCZEKI, zar: (x) => 0.55 + 0.45 * prog(84, 138, x) }, () => { for (let i = 0; i < 14; i++) { const z = (i - 6.5) * 18; for (const [a, b] of [[S.a0 + 0.6, 84.4], [85, 105], [105.6, S.a1 - 0.6]]) k.wyciagnij(W(px, 0, 66.4, 68.4, a, b, 4), z - 8.6, z + 8.6); } });
    // pancerz w siedmiu polach, między nimi żebra
    for (const [i, z] of pola.entries()) {
      k.z({ mat: i === 1 || i === 5 ? M.GRANAT : M.PANCERZ, zdejmij: 1 }, () => { for (const [a, b] of [[S.a0 + 1, 93.6], [94.6, S.a1 - 1]]) { k.wyciagnij(W(px, 0, 71.6, 75, a, b, 6), z - 14.6, z + 14.6); k.wyciagnij(W(px, 0, 74.6, S.r1, a + 1.1, b - 1.1, 6), z - 13.2, z + 13.2); } });
      k.z({ mat: M.STAL }, () => { for (const a of [70, 88, 99, 120]) for (const t of [-11, 11]) { const c = Math.cos(a * K), q = Math.sin(a * K); k.walec([px + 75.8 * c, z + t, 75.8 * q], [px + 77 * c, z + t, 77 * q], 1.1, 0.9, { seg: 6 }); } });
    }
    k.z({ mat: M.STAL }, () => { for (const z of D) if (Math.abs(z) < 120) { k.wyciagnij(W(px, 0, 71, 78.4, S.a0 - 0.5, S.a1 + 1.5, seg), z - 2.6, z + 2.6); } });
    // zęby na krawędzi zwarcia: górne trafiają między dolne
    k.z({ mat: M.STAL, strefa: Z.SZCZEKI, zar: 0.75 }, () => { for (let i = 0; i < 14; i += 2) { const z = (i - 6.5) * 18; k.wyciagnij(W(px, 0, 67, 75.4, S.a0 - 3.4, S.a0 + 1.2, 2), z - 8.2, z + 8.2); } });
    // warga: wywija gaz do przodu
    k.z({ mat: M.ZARO, strefa: Z.WARGI, zar: 0.85 }, () => k.wyciagnij([...W(px, 0, 66, 72, S.a1 - 1.5, S.a1 + 1.6, 2)], -127, 127, { dt: 32 }));
    k.z({ mat: M.ZLOTO, strefa: Z.WARGI, zar: 0.6 }, () => k.wyciagnij(W(px, 0, 72, 79.4, S.a1 - 0.4, S.a1 + 2, 2), -127, 127, { dt: 32 }));
    // policzki: ramiona, wieniec, wieniec zębaty na piaście
    for (const s of [-1, 1]) {
      const [t0, t1] = s > 0 ? [128.4, 132.6] : [-132.6, -128.4], ramie = (a, w) => { const c = Math.cos(a * K), q = Math.sin(a * K); return [[px + 12 * c - w * q, 12 * q + w * c], [px + 70 * c - w * 1.2 * q, 70 * q + w * 1.2 * c], [px + 70 * c + w * 1.2 * q, 70 * q - w * 1.2 * c], [px + 12 * c + w * q, 12 * q - w * c]]; };
      k.z({ mat: M.STAL }, () => { k.wyciagnij(ramie(74, 5.4), t0, t1); k.wyciagnij(ramie(116, 5.4), t0, t1); k.wyciagnij(W(px, 0, 62, 73, S.a0, S.a1, seg), t0, t1); k.wyciagnij(W(px, 0, 22, 27.6, S.a0 - 8, S.a1 + 8, 8), t0, t1); });
      k.z({ mat: M.POLER }, () => { for (let a = S.a0 - 7; a <= S.a1 + 7; a += 5) k.wyciagnij(W(px, 0, 27, 30.6, a - 1.25, a + 1.25, 1), t0 + 0.5, t1 - 0.5); });
      k.z({ mat: M.PANCERZ }, () => k.wyciagnij(W(px, 0, 13, 22.4, S.a0 - 10, S.a1 + 10, 8), t0 - 0.4, t1 + 0.4));
    }
  }));
  // piasty, kółka napędu i siłowniki po bokach
  for (const s of [-1, 1]) {
    const z = (a) => s * a;
    k.z({ mat: M.STAL }, () => { k.walec([px, z(124), 0], [px, z(135.4), 0], 12.4, 12.4, { seg: 28 }); for (let i = 0; i < 8; i++) k.walec([px + 8.6 * Math.cos(i * 45 * K), z(135.4), 8.6 * Math.sin(i * 45 * K)], [px + 8.6 * Math.cos(i * 45 * K), z(136.8), 8.6 * Math.sin(i * 45 * K)], 1.5, 1.3, { seg: 6 }); });
    k.z({ mat: M.ZLOTO }, () => k.walec([px, z(135.4), 0], [px, z(137), 0], 5, 4.2, { seg: 20 }));
    obie((q) => {
      const g = S.zebatka, gx = px + (g.r + g.m) * Math.cos(S.a0 * K), gr = (g.r + g.m) * Math.sin(S.a0 * K), ss = s * q;      // w dolnym układzie bok jest odbity
      const t = (a) => ss * a;
      k.z({ mat: M.POLER, czesc: CZESC_M.ZEBATKA, px: gx, pr: gr }, () => { k.walec([gx, t(128.8), gr], [gx, t(132.2), gr], 5.6, 5.6, { seg: 20 }); for (let i = 0; i < 9; i++) { const f = i * 40 * K, c = Math.cos(f), n = Math.sin(f); k.walec([gx + 5 * c, t(130.5), gr + 5 * n], [gx + 8 * c, t(130.5), gr + 8 * n], 1.7, 0.9, { seg: 6 }); } });
      k.z({ mat: M.STAL }, () => { k.walec([gx, t(126), gr], [gx, t(134.6), gr], 2.6, 2.6, { seg: 12 }); k.klocek(106, 122, Math.min(t(124), t(128)), Math.max(t(124), t(128)), 24, 40, 0.8); });
      // siłownik: cylinder waha się na sworzniu, tłok wysuwa się za policzkiem
      const A = S.silownik, bx = px + A.r * Math.cos(A.a * K), br = A.r * Math.sin(A.a * K), l = Math.hypot(bx - A.ax, br - A.ay), z0 = 137.4;
      k.z({ czesc: CZESC_M.SILOWNIK, px: A.ax, pr: A.ay, mat: M.STAL }, () => { k.walec([A.ax, t(z0), A.ay], [A.ax + l * 0.86, t(z0), A.ay], 4.6, 4.6, { seg: 18 }); k.walec([A.ax + l * 0.8, t(z0), A.ay], [A.ax + l * 0.88, t(z0), A.ay], 5.5, 5.5, { seg: 18 }); k.walec([A.ax, t(z0 - 4.6), A.ay], [A.ax, t(z0 + 4.6), A.ay], 4, 4, { seg: 14 }); });
      k.z({ czesc: CZESC_M.TLOK, px: A.ax, pr: A.ay, mat: M.POLER }, () => { k.walec([A.ax + l * 0.3, t(z0), A.ay], [A.ax + l, t(z0), A.ay], 2.8, 2.8, { seg: 14 }); k.walec([A.ax + l, t(z0 - 5), A.ay], [A.ax + l, t(z0 + 3.4), A.ay], 4, 4, { seg: 14 }); });
      k.z({ mat: M.GRAFIT }, () => k.klocek(A.ax - 7, A.ax + 7, Math.min(t(130), t(134)), Math.max(t(130), t(134)), A.ay - 7, A.ay + 7, 0.8, { naroze: 2 }));
    });
  }
  // rygle trzymające szczęki
  obie(() => { for (const z of pola) k.z({ czesc: CZESC_M.RYGIEL, px: 62.6, pr: 62.4 }, () => { k.z({ mat: M.STAL }, () => { k.walec([62.6, z - 4.2, 62.4], [62.6, z + 4.2, 62.4], 2, 2, { seg: 12 }); k.wyciagnij([[61, 62], [64.4, 62], [65.4, 66.4], [71, 68.4], [70.4, 71.4], [62.6, 69.6]], z - 2.6, z + 2.6); }); k.z({ mat: M.GRANAT }, () => k.klocek(63.6, 69.6, z - 1.2, z + 1.2, 70.2, 71.6, 0.2)); }); });

  if (ao) k.policzAO({ b: 2, ile: 24, zasieg: 60 });
  return k.dane();
}

/** Długość siłownika i jego kąt dla obrotu szczęki `a` [rad]: { kat, wysuw } względem pozycji spoczynkowej rysunku (cylinder poziomo). */
export function silownikSzczeki(a) {
  const A = S.silownik, f = A.a * K - a, bx = S.piasta + A.r * Math.cos(f), br = A.r * Math.sin(f), f0 = A.a * K, l0 = Math.hypot(S.piasta + A.r * Math.cos(f0) - A.ax, A.r * Math.sin(f0) - A.ay);
  return { kat: -Math.atan2(br - A.ay, bx - A.ax), wysuw: Math.hypot(bx - A.ax, br - A.ay) - l0 };
}
