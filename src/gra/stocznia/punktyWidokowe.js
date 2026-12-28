// PUNKTY WIDOKOWE RINGU TERRA NOVY (czyste: bez three, DOM i okna): co na ringu warto pokazać, gdzie stoi, skąd wygląda najlepiej i na którym
// odcinku lotu kanałem patrzeć w tę stronę. Dla reżysera kadru (docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md). Kamera nic tu nie zmienia.
//
//   const V = utworzPunktyWidokowe(uklad, { dworce: dworceWlaczone(R), rozjazdy });      // raz, po `ukladStoczni`
//   V.miejsca[i]                       miejsce (pola niżej); numer = kolejność po łuku
//   V.najblizsze(luk, bok, z, wy)      do 12 najbliższych, od najbliższego: wy.ile, wy.nr[], wy.odl[] [m do bryły]
//   V.wOknie(luk, zwrot, wy)           miejsca, na które teraz warto patrzeć (zwrot +1 z lotem, −1 pod prąd): wy.nr[], wy.waga[] malejąco
//   V.cel(nr, luk, zwrot, cel)         punkt, w który patrzeć: cel[0…2] = luk, bok, z; przy długiej budowli przesuwa się razem z okrętem
//   V.odcinek(luk)                     numer odcinka ringu w V.odcinki; V.otwarcie(luk, zwrot) — numer najbliższego otwarcia widoku przed okrętem
//   V.przeswit                         prześwit oka (`przeswitOka.js`)
// `wy` z `nowyWynik()`. Zapytania niczego nie alokują.
//
// MIEJSCE: { nr, id, rodzaj, nazwa, luk, bok, z — środek bryły, dl, sz, wys — jej wymiary, r — promień, z0, z1 — spód i wierzch, waga 0…1, ranga
// 'perla' | 'warto' | 'tlo', strona −1 miasto / +1 kosmos / 0 nad osią, lico [łuk, bok] albo null (ze wszystkich stron), pod 'strop' | 'przez' | null,
// strop [m nad płaszczyzną gry] nad osią kanału, tor — widać je tylko z toru, okno { od, do } — odległość wzdłuż kanału od środka [m], z której
// zacząć i na której skończyć (ujemna — za środkiem), naj { od, odl, kat } — najlepsze miejsce kamery: metry przed środkiem, odległość, kąt od
// kursu [°], widok, widokWstecz 0…1 — jak dobrze wygląda z lotem i pod prąd, widac 0…1 — ile bryły widać nad krawędzią kanału z oka kamery w
// najlepszym miejscu (null: miejsce przy torze, tam rusztowań nie znamy), zDna — to samo z wysokości okrętu, okoMin — najniższe oko nad osią kanału [m nad
// płaszczyzną gry], z którego widać połowę (null: żadne do 3 km) }. Krawędź kanału leży 280–440 m POD płaszczyzną gry, więc z niej zwykle widać wszystko.
//
// SKĄD LICZBY. Miejsca z planów ringu, wymiary z obrysów modeli (`kadrRinguDane.json`). Widoczność to marsz promienia przez `przeswitOka` od oka nad
// osią kanału: przekrój kanału, zabudowa przed celem i krzywizna ringu działają same. Rzeczy powtarzalne (bramy G, pałace) mierzy jeden egzemplarz.
import DANE from './kadrRinguDane.json' with { type: 'json' };
import { maZrodloWelonu } from '../../game/miastoB/welon.js';
import { PLAN_TN, krawedzTarasu21, miejsceKorony21, rozwiniecie21, wPorcie21, zgiecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { WLOT_21, bramaWPrzerwie21, lukBramy21, sektorBramy21 } from '../../game/ringStocznia/bramy21.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { ODCINKI_TORU, PRZESLO_STARTU } from '../../game/tor21/trasa21.js';
import { ZJAZD_A } from '../../game/tor21/obwod21.js';
import { LACZNICA, LACZNICE } from '../../game/tor21/lacznice21.js';
import { WYMIARY_DWORCA, dworce21 } from '../../game/dworzec21/miejsca21.js';
import { MODULY_LEWA, POKLAD_LEWY, lewaOrbity21 } from '../../game/ringStocznia/lewa21.js';
import { brzegOrbity21 } from '../../game/ringStocznia/brzeg21.js';
import { KLIN_KULI, RODZAJE_WIEZ, wiezeOrbity21 } from '../../game/ringStocznia/wieze21.js';
import { utworzPrzeswit } from './przeswitOka.js';

const { brzeg: BRZEG, poziom: POZIOM, W: SZER, pancerz: PANCERZ } = PLAN_TN, B = DANE.pudla, RAD = Math.PI / 180, POL_KANALU = 1540;
/** Oko zwykłego kadru za rufą nad osią kanału i oko podniesione ponad krawędź [m]. Kadr: wysokość i szerokość na metr odległości (50°, 16:9). */
export const OKO_KANALU = 690;
const KADR_W = 2 * Math.tan(25 * RAD), KADR_S = KADR_W * 16 / 9;
/**
 * Kiedy warto patrzeć. `najmniej` — część wysokości kadru, od której miejsce coś znaczy; `skret` — bliżej osi kursu nie trzeba obracać kadru, a dalej niż
 * `bok` nie da się go utrzymać w kadrze przy obrocie o 25° [°]; `gora` — tangens kąta, pod którym mieści się jeszcze wierzch; `dal` [m]
 * w kanale i na torze; `pelno` — część kadru, przy której wygląda najlepiej.
 */
const OKNO = Object.freeze({ najmniej: .06, skret: 8, bok: 62, gora: .364, dal: 45000, dalTor: 150000, pelno: .48, rozbieg: 1500 });
const ZASIEG_SPISU = 60000, KUBELEK = 10000, W_WYNIKU = 12;

const RODZAJE = Object.freeze({      // waga — ile znaczy przy wyborze ujęcia
  bramaMiasta: 1, klif: 1, kolo: 1, zapadlisko: .95, wachlarz: .9, zagiel: .85, korona: .35, dworzec: .8, tunelR01: .75, halaC: .75, palma: .75, stocznia: .7, welon: .7, wir: .65,
  zwrotnica: .65, huta: .6, manta: .6, opera: .55, tunelToru: .55, terminal: .55, magazyn: .5, szczyt: .5, zjazd: .5, bramaG: .4, palac: .4, lacznica: .3, dworzecMiejski: .25,
  stacjaKolei: .7, portalKolei: .45, wiezaRogu: .4
});
export const nowyWynik = () => ({ ile: 0, nr: new Int32Array(W_WYNIKU), odl: new Float64Array(W_WYNIKU), waga: new Float64Array(W_WYNIKU) });
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Miejsce z pudła [luk0, bok0, z0, luk1, bok1, z1] w metrach ringu. */
function miejsce(id, rodzaj, nazwa, p, dane = {}) {
  const dl = p[3] - p[0], sz = p[4] - p[1], wys = p[5] - p[2], waga = dane.waga ?? RODZAJE[rodzaj];
  return { nr: -1, id, rodzaj, nazwa, luk: (p[0] + p[3]) / 2, bok: (p[1] + p[4]) / 2, z: (p[2] + p[5]) / 2, dl, sz, wys, r: Math.sqrt(dl * dl + sz * sz + wys * wys) / 2, z0: p[2], z1: p[5], waga, ranga: waga >= .75 ? 'perla' : waga >= .45 ? 'warto' : 'tlo',
    strona: p[1] > -POL_KANALU / 2 && p[4] < POL_KANALU / 2 ? 0 : (p[1] + p[4]) / 2 < 0 ? -1 : 1, lico: null, pod: null, strop: null, tor: false, okno: null, naj: null, widok: 1, widokWstecz: 1, widac: null, zDna: null, okoMin: null, wzor: null, ...dane };
}
const przesun = (p, luk, bok = 0, z = 0) => [p[0] + luk, p[1] + bok, p[2] + z, p[3] + luk, p[4] + bok, p[5] + z];

// ── Spis miejsc z planów ──
function spisRingu(uklad, P, dworce) {
  const o = uklad.droga?.orbita ?? null, L = [], zawin = (a) => a - P.obwod * Math.round(a / P.obwod), kurs = (k) => zawin((P.kat - k - Math.PI / 2) * P.r);
  // Porty i hala: na każdym ringu
  for (const [id, rodzaj, nazwa] of [['R01', 'stocznia', 'Stocznia R01'], ['H02', 'huta', 'Huta H02'], ['M03', 'magazyn', 'Magazyn M03'], ['P04', 'terminal', 'Terminal P04']]) {
    const p = uklad.punkty.porty.find((q) => q.id === id); if (!p) continue; const b = przesun(B[id], kurs(p.kurs)); b[1] = Math.max(b[1], POL_KANALU); b[2] = Math.max(b[2], -842);      // z kanału widać to, co stoi za jego krawędzią
    L.push(miejsce(id, rodzaj, nazwa, b, { lico: [0, -1] }));
  }
  L.push(miejsce('R01-tunel', 'tunelR01', 'Tunel pod dworcem R01', B.tunelR01.slice(), { pod: 'strop' }));
  const M = uklad.wymiary, h = kurs(uklad.punkty.srodek.kurs), pol = M.dlugosc / 2 + M.gruboscBramy + 1047; L.push(miejsce('hala-C', 'halaC', 'Megastacja C', [h - pol, -5020, -2480, h + pol, 5000, 3690], { pod: 'strop' }));
  if (!o) return L;

  const u = rozwiniecie21(o), montaz = uklad.droga.montaz, T = P.trasa;
  // Bramy G: tylko te, których portal stoi
  let wzorG = null;
  for (let i = 0; i < o.wloty.ile; i++) {
    const k = sektorBramy21(o, i); if (bramaWPrzerwie21(o, i) || !montaz.obecny(montaz.adres(k, montaz.pola.zaklad))) continue;
    const g = miejsce('G' + String(i + 1).padStart(4, '0'), 'bramaG', 'Brama G' + String(i + 1).padStart(4, '0'), przesun([B.portalG[0], WLOT_21.kanal, -842, B.portalG[3], 4400, 2400], zawin(lukBramy21(o, i))), { lico: [0, -1], wzor: wzorG }); wzorG ??= g; L.push(g);
  }
  // Lewa strona: stacja PORT i zjazdy szybkiej kolei. Doki są wszędzie jednakowe, a parkingi to płaskie płyty 5–8 km w bok: w lotach miary kadr pokazywał je
  // przez 11% czasu (zjazdy przez 71%), więc w spisie ich nie ma.
  const lewa = lewaOrbity21(o), PZ = MODULY_LEWA['portal-zjazdu'], H = MODULY_LEWA['hala-czolo'], z0 = POKLAD_LEWY.z;
  for (const q of lewa.odcinki) {
    if (q.stacja) L.push(miejsce('STACJA-' + q.id, 'stacjaKolei', q.nazwa, [q.hala[0], H.bok[0], z0, q.hala[0] + q.hala[1] * o.krok / 2, H.bok[1], H.z[1]], { lico: [0, -1] }));
    L.push(miejsce('PORTAL-' + q.id, 'portalKolei', 'Zjazd szybkiej kolei ' + (q.stacja ? q.id : 'km ' + Math.round(q.portal[0] / 1000)), [q.portal[0], PZ.bok[0], z0, q.portal[1], PZ.bok[1], PZ.z[1]], { lico: [-1, 0], waga: q.stacja ? .45 : .35 }));
  }
  // Wielkie wieże na rogach, gdzie brzeg się łamie: skos, mur i kula na tle kosmosu. Wież przy bramach pilnuje sama brama, a wieże na murze są za małe, żeby dla nich obracać kadr.
  if (o.przerwa && brzegOrbity21(o).miasta.length > 0) {
    const R = RODZAJE_WIEZ.rog, gora = R.podloga + R.kula.nad + KLIN_KULI * R.kula.R;
    for (const w of wiezeOrbity21(o).wieze) if (w.rodzaj === 'rog' && w.kurs !== 0) L.push(miejsce('WIEZA-' + w.id, 'wiezaRogu', 'Wielka wieża na rogu muru, km ' + Math.round(w.s / 1000), [w.s - R.rk, w.bok - R.rk, z0, w.s + R.rk, w.bok + R.rk, gora], { lico: [0, -1] }));
  }
  // Korony: zespoły z pełnym zgięciem tarasu. Bryłą jest cała nadwieszona ściana miasta, a sam pałac Korony stoi w głębi jej dachu i z kanału go nie widać (`palacKorony.okoMin`: oko
  // dopiero kilka kilometrów wyżej). Dlatego waga jest mała: kadr obrócony ku niej pokazuje długie zbocze, a nie pałac.
  const kr = {}; let wzorK = null;
  for (let i = 0; i < u.zespoly; i++) {
    const s = i * u.zespol; if (!miejsceKorony21(u, s) || wPrzerwie21(o, s, 1290)) continue; krawedzTarasu21(u, s, kr);
    let a = 0; while (a < 30000 && zgiecie21(u, s + a + 500) > .97) a += 500;
    const q = miejsce('KORONA-' + i, 'korona', 'Korona ' + (i + 1), [s - a, kr.y, 1200, s + a, kr.przod, kr.dach + 258], { luk: zawin(s), lico: [0, 1], palacKorony: { bok: kr.przod + (kr.tyl - kr.przod) * .126, z0: kr.dach - 28, z1: kr.dach - 28 + B.Korona[5] }, wzor: wzorK }); wzorK ??= q; L.push(q);
  }
  // Pałace przy bulwarze: tylko najwyższy z trzech modeli (686 m), dwa na każde 37 km miasta
  const pA = B['Arkadia-2']; let wzorP = null;
  for (let k = 0; k < u.powtorzenia; k++) for (const [s0, t, typ] of DANE.zabudowa.palace) {
    const s = zawin(k * u.okres + s0 * u.skala); if (typ !== 2 || wPorcie21(o, s, t, 905)) continue;
    const q = miejsce(`PALAC-${k}-${s0}`, 'palac', 'Pałac przy bulwarze', przesun([pA[0], -pA[4], pA[2], pA[3], -pA[1], pA[5]], s, BRZEG - t, POZIOM), { lico: [0, 1], wzor: wzorP }); wzorP ??= q; L.push(q);
  }
  // Dworce
  const W = WYMIARY_DWORCA;
  for (const d of dworce) {
    if (d.rodzaj === 'sciana') {
      const s = zawin((d.od + d.do) / 2), a = s - d.dl / 2, b = s + d.dl / 2; L.push(miejsce(d.id, 'dworzec', 'Dworzec ' + d.nazwa, [a, -W.taras.g1, W.kondygnacje[0].z, b, -W.wieza.lico, W.taras.z1 + 160], { waga: d.id === 'TN-P' ? .6 : .8, lico: [0, 1] }));
      if (d.brzegi.includes(1)) L.push(miejsce(d.id + '-HALA', 'dworzec', 'Wielka hala i molo: ' + d.nazwa, [a, W.wieza.lico, W.kondygnacje[0].z, b, W.molo.g1, W.hala.wezglowie + W.hala.strzalka], { waga: .7, lico: [0, -1] }));
    }
    else { const p = B['miejski-' + d.styl]; L.push(miejsce(d.id, 'dworzecMiejski', 'Dworzec ' + d.nazwa, przesun([p[0], -p[4], p[2], p[3], -p[1], p[5]], zawin(d.s), d.bok, d.z), { lico: [0, 1] })); }
  }
  if (T) spisToru(L, uklad.droga.korpus.przerwa.rampy[0], T, zawin);
  if (o.miastoB) spisPalmy(L, o.miastoB.uklad, zawin);
  return L;
}
/** `w` — otwór rampy w dnie kanału { od, do } (`opisPrzerwy21`). */
function spisToru(L, w, T, zawin) {
  const Z = -3600, tor = { tor: true };
  L.push(miejsce('BRAMA', 'bramaMiasta', 'Brama miasta A', przesun([B.brama[0], -5400, -842, B.brama[3], 5400, 7080], T.sA), { pod: 'strop' }));
  L.push(miejsce('KLIF', 'klif', 'Klif', przesun(B.klif, T.sB), { ...tor, pod: 'strop', lico: [-1, 0] }));
  L.push(miejsce('TUNEL-WLOT', 'tunelToru', 'Wlot tunelu pod miasto B', [T.sB - 1700, -2800, Z - 700, T.sB, 2800, Z + 830], { ...tor, pod: 'strop', lico: [-1, 0] }));
  L.push(miejsce('RAMPA', 'zjazd', 'Wylot tunelu: rampa do kanału miasta B', [zawin(w.od), -1255, -2850, zawin(w.do), 1255, -2350], { strona: 0, waga: .35 }));
  if (!T.obwod) return;
  L.push(miejsce('ZWROTNICA', 'zwrotnica', 'Zwrotnica: miasto albo obwód', przesun([-2000, -1210, -950, 6000, 1210, 2060], T.sRozjazdu, 0, Z), { ...tor, pod: 'strop' }));
  const k = T.sRingu(T.koniecJazdy(1e9)); L.push(miejsce('ZJAZD-A', 'zjazd', 'Zjazd z obwodu przed Bramą', [k - 2000, ZJAZD_A.bok - 900, -950, k + 4000, ZJAZD_A.bok + 900, 200], tor));
  LACZNICE.forEach((n, i) => { const p = B['lacznica-dworzec-' + ['ogrody', 'towarowy', 'maszt'][i]], S = T.lacznice; S.R[0] = S.srodki[i]; S.gdzie(); L.push(miejsce('LACZNICA-' + n, 'lacznica', ['Przystań ogrodów Grzbietu', 'Dworzec towarowy pasa fabrycznego', 'Przystań na Strunie'][i], przesun(p, S.srodki[i], S.R[1], Z + S.R[2] - LACZNICA.nad), tor)); });
}
/** Budowla Palma Nova → miejsce: obrys obrócony w planie, lico = +Y modelu (0° patrzy na kanał). */
function zPalmy(U, zawin, id, rodzaj, nazwa, q, dane = {}) {
  const p = DANE.palma.budowle[id].pudlo, c = Math.cos(q.obrot * RAD), s = Math.sin(q.obrot * RAD), mx = (p[0] + p[3]) / 2, my = (p[1] + p[4]) / 2, a = (p[3] - p[0]) / 2, b = (p[4] - p[1]) / 2;
  const x = q.x + mx * c + my * s, g = q.g + mx * s - my * c, rx = a * Math.abs(c) + b * Math.abs(s), rg = a * Math.abs(s) + b * Math.abs(c), l = zawin(U.droga(x));
  return miejsce(id.toUpperCase(), rodzaj, nazwa, [l - rx, BRZEG - g - rg, POZIOM + q.h + p[2], l + rx, BRZEG - g + rg, POZIOM + q.h + p[5]], { lico: [s, c], ...dane });
}
function spisPalmy(L, U, zawin) {
  const D = U.dane, F = DANE.palma, jedyna = (id) => ({ ...D.jedyne.find((q) => q.id === id), h: F.budowle[id].h }), Z = D.zapadlisko, w = (x0, g1, h0, x1, g0, h1) => [zawin(U.droga(x0)), BRZEG - g1, POZIOM + h0, zawin(U.droga(x0)) + x1 - x0, BRZEG - g0, POZIOM + h1];
  const k = zPalmy(U, zawin, 'kolo', 'kolo', 'Koło Fortuny', { x: D.kolo.s[0], g: D.kolo.s[1], h: D.kolo.h, obrot: D.os }, { pod: 'przez', otworKola: D.kolo.r - 120 }); k.lico = [Math.cos(D.os * RAD), -Math.sin(D.os * RAD)]; k.dwaLica = true; L.push(k);
  L.push(miejsce('ZAPADLISKO', 'zapadlisko', 'Zapadlisko', w(Z.x - Z.a, Z.g + Z.b, D.dno, Z.x + Z.a, Z.g, D.bulwar), { lico: [0, 1] }));
  const pa = D.palma; L.push(miejsce('PALMA', 'palma', 'Palma: tarasy wody', w(pa.srodek[0] - pa.r, pa.srodek[1] + pa.r, 14, pa.srodek[0] + pa.r, pa.srodek[1] - pa.r, pa.liscie.length * pa.dh / 2 + 14), { lico: [Math.sin(-D.os * RAD), Math.cos(D.os * RAD)] }));
  L.push(zPalmy(U, zawin, 'zagiel', 'zagiel', 'Pałac „Żagiel” na palmie', jedyna('zagiel')));
  L.push(zPalmy(U, zawin, 'wir', 'wir', 'Pałac gier „Wir”', jedyna('wir')));
  L.push(zPalmy(U, zawin, 'wachlarz', 'wachlarz', 'Kasyno „Wachlarz”', jedyna('wachlarz')));
  L.push(zPalmy(U, zawin, 'grzywacz', 'opera', 'Opera „Grzywacz”', jedyna('grzywacz')));
  L.push(zPalmy(U, zawin, 'manta', 'manta', 'Terminal „Manta”', jedyna('manta')));
  // Nad dużą Ziemią Welon spada z misy własnego źródła, a jego ramiona patrzą na okręt nadlatujący kanałem.
  const zr = maZrodloWelonu(U.orbita), we = zr ? F.zrodlo.welon : F.welon, k0 = F.zrodlo.kat * RAD; L.push(miejsce('WELON', 'welon', zr ? 'Welon: wodospad z misy nad wzgórzami' : 'Welon: wodospad ze ściany miasta', w(we[0], we[4], we[2], we[3], we[1], we[5]), { lico: zr ? [Math.sin(k0), Math.cos(k0)] : [0, 1] }));
  F.szczyty.forEach(([x, g, h], i) => L.push(miejsce('GOLFSZTROM-' + (i + 1), 'szczyt', `Golfsztrom: szczyt ${i + 1}`, w(x - 350, g + 120, 20, x + 350, g - 120, h + 20), { waga: h > 1100 ? .5 : .4 })));
}

// ── Pomiar miejsca: widoczność, okno, najlepsza kamera ──
const WYSOKOSCI = [.2, .35, .5, .65, .8, .92], OCZY = [-1200, -900, -600, -450, -300, -150, 0, 300, 700, 1200, 2000, 3000];
/** Cel promienia leży tyle metrów przed licem, a promień kończy się tyle przed celem: w siatkach własna bryła celu jest większa o oczko. */
const PRZED_LICEM = 260, ZAPAS_CELU = 250;
/** O ile przed okrętem leży cel na długiej budowli [m]: przy tym kącie mieści się w kadrze obróconym o 25°. */
const przedDziobem = (b) => b + 1500;
function pomiar(m, P, A, C) {
  const pol = m.dl / 2, dlugie = m.dl > 6000, b = Math.max(0, Math.abs(m.bok) - Math.min(m.sz / 2, dlugie ? 1e9 : 400)), zOka = m.tor ? -3600 + 480 : OKO_KANALU, ukos = m.pod === 'strop', os = ukos || m.strona === 0, tg = (k) => Math.tan(k * RAD);
  /** Miejsce celu wzdłuż łuku względem środka, gdy okręt jest `a` przed środkiem: środek, wjazd pod strop albo punkt sunący po długiej budowli. */
  const gdzie = (a) => (ukos ? -pol : dlugie ? Math.max(-pol, Math.min(pol, przedDziobem(b) - a)) : 0);
  /** Część bryły widoczna z oka na wysokości `z`, `a` metrów przed środkiem; `zwrot` — z której strony nadlatuje okręt. */
  const widac = (a, z, zwrot = 1) => {
    A[0] = m.luk - zwrot * a; A[1] = 0; A[2] = z; let ile = 0; const przod = m.bok - m.strona * (m.sz / 2 + PRZED_LICEM);
    for (let i = 0; i < 6; i++) { C[0] = m.luk + zwrot * gdzie(a) + (i & 1 ? .3 : -.3) * (ukos ? 0 : Math.min(m.dl, 3000)); C[1] = os ? (i & 1 ? 1 : -1) * (i > 1 ? POL_KANALU + 900 : 600) : przod; C[2] = m.z0 + m.wys * WYSOKOSCI[i]; if (P.wolne(A, C, ZAPAS_CELU) === 1) ile++; }
    return ile / 6;
  };
  const rozmiar = Math.max(m.wys, Math.min(m.dl * KADR_W / KADR_S, 2.5 * m.wys)), wierzch = Math.max(0, m.z1 - zOka) / OKNO.gora;
  let od = Math.min(m.tor ? OKNO.dalTor : OKNO.dal, rozmiar / (OKNO.najmniej * KADR_W)); if (!os && !m.tor) od = Math.min(od, b / tg(OKNO.skret)); od += pol;
  let koniec = ukos ? pol : os ? 0 : Math.max(b / tg(OKNO.bok), wierzch > b ? Math.sqrt(wierzch * wierzch - b * b) : 0) - (dlugie ? pol : 0);
  if (od < koniec + 2800) od = koniec + 2800;      // najkrótsze ujęcie: 4 s przy 700 m/s
  // Na torze przed miastem rusztowania toru nie ma w planie: widoczności tam nie zgadujemy (`widac` null), okno liczy sama wielkość.
  const w2 = [null, null], N = 5;
  for (let q = 0; q < 2; q++) {
    const zwrot = q ? -1 : 1; let start = koniec;
    for (let i = 0; i <= N; i++) {
      const a = koniec + (od - koniec) * (i / N) ** 1.6, w = m.tor ? 1 : widac(a, zOka, zwrot), f = Math.max(1, a + gdzie(a)), D = Math.sqrt(f * f + b * b + (m.z - zOka) ** 2), kat = Math.atan2(b, f) / RAD; if (w >= .3) start = a;
      let lico = 1; if (m.lico) { const c = (-zwrot * f * m.lico[0] - m.bok * m.lico[1]) / Math.sqrt(f * f + m.bok * m.bok); lico = m.dwaLica ? Math.abs(c) : Math.max(0, c); }
      const pelno = Math.log(rozmiar / (KADR_W * D) / OKNO.pelno), ocena = Math.exp(-pelno * pelno / 1.6 - (kat > 42 ? ((kat - 42) / 14) ** 2 : 0)) * (.45 + .55 * lico) * (.1 + .9 * w);
      if (!w2[q] || ocena > w2[q].ocena) w2[q] = { ocena, od: a, odl: D, kat, w, start: 0 };
    }
    w2[q].start = start;
  }
  const [z, pod] = w2, zwrot = z.ocena >= pod.ocena * .98 ? 1 : -1, N1 = zwrot > 0 ? z : pod, naj = Math.max(z.ocena, pod.ocena, 1e-9);
  m.widok = +(z.ocena / naj).toFixed(2); m.widokWstecz = +(pod.ocena / naj).toFixed(2);
  m.okno = Object.freeze({ od: Math.round(Math.max(z.start, pod.start, koniec + 2800)), do: Math.round(koniec) });
  m.naj = Object.freeze({ od: Math.round(N1.od), odl: Math.round(N1.odl), kat: Math.round(N1.kat) });
  if (m.tor) return;
  m.widac = +N1.w.toFixed(2); m.zDna = +widac(N1.od, 0, zwrot).toFixed(2);
  for (let i = 0; i < OCZY.length && m.okoMin === null; i++) if (widac(N1.od, OCZY[i], zwrot) >= .5) m.okoMin = OCZY[i];
  // strop nad osią kanału: najniższe miejsce, w którym oko lecące w górę trafia na bryłę
  if (ukos) { let s = 1e9; for (let i = -4; i <= 4; i++) { let y = 0; while (y < 2600) { const d = P.oka(m.luk + i * pol / 5, 0, y); if (d < 5) { s = Math.min(s, y); break; } y += Math.max(5, d); } } m.strop = s < 1e9 ? Math.round(s / 10) * 10 : null; }
  // Sam pałac Korony stoi 1,4 km za krawędzią nawisu: z jakiego oka widać jego połowę, najbliżej jak się da i z daleka
  if (m.palacKorony) {
    const K = m.palacKorony; K.okoMin = null;
    for (let i = 0; i < 16 && K.okoMin === null; i++) for (const a of [0, 8000, 20000, 40000]) { A[0] = m.luk - a; A[1] = 0; A[2] = i * 1000; let ile = 0; for (let k = 0; k < 4; k++) { C[0] = m.luk; C[1] = K.bok + 788; C[2] = K.z0 + (K.z1 - K.z0) * (.2 + .25 * k); if (P.wolne(A, C, ZAPAS_CELU) === 1) ile++; } if (ile >= 2) { K.okoMin = i * 1000; break; } }
  }
}

// ── Odcinki o wspólnym charakterze ──
/** Charakter odcinka: nazwa dla ludzi i strona, po której jest co oglądać. */
export const CHARAKTERY = Object.freeze({
  taras: ['Wysoki taras z nawisem', -1], stok: ['Miasto na stoku', -1], rownina: ['Otwarte miasto i planeta', -1], stocznia: ['Stocznia R01', 1], tunel: ['Tunel pod dworcem R01', 0], hala: ['Megastacja C', 0], port: ['Port', 1],
  dworzec: ['Dworzec w ścianie kanału', -1], wyrzutnia: ['Wyrzutnia i Brama', 0], grzbiet: ['Tor: Grzbiet', -1], struna: ['Tor: Struna', -1], akcelerator: ['Tor: pas fabryczny', 1], akwedukt: ['Tor: Akwedukt', -1],
  laguna: ['Palma Nova: laguna przy kanale', -1], zapadlisko: ['Palma Nova: Zapadlisko', -1], palma: ['Palma Nova: palma i park', -1], marina: ['Palma Nova: marina i „Wachlarz”', -1], brzeg: ['Palma Nova: Złoty Brzeg', -1]
});
function spisOdcinkow(uklad, P, L, dworce) {
  const o = uklad.droga?.orbita ?? null, pasy = [], obwod = P.obwod, w = (a) => a - obwod * Math.floor(a / obwod), dodaj = (od, doKonca, rodzaj, rang) => { const a = w(od), dl = doKonca - od; if (a + dl > obwod) pasy.push([a, obwod, rodzaj, rang], [0, a + dl - obwod, rodzaj, rang]); else pasy.push([a, a + dl, rodzaj, rang]); };
  const m = (id) => L.find((q) => q.id === id), h = m('hala-C'); dodaj(0, obwod, 'rownina', 0);
  if (o) {
    const u = rozwiniecie21(o), n = o.liczba; let od = 0, byl = null;
    for (let i = 0; i <= n; i++) { const f = i < n ? zgiecie21(u, (i + .5) * o.krok) : -1, r = f >= .6 ? 'taras' : f >= .12 ? 'stok' : f >= 0 ? 'rownina' : null; if (r !== byl) { if (byl && byl !== 'rownina') dodaj(od, i * o.krok, byl, 1); od = i * o.krok; byl = r; } }
    for (const d of dworce) if (d.rodzaj === 'sciana') dodaj(d.od, d.do, 'dworzec', 4);
    if (o.przerwa) { for (const [a, b, nazwa, , pod] of ODCINKI_TORU) if (!pod) dodaj(a * o.krok, b * o.krok, nazwa, 6); dodaj((PRZESLO_STARTU - 4) * o.krok, o.przerwa.od * o.krok, 'wyrzutnia', 5); }
    if (o.miastoB) { const U = o.miastoB.uklad, Z = U.dane.zapadlisko; for (const [a, b, r] of [[-560, Z.x - Z.a, 'laguna'], [Z.x - Z.a, Z.x + Z.a, 'zapadlisko'], [Z.x + Z.a, 20300, 'palma'], [20300, 25700, 'marina'], [25700, U.dane.x[1], 'brzeg']]) dodaj(U.droga(a), U.droga(b), r, 3); }
  }
  for (const id of ['H02', 'M03', 'P04']) { const q = m(id); if (q) dodaj(q.luk - 8300, q.luk + 8300, 'port', 2); }
  dodaj(-9460, 17974, 'stocznia', 2); dodaj(B.tunelR01[0], B.tunelR01[3], 'tunel', 7); dodaj(h.luk - h.dl / 2, h.luk + h.dl / 2, 'hala', 7);
  const ciecia = [...new Set(pasy.flatMap((p) => [p[0], p[1]]))].sort((a, b) => a - b), wynik = [];
  // punkty cięcia dzielą obwód na kawałki; każdy bierze najważniejszy pas, sąsiednie z tym samym charakterem łączą się
  const zPasem = pasy.slice().sort((a, b) => a[0] - b[0]); let j = 0; const czynne = [];
  for (let i = 0; i + 1 < ciecia.length; i++) {
    const a = ciecia[i], b = ciecia[i + 1]; while (j < zPasem.length && zPasem[j][0] <= a) czynne.push(zPasem[j++]);
    if (b - a < 1) { if (wynik.length) wynik[wynik.length - 1].do = b; continue; }      // ten sam punkt policzony dwoma wzorami
    let n = null; for (let k = czynne.length - 1; k >= 0; k--) { if (czynne[k][1] <= a) czynne.splice(k, 1); else if (!n || czynne[k][3] > n[3]) n = czynne[k]; }
    const l = wynik[wynik.length - 1]; if (l && l.rodzaj === n[2]) l.do = b; else wynik.push({ nr: wynik.length, od: a, do: b, rodzaj: n[2], nazwa: CHARAKTERY[n[2]][0], strona: CHARAKTERY[n[2]][1] });
  }
  return wynik;
}

/** `dworce` — true, gdy przełącznik dworców jest włączony (albo gotowa lista z `dworce21`); `rozjazdy` — tor ma zwrotnicę i obwód. */
export function utworzPunktyWidokowe(uklad, { dworce = false, rozjazdy = false, przeswit = null } = {}) {
  const o = uklad.droga?.orbita ?? null, D = !o || !dworce ? [] : Array.isArray(dworce) ? dworce : dworce21(o), R = rozjazdy && !!o?.przerwa, P = przeswit ?? utworzPrzeswit(uklad, { dworce: D, rozjazdy: R }), obwod = P.obwod;
  const A = [0, 0, 0], C = [0, 0, 0], M = spisRingu(uklad, P, D).sort((a, b) => a.luk - b.luk).filter((m) => { if (m.rodzaj !== 'wiezaRogu') return true; pomiar(m, P, A, C); return m.widac >= .5; }), n = M.length;      // wieża za dokami nie jest widoczna z kanału, więc nie ma po co na nią patrzeć
  for (let i = 0; i < n; i++) { M[i].nr = i; if (!M[i].wzor && !M[i].okno) pomiar(M[i], P, A, C); }
  for (const m of M) if (m.wzor) { if (m.palacKorony) m.palacKorony.okoMin = m.wzor.palacKorony.okoMin; for (const k of ['okno', 'naj', 'widok', 'widokWstecz', 'widac', 'zDna', 'okoMin']) m[k] = m.wzor[k]; m.wzor = m.wzor.id; }
  const odcinki = spisOdcinkow(uklad, P, M, D);
  // Płaskie tablice dla zapytań: liczby w obiektach V8 pakuje osobno
  const LUK = new Float64Array(n), PUD = new Float64Array(n * 6), OKN = new Float64Array(n * 5), OD = Float64Array.from(odcinki, (q) => q.od); let najdalej = 0;
  M.forEach((m, i) => { LUK[i] = m.luk; PUD.set([m.dl / 2, m.bok, m.sz / 2, m.z, m.wys / 2, m.tor ? 1 : 0], i * 6); OKN.set([m.okno.od, m.okno.do, m.waga * m.widok, m.waga * m.widokWstecz, m.widac ?? 1], i * 5); najdalej = Math.max(najdalej, m.okno.od); });
  const kub = Math.ceil(obwod / KUBELEK), IND = new Int32Array(kub + 1); for (let k = 0, i = 0; k <= kub; k++) { while (i < n && LUK[i] < k * KUBELEK - obwod / 2) i++; IND[k] = i; }
  /** Numer pierwszego miejsca nie wcześniej niż `a` [m, −obwód/2 … obwód/2]. */
  const pierwsze = (a) => { let i = IND[Math.max(0, Math.min(kub, Math.floor((a + obwod / 2) / KUBELEK)))]; while (i < n && LUK[i] < a) i++; return i; };
  const Q = new Float64Array(6);      // 0 luk, 1 bok, 2 z, 3 zasięg — argumenty pętli bez liczb na stercie

  /** Wstawia numer do wyniku: `rosnaco` — po odległości, inaczej po wadze malejąco. */
  function wstaw(wy, nr, rosnaco) {
    const v = Q[4], T = rosnaco ? wy.odl : wy.waga; let k = wy.ile; if (k === W_WYNIKU) { if (rosnaco ? T[k - 1] <= v : T[k - 1] >= v) return; k--; } else wy.ile++;
    for (; k > 0 && (rosnaco ? T[k - 1] > v : T[k - 1] < v); k--) { wy.nr[k] = wy.nr[k - 1]; wy.odl[k] = wy.odl[k - 1]; wy.waga[k] = wy.waga[k - 1]; }
    wy.nr[k] = nr; wy.odl[k] = Q[5]; wy.waga[k] = rosnaco ? OKN[nr * 5 + 2] : v; if (rosnaco) wy.odl[k] = v;
  }
  function najblizsze(luk, bok, z, wy) {
    wy.ile = 0; Q[0] = luk - obwod * Math.round(luk / obwod); Q[1] = bok; Q[2] = z; const l0 = Q[0];
    let i = n ? pierwsze(Math.max(-obwod / 2, l0 - ZASIEG_SPISU)) : 0; if (l0 - ZASIEG_SPISU < -obwod / 2) i = pierwsze(l0 - ZASIEG_SPISU + obwod);      // przez szew: od końca listy, dalej od początku
    for (let q = 0; q < n; q++, i++) {
      if (i >= n) i -= n;
      let d = LUK[i] - l0; if (d > obwod / 2) d -= obwod; else if (d < -obwod / 2) d += obwod;
      if (d > ZASIEG_SPISU || d < -ZASIEG_SPISU) break;
      const p = i * 6, x = Math.max(0, Math.abs(d) - PUD[p]), y = Math.max(0, Math.abs(Q[1] - PUD[p + 1]) - PUD[p + 2]), h = Math.max(0, Math.abs(Q[2] - PUD[p + 3]) - PUD[p + 4]);
      Q[4] = Math.sqrt(x * x + y * y + h * h); wstaw(wy, i, true);
    }
    return wy.ile;
  }
  function wOknie(luk, zwrot, wy, naTorze = false) {
    wy.ile = 0; const l0 = luk - obwod * Math.round(luk / obwod), dal = naTorze ? najdalej : Math.min(najdalej, ZASIEG_SPISU); if (!n) return 0;
    let i = l0 - dal < -obwod / 2 ? pierwsze(l0 - dal + obwod) : pierwsze(l0 - dal);
    for (let q = 0; q < n; q++, i++) {
      if (i >= n) i -= n;
      let d = LUK[i] - l0; if (d > obwod / 2) d -= obwod; else if (d < -obwod / 2) d += obwod;
      if (d > dal || d < -dal) break;
      if ((PUD[i * 6 + 5] === 1) !== naTorze) continue;
      const a = d * zwrot, k = i * 5, od = OKN[k], koniec = OKN[k + 1]; if (a >= od || a <= koniec) continue;
      const r = Math.min(OKNO.rozbieg * (naTorze ? 8 : 1), (od - koniec) / 3), w = gladko((od - a) / r) * gladko((a - koniec) / r) * OKN[k + (zwrot > 0 ? 2 : 3)] * (.25 + .75 * OKN[k + 4]); if (w <= 0) continue;
      Q[4] = w; Q[5] = Math.abs(a); wstaw(wy, i, false);
    }
    return wy.ile;
  }
  /** Długa budowla (dworzec, stocznia, Zapadlisko): cel sunie przed dziobem wzdłuż niej, więc kadr nie wraca do środka, który już został z tyłu. */
  function cel(nr, luk, zwrot, wy) {
    const p = nr * 6, pol = PUD[p]; let d = luk - LUK[nr]; d -= obwod * Math.round(d / obwod);
    const b = Math.max(0, Math.abs(PUD[p + 1]) - PUD[p + 2]), x = pol > 3000 ? Math.max(-pol, Math.min(pol, d + zwrot * (b + 1500))) : 0;
    wy[0] = LUK[nr] + x; wy[1] = PUD[p + 1]; wy[2] = PUD[p + 3];
    return wy;
  }
  function odcinek(luk) { const a = luk - obwod * Math.floor(luk / obwod); let lo = 0, hi = OD.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (OD[m] <= a) lo = m; else hi = m - 1; } return lo; }

  // ── Otwarcia widoku: tu po ciasnym miejscu robi się szeroko ──
  const otwarcia = [], otworz = (id, luk, zwrot, strona, nazwa) => otwarcia.push({ id, luk: luk - obwod * Math.round(luk / obwod), zwrot, strona, nazwa });
  const t = B.tunelR01, hc = M.find((m) => m.id === 'hala-C'); otworz('TUNEL-R01', t[3], 1, -1, 'Wyjazd z tunelu R01'); otworz('TUNEL-R01', t[0], -1, 1, 'Wyjazd z tunelu R01 na stocznię'); otworz('HALA-C', hc.luk + hc.dl / 2, 1, -1, 'Wyjazd z megastacji C'); otworz('HALA-C', hc.luk - hc.dl / 2, -1, -1, 'Wyjazd z megastacji C');
  if (P.trasa) { otworz('BRAMA', P.trasa.sA + 2700, 1, -1, 'Za Bramą: planeta i odkryty tor'); const r = M.find((m) => m.id === 'RAMPA'); otworz('RAMPA', r.luk + r.dl / 2, 1, -1, 'Wyjazd z rampy do kanału miasta B'); }
  if (o?.miastoB) { const U = o.miastoB.uklad, Z = U.dane.zapadlisko; otworz('LAGUNA', U.droga(-560), 1, -1, 'Pierwszy widok laguny'); otworz('LAGUNA', U.droga(U.dane.x[1]), -1, -1, 'Pierwszy widok Złotego Brzegu'); otworz('ZAPADLISKO', U.droga(Z.x - Z.a), 1, -1, 'Zapadlisko otwiera się przy burcie'); otworz('ZAPADLISKO', U.droga(Z.x + Z.a), -1, -1, 'Zapadlisko otwiera się przy burcie'); }
  otwarcia.sort((a, b) => a.luk - b.luk);
  /** Numer najbliższego otwarcia przed okrętem lecącym w stronę `zwrot` albo −1. */
  function otwarcie(luk, zwrot) { let naj = -1, dl = Infinity; for (let i = 0; i < otwarcia.length; i++) { const q = otwarcia[i]; if (q.zwrot !== zwrot) continue; let d = (q.luk - luk) * zwrot; d -= obwod * Math.floor(d / obwod); if (d < dl) { dl = d; naj = i; } } return naj; }

  return Object.freeze({ miejsca: Object.freeze(M), odcinki: Object.freeze(odcinki), otwarcia: Object.freeze(otwarcia), przeswit: P, obwod, r: P.r, kat: P.kat, najblizsze, wOknie, cel, odcinek, otwarcie, id: (id) => M.find((m) => m.id === id) ?? null });
}
/** Dalekie strony miasta: pancerz od planety i szerokość tarasu, wspólne z planem (dla narzędzi). */
export const PRZEKROJ_MIASTA = Object.freeze({ brzeg: BRZEG, poziom: POZIOM, szerokosc: SZER, pancerz: PANCERZ });
