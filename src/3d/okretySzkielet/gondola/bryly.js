// GONDOLA TERRA NOVY — bryły (w jednostkach dużego silnika Aquili: oś +X ku rufie, x 0…193, promień 60).
// Od dziobu: kołnierz ze ścianą → turbopompy i wtryskiwacze → komora w cewkach, na widoku między żebrami → gardziel → kratownica
// łopatek (zawsze stoi pod płaszczem) → płaszcz na szynach z przesłonami w środku → dwa rzędy płatków dyszy. Iglica idzie osią.
// Każda część istnieje od początku: hamowanie tylko je przesuwa (`src/okrety-szkielet/gondola/mechanizm.js`).
import { CZESC as C, MAT as M, Kreator } from './kreator.js';
import { STREFY as Z } from '../../../okrety-szkielet/gondola/mechanizm.js';

/** Wymiary wspólne dla brył, ruchu w shaderze i gazu. */
export const G = Object.freeze({
  R: 60, L: 193,
  skok: 38,                                 // droga płaszcza do tyłu
  zeber: 8, cewki: Object.freeze([40, 49, 58, 67, 76]), gardziel: 94,
  lopatkiOd: 111, lopatkiDo: 147,
  platek: Object.freeze({ x: 169, r: 54.4, dl: 25, ile: 20 }), platekW: Object.freeze({ x: 167.5, r: 49.6, dl: 26 }),
  drzwi: Object.freeze({ x: 113, r: 48.2, dl: 43.4, ile: 12, kat: 1.47 }),
  iglicaSkok: 13, zamekKat: 0.62
});
const DEG = Math.PI / 180, prog = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const P = Kreator.biegun;

/** Wewnętrzna ściana kanału gazu [x, r]: komora, gardziel, dzwon do pierwszej łopatki. */
export const SCIANA = Object.freeze([[82, 27.5], [87, 25], [91, 21.4], [94, 20.4], [97, 21.6], [101, 26], [105, 33.5], [108.5, 42], [110.5, 47.6]]);
/** Obrys iglicy [x, r] w pozycji cofniętej. */
export const IGLICA = Object.freeze([[81, 3], [84, 4.2], [88, 7.6], [93, 11], [98, 13.4], [104, 14.6], [111, 14.2], [119, 12], [127, 8.6], [135, 4.8], [141, 1.9], [144, 0]]);

