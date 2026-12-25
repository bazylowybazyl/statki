// REŻYSER KADRU: KTÓRE UJĘCIE (czyste: bez three, DOM i okna). Dziesięć razy na sekundę patrzy, co jest dookoła okrętu i co robi pilot, i ustawia cel
// sprężyn: spojrzenie w bok [°], pochylenie, wielkość kadru i miejsce okrętu w kadrze. Decyzja zależy od miejsca okrętu, a nie od tego, gdzie akurat jest
// kamera, więc nie zależy też od liczby klatek. Ruchem zajmuje się `cameraRig.js`, prześwitem `przeswitOka.js`.
//
// OŚ LICZENIA: x — w stronę, w którą patrzy kadr bez spojrzeń w bok, y — w lewo od niej (ku kosmosowi przy locie z kierunkiem ringu), z — w górę, początek
// w okręcie. Kąt dodatni to w lewo, tak jak obrót kamery.
import { RD } from '../../game/cameraRig.js';
import { WLOT_21 } from '../../game/ringStocznia/bramy21.js';
import { DOK, OK, SKALA, TOR, ZAPADLISKO, gladko, kadrStacji, zawin } from './rezyserMiejsce.js';

const { min, max, abs, sin, cos, sign, sqrt, PI } = Math, DEG = 180 / PI, przytnij = (x, a, b) => (x < a ? a : x > b ? b : x);
export const UJECIA = Object.freeze(['baza', 'widok', 'cel', 'wjazd', 'kulminacja', 'otwarcie', 'postój', 'walka', 'tor', 'dok', 'zdjęcie']);
export const BAZA = 0, WIDOK = 1, CEL = 2, WJAZD = 3, KULMINACJA = 4, OTWARCIE = 5, POSTOJ = 6, WALKA = 7, NA_TORZE = 8, W_DOKU = 9, ZDJECIE = 10;

/** Nastawy ujęć. Kąt `kat` liczy się od pionu, `y` — wysokość okrętu na ekranie (0 góra), `razy` — wielkość kadru względem kółka; bez `razy` rządzi `wielkosc`. */
export const NASTAWY = {
  wychylenie: 25,            // [°] z umowy: najdalej od kursu
  wBok: .13,                 // tyle szerokości kadru schodzi okręt na przeciwną stronę przy pełnym wychyleniu
  miejsceX: .15,             // tyle od środka kadru ma stać oglądane miejsce, gdy interfejs nie zostawia mniej
  widok: { najnizej: 81.5, najwyzej: 75, zeSrodka: .3, noweDo: .27, najmniej: .07 },      // pochylenie [°] spojrzeń w bok; ujęcie kończy się, gdy miejsce zejdzie dalej od środka kadru, i nie zaczyna, gdy jest mniejsze
  wielkosc: { kat: 81, razy: .875, naStopien: .012, od: .86, do: 1 },      // okręt ma zajmować ponad 3% kadru: im niżej oko, tym krótsza jest jego sylwetka, więc oko podchodzi bliżej
  najkrocej: 4,              // [s] najkrótsze ujęcie
  najdluzejWBok: 13,         // [s] tyle kadr może patrzeć w jedną stronę, choćby na kolejne miejsca: potem wraca przed dziób
  noweWBok: 7,               // [s] a po tylu nie bierze już następnego miejsca z tej samej strony
  nieRosnie: 5,              // [s] po tym czasie wychylenie już nie rośnie: kadr nie goni miejsca, które zostaje z boku
  prog: .13, przewaga: 1.35, zmianaStrony: 1.9,
  poZwrocie: { od: 45, trwa: 3.6 },      // po skręcie o tyle stopni kadr przez chwilę patrzy tylko przed dziób: pilot ogląda nową drogę
  naOsi: { od: 25000, waga: .9, bok: 13, trwa: 5 },      // ważna budowla prosto przed dziobem: spojrzenia w bok są krótkie i małe
  baza: { kat: 81, y: .59 },
  wjazd: { kat: 85, y: .63, razy: .85 }, przyProgu: { kat: 87.5, y: .662, razy: .74, rozbieg: 9000 },
  wBramie: { kat: 84.5, y: .62, razy: .82 },
  skret: { kat: 75, y: .6, razy: .77, wSkrecie: .67, bok: 12, zBoku: .28 },      // przy zwrocie za bramą oko mija narożnik portalu po łuku, więc ramię się skraca, a z okrętem bliżej ściany bramy (`zBoku`) jeszcze bardziej
  dolot: { kat: 84, y: .62, razy: .86 },      // na osi doku albo portu, z daleka
  przelot: { kat: 88, y: .645, razy: .86 }, pod: { kat: 84.5, y: .62, razy: .79 }, podBrama: { kat: 84.5, y: .615, razy: .88 }, wylot: { kat: 80.5, y: .59, razy: .95 },      // przed dachem, pod nim, pod wielką Bramą i po wylocie, gdy oko jest jeszcze pod dachem
  otwarcie: { kat: 79.5, y: .58, razy: .94, trwa: 5, bok: 11 },
  cel: { bierze: 60, puszcza: 75, trzyma: 4 },      // [°] od osi kadru, [s]
  postoj: { po: 5, bok: 18, powrot: 8, tempo: 1.3, stoi: 6, poRuchu: 2 },
  tor: { bok: 11, okres: 88 },
  walka: { trzymaj: 2.5, najdalej: 1.25, zmianaCo: 3, kat: 75, razy: .96, y: .6, wygoda: .5, granica: .7, zaRufa: .9, wSkrecie: 10 }
};
/** Jak daleko od kursu [°] i jak długo [s] warto patrzeć na miejsce danego rodzaju. Ściana miasta pod Koroną to zbocze bez jednego punktu, więc tylko zerknięcie; w dworcu przy większym obrocie pół kadru zajmuje mur kanału. */
const SPOJRZENIE = Object.freeze({ korona: [9, 5], dworzec: [12, 11], dworzecMiejski: [12, 6], palac: [10, 5], stocznia: [15, 9], huta: [15, 9], magazyn: [13, 7], terminal: [13, 7], bramaG: [14, 6], kolo: [18, 12], zapadlisko: [17, 11], palma: [18, 11], stacjaKolei: [14, 8], portalKolei: [12, 6], inne: [18, 9] });

