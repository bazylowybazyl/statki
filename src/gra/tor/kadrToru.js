// KAMERA NA TORZE SZYBKIEGO RUCHU (moduł czysty). Ten sam rig co w ringu (`stepCameraRigRing`), z niskim kadrem tunelu na całej
// trasie. Wzór: `kamera_gry` w scripts/blender/tor21/wspolne/trasa.py, więc kadry w grze i na obrazach koncepcji są te same.
//
// Ramię pochyla się razem z torem, wziętym w połowie drogi między okiem a okrętem: przy parabolicznej rampie oko leży wtedy
// dokładnie nad szyną. Na jej końcach ramię wznosiłoby oko ponad skrajnię, więc strop maleje o nadwyżkę.
import { S_POWROTU, naPowrocie } from '../../game/tor21/trasa21.js';
import { KADR_OBWODU, prowadzObwod, utworzKadrObwodu } from './kadrObwodu.js';

export const KAMERA_TORU = Object.freeze({
  wyrzutnia: 3300, udzialUchwytow: .3,   // [m] po starcie: na tej drodze kadr otwartego kanału schodzi do niskiego kadru toru, zanim oko dojedzie do Bramy; tę część robi samo zamykanie uchwytów
  odkryty: 650, tunel: 575, rampa: 548,  // [m] prześwit nad osią lotu minus zapas: górny brzeg bliskiej płaszczyzny kamery sięga jeszcze 125–160 m wyżej
  przedTunelem: 30000, zapasTunelu: 6000, // [m] przed portalem: skąd kamera schodzi i gdzie już jest nisko
  przedRampa: 9000,                      // [m] przed rampą: skąd schodzi jeszcze trochę
  podObwodem: 490,                       // [m] powrót z miasta B: żebra obwodu wiszą nad pasem powrotnym 665 m nad osią, a bliska płaszczyzna sięga 160 m nad oko
  poPuszczeniu: 2600,                    // [m] za Koroną: do tego miejsca ramię leży jeszcze nad rampą
  wygasanie: 14000,                      // [m] dalej: na tej drodze niski kadr przechodzi w zwykły kadr kanału (przy 500 m/s 28 s, poniżej 1°/s)
  zawraca: Object.freeze([8, 40]),       // [°] odchylenie dzioba od toru: od którego i na jakim łuku kadr toru gaśnie
  najdalej: 3249,                        // [m] oko od okrętu przy najdalszym kółku pod dachem
  kadrStartu: 5600,                      // [m] wysokość kadru na starcie (kółko), daje najdalsze oko
  kadrMalego: 4.2, najblizejMalego: 1.3, // [długości okrętu] to samo dla małego okrętu i najbliższe kółko: jacht ma mieć w kadrze tyle, co Atlas
  najblizej: 1950,                       // [m] najmniejsza wysokość kadru w ringu (`stepCameraRigRing`)
  skala: 2 * Math.tan(25 * Math.PI / 180)  // wysokość kadru na metr odległości przy polu widzenia 50°
});

const DEG = Math.PI / 180;
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const T0 = KAMERA_TORU;

/** Wysokość kadru na starcie [m] dla okrętu o długości `dl`. */
export const kadrStartuToru = (dl) => Math.min(T0.kadrStartu, dl * T0.kadrMalego);

/**
 * Stan prowadzenia. `trzyma` ustawia klej z migawki toru, `prowadzi` — wynik tej klatki, `waga` — ile kadru toru zostało po
 * puszczeniu (1 → 0, nigdy z powrotem). `okret` { dl, nad } — jego długość i wysokość nad osią toru.
 */
export function utworzKadrToru(trasa, { dl = 1700, nad = 0 } = {}) {
  return { trasa, trzyma: false, uchwyt: 1, prowadzi: false, waga: 0, strop: 0, nad, najblizej: Math.min(T0.najblizej, dl * T0.najblizejMalego), s: 0, dl, wraca: false,
    obwod: utworzKadrObwodu(), skala: T0.skala, ped: null, kadr: { czynny: false, fov: 0, przesuniecie: [0, 0, 0] }, _w: { z: 0, kat: 0 }, _o: { z: 0, kat: 0 } };
}

