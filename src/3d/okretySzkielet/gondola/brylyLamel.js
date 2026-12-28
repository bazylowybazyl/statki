// POPRZECZNY SILNIK MARSA — bryła (metry modelu Olimpu: oś +X ku rufie, Y góra, Z szerokość; ×3 w grze). Płaska, smukła szczelina między
// dwoma pylonami. Od dziobu: kołnierz ze ścianą wtryskiwaczy → pięć pierścieni pola wokół otwartej plazmy, na widoku z góry i od spodu
// → szczeliny ciągu wstecznego z łopatkami, nakryte wargami → osłona wylotu → rząd czternastu pionowych lameli.
// Łożyska lameli siedzą w listwie na osłonie: ich kreski pokazują falę także z kamery gry. Ruch: `src/okrety-szkielet/gondola/lamele.js`.
import { MAT as M, Kreator } from './kreator.js';
import { STREFY_L as Z } from '../../../okrety-szkielet/gondola/lamele.js';

/** Części ruchome (indeksy w `U.ruch`). LAMELA i WARGA ruszają falą od środka (`WARIANT_LAMELI.fala`). */
export const CZESC_L = Object.freeze({ STALA: 0, PIERSCIEN: 1, LAMELA: 2, WARGA: 3 });
export const SL = Object.freeze({
  hy: 38, hz: 104, rufa: 121,
  pierscienie: Object.freeze([22, 31, 40, 49, 58]), skokPierscieni: 3.4,
  lamel: 14, krok: 12.5, os: 106.5, pol: 7.3, wysokosc: 22.4, kat: 84 * Math.PI / 180,
  warga: Object.freeze({ x: 79, r: 34.4, dl: 16.4, szer: 28, kat: 0.66 }),
  zasiegFali: 82,
  odsuniecie: 22,                             // o tyle silnik stoi za ścianą rufy (nasada zakrywa jej wnękę)
  nasada: Object.freeze([[-20, 70, 131, 14], [-18, 70, 131, 14], [-6, 66, 127, 13], [2.5, 34.5, 99.5, 9]])      // [x, pół wysokości, pół szerokości, róg]
});
/** Wnętrze wylotu [x, pół wysokości, pół szerokości, róg]. */
export const KANAL_L = Object.freeze([[79.5, 16, 87.5, 8], [84, 16.6, 87.5, 8], [92, 19.4, 87.5, 8], [100, 22, 87.5, 8], [110, 23.4, 87.5, 8], [121, 24, 87.5, 8]]);
const prog = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Górna powierzchnia osłony wylotu. */
const dach = (x) => (x < 84 ? 35.6 + (x - 79.5) * 0.09 : x < 100 ? 36 - (x - 84) * 0.1625 : x < 118 ? 33.4 - (x - 100) * 0.267 : 28.6 - (x - 118) * 0.8);