const RODZAJE = new Map();
/** Stałe tablice miejsc: rozmiar na ekranie, rodzaj, kiedy ostatnio pokazane. */
export function utworzWybor(V) {
  const n = V.miejsca.length, f = (ile) => new Float64Array(ile), w = { t: 0, rozmiar: f(n), rodzaj: new Int32Array(n), naOsi: new Uint8Array(n), bokMaks: f(n), trwa: f(n), kiedy: null, cel: f(3), p: f(12), z: f(16), arg: f(4), wyn: f(2), walka: f(4), stoi: f(4), kadr: f(4), dryf: f(5),
    rodzajU: BAZA, nr: -1, strona: 0, czas: 0, bezczynny: 0, otwarcie: 0, stronaOtwarcia: 0, bylaCiasna: false, poWalce: 0, faza: 0, wymuszone: null, nrOtwarcia: -1, najNr: -1, najOcena: 0, najStrona: 0, obecnaOcena: 0, stronaKand: 0, odZmiany: 0, naBok: 0, naBokStrona: 0,
    nieWidac: f(n), odZ: f(n), A: f(3), C: f(3), strop: -1, wielka: false, wazneNaOsi: false, zwrot: 0, poZwrocie: 0, poPostoju: 0, najwBok: 99 };
  for (let i = 0; i < n; i++) { const m = V.miejsca[i], q = SPOJRZENIE[m.rodzaj] ?? SPOJRZENIE.inne; w.bokMaks[i] = q[0]; w.trwa[i] = q[1]; w.rozmiar[i] = max(m.wys, min(m.dl / 1.78, 2.5 * m.wys)); if (!RODZAJE.has(m.rodzaj)) RODZAJE.set(m.rodzaj, RODZAJE.size); w.rodzaj[i] = RODZAJE.get(m.rodzaj); w.naOsi[i] = m.pod === 'strop' ? 1 : 0; w.odZ[i] = m.palacKorony ? (m.palacKorony.okoMin ?? 1e9) - 900 : -1e9; }      // ściana pod Koroną to samo zbocze: warto patrzeć dopiero z wysokości, z której widać pałac
  w.kiedy = f(32).fill(-1e9); return w;
}

/** Wielkość kadru przy pochyleniu `kat`: okręt zajmuje podobną część ekranu niezależnie od tego, jak nisko stoi oko. */
const razyDla = (kat) => { const q = NASTAWY.wielkosc; return przytnij(q.razy + (q.kat - kat) * q.naStopien, q.od, q.do); };
/** Im bardziej kadr patrzy w górę, tym niżej stoi okręt: oko schodzi, a nad nim robi się miejsce. */
const yDla = (kat) => NASTAWY.baza.y + (kat - 81) * .008;

/** Miejsce `W.cel` [luk, bok, z] → `W.p[0…2]` w osiach liczenia. */
function wOsiach(D) {
  const M = D.M, V = D.V, q = D.W.cel, f = zawin((q[0] - M.luk) / V.r), R = V.r + q[1], x = R * sin(f), y = R * cos(f) - (V.r + M.bok), a = D.T / DEG - M.azTan, c = cos(a), s = sin(a), p = D.W.p;
  p[0] = x * c + y * s; p[1] = y * c - x * s; p[2] = q[2] - D.okret[OK.z];
}

/**
 * Wpisuje ujęcie do celów sprężyn. `x` okrętu wynika z wychylenia, więc idzie razem z nim. Tryb spokojny bierze połowę różnicy od ujęcia za rufą, ale w bramie i
 * pod stropem (`cale`) tylko mniejszy obrót: tam wielkość kadru wynika z miejsca na ramię, a nie z nastroju. Trwające ujęcie ma 1,5° luzu, więc myszkowanie okrętu nie kołysze kadrem.
 */
function ustaw(D, look, kat, y, razy, cale = false) {
  const g = D.R.goal, M = D.M, W = D.W, N = NASTAWY, B = N.baza, s = D.sila, c = M.ciasno; look *= s;
  if (!cale) { const za = B.kat - wyzej(D), r0 = razyDla(za); kat = za + (kat - za) * s; y = B.y + (y - B.y) * s; razy = r0 + (razy - r0) * s; } if (D.kolko > 0) razy = 1;
  if (W.czas > .15 && look && abs(look - g[RD.look]) < 6) look = przytnij(g[RD.look], look - 1.5, look + 1.5);
  // w ciasnym miejscu kadr nie większy niż bezpieczny
  let log = Math.log(razy); const najw = Math.log(4200 - 900 * c) - D.Hman; if (log > najw) log = najw;
  const h = Math.exp(D.Hman + log), d = h / SKALA; y -= .03 * gladko((2350 * D.maly - d) / 350);      // z bliska rufa schodzi pod radar, więc okręt idzie wyżej
  let nad = (y - .5) / sin(kat / DEG) * h;
  if (c > 0) { const pod = M.strop + (1 - c) * 3500; if (nad + d * cos(kat / DEG) > pod) { nad = max(0, min(nad, pod - d * cos(88 / DEG))); kat = Math.acos(przytnij((pod - nad) / d, -.05, 1)) * DEG; } }
  g[RD.look] = look; g[RD.tilt] = kat; g[RD.log] = log; g[RD.lift] = nad / h;
  g[RD.side] = .5 + sign(look) * N.wBok * Math.pow(min(1, abs(look) / N.wychylenie), .85);
}
/** Ujęcie = kadr bezpieczny (dok, tor): reżyser tylko wygładza. */
function jakBezpieczny(D) { const g = D.R.goal; g[RD.look] = 0; g[RD.tilt] = g[RD.safeTilt]; g[RD.log] = g[RD.safeLog]; g[RD.lift] = g[RD.safeLift]; g[RD.side] = .5; }