/** Prześwit nad osią lotu dla oka [m]: na otwartym torze najwyżej, w tunelu niżej, na rampie najniżej, bo ramię patrzy tam pod górę. */
export function stropToru(trasa, s) {
  if (naPowrocie(s)) {      // z miasta B: rampa, tunel, na moście jeszcze niżej, bo za nim oko przejeżdża pod obwodem, a dopiero dalej wyżej
    const w = s - S_POWROTU, dno = trasa.sKorony - trasa.sRampy, P = trasa.powrot;
    return T0.rampa + (T0.tunel - T0.rampa) * gladko((w - dno - 4000) / T0.przedRampa) + (T0.podObwodem - T0.tunel) * gladko((w - P.wMostu - 8000) / 32000) + (T0.odkryty - T0.podObwodem) * gladko((w - P.wPasa - 18000) / 60000);
  }
  return T0.odkryty + (T0.tunel - T0.odkryty) * gladko((s - (trasa.sB - T0.przedTunelem)) / (T0.przedTunelem - T0.zapasTunelu))
    + (T0.rampa - T0.tunel) * gladko((s - (trasa.sRampy - T0.przedRampa)) / T0.przedRampa);
}

/**
 * Ile niskiego kadru toru ma okręt w drodze `s` (0…1). W wyrzutni nad okrętem jest niebo, więc kamera stoi jak w kanale miasta i widać
 * jarzma; przez łuk Bramy (prześwit 1600 m) oko przejeżdża już nisko.
 */
export function niskoNaTorze(trasa, s, uchwyt = 1) {
  const wraca = naPowrocie(s), od = wraca ? S_POWROTU : Math.min(trasa.sStart, trasa.sA);
  return s >= od + T0.wyrzutnia || !wraca && trasa.sStart >= trasa.sA ? 1 : T0.udzialUchwytow * gladko(uchwyt) + (1 - T0.udzialUchwytow) * gladko((s - od - 60) / (T0.wyrzutnia - 60));
}

/** Wysokość oka nad osią lotu w jego własnym miejscu, prostopadle do osi. `d` — ramię, `strop` — nastawa rigu, `pochyl` [rad]. */
export function okoNadOsia(K, s, z, d, strop, pochyl) {
  const h = d * T0.skala, nad = Math.min(h * .078, Math.max(0, strop - d * Math.cos(88 * DEG)));
  const kat = Math.min(88 * DEG, Math.max(81 * DEG, Math.acos(Math.min(1, Math.max(0, (strop - nad) / d))))) + pochyl;
  const o = K.trasa.os(s - nad * Math.sin(pochyl) - d * Math.sin(kat), K._o);
  return (z + nad * Math.cos(pochyl) + d * Math.cos(kat) - o.z) * Math.cos(o.kat);
}

/**
 * Wejście rigu ringu (`r` = `k.ring`) dla okrętu na platformie w punkcie sceny (x, y, z). Zwraca true, gdy kamerą rządzi tor:
 * na platformie i jeszcze przez chwilę po puszczeniu, dopóki oko nie zjedzie z krzywizny rampy.
 */
export function prowadzTor(r, x, y, z, kurs = 0) {
  const K = r.tor, T = K.trasa, o = T.o, dx = x - r.u.srodekRingu.x, dy = y - r.u.srodekRingu.y;
  // odległość oka z poprzedniej klatki; przed pierwszą — najdalsza
  const d = r.logH ? Math.exp(r.logH) / T0.skala : T0.najdalej;
  if (prowadzObwod(K, r, dx, dy, z, d, naPowrocie(K.droga) ? stropToru(T, K.droga) : T0.odkryty)) {
    K.waga = 1; K.prowadzi = true; K.kadr.czynny = false; r.najblizej = K.najblizej;
    if (K.ped) kadrPedu(K, K.ped.kadr, 0, d, K.obwod);
    return true;
  }
  let s = (o.kat - Math.atan2(dy, dx)) * o.r;
  s += o.obwod * Math.round((T.sKorony - s) / o.obwod);
  // powrót z miasta B: droga rośnie od Korony w stronę rampy, więc oko stoi po drugiej stronie okrętu; puszczony na stacji okręt od razu ma zwykły kadr kanału
  const wraca = K.trzyma && naPowrocie(K.droga); if (wraca) s = S_POWROTU + T.sKorony - s; else if (K.wraca && !K.trzyma && !K.obwod.poObwodzie) K.waga = 0; K.wraca = wraca;
  if (K.trzyma) { K.waga = 1; K.obwod.poObwodzie = false; } else if (K.obwod.poObwodzie) return wlotDoMiasta(K, r, s, z, kurs);
  else if (K.waga) {
    // okręt, który zawraca (np. do stacji przy Koronie), od razu wraca do zwykłego kadru kanału: kadr toru patrzy zawsze w stronę jazdy do miasta
    const bok = Math.abs(Math.sqrt(dx * dx + dy * dy) - o.r), q = kurs - (o.kat - s / o.r - Math.PI / 2), skret = Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) / DEG;
    K.waga = s < T.sKorony - 1500 ? 0 : Math.min(K.waga, 1 - gladko((skret - T0.zawraca[0]) / T0.zawraca[1]), 1 - gladko((s - T.sKorony - T0.poPuszczeniu) / T0.wygasanie), 1 - gladko((bok - 900) / 1100), 1 - gladko((Math.abs(z) - 600) / 400));
  }
  K.prowadzi = K.waga === 1; K.kadr.czynny = false;
  r.najblizej = T0.najblizej + (K.najblizej - T0.najblizej) * K.waga;
  if (!K.prowadzi) return false;
  K.s = s;
  const w = T.os(s - d / 2, K._w), kat = w.kat, cel = stropToru(T, s);
  let strop = cel - K.nad;
  for (let i = 0; i < 6; i++) {
    const nadwyzka = okoNadOsia(K, s, z, d, strop, kat) - cel;
    if (nadwyzka < .5) break;
    strop -= nadwyzka;
  }
  r.sila = 1; r.ciasno = K.trzyma ? niskoNaTorze(T, s, K.uchwyt) : 1;
  r.skret = r.sciana = 0;
  r.strop = K.strop = strop;
  r.pochyl = kat / DEG;
  r.kierunek = o.kat - T.sRingu(s - d / 2) / o.r - (wraca ? 0 : Math.PI);
  if (K.ped) kadrPedu(K, K.ped.kadr, o.kat - T.sRingu(s) / o.r + (wraca ? Math.PI : 0), d);
  return true;
}

