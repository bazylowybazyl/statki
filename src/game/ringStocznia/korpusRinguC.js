// Wspólny przekrój całego ringu C. v to odległość od zewnętrznej krawędzi habitatu.
// Przekroje są połączone w jedną zamkniętą powłokę. Wszystkie półki i pas ruchu mają ten sam środek.
const TAU = 2 * Math.PI;
const N = 256;
const PODZIAL = TAU / N;
const dystans = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function przekrojC(M, rim) {
  // Okrąg przez środki pól C01 i C02. Poprzeczny wlot C03 jest niezależny od pierścienia.
  const pol = (M.dlugosc + M.gruboscBramy) / 2;
  const os = Math.hypot(rim + M.odRingu, pol) - rim;
  const polKanalu = 1540;
  return { os, polKanalu, dno: M.dno, ruch: -1110, poklad: -842, spod: -4350,
    wew: os - polKanalu, zew: os + polKanalu, port: os + 2060, brzeg: os + 7780 };
}

// Zmienne są tylko zewnętrzne sekcje kadłuba. Pod dużym obiektem płyta rozszerza się,
// a oś kanału, obie krawędzie i wysokość ruchu są stałe nawet w stoczni.
export function korpusRinguC(P, rim, R, kurs, porty, tranzyty, bryla, bryly) {
  const bazy = [0, ...porty.map(p => kurs - p.kurs)];
  const remont = porty.find(p => p.id === 'R01');
  const tunel = tranzyty.map(t => kurs + Math.PI / 2 - t);
  const c = Math.cos(kurs), s = Math.sin(kurs);
  const najblizszy = a => Math.min(...bazy.map(k => dystans(a, k)));
  function zasieg(a) {
    const t = Math.min(1, Math.max(0, (0.25 - najblizszy(a)) / 0.13));
    return P.brzeg + 4250 * t * t * (3 - 2 * t);
  }

  // Wierzchołek profilu i materiał ściany biegnącej od niego do następnego.
  // Przekrój od ściany habitatu, w poprzek dwóch tarasów, po fazowany pancerz i z powrotem pod spodem.
  const l = P.wew, r = P.zew, d = P.dno, h = P.poklad;
  const profil = [
    [0, -2970, 'pancerzC'], [0, h, 'metalC'], [l - 410, h, 'ramaC'],
    [l - 240, h + 130, 'pancerzC'], [l - 64, h + 130, 'ramaC'], [l, h + 52, 'szynaC'],
    [l, -1050, 'metalC'], [l - 134, -1170, 'pancerzC'], [l - 134, -1490, 'szynaC'],
    [l, -1620, 'metalC'], [l, -2110, 'pancerzC'], [l + 360, d, 'glebiaC'],
    [r - 360, d, 'pancerzC'], [r, -2110, 'metalC'], [r, -1620, 'szynaC'],
    [r + 134, -1490, 'pancerzC'], [r + 134, -1170, 'metalC'], [r, -1050, 'szynaC'],
    [r, h + 52, 'ramaC'], [r + 64, h + 130, 'pancerzC'], [r + 240, h + 130, 'ramaC'],
    [r + 410, h, 'metalC'],
    // Odległości ujemne liczymy do wewnątrz od lica zewnętrznego pancerza.
    [-1380, h, 'pancerzC'], [-1220, -933, 'szynaC'], [-970, -933, 'ramaC'],
    [-815, -780, 'pancerzC'], [-405, -780, 'metalC'], [-44, -1100, 'pancerzC'],
    [-44, -1620, 'szynaC'], [-358, -1810, 'glebiaC'], [-358, -2330, 'szynaC'],
    [-44, -2460, 'metalC'], [-44, -2780, 'pancerzC'], [-1210, -3850, 'szynaC'],
    [-1520, -3850, 'pancerzC'], [-2070, P.spod, 'szynaC'],
    [3200, P.spod, 'pancerzC'], [1460, -3670, 'metalC'], [380, -3670, 'pancerzC']
  ];
  const punkty = new Float32Array(N * profil.length * 3);
  const krawedz = [];
  let o = 0;
  for (let i = 0; i < N; i++) {
    const a = i * PODZIAL, v = zasieg(a);
    const podHala = dystans(a, 0) < 0.165;
    krawedz.push(v);
    for (const [b, z] of profil) {
      const od = rim + (b < 0 ? v + b : b);
      const x = od * Math.sin(a), y = od * Math.cos(a) - R;
      punkty[o++] = x * c - y * s;
      punkty[o++] = x * s + y * c;
      // Pod prostą halą zostaw miejsce na jej własne płyty podłogi.
      punkty[o++] = podHala && z >= -1080 ? z - (z === -1050 ? 60 : 180) : z;
    }
  }

  // Detale są stałymi instancjami. Przęsła w kształcie wycinka pierścienia mają wspólne krawędzie.
  // Powierzchnie odstawione od trasy pozwalają stawiać następne budowle bez przebudowy kanału.
  const strefy = [];
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) * PODZIAL, od = najblizszy(a);
    const wezel = od < 0.17, hala = dystans(a, 0) < 0.17;
    const tranzyt = tunel.some(t => dystans(a, t) < 0.05);
    const n = (i >> 3) % 4, sekcja = i % 8;
    const zew = zasieg(a);
    const strefa = wezel ? 'port' : tranzyt ? 'tranzyt' : ['montaz', 'techniczna', 'przeladunek', 'rezerwa'][n];
    strefy.push({ a, strefa, od: r + 470, do: zew - 1410, z: hala ? h - 180 : h });
    function klocek(rola, x, v, dl, szer, dol, gora, kat = 0, zw = 1, spadek = 0) {
      const b = bryla(rola, (rim + v) * Math.sin(a) + x * Math.cos(a),
        (rim + v) * Math.cos(a) - R - x * Math.sin(a), dl, szer, dol, gora, kat - a, false, zw);
      if (spadek) b.spadek = spadek;
      b.kolizja = false;
      bryly.push(b);
    }
    function luk(rola, v0, v1, z, wys, luz = 0) {
      const kat = PODZIAL * 0.5, dl = 2 * (rim + v0) * Math.sin(kat);
      klocek(rola, 0, (rim + (v0 + v1) / 2) * Math.cos(kat) - rim, dl - luz,
        (v1 - v0) * Math.cos(kat), z, z + wys, 0, (rim + v1) / (rim + v0));
    }
    // W R01 istniejące dno i półki podpierają dopasowany odcinek z Blendera.
    // Pomijamy wyłącznie powtarzalne wyposażenie przęseł pod nową galerią.
    if (remont) {
      const kat = a - (kurs - remont.kurs);
      const luk = Math.atan2(Math.sin(kat), Math.cos(kat)) * (rim + P.os);
      // Dalszy koniec galerii przechodzi w zadaszoną dzielnicę i przyczółek C01.
      if (luk > -9460 && luk < 19 * 946 + (rim + P.os) * PODZIAL / 2) continue;
    }
    // Rozpory schodzą z obu ścian do wiązki przewodów, głęboko pod cywilami.
    luk('szynaC', P.os - 367, P.os + 260, d - 13, 135, 14);
    for (const j of [-1, 0, 1]) {
      const v = P.os - 64 + j * 148;
      luk(j === 1 ? 'rura' : 'plytaC', v - 51, v + 51, d + 89, 113, 6);
    }
    const wzmocnienie = i % 4 === 0;
    if (wzmocnienie) {
      klocek('pancerzC', 0, P.os, 410, 1220, d, d + 413);
      for (const j of [-1, 1]) klocek('miedzC', j * 143, P.os, 42, 873, d + 413, d + 438);
    } else {
      klocek('metalC', 0, P.os, 103, 604, d + 116, d + 236);
    }
    for (const bok of [-1, 1]) {
      const v = P.os + bok * 956, skos = bok * 0.53;
      klocek('pancerzC', 0, v, 1296, wzmocnienie ? 370 : 137, d + 225, d + 427, Math.PI / 2, 1, skos);
      klocek('miedzC', 0, v, wzmocnienie ? 840 : 330, 57, d + 425, d + 448, Math.PI / 2, 1, skos);
      klocek(wzmocnienie ? 'metalC' : 'plytaC', 0, P.os + bok * 1480, wzmocnienie ? 362 : 152, 370, -2360, -877);
      klocek('bursztynC', 0, P.os + bok * 1290, 74, 26, -2060, -1710);
      if (!hala) {
        klocek('szynaC', 0, P.os + bok * 1630, 254, 395, -876, -634);
        klocek(i % 4 === 0 ? 'bielC' : 'turkusC', 0, P.os + bok * 1510, 103, 55, -633, -602);
        klocek('nawigacjaC', 325, P.os + bok * 1610, 206, 35, -1365, -1314);
      }
    }
    // Kołnierz zewnętrzny. Lampy w uskoku, opasujące rygle i grube żebra pod pokładem.
    if (!wezel) {
      const v0 = krawedz[i], v1 = krawedz[(i + 1) % N];
      const dl = (rim + zew) * PODZIAL, yaw = Math.atan2(v1 - v0, dl);
      for (let j = -2; j <= 2; j++) {
        const x = j * dl / 5.25;
        klocek((j + i) % 3 ? 'oknoC' : 'metalC', x,
          (v0 + v1) * 0.5 - 357 + x * (v1 - v0) / dl - 6, 148, 55, -2110, -2055, yaw);
      }
      if (i % 3 === 0) {
        klocek('szynaC', 0, zew - 125, 643, 701, -3120, -882, yaw);
        klocek('ramaC', 0, zew + 220, 334, 121, -2650, -1200, yaw);
        klocek('lampkaC', 0, zew + 288, 133, 35, -1690, -1614, yaw);
      }
    }
    if (i % 4 === 0) {
      klocek('pancerzC', 0, zew * 0.48, 552, zew * 0.8, -4640, -3790);
      klocek('szynaC', 0, zew * 0.51, 313, zew * 0.66, -4780, -4560);
    }
    if (hala) continue;

    // Podstawa ściany habitatu — doki techniczne, ganki i rozdzielnie. Cztery tranzyty mają wolne wyloty.
    luk('pomostC', 24, l - 616, h - 12, 86, 24);
    luk('szynaC', l - 797, l - 575, h + 66, 45, 28);
    if (!tranzyt) {
      // Wsporniki galerii kotwią się w ścianie wewnętrznej. Przednia część wisi nad instalacjami.
      const galeria = sekcja <= 2 && !wezel;
      if (galeria) {
        luk('szynaC', 185, 2180, 1490, 451, 10);
        luk('metalC', 208, 2350, 1900, 133, 34);
        luk('pancerzC', 298, 1870, 2031, 168, 71);
        luk('metalC', 1820, 2240, 1450, 122, 34);
        for (let j = -3; j <= 3; j++) {
          klocek(j === 0 ? 'lampkaC' : 'oknoC', j * 137, 2176, 105, 50, 1652, 1730);
        }
        for (const j of [-1, 1]) {
          klocek('szynaC', j * 413, 1252, 1624, 223, 686, 1084, Math.PI / 2, 1, 0.83);
          klocek('miedzC', j * 413, 1420, 685, 53, 791, 847, Math.PI / 2, 1, 0.83);
        }
        for (let j = 0; j < 3; j++) klocek('plytaC', 0, 620 + j * 465, 884, 358, 2196, 2274);
      }
      luk('pancerzC', 0, 1030, h, 1200, 24);
      luk('metalC', 40, 1080, 354, 124, 29);
      klocek('szynaC', 0, 1040, 956, 77, -290, 249);
      klocek('ramaC', 0, 990, 1096, 264, -489, -266);
      for (let j = -2; j <= 2; j++) {
        klocek((j + i) % 4 ? 'oknoC' : 'pancerzC', j * 174, 1084, 119, 22, 38, 89);
      }
      if (i % 4 === 0 || galeria) {
        const z = galeria ? 1510 : sekcja === 4 && n === 1 ? 1780 : 1040;
        klocek('metalC', 0, 688, 548, 1360, -765, z, 0, 0.73);
        klocek('pancerzC', 0, 538, 442, 1060, z - 14, z + 128, 0, 0.76);
        klocek('szynaC', 0, 1363, 305, 53, 610, z - 85);
        for (const j of [-1, 1]) klocek('oknoC', j * 74, 1394, 46, 22, 693, z - 172);
        if (!galeria && z > 1500) {
          for (const j of [-1, 1]) {
            klocek('szynaC', j * 117, 570, 57, 91, z + 103, z + 660 + j * 130);
            klocek('czerwienC', j * 117, 570, 61, 96, z + 660 + j * 130, z + 702 + j * 130);
          }
        }
      } else {
        for (const j of [-1, 1]) {
          klocek('szynaC', j * 278, 567, 482, 712, 478, 548);
          klocek('pomostC', j * 278, 567, 375, 574, 545, 580);
        }
      }
      if (sekcja < 4) {
        klocek('plytaC', 0, 2225, 948, 1410, -768, -521, 0, 0.91);
        if (n % 2 === 0) {
          for (let j = -2; j <= 2; j++) klocek('szynaC', 0, 2240 + 219 * j, 645, 113, -522, -489);
        } else {
          klocek('metalC', 0, 2230, 668, 1060, -529, -397, 0, 0.81);
          for (const j of [-1, 1]) klocek('szynaC', j * 128, 2225, 151, 840, -404, -361);
        }
      } else {
        for (let j = -1; j <= 1; j++) {
          klocek('pancerzC', j * 318, 2210, 246, 1472, -772, -594);
          klocek('ramaC', j * 318, 2210, 128, 1376, -595, -541);
        }
      }
    }
    if (wezel) continue;
    // Pokłady zewnętrzne. Przerwy w detalach są rzeczywistą rezerwą pod budowle.
    const a0 = r + 465, b0 = Math.min(krawedz[i], krawedz[(i + 1) % N]) - 1540;
    const m = (a0 + b0) * 0.5;
    luk('pomostC', a0, m - 53, h - 11, 84, 36);
    luk('plytaC', m + 53, b0, h - 11, 84, 36);
    luk('szynaC', m - 60, m + 60, h - 5, 57, 8);
    if (tranzyt) {
      for (const j of [-1, 1]) klocek('lampkaC', j * 393, m, 38, b0 - a0 - 480, -764, -745);
      continue;
    }
    if (n === 0) {
      // Montaż — klinowe łoża pod stelaże.
      klocek('szynaC', 0, m, 934, b0 - a0 - 442, -769, -663, 0, 1.07);
      for (const j of [-1, 1]) {
        klocek('pancerzC', j * 370, m, 174, b0 - a0 - 540, -670, -528);
        klocek('dzwigC', j * 370, m, 74, b0 - a0 - 730, -527, -488);
      }
      for (let j = -2; j <= 2; j++) klocek('ramaC', 0, m + 617 * j, 671, 199, -662, -576);
    } else if (n === 1) {
      // Rozrząd techniczny pod lekko wyniesionymi obudowami.
      for (const j of [-1, 1]) {
        klocek('pancerzC', j * 302, m, 565, b0 - a0 - 421, -769, -433);
        klocek('metalC', j * 302, m, 479, b0 - a0 - 596, -441, -342);
        for (let k = -1; k <= 1; k++) klocek('szynaC', j * 302 + k * 118, m, 70, 2810, -342, -306);
      }
    } else if (n === 2) {
      // Nabrzeże — dwa płaskie pola z zaczepami i znacznikami na rogach.
      for (const j of [-1, 1]) {
        const v = m + j * 1138;
        klocek('pancerzC', 0, v, 1146, 1854, -769, -692, 0, 1.04);
        klocek('pomostC', 0, v, 972, 1600, -691, -653);
        for (const k of [-1, 1]) klocek('bursztynC', k * 410, v + j * 661, 51, 246, -654, -630);
        if (sekcja > 0 && (i + j + 1) % 3 === 0) {
          for (const k of [-1, 0, 1]) {
            klocek(k === 0 ? 'pancerzC' : 'ladunekC', k * 282, v, 249, 911 + 152 * k, -656, -384);
            klocek('plytaC', k * 282, v, 187, 763 + 152 * k, -387, -352);
          }
        }
      }
    }
    if (sekcja === 0) {
      klocek('pancerzC', 0, zew - 1320, 1140, 2210, -862, -467, 0, 0.66);
      klocek('metalC', 0, zew - 1400, 979, 1820, -472, -356, 0, 0.61);
      klocek('lampkaC', 0, zew - 736, 401, 90, -356, -325);
    }
  }
  return { profil, punkty, krawedz, strefy, n: N };
}