/**
 * Spojrzenie na miejsce `W.p` (środek [0…2], wierzch [3], spód [4] względem okrętu): ile obrócić kadr, najwyżej o `W.arg[1]` °, żeby stanęło obok środka, i jak go pochylić,
 * żeby zmieścił się wierzch. Wynik w `W.z`: 0 wychylenie, 1 pochylenie, 2 kąt z oka, 3 odległość, 4 położenie na ekranie (ułamek szerokości od środka), 5–7 oko względem okrętu.
 */
function spojrz(D, strona) {
  const p = D.W.p, z = D.W.z, N = NASTAWY, najw = D.W.arg[1], h = Math.exp(D.Hman) * razyDla(78), d = h / SKALA, szer = SKALA * D.aspekt, odSrodka = strona < 0 ? D.xPrawo : D.xLewo, a0 = Math.atan(odSrodka * szer) * DEG, zOka = d * .19 + h * .08;
  let look = 0, b = 0, odl = 1, ex = 0, ey = 0;
  for (let i = 0; i < 4; i++) {
    const a = look / DEG, x = d * .98, bok = N.wBok * min(1, abs(look) / N.wychylenie) * sign(look) * D.aspekt * h;      // okręt schodzi w bok, więc oko idzie za spojrzeniem
    ex = -x * cos(a) - bok * sin(a); ey = -x * sin(a) + bok * cos(a); const rx = p[0] - ex, ry = p[1] - ey; b = Math.atan2(ry, rx) * DEG; odl = sqrt(rx * rx + ry * ry);
    look = strona < 0 ? przytnij(b + a0, -najw, 0) : przytnij(b - a0, 0, najw);
  }
  const srodek = Math.atan2(p[2] - zOka, odl) * DEG, wierzch = Math.atan2(p[3] - zOka, odl) * DEG;
  z[5] = ex; z[6] = ey; z[7] = zOka; z[0] = look; z[1] = przytnij(max(90 + srodek, wierzch + 67), N.widok.najwyzej, najnizej(D)); z[2] = b; z[3] = odl; z[4] = Math.tan(przytnij(b - look, -80, 80) / DEG) / szer;
}

/** Przy małej prędkości droga na ekranie jest krótka, więc oko nie schodzi tak nisko. */
const najnizej = (D) => NASTAWY.widok.najnizej - 1.5 * (1 - gladko(D.predkosc / 240));

/** Ocena miejsca `nr` w tej chwili → `W.wyn[0]` (0 — nic do pokazania). `W.arg[0]` — waga z okna patrzenia (kanał) albo −1: lot poza kanałem. `W.z` zostaje policzone dla tego miejsca. */
function ocen(D, nr) {
  const W = D.W, V = D.V, M = D.M, N = NASTAWY, m = V.miejsca[nr], p = W.p, z = W.z, c = W.cel, wy = W.wyn; let waga = W.arg[0]; wy[0] = 0;
  if (m.dl > 8000) V.cel(nr, M.luk, M.zwrot, c); else { c[0] = m.luk; c[1] = m.bok; c[2] = m.z; } wOsiach(D); p[3] = m.z1 - D.okret[OK.z]; p[4] = m.z0 - D.okret[OK.z];      // tylko wzdłuż dworca albo portu spojrzenie sunie razem z okrętem
  const obecne = W.nr === nr && W.rodzajU === WIDOK, strona = obecne ? W.strona : p[1] < 0 ? -1 : 1, bok = max(0, abs(p[1]) - min(m.sz, m.dl) / 2), v = max(D.predkosc, 40);
  if (p[0] < 0 && !obecne) return;
  W.arg[1] = min(W.bokMaks[nr], W.wazneNaOsi ? N.naOsi.bok : 90, obecne ? W.najwBok : 90); spojrz(D, strona); W.stronaKand = strona;
  const zostalo = (p[0] - bok / 1.7) / v, ekran = W.rozmiar[nr] / (SKALA * max(500, z[3])), pelno = Math.log(ekran / .48), wielkosc = Math.exp(-pelno * pelno / 2.4) * (obecne ? 1 : gladko((ekran - N.widok.najmniej) / .05)), potrzeba = .3 + .7 * gladko((abs(z[2]) - 8) / 11);
  if (abs(z[4]) > (obecne ? N.widok.zeSrodka : N.widok.noweDo) || (!obecne && (zostalo < N.najkrocej - .5 || z[3] < 700))) return;      // zaraz wyjdzie z kadru
  if (waga < 0) {
    // Poza kanałem okna z planu nie działają: liczy się, z której strony widać lico i czy miejsce jest przed okrętem.
    let lico = 1; if (m.lico) { const a = D.T / DEG - M.azTan, kx = p[0] * cos(a) - p[1] * sin(a), ky = p[1] * cos(a) + p[0] * sin(a), q = -(kx * m.lico[0] + ky * m.lico[1]) / max(1, sqrt(kx * kx + ky * ky)); lico = m.dwaLica ? abs(q) : max(0, q); }
    waga = m.waga * (.45 + .55 * lico) * gladko((62 - abs(z[2])) / 14) * gladko((ekran - .05) / .05);
  }
  // Długie ujęcie się nudzi, a przed chwilą pokazane nie wraca od razu: kadr na zmianę ogląda miejsca i patrzy prosto przed dziób.
  const trwa = W.wazneNaOsi ? min(W.trwa[nr], N.naOsi.trwa) : W.trwa[nr], dawno = obecne ? 1 - .95 * gladko((W.czas - trwa) / (trwa < 7 ? 2 : 5)) : gladko((W.t - W.kiedy[W.rodzaj[nr]]) / 32);
  // Z jednej strony na drugą kadr nie przechodzi od razu: najpierw przez chwilę patrzy przed dziób. Tylko perła wygrywa z tą zasadą.
  const wBok = gladko((abs(z[0]) - 5) / 8), bokiem = strona === W.naBokStrona ? 1 - .95 * gladko((W.naBok - (obecne ? N.najdluzejWBok : N.noweWBok)) / 4) * wBok : 1 - .7 * gladko(W.naBok / 2) * wBok;
  wy[0] = waga * wielkosc * potrzeba * dawno * bokiem;
}