/**
 * Za końcem obwodu okręt leci sam do Bramy miasta A nad odkrytym torem, gdzie kanał jeszcze nie prowadzi kamery. Niski kadr zostaje za rufą i
 * po drodze przechodzi w zwykły kadr kanału; prowadzenie kończy się w bramie albo gdy pilot odleci w bok.
 */
function wlotDoMiasta(K, r, s, z, kurs) {
  const T = K.trasa, B = KADR_OBWODU, doBramy = (s - T.sA) / (T.sRingu(T.koniecJazdy(1e12)) - T.sA), w = Math.min(gladko((doBramy + .25) / .9) + .0001, 1 - gladko((Math.abs(z) - 500) / 1500));
  K.prowadzi = false; K.kadr.czynny = false;
  if (s < T.sA - 1500 || s > T.sA + B.wlot + 2000 || w < .01) { K.obwod.poObwodzie = false; K.waga = 0; return false; }
  K.waga = w; r.najblizej = T0.najblizej + (K.najblizej - T0.najblizej) * w; r.sila = 1; r.ciasno = w; r.skret = r.sciana = 0; r.strop = K.strop; r.kierunek = kurs - Math.PI / 2;
  return true;
}

/**
 * Szarpnięcie, pole widzenia i drżenie z `pedToru.js` jako przesunięcie oka razem z celem: wzdłuż toru, więc oko nie wychodzi ponad
 * strop. Miara to kadr Atlasa: mały okręt ma oko bliżej i wszystko maleje razem z odległością. Nakłada je `krokKamery`.
 */
function kadrPedu(K, q, a, d, osie = null) {
  const k = K.kadr, m = Math.min(1, d / T0.najdalej), c = Math.cos(a), t = Math.sin(a), w = -q.cofniecie * m, p = k.przesuniecie;
  k.czynny = Math.abs(q.fov) > .01 || Math.abs(q.cofniecie) > .5 || q.bok !== 0;
  k.fov = q.fov;
  if (osie) { for (let i = 0; i < 3; i++) p[i] = osie.F[i] * w + osie.L[i] * q.bok * m + osie.G[i] * q.gora * m; return; }      // na obwodzie w ramie położonego toru
  p[0] = t * w + c * q.bok * m; p[1] = -c * w + t * q.bok * m; p[2] = q.gora * m;
}

/**
 * Za Koroną: kadr kanału policzony przez `rozpoznajRing` dostaje resztę niskiego kadru toru, więc kąt i odległość oka zmieniają się
 * na całym odcinku `wygasanie`, a nie w pierwszej klatce bez prowadzenia. Kierunek bierze się już z dzioba, jak w kanale.
 */
export function wygasTor(r) {
  const w = r.tor?.waga;
  if (!w) return;
  r.ciasno = Math.max(r.ciasno, w);
  r.strop += (r.tor.strop - r.strop) * w;
}
