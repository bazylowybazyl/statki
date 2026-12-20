// C — jedna hala przelotowa wzdłuż stycznej do ringu. X = kierunek przelotu, Y = od Ziemi, Z = góra.
// Wszystko w jednostkach świata. Zamknięty dach i nadproża mają osobną partię obrazu do przekroju.
import { przekrojC } from './korpusRinguC.js';
import { drogaMegastacji } from './drogaMegastacji.js';

export function wymiaryMegastacji(A) {
  const odRingu = 5300, doBramy = 7.5 * A.L;
  return { wariant: 'C', A, dlugosc: 8 * A.L, odRingu, doBramy, szerokosc: odRingu + doBramy, polowaObrysu: 5 * A.L,
    wlotS: 4200, wlotH: 2800, podejscie: 4200, gruboscBramy: 620, dokL: 3300, dokS: 2300, dno: -2700 };
}

export function zbudujMegastacje(M, srodekRingu, rim, luk, okno, osie = [], tranzyty = [], orbita = null) {
  const { A, dlugosc, szerokosc, gruboscBramy, wlotS, wlotH, dokL, dokS } = M;
  const L = dlugosc / 2, Y = M.doBramy, W = wlotS / 2, H = wlotH / 2;
  const th = luk.srodek, kurs = th - Math.PI / 2, c = Math.cos(kurs), s = Math.sin(kurs);
  const R = rim + M.odRingu, P = przekrojC(M, rim);
  const porty = osie.map(({ id, kurs }) => ({ id, kurs,
    x: srodekRingu.x - (rim + P.port) * Math.sin(kurs), y: srodekRingu.y + (rim + P.port) * Math.cos(kurs) }));
  if (orbita) for (const p of porty) if (p.id === 'R01') p.promienKanalu = orbita.r;
  const poczatek = { x: srodekRingu.x - R * s, y: srodekRingu.y + R * c };
  const pkt = (x, y, z = 0) => ({ x: poczatek.x + x * c - y * s, y: poczatek.y + x * s + y * c, z });
  const bryly = [], ruchome = [], komorki = [];
  const punkty = { porty, wloty: [], doki: [], wawoz: [], mosty: [], bramy: [], nabrzeza: [], bastiony: [], przemysl: [],
    start: { ...pkt(0, Y + M.podejscie), kurs: kurs - Math.PI / 2 },
    startWzdluz: { ...pkt(-L - gruboscBramy - 3700, 0), kurs },
    srodek: { ...pkt(0, 0), kurs } };
  // Środek rzutu, pełne rozmiary w planie, spód i wierzch. Wariant trapezu pozwala fazować pancerz.
  function ksztaltBryly(rola, x, y, dx, dy, z0, z1, kat = 0, dach = false, zwezenie = 1) {
    const b = { ...pkt(x, y, (z0 + z1) / 2), sx: dx / 2, sy: dy / 2, sz: (z1 - z0) / 2,
      yaw: kurs + kat, rola, kolizja: true, komorka: -1, dach };
    if (zwezenie !== 1) { b.ksztalt = 'trapez'; b.zwezenie = zwezenie; b.przesuniecie = 0; }
    return b;
  }
  function bryla(...args) {
    const b = ksztaltBryly(...args);
    bryly.push(b);
    return b;
  }
  function znak(rola, x, y, dx, dy, z, h = 12, kat = 0, dach = false) {
    bryla(rola, x, y, dx, dy, z, z + h, kat, dach).kolizja = false;
  }
  const pary = [-1, 1];
  // Litery i numery na płytach są z tych samych instancji co reszta makiety.
  function napis(tekst, x, y, z, krok, kolor, strona, poprzecznie = false, dach = false) {
    const znaki = { C: 'afed', 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgecd' };
    const kreski = [['a', 2, 0, 1, 2], ['b', 1, 1, 2, 1], ['c', -1, 1, 2, 1], ['d', -2, 0, 1, 2],
      ['e', -1, -1, 2, 1], ['f', 1, -1, 2, 1], ['g', 0, 0, 1, 2]];
    for (let i = 0; i < tekst.length; i++) {
      const t = (i - (tekst.length - 1) / 2) * 3.5;
      for (const [n, a, b, d, h] of kreski) {
        if (!znaki[tekst[i]].includes(n)) continue;
        const dl = (d === 1 ? 0.39 : 2) * krok, sz = (h === 1 ? 0.39 : 2) * krok;
        if (poprzecznie) znak(kolor, x - (b + t) * krok, y, sz, 16, z + a * krok - dl / 2, dl, 0, dach);
        else if (strona === 'odKosmosu') znak(kolor, x - (b + t) * krok, y - a * krok, sz, dl, z);
        else if (strona) znak(kolor, x, y + strona * (b + t) * krok, 16, sz, z + a * krok - dl / 2, dl, 0, dach);
        else znak(kolor, x + a * krok, y - (b + t) * krok, dl, sz, z);
      }
    }
  }
  // Cała obręcz i oba pola mają wspólny kanał. W hali pokłady dochodzą do jego krawędzi.
  for (const str of pary) {
    for (let j = -15; j <= 15; j++) {
      const x = j * 490;
      const r = rim + P.os + str * P.polKanalu;
      const y = Math.sqrt(r * r - x * x) - R;
      znak('turkusC', x, y + str * 53, j % 4 === 0 ? 287 : 95, 34, -863, 22, -Math.asin(x / r));
    }
    punkty.wawoz.push(pkt(0, P.os - M.odRingu + str * 705, P.ruch));
  }
  // Portale: tafla zajmuje wyłącznie wolny prześwit. Poniżej pasa cywilnego nie ma progu.
  for (const koniec of pary) {
    const x = koniec * (L + gruboscBramy / 2), lico = koniec * (L + gruboscBramy);
    const brama = { ...pkt(x, 0), id: koniec < 0 ? 'C01' : 'C02', kurs: koniec < 0 ? kurs : kurs + Math.PI, gardziel: wlotS };
    punkty.bramy.push(brama);
    punkty.wloty.push({ ...brama, typ: 'przelot', wnetrze: pkt(koniec * (L - 2400), 0),
      korytarz: { od: pkt(lico + koniec * 5400, 0), do: pkt(0, 0), szer: wlotS } });
    znak('pole', x, 0, wlotS, 12, -H, wlotH, Math.PI / 2);
    bryla('pancerzC', x, 0, gruboscBramy, wlotS + 1100, H, 2280, 0, true);
    znak('turkusC', lico, 0, 48, wlotS, H, 58, 0, true);
    // Od środka widać numer wyjścia również po wykonaniu skrętu przy C03.
    bryla('szynaC', koniec * (L - 135), 0, 270, 1820, 1160, 1560, 0, true);
    napis(brama.id, koniec * (L - 280), 0, 1355, 76, 'bielC', -koniec, false, true);
    for (const str of pary) {
      bryla('pancerzC', x, str * 3560, gruboscBramy, 2920, -2350, 2220);
      bryla('szynaC', lico, str * (W + 240), 320, 480, -1640, 2060);
      znak('turkusC', lico + koniec * 164, str * (W + 66), 15, 70, -H, wlotH);
      for (let j = -2; j <= 2; j++) {
        znak('bielC', lico + koniec * 165, str * (W + 335), 20, 90, j * 530, 180);
        const z = 520 * j;
        if (Math.abs(j) === 2) {
          bryla('ramaC', lico, str * 3800, 220, 2100, z, z + 230);
          for (let k = -4; k <= 4; k++) znak('oknoC', lico + koniec * 115, str * 3800 + k * 205, 18, 110, z + 85, 38);
        } else {
          for (const q of pary) bryla('ramaC', lico, str * 3800 + q * 920, 180, 260, z, z + 310);
        }
      }
      bryla('szynaC', lico, str * 3800, 98, 1440, -580, 820);
      napis(brama.id, lico + koniec * 55, str * 3800, 125, 141, 'bielC', koniec);
      for (let j = 0; j < 9; j++) {
        znak('bursztynC', lico + koniec * 55, str * 3800 + (j - 4) * 143, 18, 90, -441, 58);
        bryla('szynaC', lico, str * 3800 + (j - 4) * 228, 90, 142, -2020, -1230);
      }
      for (let j = 0; j < 3; j++) znak('bursztynC', lico + koniec * (310 + j * 205), str * 1850, 70, 180, -930);
    }
  }

  // Pokrycie i poprzeczne wręgi. Wysoka kamera dostaje przekrój, niska widzi wnętrze pod dachem.
  bryla('pancerzC', 0, 0, dlugosc, 10040, 1840, 2160, 0, true);
  for (let j = -5; j <= 5; j++) {
    const x = j * 1220;
    bryla('szynaC', x, 0, 210, 9900, 1530, 1840, 0, true);
    for (let i = -2; i <= 2; i++) {
      bryla('szynaC', x, i * 285, 1110, 175, 2160, 2240, 0, true);
      bryla('ramaC', x + 510, i * 285, 105, 166, 1730, 1840, 0, true);
    }
    for (const str of pary) {
      znak('bielC', x, str * 1700, 80, 1750, 1510, 22, 0, true);
      bryla('ramaC', x, str * 2900, 1160, 3950, 2160, 2360, 0, true);
      bryla('pancerzC', x, str * 2150, 850, 1850, 2360, 2440, 0, true);
      znak('bielC', x, str * 970, 360, 40, 2360, 12, 0, true);
    }
  }

  // 01–03 od Ziemi, 04 i 06 po drugiej stronie, 05 we wnęce przy podejściu od kosmosu.
  const strefy = ['huta', 'magazyn', 'refit', 'refit', 'hangar', 'magazyn'];
  for (const str of pary) {
    bryla('hala', 0, str * 3600, dlugosc, 3000, -2480, -840);
    if (str < 0) bryla('szynaC', 0, -4910, dlugosc, 380, -840, 1840);
    else for (const bok of pary) bryla('szynaC', bok * (L + W) / 2, 4910, L - W, 380, -840, 1840);
    const sciana = str > 0 ? W + 330 : W;
    for (const x of [-6430, -sciana, sciana, 6430]) {
      // Powyżej niskiego cokołu przegrody odsłaniają się wraz z dachem. Widać też rufę w bocznym doku.
      bryla('pancerzC', x, str * 3450, 510, 2540, -840, 210);
      bryla('pancerzC', x, str * 3450, 510, 2540, 210, 1840, 0, true);
      bryla('ramaC', x, str * 2400, 650, 540, -840, 490);
      bryla('ramaC', x, str * 2400, 650, 540, 490, 1740, 0, true);
      for (let j = 0; j < 4; j++) znak('bielC', x, str * 2120, 235, 25, -520 + j * 570, 55, 0, j >= 2);
      for (const bok of pary) {
        const q = x + bok * 258;
        for (let j = 0; j < 5; j++) {
          const y = str * (2940 + j * 365);
          bryla('szynaC', q, y, 108, 146, -825, 190);
          bryla('szynaC', q, y, 108, 146, 190, 1630, 0, true);
          znak('oknoC', q + bok * 61, y, 16, 105, 550, 108, 0, true);
        }
      }
    }
    for (const miejsce of [-4220, 0, 4220]) {
      const i = komorki.length, typDoku = strefy[i];
      const x = i === 4 ? -4090 : miejsce, y = i === 4 ? 6800 : str * 3460;
      const okret = i === 2 || i === 4, towar = typDoku === 'huta' || typDoku === 'magazyn';
      const kolor = towar ? 'bursztynC' : 'turkusC';
      const dok = { i, ...pkt(x, y), kurs, typDoku, okret };
      komorki.push({ i, theta: Math.atan2(dok.y - srodekRingu.y, dok.x - srodekRingu.x), typDoku, okret });
      punkty.doki.push(dok);
      if (towar) punkty.nabrzeza.push(dok);
      bryla('dnoDoku', x, y, dokL, dokS, -840, -795);
      for (const bok of pary) {
        znak(kolor, x, y + bok * 990, 2930, 38, -794);
        znak(kolor, x + bok * 1480, y, 42, 1980, -794);
        for (let j = -1; j <= 1; j++) {
          bryla('ramie', x + j * 830, y + bok * 810, 240, 280, -795, -370);
          znak('bielC', x + j * 830, y + bok * 810, 118, 52, -370);
        }
        // Dźwigi przy tylnej ścianie, z wysięgnikiem nad stanowiskiem.
        const q = x + bok * 1160;
        bryla('dzwigC', q, y + str * 1070, 150, 230, -795, 1180);
        bryla('dzwigC', q, y + str * 160, 190, 2100, 1000, 1190, 0, true);
        znak(kolor, q, y - str * 860, 120, 110, 955, 46, 0, true);
      }
      if (okret) {
        bryla('okret', x - 150, y, A.L - 300, A.W, -280, A.H - 280);
        bryla('okretNadbudowa', x + A.L / 2 - 150, y, 300, A.W * 0.61, -210, 50);
        bryla('okretNadbudowa', x - 350, y, 405, 380, 95, 210);
        for (const bok of pary) znak('turkusC', x - A.L / 2 - 12, y + bok * 130, 25, 115, -170, 115);
      }
      // Okna galerii, podesty i oznaczenia numerów stanowisk na posadzce.
      for (let j = -6; j <= 6; j++) {
        znak(kolor, x + j * 245, y + str * 1240, 170, 42, 650, 60);
        znak('oknoC', x + j * 245, y + str * 1240, 140, 42, 820, 35);
      }
      napis('0' + (i + 1), x - 1160, y, -790, 106, kolor, 0);
      for (let k = -4; k <= 4; k++) {
        const q = x + 340 * k;
        bryla('ramaC', q, y + str * 1210, 265, 100, -824, -235);
        if (towar) bryla(k % 3 ? 'ladunekC' : 'magazyn', q, y + str * 1140, 262, 185, -232, 45);
        else znak(kolor, q, y + str * 1140, 130, 45, -450, 76);
        if (i !== 4) znak('szynaC', q, str * 1980, 170, 135, -940, 24);
      }
    }
  }

  // Cały przemysł po zewnętrznej stronie hali. Piece i skład flankują podejście do C03.
  bryla('pancerzC', 0, (Y + 5100) / 2, dlugosc, Y - 5100, -2280, -840, 0, false, 0.77);
  bryla('hala', 4100, 6840, 3850, 3560, -840, 1350);
  bryla('ramaC', 4100, 6750, 3540, 3050, 1350, 1540);
  for (let i = -3; i <= 3; i++) {
    bryla('szynaC', 4100 + i * 425, 6670, 275, 2310, 1540, 1620);
    bryla('szynaC', 6025, 6840 + i * 445, 220, 325, -350, 1230);
    for (let k = 0; k < 4; k++) znak('oknoC', 6145, 6840 + i * 445, 35, 205, 205 + k * 218, 48);
  }
  for (const bok of pary) {
    const x = bok * 4270;
    bryla('hala', x, 10320, 2860, 3470, -840, -570);
    punkty.przemysl.push({ ...pkt(x, 10320, 1650), typ: bok < 0 ? 'huta' : 'magazyn' });
    if (bok < 0) {
      for (const j of pary) {
        const q = x + j * 680;
        bryla('huta', q, 10320, 1270, 3130, -570, 230);
        for (let k = 0; k < 4; k++) {
          bryla('maszyny', q, 10320, 1160, 2250, 230 + k * 330, 490 + k * 330);
          znak('piecC', q, 10320, 1120, 2190, 490 + k * 330, 70);
        }
        bryla('szynaC', q, 10320, 1230, 2310, 1550, 1680);
      }
    } else {
      for (let q = -2; q <= 2; q++) for (let r = 0; r < 3; r++) {
        bryla((q + r) % 3 === 0 ? 'ladunekC' : 'magazyn', x + q * 520, 9340 + r * 870,
          460, 750, -570, 100 + ((q + 2 * r + 5) % 4) * 220);
      }
    }
  }
  // C03 — wlot promieniowy z kosmosu. Za nim skrzyżowanie w kształcie T nad kanałem cywilnym.
  const brama = { ...pkt(0, Y - gruboscBramy / 2), kurs: punkty.start.kurs, id: 'C03', gardziel: wlotS };
  punkty.bramy.push(brama);
  punkty.wloty.push({ ...brama, typ: 'kosmos', wnetrze: pkt(0, 6800),
    korytarz: { od: pkt(0, Y + M.podejscie + A.L), do: pkt(0, 0), szer: wlotS } });
  znak('pole', 0, Y - gruboscBramy / 2, wlotS, 12, -H, wlotH);
  // Na froncie piętra okien dają miarę rozmiaru bramy, a światła wskazują jej środek.
  for (let i = -10; i <= 10; i++) {
    znak('oknoC', i * 182, Y + 10, 112, 26, 2170, 41, 0, true);
    if (Math.abs(i) > 3) {
      bryla('pancerzC', i * 175, Y + 22, 140, 62, 1570, 2020, 0, true);
      znak('bielC', i * 175, Y + 62, 90, 20, 1620, 42, 0, true);
    }
  }
  for (let i = -3; i <= 3; i++) znak('turkusC', i * 136, Y + 45, 114, 55, 1560 + Math.abs(i) * 112, 105, 0, true);
  // Ściany wnęki 05.
  bryla('pancerzC', -5920, 6800, 310, 3400, -840, 1840);
  bryla('pancerzC', -4090, 8280, 3980, 430, -840, 1840);
  bryla('pancerzC', -4090, 6800, 3980, 3400, 1840, 2160, 0, true);
  // Podłużny świetlik i strop trzeciej bramy należą do tego samego przekroju co główna hala.
  bryla('pancerzC', 0, (Y + 5020) / 2, 4400, Y - 5020, 1840, 2160, 0, true);
  bryla('szynaC', 0, Y - gruboscBramy / 2, wlotS + 1100, gruboscBramy, H, 2410, 0, true);
  znak('turkusC', 0, Y + 10, wlotS, 42, H, 55, 0, true);
  for (let i = 0; i < 6; i++) {
    const y = 5430 + i * 1170;
    bryla('szynaC', 0, y, wlotS, 192, 1540, 1840, 0, true);
    for (const bok of pary) {
      znak('bielC', bok * 1430, y, 860, 78, 1510, 30, 0, true);
      bryla('ramaC', bok * 1160, y, 1690, 1030, 2160, 2260, 0, true);
    }
  }
  for (const bok of pary) {
    // Boczne baszty i numery widać z daleka, także przy zgaszonym HUD.
    const x = bok * 3600;
    bryla('pancerzC', x, Y - 360, 3000, 720, -2280, 2580);
    bryla('szynaC', x, Y + 25, 1970, 92, -630, 895);
    napis(brama.id, x, Y + 74, 145, 169, 'bielC', 0, true);
    bryla('ramaC', x, Y - 625, 2490, 1380, 2580, 2770);
    bryla('szynaC', x, Y - 625, 2180, 1140, 2770, 3160);
    znak('oknoC', x, Y - 620, 2210, 1160, 2890, 57);
    bryla('pancerzC', x, Y - 620, 2370, 1270, 3160, 3330);
    bryla('szynaC', x + bok * 640, Y - 600, 68, 105, 3330, 3970);
    znak('czerwienC', x + bok * 640, Y - 600, 76, 110, 3970, 67);
    for (const z of [-1670, -1210, 1170, 1750]) {
      bryla('ramaC', x, Y + 60, 2110, 164, z, z + 260);
      for (let k = -4; k <= 4; k++) znak('oknoC', x + k * 205, Y + 150, 128, 24, z + 100, 54);
    }
    bryla('szynaC', bok * (W + 215), Y, 430, 340, -1690, 2360);
    znak('turkusC', bok * (W + 50), Y + 175, 70, 32, -1300, 2700);
    for (let j = -2; j <= 2; j++) znak('bielC', bok * (W + 295), Y + 180, 90, 30, j * 540, 180);
    // Od C03 do skrzyżowania: brak ściany na wysokości stanowiska 05.
    bryla('pancerzC', bok * 2450, 10260, 700, 3520, -841, 1840);
    for (let j = 0; j < 5; j++) {
      const y = 8870 + 692 * j;
      bryla('ramaC', bok * 2240, y, 276, 285, -840, 1820);
      znak('bielC', bok * 2100, y, 12, 125, 160, 670);
    }
    bryla('szynaC', bok * 1790, 7660, 370, 11100, -1080, -780);
    for (let j = 0; j < 22; j++) {
      const y = 2460 + j * 495;
      znak('turkusC', bok * 1660, y, 40, 210, -778);
      znak('bielC', bok * 1810, y, 55, 180, -778, 12, -bok * 0.6);
    }
    // Znaki są pod belkami świetlnymi, czytelne zza rufy podczas zbliżania się do rozjazdu.
    const dx = bok * 1060;
    bryla('szynaC', dx, 4140, 2120, 240, 1140, 1840, 0, true);
    napis(bok < 0 ? '01' : '02', dx, 4270, 1330, 72, 'bielC', 0, true, true);
    for (let k = 0; k < 5; k++) {
      const offset = (2 - Math.abs(2 - k)) * 56;
      znak('turkusC', dx + bok * (615 + offset), 4270, 120, 20, 1155 + 72 * k, 70, 0, true);
    }
  }
  // Wyraźne oznaczenia C01 / C02 widoczne też w przekroju z góry.
  for (const bok of pary) {
    const x = bok * 1340;
    for (let j = 0; j < 5; j++) {
      const krok = (2 - Math.abs(2 - j)) * 65;
      znak('turkusC', x + bok * krok, 3280 + j * 83, 106, 80, -836, 12);
    }
    napis(bok < 0 ? '01' : '02', bok * 795, 3446, -834, 85, 'bielC', 'odKosmosu');
  }
  // Przyczółki dochodzą od ściany habitatu do tylnej ściany hali, także na końcach prostej.
  for (let i = -4; i <= 4; i++) {
    const a = i * (orbita ? 1620 / R : .033), h = (R - 4840) / Math.cos(a) - rim;
    const d = rim + h / 2;
    bryla('most', -d * Math.sin(a), d * Math.cos(a) - R, 1400, h, -2130, 1120, a);
    bryla('pancerzC', -d * Math.sin(a), d * Math.cos(a) - R, 1160, h, 1120, 1610, a);
  }
  const droga = drogaMegastacji(P, rim, R, kurs, ksztaltBryly, ruchome, porty, tranzyty, orbita);
  return { wariant: 'C', wymiary: M, bryly, droga, ruchome, komorki, punkty, n: komorki.length, luk, okno, poczatek,
    srodekRingu, rim, przekroj: { vHal: M.odRingu, vKreg: P.os, vZew: szerokosc, dno: M.dno, dach: 2160 } };
}