/** Czy z oka, które `ocen` policzyło dla miejsca `nr`, naprawdę widać jego lico (Zapadliska — otwór): cztery promienie, co najmniej dwa wolne. Pyta się raz, zanim kadr się obróci; zasłonięte miejsce wraca do wyboru po kilku sekundach. */
function widacMiejsce(D, nr) {
  const W = D.W, M = D.M, V = D.V, m = V.miejsca[nr], z = W.z, A = W.A, C = W.C, a = D.T / DEG - M.azTan, c = cos(a), s = sin(a), wzdluz = .3 * min(m.dl, 3000), dol = m.rodzaj === 'zapadlisko', lico = dol ? m.bok : m.bok - m.strona * (m.sz / 2 + 260), srodek = W.cel[0]; let ile = 0;
  A[0] = M.luk + z[5] * c - z[6] * s; A[1] = M.bok + z[5] * s + z[6] * c; A[2] = D.okret[OK.z] + z[7];
  for (let i = 0; i < 4; i++) { C[0] = srodek + (i & 1 ? wzdluz : -wzdluz); C[1] = lico; C[2] = dol ? m.z1 + 60 : m.z0 + m.wys * (i & 2 ? .85 : .5); if (V.przeswit.wolne(A, C, 260) === 1) ile++; }
  if (ile < 2) W.nieWidac[nr] = W.t + 6; return ile >= 2;
}

/** Najlepsze miejsce do pokazania: `W.najNr`, `W.najOcena`, `W.najStrona`. */
function szukajWidoku(D) {
  const W = D.W, V = D.V, M = D.M, wy = D.wy; W.najNr = -1; W.najOcena = 0; W.najStrona = 0; W.obecnaOcena = 0;
  const wzdluz = abs(M.bok) < 1700 && abs(sin(D.T / DEG - M.azTan)) < .3 && !M.przerwa, n = wzdluz ? V.wOknie(M.luk, M.zwrot, wy) : V.najblizsze(M.luk, M.bok, D.okret[OK.z], wy);
  let bylo = false;
  for (let i = 0; i < n; i++) {
    const nr = wy.nr[i]; if (W.naOsi[nr] || W.nieWidac[nr] > W.t || D.okret[OK.z] < W.odZ[nr]) continue; W.arg[0] = wzdluz ? wy.waga[i] : -1; ocen(D, nr); const o = W.wyn[0]; if (nr === W.nr) { W.obecnaOcena = o; bylo = true; continue; }
    if (o > W.najOcena) { W.najOcena = o; W.najNr = nr; W.najStrona = W.stronaKand; }
  }
  if (!bylo && W.rodzajU === WIDOK && W.nr >= 0) { W.arg[0] = .5; ocen(D, W.nr); W.obecnaOcena = W.wyn[0] * .8; }
}

// ── Walka: kadr, w którym mieści się okręt, przeciwnicy i droga ──
/**
 * Koszt kadru `W.walka` = [wychylenie, pochylenie, ln razy, y okrętu] → `W.wyn[0]`, a sam koszt głównego wroga (0 — stoi wygodnie) → `W.wyn[1]`. `W.arg[2]` — do tej części
 * połowy szerokości wróg stoi wygodnie. Najpierw idzie obrót, odjazd jest drogi: gracz ma widzieć własny okręt.
 */
