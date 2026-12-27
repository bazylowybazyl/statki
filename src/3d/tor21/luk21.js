// OBWÓD TORU W OBRAZIE (czyste, bez three): gdzie na łuku i na zjeździe do miasta A stoją przęsła i jak je wygiąć. Drogę zna
// `src/game/tor21/obwod21.js`; tu powstają miejsca części (raz na trasę), dane wygięcia dla karty i ruch iglicy zwrotnicy.
//
// Część jest prosta jak każde przęsło (X od −946 do 946). Karta gnie ją wzdłuż łuku: środek części to poza drogi, a dalej liczy się
// krzywizna w osiach środka i skręcenie na metr (`ustawienie` w `materialToru.js`). Przy najciaśniejszym łuku (90 km) błąd na końcu części ma
// ułamek metra, więc sąsiednie przęsła schodzą się bez uskoku.
import { IGLICA, MOST_POWROTU, RAMIE_PRZESEL, S_OBWODU, S_POWROTU, ZA_KONCEM, Z_TORU, naObwodzie, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';
import { TRYB, WYSOKOSC_SWIATA } from '../../game/tor21/stale21.js';
import { MIEJSC_GOSCI } from './siecToru21.js';

const L = 1892, H = 700;
/** Miejsca w buforze zajęte przez rzeczy, które jadą: 0 — platforma gracza, z siecią kolei w mieście A dalej `MIEJSC_GOSCI` miejsc statków z kolejki. */
export const MIEJSCE_GRACZA = 0, STALE_MIEJSCA = 1, staleMiejsca = (trasa) => (trasa.siec ? STALE_MIEJSCA + MIEJSC_GOSCI : STALE_MIEJSCA);
/** Droga na obwodzie zapisana dla karty: zaczyna się daleko od dróg na ringu, więc światło platformy nie trafi na obcą szynę. */
export const DROGA_OBWODU = 3e6;
/** Droga przęseł łącznic: jeszcze dalej, żeby światło platformy gracza nigdy do nich nie trafiło (numer przęsła zostaje w `s`). */
const DROGA_LACZNIC = 4e6;
/** Droga na moście powrotu z miasta B: przed obwodem, tak samo daleko od niego. Rośnie z drogą ringu, czyli pod prąd jazdy, bo przęsła mostu stoją jak na pasie głównym. */
const DROGA_MOSTU = -1e6;
/** To samo dla mostu, którym powrót do portu schodzi z pasa powrotnego na tor główny (`MOST_A`). */
export const DROGA_MOSTU_A = -1.3e6;
/** Części mostu powrotu: ta sama szyna co na łuku i na środku, gdzie stoi na stałe, jej kil. */
export const CZESCI_MOSTU = Object.freeze({ szyna: 'wiraz-szyna', kil: 'wiraz-kil' });

/**
 * Gdzie dla obrazu jest platforma w drodze `s`: `luk` — na szynie z `utworzLuk` (obwód, most powrotu i dalej), `u` — jej droga w miarze przęseł łuku, `sr` — miejsce
 * na ringu, `zwrot` — czy jedzie z rosnącą drogą swoich przęseł, `nr` — numer odcinka sieci kolei w mieście A (od 3; na trzech dawnych drogach 0).
 */
export function miejsceNaLuku(trasa, s, wy) {
  const n = trasa.siec ? nrDrogi(s) : 0; wy.nr = n > 2 ? n : 0; wy.lad = false;
  if (trasa.siec?.lad && n > 2) {
    const q = trasa.odcinek(s);
    if (q.lad) { wy.lad = wy.luk = true; wy.zwrot = 1; wy.u = s - q.s0; wy.sr = q.naRing(wy.u); return wy; }
  }
  if (n > 2) { const q = trasa.odcinek(s), u = s - q.s0, m = q.zwrot < 0 && q.naMoscie(u); wy.luk = m; wy.zwrot = q.zwrot; wy.sr = q.naRing(u); wy.u = m ? DROGA_MOSTU_A - u : u; return wy; }
  const P = naPowrocie(s) ? trasa.powrot : null, x = P ? s - S_POWROTU - P.wMostu : 0;
  wy.luk = P ? x > 0 : naObwodzie(s); wy.zwrot = P ? -1 : 1; wy.sr = P ? trasa.sRingu(s) : s; wy.u = P ? DROGA_MOSTU - x : s - S_OBWODU; return wy;
}

/** Lustro `ustawienie` dla miejsca na obwodzie: punkt części → metry względem środka ringu. `m` — { x, y, z, kurs, kat, roll, skret, ky, kz }. */
export function wygnijPunkt(m, p, wy = [0, 0, 0]) {
  const x = p[0], d = m.skret * x, cd = Math.cos(d), sd = Math.sin(d), a = p[1] * cd - p[2] * sd, b = p[1] * sd + p[2] * cd, X = x * (1 - m.ky * a - m.kz * b), y = a + m.ky * x * x / 2, z = b + m.kz * x * x / 2;
  const c = Math.cos(m.roll), s = Math.sin(m.roll), Y = y * c - z * s, Z = y * s + z * c, ck = Math.cos(m.kat), sk = Math.sin(m.kat), q = X * ck - Z * sk, co = Math.cos(m.kurs), so = Math.sin(m.kurs);
  wy[0] = m.x + q * co - Y * so; wy[1] = m.y + q * so + Y * co; wy[2] = m.z + X * sk + Z * ck; return wy;
}

/**
 * Miejsca przęseł obwodu. `opis.obwod` z zestawu: `luk` — części kolejnych przęseł łuku (wzór na `luk.length` przęseł), `zjazd` — części zjazdu
 * liczone od końca, `podpora` — słup pod zjazdem, `lacznice` — [{ srodek, przesla }], przęsła od −23 do 23 licząc od dworca. Bez opisu (stary zestaw) albo bez obwodu w trasie lista jest pusta.
 */
export function utworzLuk({ trasa, opis, czesci }) {
  const O = trasa.obwod, wzor = opis.obwod, elementy = [], K = trasa.o.krok;
  if (O && wzor) {
    const ile = Math.round(O.uPowrotu / K), dl = O.uPowrotu / ile, n = wzor.luk.length;
    for (let i = 0; i < ile; i++) elementy.push({ u: (i + .5) * dl, skala: dl / K, ids: wzor.luk[i < ile / 2 ? i : n - ile + i], zjazd: false });
    const ile2 = Math.floor((O.koniec - O.uZjazdu) / K), m = wzor.zjazd.length; for (let i = -ZA_KONCEM.przesel; i < ile2; i++) elementy.push({ u: O.koniec - (i + .5) * K, skala: 1, ids: wzor.zjazd[Math.max(0, Math.min(i, m - 1))], zjazd: true });
    const P = trasa.powrot; if (P && czesci.has(CZESCI_MOSTU.szyna)) { const ile = Math.round(MOST_POWROTU.koniec / K), dl = MOST_POWROTU.koniec / ile; for (let i = 0; i < ile; i++) { const x = (i + .5) * dl, ruchoma = P.iglica(x - dl / 2) || P.iglica(x + dl / 2); elementy.push({ u: DROGA_MOSTU - x, w: P.wMostu + x, skala: dl / K, ids: ruchoma ? [CZESCI_MOSTU.szyna] : [CZESCI_MOSTU.szyna, CZESCI_MOSTU.kil], zjazd: false, most: 1, ruchoma }); } }
    const Q = trasa.siec?.powrot; if (Q && czesci.has(CZESCI_MOSTU.szyna)) { const ile = Math.round(MOST_POWROTU.koniec / K), dl = MOST_POWROTU.koniec / ile; for (let i = 0; i < ile; i++) { const x = (i + .5) * dl, ruchoma = Q.iglica(x - dl / 2) || Q.iglica(x + dl / 2); elementy.push({ u: DROGA_MOSTU_A - x, w: x, skala: dl / K, ids: ruchoma ? [CZESCI_MOSTU.szyna] : [CZESCI_MOSTU.szyna, CZESCI_MOSTU.kil], zjazd: false, most: 2, ruchoma }); } }
    for (const q of wzor.lacznice ?? []) { const nr = trasa.lacznice.srodki.findIndex((c) => Math.abs(c - (q.srodek + .5) * K) < 1); if (nr >= 0) for (let k = -RAMIE_PRZESEL; k <= RAMIE_PRZESEL; k++) elementy.push({ u: DROGA_LACZNIC + (q.srodek + .5 + k) * K, skala: 1, ids: q.przesla[k + RAMIE_PRZESEL], zjazd: false, lacznica: nr, s: (q.srodek + .5 + k) * K }); }
  }
  const STALE = staleMiejsca(trasa), A = {}, B = {}, C = {}; let bufor = new Float32Array(8 * (STALE + elementy.length));
  // Osie trzech poz: lewo i góra, po trzy liczby. Iglica w ruchu przelicza co klatkę kilkanaście przęseł, więc nic tu nie powstaje na nowo.
  const osP = new Float64Array(6), osB = new Float64Array(6), osC = new Float64Array(6);
  function osie(p, w) {
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs), ck = Math.cos(p.kat), sk = Math.sin(p.kat), cr = Math.cos(p.przechyl), sr = Math.sin(p.przechyl), gx = -c * sk, gy = -s * sk;
    w[0] = -s * cr + gx * sr; w[1] = c * cr + gy * sr; w[2] = ck * sr; w[3] = gx * cr + s * sr; w[4] = gy * cr - c * sr; w[5] = ck * cr;
  }
  /** Lewo osi `a` · góra osi `b`. */
  const lewoGora = (a, b) => a[0] * b[3] + a[1] * b[4] + a[2] * b[5];
  /** Poza łącznicy w drodze ringu `s`, w tych samych polach co `O.poza`; szyna leży płasko, bez przechyłu. */
  function pozaLacznicy(s, wy) {
    const w = trasa.lacznice, o = trasa.o, R = w.R; R[0] = s; w.gdzie(); const a = o.kat - s / o.r, r = o.r + R[1], x = Math.sqrt(1 + R[3] * R[3]);
    wy.x = r * Math.cos(a); wy.y = r * Math.sin(a); wy.z = Z_TORU + R[2]; wy.kurs = a - Math.PI / 2 + Math.atan(R[3]); wy.kat = Math.atan(R[4] / x); wy.przechyl = 0; return wy;
  }
  /** Poza mostu z osią X w stronę rosnącej drogi ringu: tak samo leżą szyny pasa głównego i powrotnego, z którymi most się styka. */
  function pozaMostu(ktory, w, wy, a) { (ktory === 2 ? trasa.siec.powrot : trasa.powrot).poza(w, 0, 0, wy, a); wy.kurs -= Math.PI; wy.kat = -wy.kat; wy.przechyl = -wy.przechyl; return wy; }
  function ustaw(e, a) {
    const boczna = e.lacznica !== undefined, zaKoncem = !boczna && e.u > O.koniec, u = boczna ? e.s : zaKoncem ? e.u : Math.max(H, Math.min(O.koniec - H, e.u));
    if (e.most) { const q = e.ruchoma ? a : 1; pozaMostu(e.most, e.w, A, q); pozaMostu(e.most, e.w + H, B, q); pozaMostu(e.most, e.w - H, C, q); e.skala = e.dlugosc * Math.sqrt((C.x - B.x) ** 2 + (C.y - B.y) ** 2 + (C.z - B.z) ** 2) / (2 * H); } else if (boczna) { pozaLacznicy(u, A); pozaLacznicy(u - H, B); pozaLacznicy(u + H, C); } else if (zaKoncem) { O.pozaPustej(u, 0, A); O.pozaPustej(u - H, 0, B); O.pozaPustej(u + H, 0, C); } else { O.poza(u, 0, 0, A, a); O.poza(u - H, 0, 0, B, a); O.poza(u + H, 0, 0, C, a); }
    osie(A, osP); osie(B, osB); osie(C, osC); const h = H * H, kx = (C.x - 2 * A.x + B.x) / h, ky = (C.y - 2 * A.y + B.y) / h, kz = (C.z - 2 * A.z + B.z) / h;
    e.ky = kx * osP[0] + ky * osP[1] + kz * osP[2]; e.kz = kx * osP[3] + ky * osP[4] + kz * osP[5]; e.skret = (Math.asin(lewoGora(osC, osP)) - Math.asin(lewoGora(osB, osP))) / (2 * H);
    if (!boczna && !e.most && u !== e.u) O.poza(e.u, 0, 0, A, a);
    e.x = A.x; e.y = A.y; e.z = A.z; e.kurs = A.kurs; e.kat = A.kat; e.roll = A.przechyl;
    wpisz(e.miejsce, e);
  }
  function wpisz(i, e) { const o = i * 8; bufor[o] = e.roll; bufor[o + 1] = e.skret; bufor[o + 2] = e.ky; bufor[o + 3] = e.kz; bufor[o + 4] = e.kat; }
  /**
   * Miejsce rzeczy z sieci kolei w mieście A (`miejscaSieci21.js`): do wygięcia dochodzi `bok` środka od osi kanału (cień pokładu, otwory) i przesunięcia `dy`, `dz` od początku części do osi,
   * od której liczą się światła wnętrza: w rurze to oś szyny, w komorze i tunelu oś kanału, a wysokość bierze się wtedy ze świata (`dz` = Infinity).
   */
  function wpiszMiejsce(m) { const o = m.nr * 8; bufor[o] = m.roll; bufor[o + 1] = m.skret; bufor[o + 2] = m.ky; bufor[o + 3] = m.kz; bufor[o + 4] = m.kat; bufor[o + 5] = m.bok; bufor[o + 6] = m.dy; bufor[o + 7] = m.dz === Infinity ? WYSOKOSC_SWIATA : m.dz; }
  /** Bufor na tyle kolejnych miejsc; stare zostają na swoich numerach. Tylko przy budowie, przed utworzeniem bufora karty. */
  function powieksz(ile) { const b = new Float32Array(bufor.length + 8 * ile); b.set(bufor); bufor = b; }
  /** Rzecz sztywna, która jedzie: samo pochylenie i przesunięcia. */
  function jedzie(nr, kat, bok, dy, dz) { const o = nr * 8; bufor[o] = bufor[o + 1] = bufor[o + 2] = bufor[o + 3] = 0; bufor[o + 4] = kat; bufor[o + 5] = bok; bufor[o + 6] = dy; bufor[o + 7] = dz; }
  elementy.forEach((e, i) => {
    e.dlugosc = e.skala; e.miejsce = STALE + i; e.tryb = TRYB.wiraz + e.miejsce; e.czesci = e.ids.map((id) => czesci.get(id)).filter(Boolean); e.iglica = !e.zjazd && !e.most && e.lacznica === undefined && e.u - K / 2 < IGLICA;
    e.szyna = e.czesci.find((c) => c.dodatki?.fala) ?? null; e.pudlo = [-L / 2, -500, -900, L / 2, 500, 500]; for (const c of e.czesci) for (let k = 0; k < 3; k++) { e.pudlo[k] = Math.min(e.pudlo[k], c.pudlo[k]); e.pudlo[k + 3] = Math.max(e.pudlo[k + 3], c.pudlo[k + 3]); }
    e.promien = Math.hypot(L / 2, Math.max(-e.pudlo[1], e.pudlo[4]), Math.max(-e.pudlo[2], e.pudlo[5])); if (e.lacznica !== undefined) { const R = trasa.lacznice.R; R[0] = e.s; trasa.lacznice.gdzie(); e.skala = Math.sqrt((1 + R[1] / trasa.o.r) ** 2 + R[3] * R[3] + R[4] * R[4]); }      // skos wydłuża przęsło
    ustaw(e, 1);
  });
  // Słupy zjazdu: od wręgi pod pasem powrotnym do brzucha szyny, co przęsło, póki jest pod nią dość miejsca.
  const slupy = [], slup = wzor?.podpora && czesci.get(wzor.podpora.czesc);
  if (O && slup) for (const e of elementy) { if (!e.zjazd) continue; const h = e.z - Z_TORU - wzor.podpora.gora - wzor.podpora.dol; if (h > wzor.podpora.najnizszy) slupy.push({ czesc: slup, x: e.x, y: e.y, z: Z_TORU + wzor.podpora.dol, kurs: e.kurs, h, s: e.u, promien: h / 2 + 400 }); }

  let podniesiona = 1;
  /** Iglica na wysokości `a` (0 — schowana w szynie głównej). True, gdy bufor się zmienił. */
  function iglica(a) {
    if (Math.abs(a - podniesiona) < 1e-5) return false;
    podniesiona = a; for (const e of elementy) if (e.iglica) ustaw(e, a);
    return true;
  }
  /** To samo dla obu iglic mostu powrotu (1) i mostu na tor główny pod miastem A (2); na 0 leżą w szynach obu pasów i nie ma ich co rysować. */
  const most = [0, 1, 1];
  function iglicaMostu(a, nr = 1) {
    if (Math.abs(a - most[nr]) < 1e-5) return false;
    most[nr] = a; for (const e of elementy) if (e.ruchoma && e.most === nr) ustaw(e, a);
    return true;
  }
  /** Platforma gracza na obwodzie: sztywna, więc niesie sam przechył i pochylenie. */
  function gracz(kat, roll) { jedzie(MIEJSCE_GRACZA, kat, 0, 0, 0); bufor[MIEJSCE_GRACZA * 8] = roll; }
  const mosty = [1, 2].map((nr) => ({ od: elementy.findIndex((e) => e.most === nr), ile: elementy.filter((e) => e.most === nr).length })); iglicaMostu(0); iglicaMostu(0, 2);
  return { elementy, slupy, get bufor() { return bufor; }, iglica, iglicaMostu, gracz, jedzie, wpiszMiejsce, powieksz, stale: STALE, odMostu: mosty[0].od, ileMostu: mosty[0].ile, odMostuA: mosty[1].od, ileMostuA: mosty[1].ile, get podniesiona() { return podniesiona; }, get mostPodniesiony() { return most[1]; }, get mostAPodniesiony() { return most[2]; }, podniesienie: (e) => most[e.most], ileIglicy: elementy.filter((e) => e.iglica).length, odZjazdu: elementy.findIndex((e) => e.zjazd), odLacznic: elementy.findIndex((e) => e.lacznica !== undefined) < 0 ? elementy.length : elementy.findIndex((e) => e.lacznica !== undefined), droga: (s, s0) => s - s0 + DROGA_OBWODU, S_OBWODU };
}