/** `styl`: 'tn' — łuski i złoto Terra Novy, 'mars' — proste, ciężkie płyty z czerwonymi polami. */
export function brylaGondoli({ ao = true, styl = 'tn', detal = 0 } = {}) {
  const k = new Kreator(detal), zeber = G.zeber, mars = styl === 'mars';
  const co = 360 / zeber * DEG, mid = co / 2;

  // --- szyja i kołnierz: tym gondola siedzi w kadłubie
  k.z({ mat: M.GRAFIT }, () => {
    k.luk([[-34, 34], [3, 40], [3, 53], [-8, 51], [-34, 47]], { dx: 9 });
    k.dookola(24, () => k.klocek(-32, 2, -0.9, 0.9, 46, 54, 0.5));
    k.obrecz(-20, -17, 48, 54.6, 0.6); k.obrecz(-7, -4, 48, 55, 0.6);
  });
  k.z({ mat: M.PANCERZ, zdejmij: 1 }, () => {
    for (let i = 0; i < zeber; i++) k.kat(i * co, () => {
      const a = (co / 2 - 0.7 * DEG);
      k.luk([[2, 53], [21, 53], [21, 59.2], [20, 60.4], [6, 60], [2, 57]], { od: -a, do: a, dx: 6, krok: 3.6 });
    });
  });
  k.z({ mat: M.STAL }, () => { k.obrecz(3, 20, 52, 53.4, 0.2); k.dookola(48, () => k.sruba(1.2, 0, 55, 1, 1, 'x')); });
  k.z({ mat: M.ZLOTO, zdejmij: 1 }, () => k.luk([[21.2, 53], [24, 53], [24, 60.4], [23.2, 61.3], [21.8, 61.3], [21.2, 60.6]], {}));
  k.z({ mat: mars ? M.GRAFIT : M.GRANAT, zdejmij: 1 }, () => k.obrecz(9, 14.5, 59, 60.75, 0.25));
  // ściana czołowa za wtryskiwaczami
  k.z({ mat: M.GRAFIT }, () => {
    k.luk([[17, 0], [21, 0], [21, 56], [17, 56]], { dx: 9 });
    k.obrecz(21, 22.4, 16, 19, 0.3); k.obrecz(21, 22.2, 50, 53.6, 0.3);
    k.dookola(16, () => k.klocek(21, 22.6, -0.8, 0.8, 20, 49, 0));
  });

  // --- turbopompy, kolektory, wtryskiwacze
  k.dookola(zeber, (i) => {
    const r = 45.5;
    k.z({ mat: M.STAL }, () => {
      k.walec([21, 0, r], [27, 0, r], 5.2, 6.4, { seg: 20 }); k.walec([27, 0, r], [29, 0, r], 7.2, 7.2, { seg: 20 });
      k.walec([33.2, 0, r], [34.6, 0, r], 7.2, 7.2, { seg: 20 }); k.walec([34.6, 0, r], [38, 0, r], 5, 3.2, { seg: 20 });
      for (let j = 0; j < 6; j++) { const f = j * 60 * DEG; k.walec([28, 6.7 * Math.cos(f), r + 6.7 * Math.sin(f)], [34, 6.7 * Math.cos(f), r + 6.7 * Math.sin(f)], 0.45, 0.45, { seg: 6 }); }
    });
    // koło pompy: obraca się między tarczami, na widoku
    k.z({ mat: M.POLER, czesc: C.WIRNIK, px: 0, pr: r }, () => {
      k.walec([29, 0, r], [33.2, 0, r], 1.8, 1.8, { seg: 12 });
      for (let j = 0; j < 9; j++) { const f = j * 40 * DEG, c = Math.cos(f), s = Math.sin(f), e = Math.cos(f + 0.5), g = Math.sin(f + 0.5); k.walec([31.1, 1.6 * c, r + 1.6 * s], [31.1, 6 * e, r + 6 * g], 0.9, 0.55, { seg: 5 }); }
      k.walec([30.5, 0, r], [31.7, 0, r], 6.3, 6.3, { seg: 24 });
    });
    k.z({ mat: M.MIEDZ }, () => {
      k.rura([k.P(38, 0, r), k.P(41, 0, r - 0.5), k.P(42, 0, r - 4), k.P(38, 0, 37), k.P(33, 0, 35.5)], 1.7, { odcinki: 5, seg: 10 });
    });
    k.z({ mat: M.PRZEWOD }, () => {
      for (const t of [-1, 1]) k.rura([k.P(21, 10 * t, 50), k.P(25, 11 * t, 50.5), k.P(29, 10.5 * t, 47), k.P(31, 9 * t, 41), k.P(29, 7 * t, 37)], 0.95, { odcinki: 5, seg: 7 });
      k.rura([k.P(21, 4, 52), k.P(40, 5.4, 51.6), k.P(62, 4.2, 51), k.P(88, 5, 49.6)], 0.7, { odcinki: 6, seg: 6 });
      k.rura([k.P(21, 6.2, 52), k.P(44, 7, 51), k.P(66, 6.2, 50.4), k.P(88, 7, 48.8)], 0.7, { odcinki: 6, seg: 6 });
    });
    k.z({ mat: M.LAMPA }, () => k.klocek(22.6, 23.4, -13, -10.4, 47.4, 48.4));
  }, mid);
  k.z({ mat: M.POLER }, () => { for (const [x, R, r] of [[28, 36.5, 2.6], [33.5, 33.6, 1.7]]) { const O = []; for (let i = 0; i < 72; i++) O.push(P(x, i * 5 * DEG, R)); k.rura(O, r, { petla: true, seg: 10 }); } });
  k.z({ mat: M.ZARO, strefa: Z.KOMORA, zar: (x, r) => (x > 30 ? 0.75 * prog(34, 8, r) + 0.12 : 0) }, () => {
    k.luk([[22, 0], [29, 0], [30.4, 6], [30.4, 25], [29, 28.6], [29, 32], [22, 32]], { dx: 5 });
    for (const [n, R, s] of [[8, 9.5, 1.5], [14, 16, 1.7], [22, 22.6, 1.7]]) k.dookola(n, () => { k.walec([30.2, 0, R], [32.4, 0, R], s, s * 0.7, { seg: 10 }); });
  });

  // --- komora: cewki na ściągach
  const cewka = (x, w, r0, r1, zw, strefa) => {
    k.z({ mat: M.MIEDZ, strefa, zar: (q, r) => 0.55 * prog(r0 + 5, r0, r) }, () => {
      // zwoje: okrągłe wałki na zewnętrznym boku i na obu czołach
      const luk = (cx, cr, a0, ile, pr) => Array.from({ length: ile }, (_, i) => { const f = a0 + i / (ile - 1) * Math.PI; return [cx + pr * Math.cos(f), cr + pr * Math.sin(f)]; });
      const h = (r1 - r0 - 1.6) / zw, prawy = [], lewy = [], wierzch = [], m = Math.max(2, Math.round((w - 1.4) / 1.5)), sz = (w - 1.4) / m;
      for (let i = 0; i < zw; i++) { const q = r0 + 1 + (i + 0.5) * h; prawy.push(...luk(x + w / 2 - 0.9, q, -Math.PI / 2, 4, h / 2).map(([c, d]) => [x + w / 2 - 0.9 + (c - x - w / 2 + 0.9) * 0.6, d])); lewy.unshift(...luk(x - w / 2 + 0.9, q, Math.PI / 2, 4, h / 2).map(([c, d]) => [x - w / 2 + 0.9 + (c - x + w / 2 - 0.9) * 0.6, d])); }
      for (let i = 0; i < m; i++) wierzch.push(...luk(x + w / 2 - 0.7 - (i + 0.5) * sz, r1 - 0.7, 0, 5, sz / 2));
      k.luk([[x - w / 2 + 0.9, r0 + 1], [x + w / 2 - 0.9, r0 + 1], ...prawy, ...wierzch, ...lewy], { gladko: 62, krok: 5.6 });
    });
    // obręcze trzymające zwoje
    k.z({ mat: M.STAL, strefa, zar: (q, r) => 0.9 * prog(r0 + 5, r0 - 0.5, r) }, () => { for (const s of [-1, 1]) k.obrecz(x + s * w / 2 - 0.55, x + s * w / 2 + 0.55, r0 - 0.4, r0 + 3.4, 0.25); });
    k.z({ mat: M.ZARO, strefa, zar: 0.95 }, () => k.obrecz(x - w / 2 + 0.4, x + w / 2 - 0.4, r0 - 0.1, r0 + 1.1, 0.2));
    k.dookola(zeber, (i) => {
      k.z({ mat: M.GRAFIT }, () => { for (const s of [-1, 1]) k.klocek(x + s * w / 2 - (s > 0 ? 0 : 1.1), x + s * w / 2 + (s > 0 ? 1.1 : 0), -1.7, 1.7, r0 + 2.6, r1 + 1.1, 0.2); k.klocek(x - w / 2 - 1.1, x + w / 2 + 1.1, -1.7, 1.7, r1 - 0.2, r1 + 1.6, 0.4); });
      k.z({ mat: M.POLER }, () => { k.sruba(x - w / 4, 0, r1 + 1.6, 0.75, 0.7); k.sruba(x + w / 4, 0, r1 + 1.6, 0.75, 0.7); });
      k.z({ mat: M.LAMPA }, () => k.klocek(x - 0.6, x + 0.6, 2.4, 3.2, r1 - 0.9, r1 + 0.15));
    }, mid / 2);
  };
  for (const x of G.cewki) cewka(x, 4.4, 27.2, 38.4, 4, Z.KOMORA);
  k.dookola(zeber, () => {
    k.z({ mat: M.POLER }, () => k.walec([22, 0, 42.4], [104, 0, 42.4], 1.15, 1.15, { seg: 10 }));
    k.z({ mat: M.STAL }, () => { for (const x of G.cewki) k.walec([x - 3.9, 0, 42.4], [x + 3.9, 0, 42.4], 1.9, 1.9, { seg: 6 }); k.walec([85, 0, 42.4], [89, 0, 42.4], 2, 2, { seg: 6 }); });
  }, mid / 2);
  // szyny prądowe cewek i doprowadzenia chłodziwa
  k.dookola(zeber, () => {
    k.z({ mat: M.MIEDZ }, () => k.klocek(36, 88, -1.7, 1.7, 41.6, 42.8, 0.3));
    k.z({ mat: M.GRAFIT }, () => { for (const x of G.cewki) k.klocek(x - 1.5, x + 1.5, -2.5, 2.5, 39.6, 43.6, 0.4); });
    k.z({ mat: M.PRZEWOD }, () => { for (const t of [-1, 1]) for (const x of [44.5, 62.5]) k.rura([k.P(x - 4, 1.6 * t, 43), k.P(x - 2, 4.4 * t, 45), k.P(x + 2, 5 * t, 44), k.P(x + 4, 3.6 * t, 39.8)], 0.5, { odcinki: 4, seg: 6 }); });
  }, mid * 1.5);

  // --- gardziel z dzwonem i wielką cewką
  k.z({ mat: M.ZARO, strefa: Z.GARDZIEL, zar: (x, r) => { let w = 20; for (let i = 1; i < SCIANA.length; i++) if (x >= SCIANA[i - 1][0] && x <= SCIANA[i][0]) w = SCIANA[i - 1][1] + (SCIANA[i][1] - SCIANA[i - 1][1]) * (x - SCIANA[i - 1][0]) / (SCIANA[i][0] - SCIANA[i - 1][0]); return (r < w + 1.2 ? 1 : 0.42) * (0.35 + 0.65 * prog(15, 2, Math.abs(x - G.gardziel))); } },
    () => k.luk([...SCIANA, [110.5, 49.4], [107, 46], [103, 37.5], [99, 30.5], [95, 26.6], [90, 27.4], [86, 30], [82, 31]], { gladko: 50, krok: 3.4 }));
  k.z({ mat: M.STAL, strefa: Z.GARDZIEL, zar: (x, r) => 0.5 * prog(38, 27, r) }, () => k.dookola(32, () => k.plyta([[83.5, -0.35], [86.6, -0.35], [86.6, 0.35], [83.5, 0.35]], 30, 40, 0)));
  cewka(94.5, 8, 28.2, 43.4, 6, Z.GARDZIEL);

  // --- szkielet nośny: żebra z pancerzem, wręgi, podłużnice, zastrzały
  k.z({ mat: M.GRAFIT }, () => {
    for (const x of [48.6, 76.4]) { k.obrecz(x - 1.7, x + 1.7, 52.2, 56.6, 0.6); }
    k.obrecz(103.5, 107, 50.4, 57.6, 0.6); k.obrecz(24, 26.4, 50, 57.4, 0.6);
    k.dookola(zeber, () => {
      k.luk([[24, 47.5], [106, 47.5], [106, 56.2], [24, 56.2]], { od: -1.7 * DEG, do: 1.7 * DEG, dx: 9 });
      k.luk([[24, 53.8], [106, 53.8], [106, 56], [24, 56]], { od: -6 * DEG, do: 6 * DEG, dx: 9 });
    });
    k.dookola(zeber, () => k.klocek(25, 106, -1, 1, 54.6, 57.6, 0.4), mid);
  });
  k.z({ mat: M.STAL }, () => k.dookola(zeber, () => {
    for (const [a, b] of [[27, 47], [50, 75], [78, 103]]) for (const s of [-1, 1]) { const wprzod = (a === 50) === (s > 0); k.walec([wprzod ? a : b, s, 56], [wprzod ? b : a, s * 15.5, 54], 0.5, 0.5, { seg: 7 }); }
  }, mid));
  k.z({ zdejmij: 1 }, () => k.dookola(zeber, (i) => {
    const pola = [[24.6, 47.4], [48.2, 75.6], [76.4, 105.6]], a = 7.4 * DEG;
    for (const [x0, x1] of pola) {
      k.z({ mat: M.PANCERZ }, () => k.luk([[x0, 56.4], [x1, 56.4], [x1, 59.2], [x1 - 1.1, 60.4], [x0 + 1.1, 60.4], [x0, 59.2]], { od: -a, do: a, dx: 6.5, krok: 3 }));
      k.z({ mat: M.STAL }, () => { for (const x of [x0 + 2.4, x1 - 2.4]) for (const t of [-5.9, 5.9]) k.sruba(x, t, 60.05, 0.62, 0.45); });
    }
    k.z({ mat: M.GRANAT }, () => k.luk([[27.5, 60], [102.6, 60], [102.6, 60.75], [27.5, 60.75]], { od: -2.3 * DEG, do: 2.3 * DEG, dx: 7 }));
    k.z({ mat: M.ZLOTO }, () => { for (const s of [-1, 1]) k.luk([[27.5, 60], [102.6, 60], [102.6, 60.9], [27.5, 60.9]], { od: (s * 2.7 - 0.28) * DEG, do: (s * 2.7 + 0.28) * DEG, dx: 9 }); });
  }));

  // --- kratownica łopatek: stoi pod płaszczem cały czas
  const lk = { strefa: Z.LOPATKI, zar: (x, r) => 0.1 + 0.9 * prog(57, 50.5, r) };
  k.z({ mat: M.STAL, strefa: Z.LOPATKI, zar: 0.1 }, () => { k.obrecz(107.4, 111, 49.6, 57.4, 0.5); k.obrecz(147, 150, 50, 57.4, 0.5); });
  k.z({ mat: M.ZARO, ...lk }, () => {
    for (let i = 0; i < 7; i++) {
      const x = 115.4 + 4.75 * i;      // łopatka zbiera gaz idący od osi i oddaje go ku dziobowi
      k.luk([[x + 0.6, 50.4], [x + 0.2, 52.4], [x - 1.2, 54.6], [x - 3.6, 57], [x - 4.2, 56.6], [x - 2, 54.2], [x - 0.6, 52.2], [x, 50.4]], { gladko: 60, krok: 4.6 });
    }
  });
  k.z({ mat: M.STAL, strefa: Z.LOPATKI, zar: 0.2 }, () => k.dookola(24, (i) => { if (i % 3) k.klocek(110.6, 147.4, -0.55, 0.55, 50.2, 57.2, 0.2); }));
  k.dookola(zeber, () => {
    k.z({ mat: M.POLER }, () => { k.klocek(107, 150, -1.5, 1.5, 57, 58.3, 0.3); k.klocek(107, 150, -0.7, 0.7, 55.6, 57.1, 0); });
    k.z({ mat: M.GWINT, czesc: C.SRUBA, px: 0, pr: 53 }, () => k.walec([108, 0, 53], [149, 0, 53], 1.7, 1.7, { seg: 14 }));
    k.z({ mat: M.STAL }, () => { k.walec([104, 0, 53], [109, 0, 53], 2.7, 2.7, { seg: 12 }); });
  });

  // --- płaszcz: jedzie po szynach
  k.z({ czesc: C.PLASZCZ, zdejmij: 1 }, () => {
    const a = 22.5 * DEG - 0.45 * DEG;
    k.dookola(zeber, (i) => {
      k.z({ mat: M.PANCERZ }, () => {
        k.luk([[110.4, 58.7], [118.4, 58.9], [118.4, 60.3], [117.6, 60.9], [111.4, 60.7], [110.4, 59.8]], { od: -a, do: a, dx: 5, krok: 3.2 });
        k.luk([[129.8, 58.9], [164, 57], [164, 58.2], [160, 59], [146, 60.2], [130.6, 60.9], [129.8, 60.3]], { od: -a, do: a, dx: 5, krok: 3.2 });
      });
      k.z({ mat: mars && i % 4 !== 1 ? M.STAL : M.GRANAT }, () => k.luk([[119, 58.8], [129.2, 58.8], [129.2, 60.3], [119, 60.3]], { od: -a, do: a, dx: 5, krok: 3.2 }));
      // skrzela chłodzenia i luki obsługi
      k.z({ mat: M.GRAFIT }, () => k.klocek(134, 150, -5.6, 5.6, 58, 60.9, 0.3, { naroze: 1.6 })); k.z({ mat: M.STAL }, () => { for (let j = 0; j < 6; j++) k.plyta([[135.6 + 2.3 * j, -4.4], [137 + 2.3 * j, -4.4], [137 + 2.3 * j, 4.4], [135.6 + 2.3 * j, 4.4]], 60.7, 61.35, 0.45); });
      k.z({ mat: M.STAL }, () => { for (const t of [-8, 8]) k.sruba(113.6, t, 60.2, 0.7, 0.5);  });
    }, mid);
    k.z({ mat: M.ZLOTO }, () => {
      k.luk([[108.4, 58.4], [110.2, 58.4], [110.2, 60.9], [109.4, 61.4], [108.4, 60.4]], {});
      k.obrecz(118.2, 119.2, 60, 61.15, 0.2); k.obrecz(129, 130, 60, 61.15, 0.2);
    });
    if (mars) {
      // ciężki kołnierz z klocków zamiast łusek
      k.z({ mat: M.STAL }, () => k.luk([[160, 57], [170.6, 55.6], [170.6, 58.2], [168.6, 59.8], [161.4, 60.4], [160, 59.6]], { dx: 6 }));
      k.dookola(16, (i) => { k.z({ mat: i % 8 === 2 ? M.GRANAT : M.PANCERZ }, () => k.klocek(159, 172.4, -8, 8, 58.6, 61.2, 0.9, { naroze: 1.6 })); k.z({ mat: M.STAL }, () => { for (const t of [-5.4, 5.4]) k.sruba(166, t, 61, 0.9, 0.5); }); }, 11.25 * DEG);
    }
    // łuski na krawędzi spływu — ten sam motyw co na biodrach Aquili
    if (!mars) k.dookola(16, (i) => {
      const dl = i % 2 ? 15 : 19, w = 11.1;
      k.z({ mat: M.ZLOTO }, () => k.plat({ x0: 160.4, x1: 160.4 + dl, pol: (d) => w * Math.pow(1 - d, 0.8), r: (d) => 58.9 - 1.9 * d, g: () => 0.8, R: 58, nx: 8, nt: 6 }));
      k.z({ mat: M.PANCERZ }, () => k.plat({ x0: 159, x1: 158 + dl, pol: (d) => (w - 1.5) * Math.pow(1 - d, 0.8), r: (d) => 59.7 - 2.1 * d, g: () => 0.9, R: 58, nx: 8, nt: 6 }));
    }, 11.25 * DEG);
  });
  k.z({ czesc: C.PLASZCZ }, () => {
    // wózki na szynach i nakrętki śrub: widać je, gdy płaszcz odjedzie
    k.dookola(zeber, () => { k.z({ mat: M.STAL }, () => { k.klocek(150.8, 160, -3, 3, 50.6, 58, 0.4); k.klocek(111, 117, -2.6, 2.6, 57.9, 58.9, 0.2); }); });
    k.z({ mat: M.GRAFIT }, () => { k.obrecz(150.6, 153, 49.4, 58.4, 0.3); k.luk([[160, 49.6], [168, 49.4], [168, 54], [163, 57], [160, 57.4]], {}); k.dookola(40, () => k.klocek(152.6, 160.4, -0.4, 0.4, 50, 57.8, 0)); });
    k.z({ mat: M.ZARO, strefa: Z.KANAL, zar: (x, r) => (r < 49.5 ? 0.55 + 0.45 * prog(150, 168, x) : 0.2) }, () => {
      k.luk([[112, 49.3], [168, 49.1], [168, 50], [112, 50]], { dx: 9 });
      k.dookola(24, (i) => { for (const [x0, x1] of i % 2 ? [[112.4, 128], [128.6, 146], [146.6, 167.6]] : [[112.4, 137], [137.6, 157], [157.6, 167.6]]) k.luk([[x0, 48.9], [x0 + 0.4, 48.6], [x1 - 0.4, 48.6], [x1, 48.9], [x1, 49.4], [x0, 49.4]], { od: -7.1 * DEG, do: 7.1 * DEG, dx: 9 }); }, 7.5 * DEG);
    });
  });
  // zamki: puszczają pierwsze
  k.dookola(zeber * 2, () => k.z({ czesc: C.ZAMEK, px: 105.2, pr: 58.2 }, () => {
    k.z({ mat: M.STAL }, () => { k.walec([105.2, -1.9, 58.6], [105.2, 1.9, 58.6], 0.95, 0.95, { seg: 10 }); k.klocek(105, 112.6, -1.2, 1.2, 60.7, 61.8, 0.3); k.klocek(105, 106.8, -1.2, 1.2, 58.4, 61.2, 0.2); });
    k.z({ mat: M.ZLOTO }, () => k.klocek(110.2, 112, -0.7, 0.7, 61.7, 62.1, 0.1));
  }), mid / 2);

  // --- przesłony: złożone leżą na ścianie kanału, widać je od rufy
  { const D = G.drzwi, t15 = Math.tan(Math.PI / D.ile), sz = (d) => Math.max(0.5, (D.r - d * D.dl) * t15 * 0.985);
    k.dookola(D.ile, () => k.z({ czesc: C.DRZWI, px: D.x, pr: D.r, strefa: Z.DRZWI }, () => {
      k.z({ mat: M.CERAMIKA, zar: (x) => 0.45 + 0.55 * prog(D.x + 4, D.x + D.dl, x) }, () => k.plat({ x0: D.x + 0.4, x1: D.x + D.dl, pol: sz, r: () => D.r - 0.3, g: () => 1, R: D.r, nx: 9, nt: 6 }));
      k.z({ mat: M.ZARO, zar: (x) => 0.3 + 0.5 * prog(D.x + 4, D.x + D.dl, x) }, () => {
        for (const [a, b] of [[0.06, 0.3], [0.34, 0.6], [0.64, 0.9]]) k.plat({ x0: D.x + a * D.dl, x1: D.x + b * D.dl, pol: (q) => Math.max(0.35, sz(a + (b - a) * q) - 1.3), r: () => D.r - 1.2, g: () => 0.7, R: D.r, nx: 3, nt: 6 });
      });
      k.z({ mat: M.STAL, zar: 0.3 }, () => { k.walec([D.x, -sz(0) * 0.86, D.r - 0.6], [D.x, sz(0) * 0.86, D.r - 0.6], 0.9, 0.9, { seg: 10 }); });
    }));
  }

  // --- dysza: dwa rzędy płatków
  { const A = G.platek, B = G.platekW, n = A.ile, tz = Math.tan(Math.PI / n);
    k.dookola(n, (i) => k.z({ czesc: C.PLATEK_ZEW, px: A.x, pr: A.r }, () => {
      const wierzch = i % 2, r0 = A.r + (wierzch ? 0.55 : -0.35), w = (d) => (wierzch ? 1.0 : 0.94) * tz * (A.r - 8.4 * d);
      k.z({ mat: M.ZARO, strefa: Z.PLATKI, zar: (x) => 0.5 * prog(A.x + 8, A.x + A.dl, x) }, () => k.plat({ x0: A.x, x1: A.x + A.dl, pol: w, r: () => r0, g: () => 0.9, R: A.r, nx: 7, nt: 4 }));
      k.z({ mat: M.GRAFIT, strefa: Z.PLATKI, zar: (x) => 0.35 * prog(A.x + 12, A.x + A.dl, x) }, () => {
        if (wierzch) { k.plyta([[A.x + 1, -1.5], [A.x + 21, -0.8], [A.x + 21, 0.8], [A.x + 1, 1.5]], r0 - 0.1, r0 + 1.3, 0.5); k.klocek(A.x + 7, A.x + 9, -4.4, 4.4, r0 - 0.4, r0 + 0.7, 0.2); k.klocek(A.x + 16, A.x + 17.6, -3.6, 3.6, r0 - 0.4, r0 + 0.6, 0.2); }
        else for (const t of [-3.4, 0, 3.4]) k.plyta([[A.x + 3, t - 0.45], [A.x + 22.5, t * 0.86 - 0.3], [A.x + 22.5, t * 0.86 + 0.3], [A.x + 3, t + 0.45]], r0 - 0.5, r0 + 0.55, 0.3);
        k.walec([A.x, -w(0) * 0.8, r0 - 0.4], [A.x, w(0) * 0.8, r0 - 0.4], 0.95, 0.95, { seg: 9 });
      });
    }));
    k.dookola(n, (i) => k.z({ czesc: C.PLATEK_WEW, px: B.x, pr: B.r, mat: M.CERAMIKA, strefa: Z.PLATKI, zar: (x) => 0.6 + 0.4 * prog(B.x, B.x + B.dl, x) }, () => {
      const g = i % 2, w = (d) => (g ? 1.04 : 0.96) * tz * (B.r - 7 * d);
      k.plat({ x0: B.x, x1: B.x + B.dl, pol: w, r: () => B.r + (g ? 0.5 : -0.3), g: () => 0.8, R: B.r, nx: 7, nt: 4 });
      if (!g) k.z({ mat: M.ZARO }, () => k.plyta([[B.x + 2, -0.7], [B.x + 24, -0.5], [B.x + 24, 0.5], [B.x + 2, 0.7]], B.r - 2.2, B.r - 0.9, 0));
    }), 180 / n * DEG);
    // siłowniki płatków z cięgłami
    k.dookola(n / 2, () => { k.z({ czesc: C.PLASZCZ, mat: M.STAL }, () => k.walec([161, 0, 55.4], [167, 0, 55.4], 1.4, 1.4, { seg: 10 })); k.z({ czesc: C.OBRECZ, mat: M.POLER }, () => k.walec([165, 0, 55.6], [172.4, 0, 56.2], 0.7, 0.7, { seg: 8 })); }, 360 / n * DEG);
  }

  // --- iglica na wale
  k.z({ czesc: C.IGLICA, strefa: Z.IGLICA }, () => {
    k.z({ mat: M.ZARO, zar: (x) => 0.35 * prog(50, 80, x) + 0.65 * prog(80, 95, x) - 0.25 * prog(112, 140, x) }, () => {
      k.luk([[26, 0], ...IGLICA.slice().reverse().map((p) => [p[0], p[1]]).reverse(), [81, 2.9], [26, 2.9]].filter((p, i, t) => !i || p[0] !== t[i - 1][0] || p[1] !== t[i - 1][1]), { gladko: 40, krok: 1.6, seg: 40 });
    });
    k.z({ mat: M.CERAMIKA, zar: 0.8 }, () => { for (const [x, r] of [[97, 13.1], [101, 14.2], [105, 14.7], [109, 14.5]]) k.obrecz(x - 0.9, x + 0.9, r - 0.4, r + 0.55, 0.25); });
    k.z({ mat: M.STAL, zar: 0.5 }, () => { for (const x of [36, 45, 54, 63, 72]) k.obrecz(x - 0.8, x + 0.8, 2.4, 4.4, 0.3); });
  });

  if (ao) k.policzAO();
  return k.dane();
}