function kosztWalki(D, C) {
  const W = D.W, N = NASTAWY, q = W.walka, look = q[0], kat = q[1], ln = q[2], y = q[3], h = Math.exp(D.Hman + ln), d = h / SKALA, a = (D.T + look) / DEG, ca = cos(a), sa = sin(a), K = kat / DEG, sk = sin(K), ck = cos(K), szer = SKALA * D.aspekt / 2, wys = SKALA / 2, F = D.strefy;
  const xs = sign(look) * N.wBok * Math.pow(min(1, abs(look) / N.wychylenie), .85), X = -xs * D.aspekt * h, nad = (y - .5) / sk * h, dl = ln - Math.log(N.walka.razy);
  let koszt = .1 * (look / 25) ** 2 + .12 * ((kat - N.walka.kat) / 20) ** 2 + 2 * dl * dl + .05 * ((y - N.walka.y) / .2) ** 2, niskie = max(0, .33 - nad / d - ck); koszt += 9 * niskie * niskie;      // za nisko nie widać drogi, tylko własną rufę
  const zaDaleko = max(0, ln - Math.log(N.walka.najdalej) + .02 * max(0, kat - 53 * (y - .5) - 70)); koszt += 40 * zaDaleko * zaDaleko;      // z niska sylwetka okrętu jest cienka, więc oko nie może odejść tak daleko
  W.wyn[1] = 0;
  // cel kamery względem okrętu: X w prawo, nad w górę; oko d za nim
  for (let i = 1; i < C.n; i++) {
    const rx = C.px[i] - ca * X, ry = C.py[i] - sa * X, rz = C.pz[i] - nad, prawo = rx * ca + ry * sa, przod = -rx * sa + ry * ca, g = przod * sk - rz * ck + d, gora = przod * ck + rz * sk, r = C.pr[i] * .7;
    let v = 0; if (g > d * .12) {
      const nx = prawo / (g * szer), ny = gora / (g * wys), rn = r / (g * wys), rx1 = rn / D.aspekt; v = 2 * max(0, abs(nx) + rx1 - W.arg[2]) + 2 * max(0, ny + rn - .85) + 2 * max(0, -ny + rn - .62);
      // panele: kopuła radaru, hologram, lista celów i karta namiaru zasłaniają wroga tak samo jak brzeg ekranu
      const ex = (nx + 1) / 2, ey = (1 - ny) / 2, ax = rx1 / 2, ay = rn / 2;
      for (let j = 0; j < D.ileStref; j++) { const k = 4 * j, px = min(ex + ax - F[k], F[k + 2] - ex + ax), py = min(ey + ay - F[k + 1], F[k + 3] - ey + ay); if (px > 0 && py > 0) v += min(.8, 5 * min(px, py)); }
    } else v = 2.2 + (d * .12 - g) / d * .8 + abs(prawo) / d * .1;
    v = min(v, 8); if (i === 1) W.wyn[1] = v; koszt += v * (i === 1 ? 1 : .5);
  }
  W.wyn[0] = koszt;
}
/** Krok i granice szukania: wychylenie [°], pochylenie [°], ln wielkości kadru (górna granica z miejsca), y okrętu. */
const KROKI = Float64Array.of(7, 6, .08, .05), OD = Float64Array.of(-NASTAWY.wychylenie, 60, -.12, .4), PO = Float64Array.of(NASTAWY.wychylenie, 86, 0, .68);
function kadrWalki(D, C) {
  const W = D.W, N = NASTAWY.walka, q = W.walka, stoi = W.stoi, wy = W.wyn, nowa = W.rodzajU !== WALKA; PO[2] = D.recznie ? 0 : Math.log(N.najdalej) * (1 - D.M.ciasno);
  // Nowy kadr wchodzi, gdy wróg schodzi do brzegu albo pod panel, a szuka się od razu miejsca bliżej środka: obraz nie pełza za wrogiem, tylko raz na jakiś czas poprawia się z zapasem.
  W.odZmiany += .1; let bylo = 1e9;
  if (!nowa) { for (let i = 0; i < 4; i++) q[i] = przytnij(stoi[i], OD[i], PO[i]); W.arg[2] = N.granica; kosztWalki(D, C); bylo = wy[0]; const brzeg = wy[1]; if (brzeg > .2 && !D.we.strzela) D.poOgniu = 0;      // wróg zszedł do brzegu, więc w przerwie między seriami kadr rusza za nim od razu
    if (brzeg < .06 && W.odZmiany < (D.we.celuje ? 6 : 4) || W.odZmiany < (brzeg > .6 ? .8 : N.zmianaCo)) return false; W.arg[2] = N.wygoda; kosztWalki(D, C); bylo = wy[0]; }
  // Trzy początki szukania: ten, który stoi teraz, zwykły kadr i obrócony ku wrogowi. Bez trzeciego wróg z boku nie wszedłby w kadr: po drodze przechodzi pod panelami, więc każdy mały krok wygląda na gorszy.
  W.arg[2] = N.wygoda; let naj = 1e9; const t = W.kadr, a = D.T / DEG, ku = Math.atan2(-(C.px[1] * cos(a) + C.py[1] * sin(a)), C.py[1] * cos(a) - C.px[1] * sin(a)) * DEG;
  for (let raz = nowa ? 1 : 0; raz < 3; raz++) {
    if (raz) { q[0] = raz === 2 ? przytnij(ku, OD[0], PO[0]) : 0; q[1] = N.kat; q[2] = min(PO[2], Math.log(N.razy)); q[3] = N.y; } else for (let i = 0; i < 4; i++) q[i] = przytnij(stoi[i], OD[i], PO[i]);
    kosztWalki(D, C); let ten = wy[0], skala = 1;
    for (let runda = 0; runda < 6; runda++) {
      let lepiej = false;
      for (let i = 0; i < 4; i++) for (let e = -1; e < 2; e += 2) { const s = q[i]; q[i] = przytnij(s + e * KROKI[i] * skala, OD[i], PO[i]); kosztWalki(D, C); if (wy[0] < ten - 1e-4) { ten = wy[0]; lepiej = true; } else q[i] = s; }
      if (!lepiej) skala *= .5;
    }
    if (ten < naj) { naj = ten; for (let i = 0; i < 4; i++) t[i] = q[i]; }
  }
  for (let i = 0; i < 4; i++) q[i] = t[i]; W.arg[2] = .95; kosztWalki(D, C); W.odZmiany = min(W.odZmiany, N.zmianaCo - .5);
  // Wróg za rufą i tak się nie mieści: zostaje zwykły kadr, w zwrocie wychylony w stronę skrętu, a kierunek pokazuje grot na brzegu ekranu.
  if (wy[1] > N.zaRufa) { q[0] = N.wSkrecie * stronaSkretu(D); q[1] = N.kat + 2; q[2] = min(PO[2], Math.log(N.razy)); q[3] = N.y; if (!nowa && abs(q[0] - stoi[0]) < 1 && abs(q[2] - stoi[2]) < .02) return false; } else if (bylo - naj < .05) return false;
  for (let i = 0; i < 4; i++) stoi[i] = q[i]; W.odZmiany = 0; return true;
}
function ustawWalke(D, q) {
  const g = D.R.goal; g[RD.look] = q[0]; g[RD.tilt] = q[1]; g[RD.log] = q[2]; g[RD.lift] = (q[3] - .5) / sin(q[1] / DEG); g[RD.side] = .5 + sign(q[0]) * NASTAWY.wBok * Math.pow(min(1, abs(q[0]) / NASTAWY.wychylenie), .85);
}