export function brylaLamel({ ao = true, detal = 0 } = {}) {
  const k = new Kreator(detal), obie = (fn) => { k.kat(0, () => fn(1)); k.kat(Math.PI, () => fn(-1)); }, burty = (fn) => { k.kat(Math.PI / 2, () => fn(1)); k.kat(-Math.PI / 2, () => fn(-1)); };
  const lustro = (t, fn) => { for (const s of [-1, 1]) fn(s * t); };

  // --- nasada na ścianie rufy: niski cokół zakrywa wnękę po dawnych szczelinach, jego stoki schodzą do silnika
  { const N = SL.nasada, [, A, B, D] = N, stok = (hA, hD, f) => hA + (hD - hA) * f, x = (f) => B[0] + (D[0] - B[0]) * f;
    k.z({ mat: M.GRAFIT }, () => k.kanal(N, 3, { proste: 10 }));
    // płyty stoków: przekrój wzdłuż pochyłości, `od` i `do` w udziale stoku, `w` — wysunięcie nad ciemny spód
    // boki płyt zbiegają się razem ze stokiem (`zw` — zwężenie na jego końcu), krawędzie ścięte o `za`
    const plyta = (hA, hD, od, doo, w0, w1, a, b, za, zw = 1) => {
      const dx = D[0] - B[0], dh = hD - hA, l = Math.sqrt(dx * dx + dh * dh), nx = -dh / l, ny = dx / l, P = (f, w, t) => k.P(x(f) + nx * w, t * (1 + (zw - 1) * f), stok(hA, hD, f) + ny * w), e = za / l;
      const obrys = (w, i) => [P(od + e * i, w, a + za * i), P(doo - e * i, w, a + za * i), P(doo - e * i, w, b - za * i), P(od + e * i, w, b - za * i)], R = [obrys(w0, 0), obrys(w1 - za, 0), obrys(w1, 1)], srodek = P((od + doo) / 2, (w0 + w1) / 2, (a + b) / 2), roz = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const n = (i + 1) % 4, S = [R[j][i], R[j][n], R[j + 1][n], R[j + 1][i]]; k.sciana(S, roz(S.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4, s[2] + p[2] / 4], [0, 0, 0]), srodek)); }
      k.sciana(R[2], roz(P((od + doo) / 2, w1 + 5, (a + b) / 2), srodek));
    };
    const zz = D[2] / B[2], zy = D[1] / B[1];
    obie(() => {
      for (const [a, b, sr] of [[-B[2] + 9, -67], [-65.4, -1, 1], [1, 65.4, 1], [67, B[2] - 9]]) {
        k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { plyta(B[1], D[1], 0.02, 0.94, 2, 6, a, b, 1.4, zz); k.klocek(A[0] + 1.5, B[0] - 0.6, a, b, A[1] - 0.6, B[1] + 5.6, 1.2); });
        k.z({ mat: M.GRANAT, zdejmij: 1 }, () => { if (sr) plyta(B[1], D[1], 0.16, 0.26, 5, 6.7, a + 4, b - 4, 0.2, zz); });
        k.z({ mat: M.GRAFIT }, () => { if (!sr) plyta(B[1], D[1], 0.2, 0.8, 5, 6.5, a + 9, b - 9, 0.3, zz); });
        k.z({ mat: M.STAL }, () => { if (!sr) for (let j = 0; j < 5; j++) plyta(B[1], D[1], 0.26 + j * 0.105, 0.31 + j * 0.105, 6, 7.6, a + 11, b - 11, 0.5, zz); else for (const z of [a + 2.4, b - 2.4]) k.walec([B[0] - 6, z, B[1] + 4], [B[0] - 6, z, B[1] + 6.3], 1, 0.8, { seg: 6 }); });
      }
      k.z({ mat: M.LAMPA }, () => { for (const z of [-33, 33]) plyta(B[1], D[1], 0.62, 0.65, 5.4, 6.6, z - 16, z + 16, 0.1, zz); });
    });
    burty(() => { for (const [a, b] of [[-B[1] + 8, -0.8], [0.8, B[1] - 8]]) k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { plyta(B[2], D[2], 0.02, 0.94, 2, 6, a, b, 1.4, zy); k.klocek(A[0] + 1.5, B[0] - 0.6, a, b, A[2] - 0.6, B[2] + 5.4, 1.2); }); }); }

  // --- kołnierz i ściana wtryskiwaczy
  k.z({ mat: M.GRAFIT }, () => { k.tarcza(-16, 7, 35, 100, 9); k.tarcza(7, 11, 31, 96, 9, 1); });
  k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => k.obiegnij([[-4, -3], [8.5, -3], [8.5, 0.6], [6.5, 2.4], [-2.6, 2.4], [-4, 1.2]], Kreator.obwod(36, 101.5, 10)));
  k.z({ mat: M.GRANAT, zdejmij: 1 }, () => k.obiegnij([[0.4, 2.2], [3, 2.2], [3, 2.8], [0.4, 2.8]], Kreator.obwod(36, 101.5, 10)));
  k.z({ mat: M.ZARO, strefa: Z.KOMORA, zar: (x) => 0.35 + 0.35 * prog(11, 17, x) }, () => {
    k.tarcza(11, 15.6, 15.4, 86, 10, 1);
    for (const y of [-6.4, 6.4]) for (let i = 0; i < 17; i++) k.walec([15.6, (i - 8) * 10, y], [18, (i - 8) * 10, y], 3.1, 1.9, { seg: 12 });
  });

  // --- pierścienie pola: pływają w szynach
  for (const [nr, x] of SL.pierscienie.entries()) k.z({ czesc: CZESC_L.PIERSCIEN }, () => {
    const O = Kreator.obwod(15.6, 87, 12, 6, 24), kr = nr === 4 ? 1.35 : 1;
    k.z({ mat: M.ZARO, strefa: Z.PIERSCIENIE, zar: 0.95 }, () => k.obiegnij([[x - 1.6 * kr, 0], [x + 1.6 * kr, 0], [x + 1.6 * kr, 2.4], [x - 1.6 * kr, 2.4]], O));
    k.z({ mat: M.GRAFIT, strefa: Z.PIERSCIENIE, zar: (q, d) => 0.4 * prog(6, 2, d) }, () => k.obiegnij([[x - 2.3 * kr, 2.2], [x + 2.3 * kr, 2.2], [x + 2.3 * kr, 9.6], [x + 1.3 * kr, 10.8], [x - 1.3 * kr, 10.8], [x - 2.3 * kr, 9.6]], O));
    k.z({ mat: M.MIEDZ, strefa: Z.PIERSCIENIE, zar: 0.3 }, () => { for (const d of [4, 6.7]) k.obiegnij([[x - 2.8 * kr, d], [x + 2.8 * kr, d], [x + 2.8 * kr, d + 1.7], [x - 2.8 * kr, d + 1.7]], O); });
    obie(() => {
      k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { for (const [a, b] of [[-79, -53.4], [-34.6, -0.4], [0.4, 34.6], [53.4, 79]]) k.klocek(x - 2.7 * kr, x + 2.7 * kr, a, b, 26, 28.4, 0.8, { naroze: 1.1 }); });
      k.z({ mat: M.LAMPA }, () => { for (const z of [-66, -17.5, 17.5, 66]) k.klocek(x - 0.5, x + 0.5, z - 4.5, z + 4.5, 28.2, 28.75); });
      // ślizgi na szynach
      k.z({ mat: M.STAL }, () => lustro(44, (z) => k.klocek(x - 3.1 * kr, x + 3.1 * kr, z - 5.4, z + 5.4, 25.6, 30.2, 0.6)));
    });
  });
  // szyny, listwy pancerza, przewody chłodziwa
  obie(() => {
    k.z({ mat: M.POLER }, () => lustro(44, (z) => { for (const t of [-2.7, 2.7]) k.klocek(8, 63, z + t - 0.7, z + t + 0.7, 29.8, 31.6, 0.2); }));
    k.z({ mat: M.GRAFIT }, () => lustro(44, (z) => k.klocek(8, 63.4, z - 5.6, z + 5.6, 31.4, 33.4, 0.3)));
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { lustro(44, (z) => k.klocek(8.8, 62.4, z - 7, z + 7, 33.2, 36.4, 1.1, { naroze: 2.6 })); lustro(86.5, (z) => k.klocek(8.8, 62.4, z - 4.6, z + 4.6, 29.4, 35.6, 1, { naroze: 1.6 })); });
    k.z({ mat: M.GRANAT, zdejmij: 1 }, () => lustro(44, (z) => k.klocek(14, 57, z - 1.5, z + 1.5, 36.2, 36.75, 0.15)));
    k.z({ mat: M.MIEDZ }, () => { for (const z of [-68, -60, -24, -16, 16, 24, 60, 68]) k.rura([k.P(8, z, 25), k.P(11.5, z, 25.4), k.P(14, z * 0.995, 23.4), k.P(14.6, z * 0.99, 18), k.P(15, z * 0.985, 14)], 1.05, { odcinki: 5, seg: 8 }); });
    k.z({ mat: M.STAL }, () => k.klocek(60.6, 63.6, -88, 88, 24.4, 33, 0.5));
  });

  // --- szczeliny ciągu wstecznego: łopatki stoją w nich zawsze
  obie(() => {
    k.z({ mat: M.ZARO, strefa: Z.LOPATKI, zar: (x, r) => 0.45 + 0.55 * prog(32, 18, r) }, () => {
      for (const a of [64, 68.6, 73.2]) k.wyciagnij([[a + 3, 16.4], [a + 3.5, 21], [a + 2.4, 26], [a - 1.2, 31.8], [a - 2, 31.2], [a + 1.3, 25.6], [a + 2.4, 21], [a + 2, 16.4]], -87, 87, { gladko: 60, dt: 29 });
    });
    k.z({ mat: M.STAL, strefa: Z.LOPATKI, zar: 0.25 }, () => { for (const z of [-84, -56, -28, 0, 28, 56, 84]) k.klocek(62.6, 80, z - 0.8, z + 0.8, 16.2, 32.6, 0.3); });
    k.z({ mat: M.ZARO, strefa: Z.GARDZIEL, zar: 0.8 }, () => k.klocek(60.4, 63.4, -87, 87, 15.6, 18.2, 0.4));
    // wargi: gładkie płyty równo z pancerzem, unoszą się przednią krawędzią
    const W = SL.warga;
    k.z({ czesc: CZESC_L.WARGA, px: W.x, pr: W.r }, () => { for (let i = -3; i < 3; i++) {
      const z = (i + 0.5) * W.szer, b = W.szer / 2 - 0.45;
      k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => k.wyciagnij([[W.x - W.dl, 34], [W.x - W.dl + 1.6, 33.2], [W.x - 0.4, 33.2], [W.x - 0.4, 35.6], [W.x - W.dl + 3, 35.9]], z - b, z + b));
      k.z({ mat: M.ZARO, strefa: Z.LOPATKI, zar: 0.75 }, () => k.klocek(W.x - W.dl + 1.4, W.x - 1, z - b + 0.8, z + b - 0.8, 32.2, 33.3, 0.2));
      k.z({ mat: M.GRANAT, zdejmij: 1 }, () => { if (i === -1 || i === 0) k.klocek(W.x - 5, W.x - 2.4, z - b + 1, z + b - 1, 35.4, 36.1, 0.15); });
      k.z({ mat: M.LAMPA }, () => k.klocek(W.x - W.dl + 3.4, W.x - W.dl + 4.1, z - 7, z + 7, 35.7, 36.2));
    } });
  });

  // --- osłona wylotu i listwa z łożyskami
  k.z({ mat: M.ZARO, strefa: Z.KANAL, zar: (x, d) => (d < 0.5 ? 1 : 0.3) * (0.4 + 0.6 * prog(82, 118, x)) }, () => k.kanal(KANAL_L, 2, { proste: 12 }));
  obie(() => {
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => { for (const [a, b] of [[-89.4, -45.3], [-44.7, -0.3], [0.3, 44.7], [45.3, 89.4]]) {
      k.wyciagnij([[79.6, 27], [79.6, 35.2], [80.4, 35.7], [84, 36], [100, dach(100)], [100, 27]], a, b);
      k.wyciagnij([[113, 27], [113, dach(113)], [118, 28.6], [120.8, 26.4], [120.8, 25.8], [113, 25.4]], a, b);
    } });
    k.z({ mat: M.GRAFIT }, () => { k.wyciagnij([[79.4, 18.6], [92, 21.6], [112, 25.4], [112, 28], [100, 31], [79.4, 31]], -89, 89); k.wyciagnij([[100, 27], [100, 32.6], [113, 29.2], [113, 26]], -89.2, 89.2); });
    k.z({ mat: M.STAL }, () => { for (const x of [100.5, 112.1]) k.wyciagnij([[x - 0.5, 28], [x - 0.5, dach(x) + 0.55], [x + 0.5, dach(x) + 0.4], [x + 0.5, 28]], -89.4, 89.4); });
    k.z({ mat: M.GRANAT, zdejmij: 1 }, () => { for (const [a, b] of [[-44, -1], [1, 44]]) k.wyciagnij([[88, dach(88) - 0.4], [88, dach(88) + 0.45], [94, dach(94) + 0.45], [94, dach(94) - 0.4]], a, b); });
  });
  k.z({ mat: M.ZARO, strefa: Z.WARGI, zar: 0.85 }, () => k.obiegnij([[118.6, -0.7], [122.4, -0.5], [122.9, 0.7], [122.4, 1.9], [118.6, 2.3]], Kreator.obwod(24, 87.5, 8, 5, 18)));

  // --- lamele: przy zamkniętej ścianie środkowe pola układają się w jeden czerwony pas
  burty(() => { for (let i = 0; i < SL.lamel / 2; i++) {
    const r = (i + 0.5) * SL.krok, x = SL.os, p = SL.pol, h = SL.wysokosc;
    k.z({ czesc: CZESC_L.LAMELA, px: x, pr: r }, () => {
      k.z({ mat: M.CERAMIKA, strefa: Z.LAMELE, zar: (q) => 0.55 + 0.45 * prog(x - 4, x + p, q) }, () => k.wyciagnij([[x - p, r], [x - p + 1.2, r - 0.7], [x - 2, r - 1.25], [x + 3, r - 1], [x + p, r - 0.12], [x + p, r + 0.12], [x + 3, r + 0.8], [x - 2, r + 0.9], [x - p + 1.2, r + 0.5]], -h, h, { gladko: 40, dt: 15 }));
      k.z({ mat: M.PANCERZ }, () => { for (const [a, b] of [[-h + 0.4, -7.6], [7.6, h - 0.4]]) k.klocek(x - 4.6, x + 5.6, a, b, r + 0.6, r + 1.75, 0.35, { naroze: 1 }); });
      k.z({ mat: M.GRANAT }, () => k.klocek(x - 4.6, x + 5.6, -6.8, 6.8, r + 0.6, r + 1.75, 0.35, { naroze: 1 }));
      k.z({ mat: M.LAMPA }, () => k.klocek(x + 5.9, x + 6.7, -h + 0.6, h - 0.6, r + 0.1, r + 0.62));
      // końcówki lameli wychodzą przez listwę: z góry widać, jak cały rząd się obraca
      for (const q of [-1, 1]) {
        const plat = (d, w) => [[x - d, r], [x - d * 0.45, r - w], [x + d * 0.35, r - w * 0.86], [x + d, r], [x + d * 0.35, r + w * 0.86], [x - d * 0.45, r + w]], od = (a, b) => [Math.min(q * a, q * b), Math.max(q * a, q * b)];
        k.z({ mat: M.STAL }, () => k.wyciagnij(plat(5.6, 1.7), ...od(29, 32.9)));
        k.z({ mat: M.LAMPA }, () => k.wyciagnij(plat(4.4, 0.62), ...od(32.8, 33.3)));
      }
    });
  } });

  // --- pylony: długie, ostre boki
  const zarys = (d, x0 = -5) => [[x0 + d, -33 + d], [58, -33 + d], [98, -26 + d], [135 - d * 1.6, -8 + d * 0.5], [135 - d * 1.6, 8 - d * 0.5], [98, 26 - d], [58, 33 - d], [x0 + d, 33 - d]];
  burty(() => {
    k.z({ mat: M.GRAFIT }, () => k.plyta(zarys(1.4, -14), 88.6, 97.6, 0.6));
    k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => {
      k.plyta([[-4, -32], [46, -32], [30, 32], [-4, 32]], 97, 103, 1.2);
      k.plyta([[47.4, -32], [58, -32], [97, -25], [108, -19.6], [98, 18.8], [97, 25], [58, 32], [31.4, 32]], 97, 103, 1.2);
    });
    k.z({ mat: M.GRANAT, zdejmij: 1 }, () => k.plyta([[109.6, -18.8], [134.4, -7.6], [134.4, 7.6], [99.8, 24.2]], 97, 103.4, 1.2));
    k.z({ mat: M.GRAFIT }, () => k.klocek(56, 88, -10, 10, 102.6, 103.8, 0.3, { naroze: 5 }));
    k.z({ mat: M.STAL }, () => { for (let i = 0; i < 7; i++) k.plyta([[60 + 3.6 * i, -7.6], [62 + 3.6 * i, -7.6], [62 + 3.6 * i, 7.6], [60 + 3.6 * i, 7.6]], 103.4, 104.4, 0.5); });
    k.z({ mat: M.LAMPA }, () => { k.klocek(2, 26, -0.7, 0.7, 102.8, 103.5); k.klocek(112, 131, -0.6, 0.6, 103, 103.9); });
    // ostrze pylonu od wewnątrz: grzeje je struga
    k.z({ mat: M.ZARO, strefa: Z.WARGI, zar: (x) => 0.3 + 0.6 * prog(116, 134, x) }, () => k.plyta([[118, -14.6], [133, -7.2], [133, 7.2], [118, 14.6]], 87.4, 88.8, 0.3));
  });

  if (ao) k.policzAO({ b: 1.7, ile: 24, zasieg: 52 });
  return k.dane();
}