// ── Decyzja ──
function przejdz(D, rodzaj, nr = -1, strona = 0) {
  const W = D.W; if (W.rodzajU === rodzaj && W.nr === nr) return; if (W.rodzajU === WIDOK && W.nr >= 0) W.kiedy[W.rodzaj[W.nr]] = W.t;
  W.rodzajU = rodzaj; W.nr = nr; W.strona = strona; W.czas = 0; W.najwBok = 90;
}
/** W którą stronę pilot skręca: klawisz, a bez niego obrót okrętu. 1 lewo, −1 prawo. */
const stronaSkretu = (D) => D.we.skret || (abs(D.okret[OK.skret]) > .04 ? sign(D.okret[OK.skret]) : 0);
const ramieSkretu = (D) => { const e = NASTAWY.skret; return (stronaSkretu(D) ? e.wSkrecie : e.razy) - e.zBoku * gladko((abs(D.M.brama.bok) - 250) / 650); };
/** Najbliższe ciasne miejsce na osi kanału (Brama, tunel R01, hala C): ile metrów do wjazdu; ujemne — okręt jest w środku. Jego numer w `W.strop`. */
function doStropu(D) {
  const M = D.M, V = D.V, L = D.stropy; let naj = 1e9; D.W.strop = -1; if (abs(M.bok) > 1700) return naj;
  for (let i = 0; i < L.length; i++) { const m = V.miejsca[L[i]]; let d = (m.luk - M.luk) * M.zwrot; d -= V.obwod * Math.round(d / V.obwod); if (d < -m.dl / 2 - 600) continue; if (d - m.dl / 2 < naj) { naj = d - m.dl / 2; D.W.strop = L[i]; } }
  return naj;
}

export function wybierzUjecie(D, k, r, dt) {
  const W = D.W, M = D.M, N = NASTAWY, E = D.we, v = D.predkosc, skret = abs(D.okret[OK.skret]); W.t += dt; W.czas += dt;
  if (D.kolko > 0) D.kolko -= dt;
  // bezczynność: okręt stoi, a gracz nic nie robi
  W.bezczynny = v < 15 && !E.ster && !E.strzela && !(E.ruch > 0) && !(D.kolko > 0) && !k.bitwa.cele && M.kto !== DOK && !(E.cel[0] > 0) ? W.bezczynny + dt : 0;
  if (E.ruch > 0) E.ruch -= dt; if (W.poPostoju > 0) W.poPostoju -= dt; if (W.faza > 0 && W.bezczynny === 0) { W.faza = 0; W.poPostoju = N.postoj.poRuchu; }
  // duży zwrot: dopóki trwa i chwilę po nim kadr patrzy przed dziób
  if (skret > .06) { W.zwrot += skret * DEG * dt; W.poZwrocie = 0; } else { if (W.zwrot > N.poZwrocie.od) W.poZwrocie = N.poZwrocie.trwa; W.zwrot = 0; if (W.poZwrocie > 0) W.poZwrocie -= dt; }
  const patrzy = D.R.goal[RD.look]; if (abs(patrzy) > 7) { if (sign(patrzy) !== W.naBokStrona) { W.naBokStrona = sign(patrzy); W.naBok = 0; } W.naBok += dt; } else W.naBok = max(0, W.naBok - 2.4 * dt);
  if (W.wymuszone) { const q = W.wymuszone, z = W.z; przejdz(D, ZDJECIE); if (q.nr >= 0) { W.arg[0] = 1; ocen(D, q.nr); W.strona = W.stronaKand; ustaw(D, z[0], z[1], yDla(z[1]), razyDla(z[1])); } else ustaw(D, q.look, q.kat, q.y, q.razy); return; }

  if (M.kto === TOR) {
    // Na szynie rządzi kadr toru. Reżyser dokłada najwyżej obrót w miejscu, gdy platforma stoi i gracz tylko patrzy.
    jakBezpieczny(D); przejdz(D, NA_TORZE); const T = r.tor, stoi = !(T.obwod && T.obwod.waga > 0) && !kadrStacji(r) && W.bezczynny > N.postoj.po && D.sila === 1;
    if (stoi) { W.faza += dt; D.R.goal[RD.look] = -N.tor.bok * sin(2 * PI * W.faza / N.tor.okres); } else W.faza = 0;
    return;
  }
  if (M.kto === DOK) { jakBezpieczny(D); przejdz(D, W_DOKU); return; }

  const C = k.bitwa.cele; D.recznie = k.bitwa.reka || D.kolko > 0;
  if (C && C.n > 1) { const nowy = kadrWalki(D, C); przejdz(D, WALKA); W.poWalce = 0; if (nowy) ustawWalke(D, W.stoi); return; }
  if (W.rodzajU === WALKA) { W.poWalce += dt; if (W.poWalce < N.walka.trzymaj) return; }

  if (M.kto === ZAPADLISKO) { przejdz(D, BAZA); ustaw(D, 0, 77, .59, .9, true); D.R.goal[RD.log] = min(D.R.goal[RD.log], D.R.goal[RD.safeLog]); W.bylaCiasna = false; return; }
  if (!M.wRingu) { przejdz(D, BAZA); ustaw(D, 0, N.baza.kat, N.baza.y, razyDla(N.baza.kat)); return; }

  // Brama G: przed nią powolny najazd w dół, żeby urosła, a okręt zszedł pod jej światło; w środku trochę wyżej; przy końcu hamowania oko się podnosi i kadr idzie w stronę skrętu.
  const B = M.brama, wBramie = B.jest && abs(B.bok) < 2600 && B.od > 1500;
  if (wBramie && B.doSrodka > .5) {
    przejdz(D, WJAZD); W.bylaCiasna = true; W.stronaOtwarcia = 0; const blisko = B.od < 5600 ? 1 - gladko((B.od - 2600) / 3000) : 0, e = N.skret, eR = ramieSkretu(D), a = N.wjazd, b = N.przyProgu, c = N.wBramie;
    const u = gladko(1 - (B.od - WLOT_21.prog - 1200) / b.rozbieg), w = 1 - gladko((B.od - WLOT_21.prog + 3000) / 2500), kat0 = a.kat + (b.kat - a.kat) * u, y0 = a.y + (b.y - a.y) * u, r0 = a.razy + (b.razy - a.razy) * u, kat = kat0 + (c.kat - kat0) * w, y = y0 + (c.y - y0) * w, razy = r0 + (c.razy - r0) * w;
    ustaw(D, blisko * stronaSkretu(D) * e.bok, kat + (e.kat - kat) * blisko, y + (e.y - y) * blisko, razy + (eR - razy) * blisko, true); return;
  }
  // Skrzyżowanie za bramą: kadr wyprzedza skręt pilota, a rusza dopiero od jego klawisza, bo skręcić można w obie strony.
  if (M.zBramy && B.jest && abs(B.bok) < 2600 && B.od <= 1500 && B.od > -1700 && abs(sin(M.psi)) > .3) {
    const s = stronaSkretu(D), e = N.skret; if (s) W.stronaOtwarcia = 0; przejdz(D, OTWARCIE); ustaw(D, s * e.bok, e.kat, e.y, ramieSkretu(D), true); return;
  }
  // Dolot osią doku albo portu z kosmosu: kadr prowadzi na wprost, bez spojrzeń w bok.
  if (M.wlot > .5 && !wBramie && abs(M.bok) > 4000) { const q = N.dolot; przejdz(D, WJAZD); ustaw(D, 0, q.kat, q.y, q.razy, true); return; }
  // Strop nad kanałem: oko schodzi, zanim okręt pod niego wleci, i zostaje nisko, dopóki kadr jest pod dachem.
  const strop = doStropu(D), pod = strop < 0 || M.ciasno > .55 && !wBramie, przed = strop > 0 && strop < max(5000, 9 * v), podWielka = W.strop >= 0 && D.V.miejsca[W.strop].waga >= N.naOsi.waga; W.wazneNaOsi = podWielka && strop > 0 && strop < N.naOsi.od;
  if (pod || przed) { przejdz(D, KULMINACJA); W.bylaCiasna = W.bylaCiasna || pod; W.stronaOtwarcia = -M.zwrot; if (strop < 0) W.wielka = podWielka; const q = strop < 0 ? podWielka ? N.podBrama : N.pod : przed ? N.przelot : W.wielka ? N.podBrama : N.wylot; ustaw(D, 0, q.kat, q.y, q.razy, true); return; }
  if (W.bylaCiasna) { W.bylaCiasna = false; W.otwarcie = N.otwarcie.trwa; }
  // Otwarcia z planu: pierwszy widok laguny, Zapadliska i wyjazd z rampy
  const nrO = D.V.otwarcie(M.luk - M.zwrot * 1200, M.zwrot); if (nrO >= 0 && nrO !== W.nrOtwarcia && abs(M.bok) < 1700) { const q = D.V.otwarcia[nrO]; let d = (q.luk - M.luk) * M.zwrot; d -= D.V.obwod * Math.round(d / D.V.obwod); if (d > -1200 && d < 3 * v && v > 30) { W.nrOtwarcia = nrO; W.otwarcie = N.otwarcie.trwa; W.stronaOtwarcia = q.strona * M.zwrot; } }

  // Cel gracza wygrywa z ładnym widokiem, jeśli da się go wziąć w kadr. Łapie się go bliżej osi, niż puszcza, więc cel na granicy nie szarpie kadrem.
  if (E.cel[0] > 0) {
    const p = W.p, c = E.cel, a = D.T / DEG, dx = c[1] - D.okret[OK.x], dy = c[2] - D.okret[OK.y], ma = W.rodzajU === CEL; p[0] = -dx * sin(a) + dy * cos(a); p[1] = -(dx * cos(a) + dy * sin(a)); p[2] = c[3] - D.okret[OK.z]; p[3] = p[2] + c[4]; p[4] = p[2] - c[4];
    const odOsi = abs(Math.atan2(p[1], p[0])) * DEG;
    if (odOsi < (ma ? W.czas < N.cel.trzyma ? 95 : N.cel.puszcza : N.cel.bierze)) { const s = ma && odOsi > 3 && W.strona ? W.strona : p[1] < 0 ? -1 : 1, z = W.z; W.arg[1] = N.wychylenie; spojrz(D, s); przejdz(D, CEL); W.strona = s; const kat = max(78, z[1]); ustaw(D, z[0], kat, yDla(kat), razyDla(kat)); return; }
  }

  // Zaraz po wyjściu z ciasnego miejsca najpierw odjazd i szeroki widok, dopiero potem szukanie szczegółów. Tak samo, dopóki kadr sam się jeszcze obraca, i po dużym zwrocie.
  const zwrot = W.zwrot > 20 || W.poZwrocie > 0;
  if (W.otwarcie > N.otwarcie.trwa - 2.6 || abs(D.R.pos[RD.turn]) > 14 || zwrot) {
    if (W.otwarcie > 0) { W.otwarcie -= dt; const q = N.otwarcie; przejdz(D, OTWARCIE); ustaw(D, zwrot || abs(D.R.pos[RD.turn]) > 14 ? 0 : W.stronaOtwarcia * q.bok, q.kat, q.y, q.razy); } else { przejdz(D, BAZA); bazowe(D); } return;
  }
  if (W.poPostoju > 0) { przejdz(D, BAZA); bazowe(D); return; }      // gracz właśnie ruszył: najpierw jego droga
  // Kadr ucieka przed ścianą i ze spojrzenia w bok nic nie zostaje: patrzy przed dziób, dopóki nie zrobi się miejsce.
  if (D.wolno < .95) { if (W.rodzajU !== WIDOK || W.czas > 1.5) { if (W.rodzajU === WIDOK) W.nieWidac[W.nr] = W.t + 8; przejdz(D, BAZA); bazowe(D); if (W.otwarcie > 0) W.otwarcie -= dt; return; } }
  szukajWidoku(D);
  const obecny = W.rodzajU === WIDOK, naj = W.najOcena, ta = W.obecnaOcena, wolno = W.czas >= N.najkrocej, inna = W.najStrona !== W.strona;
  let zmien = false;
  if (obecny) { if (ta <= 0) zmien = naj >= N.prog && (!inna || wolno); else if (wolno && naj > ta * (inna ? N.zmianaStrony : N.przewaga)) zmien = true; }
  else zmien = naj >= N.prog && (wolno || W.rodzajU === BAZA || W.rodzajU === OTWARCIE || W.rodzajU === POSTOJ);
  if (zmien) { W.arg[0] = .5; ocen(D, W.najNr); if (widacMiejsce(D, W.najNr)) przejdz(D, WIDOK, W.najNr, W.najStrona); }
  if (W.rodzajU === WIDOK) {
    W.arg[0] = .5; ocen(D, W.nr); const o = W.wyn[0], z = W.z; if (W.otwarcie > 0) W.otwarcie -= dt;
    if (o > .3 * N.prog || W.czas < 1.5 && o > 0) {
      if (W.czas > N.nieRosnie && D.sila > 0) W.najwBok = min(W.najwBok, max(1, abs(D.R.goal[RD.look]) / D.sila));
      if (W.bezczynny > N.postoj.po && D.sila === 1) return postoj(D, dt, z[0]);
      // Niskie miejsce prosto przed dziobem widać i z ujęcia za rufą: kadr patrzy w dół dopiero, gdy się ku niemu obraca.
      const za = N.baza.kat, k1 = z[1] < za ? za + (z[1] - za) * gladko((abs(z[0]) - 2) / 9) : z[1], kat = min(k1, najnizej(D) - wyzej(D)); ustaw(D, z[0], kat, yDla(kat), razyDla(kat)); return; }
    przejdz(D, BAZA);
  }
  if (W.otwarcie > 0) { W.otwarcie -= dt; const q = N.otwarcie; przejdz(D, OTWARCIE); ustaw(D, W.stronaOtwarcia * q.bok, q.kat, q.y, q.razy); return; }
  if (W.bezczynny > N.postoj.po && D.sila === 1) return postoj(D, dt, 0);
  przejdz(D, BAZA); bazowe(D);
}
/** Ujęcie za rufą. Dziobem ku miastu oko wisi nad nabrzeżem, gdzie kominy mają ponad 900 m, więc idzie wyraźnie wyżej; dziobem ku kosmosowi ma pod sobą niskie dachy. */
function bazowe(D) { const q = NASTAWY.baza, w = wyzej(D), kat = q.kat - w; ustaw(D, 0, kat, q.y - .003 * w, razyDla(kat), true); }
const wyzej = (D) => wPoprzek(D) * (sin(D.T / DEG - D.M.azTan) < 0 ? 16 : 5);
function wPoprzek(D) {      // także z wyprzedzeniem: gdzie dziób będzie po półtorej sekundy tego skrętu
  const a = D.T / DEG - D.M.azTan, za = a + przytnij(D.okret[OK.skret] * 1.6, -.9, .9); return gladko((max(abs(sin(a)), abs(sin(za))) - .3) / .45) * gladko((3200 - abs(D.M.bok)) / 1200);
}
/**
 * Postój: jeden bardzo wolny ruch w jedną stronę, chwila spokoju i dopiero potem ruch z powrotem. Zaczyna od strony, po której jest co oglądać, i podchodzi do oglądanego miejsca, a nie od niego; `look` — spojrzenie na to miejsce.
 * `W.dryf`: skąd [°], dokąd [°], ile trwa ruch [s], ile minęło [s], strona.
 */
function postoj(D, dt, look) {
  const W = D.W, q = NASTAWY.postoj, P = W.dryf;
  if (W.faza === 0) { const s = look ? sign(look) : D.V.odcinki[D.V.odcinek(D.M.luk)].strona * D.M.zwrot || -1, od = D.R.goal[RD.look], ku = s * max(q.bok, min(abs(look) + 7, 22)); P[4] = s; P[0] = od; P[1] = abs(ku - od) > 6 ? ku : W.nr >= 0 ? 0 : -s * q.powrot; P[2] = max(5, abs(P[1] - od) / q.tempo); P[3] = 0; }
  W.faza += dt; P[3] += dt; if (P[3] > P[2] + q.stoi) { const od = P[1]; P[0] = od; P[1] = od * P[4] > 0 && abs(od) > 9 ? (W.nr >= 0 ? 0 : -P[4] * q.powrot) : P[4] * q.bok; P[2] = abs(P[1] - od) / q.tempo; P[3] = 0; }
  if (W.rodzajU !== WIDOK) przejdz(D, POSTOJ); W.czas = min(W.czas, NASTAWY.najkrocej);      // oglądane miejsce nie nudzi się, dopóki okręt stoi
  const u = gladko(P[3] / P[2]), w = P[0] + (P[1] - P[0]) * u, kat = min(80.5, NASTAWY.widok.najnizej) - wyzej(D) - 2 * gladko(abs(w) / q.bok); ustaw(D, w, kat, yDla(kat), razyDla(kat));
}
