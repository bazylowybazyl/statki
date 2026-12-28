// KAMERA NA TORZE SZYBKIEGO RUCHU (moduł czysty). Ten sam rig co w ringu (`stepCameraRigRing`), z niskim kadrem tunelu na całej
// trasie. Wzór: `kamera_gry` w scripts/blender/tor21/wspolne/trasa.py, więc kadry w grze i na obrazach koncepcji są te same.
//
// Ramię pochyla się razem z torem, wziętym w połowie drogi między okiem a okrętem: przy parabolicznej rampie oko leży wtedy
// dokładnie nad szyną. Na jej końcach ramię wznosiłoby oko ponad skrajnię, więc strop maleje o nadwyżkę.
//
// KOLEJ W MIEŚCIE A (trasa z siecią, odcinki drogi od 3 w górę): to samo ramię, tylko oś i kierunek biorą się z odcinka, bo szyna idzie tam w bok i w dół (`naSieci`). Na stacji
// na pokładzie i w drodze na nią kadr daje nakładka `kadrPokladu.js`. Stan jazdy wpisuje `stanKadru` prosto z migawki toru, to samo woła klej i testy.
import { S_POWROTU, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';
import { KADR_OBWODU, osiePozy, prowadzObwod, utworzKadrObwodu, zerujKadrObwodu } from './kadrObwodu.js';
import { prowadzLad } from './kadrLadu.js';
import { KADR_POKLADU, celKadruPokladu, krokKadruPokladu, utworzKadrPokladu, zerujKadrPokladu } from './kadrPokladu.js';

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
  przyblizanie: .5,                      // [ln/s] tak szybko kadr dochodzi do małego okrętu, który usiadł na platformie przy rampie
  zjazd: 465, poklad: 1100,              // [m] prześwit w zjeździe z pokładu (lico portalu) i na samym pokładzie, gdzie nad okiem jest niebo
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
    profilLuku: 1, luk: { fov: 0 }, obwod: utworzKadrObwodu(), skala: T0.skala, ped: null, kadr: { czynny: false, fov: 0, przesuniecie: [0, 0, 0] }, _w: { z: 0, kat: 0 }, _o: { z: 0, kat: 0 },
    droga: NaN, v: 0, wyjscie: 'port', najblizejOkretu: Math.min(T0.najblizej, dl * T0.najblizejMalego), z0: 0, lnP: 0, byloW: false, zOkretu: 0, kurs: 0,      // wyjście z pasa powrotnego, najbliższe kółko, zoom przy przejęciu okrętu, przybliżenie małego okrętu [ln]
    poklad: trasa.siec ? utworzKadrPokladu(dl) : null, nr: -1, przed: null, kres: null, _p: poza0(), _q: poza0() };      // odcinek, na którym jedzie okręt, poprzedni i ten, na którym skończył
}
const poza0 = () => ({ x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 });
/** Okręt przestawiony (start, F9): kadr nie pamięta poprzedniego miejsca. */
export function zerujKadrToru(K) { zerujKadrObwodu(K.obwod); K.profilLuku = 1; if (K.poklad) zerujKadrPokladu(K.poklad); K.waga = K.z0 = K.lnP = 0; K.nr = -1; K.przed = K.kres = null; }

/** Stan jazdy dla kamery z migawki toru `st` (`fiz.torStan`), raz na krok fizyki. */
export function stanKadru(K, st) {
  const k = st?.kolejka, P = K.poklad, f = k?.rodzaj === 'poklad' ? k.faza : null;
  K.trzyma = !!st?.trzyma; K.uchwyt = st?.uchwyt ?? 1; K.droga = K.trzyma ? st.s : NaN; K.wyjscie = st?.wyjscie ?? 'port';
  K.obwod.lad = K.trzyma && !!K.trasa.siec?.lad && !!K.trasa.odcinek(st.s).lad;
  if (!P) return;
  P.prowadzi = !K.trzyma && (f === 'naprowadza' || f === 'opada' || f === 'unosi');
  P.naPlatformie = K.trzyma && !K.obwod.lad && st.v === 0 && !!f; P.gotow = P.naPlatformie && !!k.droga && f !== 'odpina'; P.odjazd = K.trzyma && !K.obwod.lad && !P.naPlatformie && nrDrogi(st.s) >= 10; K.v = K.trzyma ? st.v : 0;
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

const PASMO = 1e8, odcinekNr = (T, nr) => T.odcinek(nr * PASMO);
/** Prześwit na odcinku sieci `q` dla oka `d` metrów za okrętem na drodze `u`: niżej jest już wtedy, gdy oko dojeżdża do przewężenia, a wyżej dopiero, gdy z niego wyjedzie. */
export function stropSieci(T, q, u, d) {
  const S = T0, oko = u - d;
  if (q.stacja) { const w = q.dane.wykop[0] - 1500, p = q.dane.portal[1]; return S.poklad + (S.zjazd - S.poklad) * gladko((oko - w) / (p - 400 - w)) + (S.tunel - S.zjazd) * gladko((oko - p) / 3000); }
  if (q.zwrot > 0) return S.tunel + (S.odkryty - S.tunel) * gladko((oko - T.sA - 1500) / 8000);
  return S.podObwodem + (S.tunel - S.podObwodem) * gladko((oko - q.uTunelu - 1000) / 8000) + (S.rampa - S.tunel) * gladko((u - q.uStopy + S.przedRampa) / S.przedRampa);
}
/** Poza szyny w drodze `v` odcinka `q`; za jego początkiem leży jeszcze poprzedni, a jego oś dopiero się prostuje. */
function zaOkretem(K, q, v, wy) { const p = K.przed; return (p && p.odKanalu && q.odKanalu && v < p.dl ? p : q).poza(v, 0, 0, wy); }

/** [s] stała czasowa wygładzania kąta w rigu ringu (`stepCameraRigRing`). */
const WYPRZEDZA = 1 / 7;
/** Nastawa stropu dla okrętu w drodze `u` na wysokości `z`, przy której oko zostaje pod prześwitem. */
function nastawa(K, q, u, z, d, kat) {
  const cel = stropSieci(K.trasa, q, u, d); let strop = cel - K.nad;
  for (let i = 0; i < 6; i++) { const nadwyzka = okoNadOsia(K, q.s0 + u, z, d, strop, kat) - cel; if (nadwyzka < .5) break; strop -= nadwyzka; }
  return strop;
}
/** Kadr za rufą na odcinku sieci `q` w drodze `u`: to samo ramię co na torze, z kierunkiem i pochyleniem szyny w połowie drogi między okiem a okrętem. */
function naSieci(K, r, z, d, q, u) {
  const T = K.trasa, w = zaOkretem(K, q, u - d / 2, K._p), pochyl = w.kat, kurs = w.kurs, dalej = u + K.v * WYPRZEDZA; let strop = nastawa(K, q, u, z, d, pochyl);
  // rig dochodzi do nastawy z opóźnieniem, a na łuku zjazdu zmienia się ona szybko: liczy się też ta, która będzie potrzebna za chwilę
  if (q.stacja && dalej > u) strop = Math.min(strop, nastawa(K, q, dalej, q.os(dalej, K._w).z + K.nad, d, zaOkretem(K, q, dalej - d / 2, K._p).kat));
  K.waga = 1; K.prowadzi = true; K.kadr.czynny = false; K.obwod.poObwodzie = false; K.s = q.s0 + u;
  r.najblizej = K.najblizej; r.sila = r.ciasno = 1; r.skret = r.sciana = 0; r.strop = K.strop = strop; r.pochyl = pochyl / DEG; r.kierunek = kurs - Math.PI / 2;
  if (K.ped) kadrPedu(K, K.ped.kadr, q.poza(u, 0, 0, K._q).kurs + Math.PI / 2, d);
  return true;
}

/**
 * Kolej w mieście A: true albo false — rządzi tym miejscem i wynik jest gotowy, null — zwykły tor (ring, obwód, powrót z miasta B). `x`, `y` względem środka ringu.
 */
function prowadzSiec(K, r, x, y, z, kurs, d) {
  const T = K.trasa, o = T.o, P = K.poklad, a = Math.atan2(y, x), promien = Math.sqrt(x * x + y * y), nr = K.trzyma ? nrDrogi(K.droga) : -1;
  let s = (o.kat - a) * o.r; s -= o.obwod * Math.round((s - (K.trzyma ? T.sRingu(K.droga) : 0)) / o.obwod);
  if (!K.trzyma && P.g > 0 && (Math.abs(s - P.s) > 5000 || Math.abs(promien - o.r - P.bok) > 3000)) zerujKadrPokladu(P);      // F9 w trakcie dokowania: kadr nie jedzie za okrętem przez pół ringu
  P.bok = promien - o.r; P.s = s; P.azToru = (a - Math.PI) / DEG;
  if (K.trzyma) {
    if (nr !== K.nr) { K.przed = K.nr >= 0 ? odcinekNr(T, K.nr) : null; K.nr = nr; }
    const q = odcinekNr(T, nr); K.kres = q; if (q.stacja) P.sciana = q.dane.od;
    if (nr > 2) return naSieci(K, r, z, d, q, q.zRingu(s));
    // tuż za włączeniem w odkryty tor oko jest jeszcze nad końcem tunelu, a droga ringu opisuje tam zejście z wyrzutni
    return nr === 0 && K.przed?.id === 'glowny' && s < K.przed.dl + 6000 ? naSieci(K, r, z, d, K.przed, s) : null;
  }
  K.nr = -1;
  if (P.prowadzi) {
    K.waga = 0; if (P.bok < KADR_POKLADU.trzymaBok) return null;
    K.prowadzi = false; K.kadr.czynny = false; r.najblizej = K.najblizej; r.sila = P.sila; r.ciasno = P.ciasno; r.skret = r.sciana = 0; r.strop = P.strop - z; r.kierunek = kurs - Math.PI / 2; return true;
  }
  const q = K.kres; if (!K.waga || !q || q.nr < 3) return null;
  // po puszczeniu przy porcie: tak jak za Koroną miasta B, tylko w drugą stronę ringu
  const po = q.zwrot * (s - q.naRing(q.dl)), w = kurs - (a - q.zwrot * Math.PI / 2), skret = Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) / DEG;
  K.waga = q.konczy !== 'kanal' || po < -1500 ? 0 : poPuszczeniu(K.waga, po, skret, Math.abs(P.bok), z);
  if (K.waga === 1) return naSieci(K, r, z, d, q, q.zRingu(s));
  K.prowadzi = false; K.kadr.czynny = false; r.najblizej = T0.najblizej + (K.najblizej - T0.najblizej) * K.waga; return false;
}
/** Ile kadru toru zostaje `po` metrów za końcem szyny: gaśnie z drogą, a okręt, który zawraca albo odlatuje w bok, od razu wraca do zwykłego kadru kanału. */
const poPuszczeniu = (waga, po, skret, bok, z) => Math.min(waga, 1 - gladko((skret - T0.zawraca[0]) / T0.zawraca[1]), 1 - gladko((po - T0.poPuszczeniu) / T0.wygasanie), 1 - gladko((bok - 900) / 1100), 1 - gladko((Math.abs(z) - 600) / 400));

/**
 * Raz na klatkę zablokowanej kamery, przed krokiem rigu: mały okręt ma w kadrze toru zajmować tyle, co duży, więc kadr przybliża się do niego o tyle, ile dzieli zoom gracza od kadru startu
 * dla jego długości. Kółko działa dalej, bo liczy się zoom z chwili przejęcia.
 */
export function przyblizTor(r, k, dt) {
  const K = r.tor, P = K.poklad, wziety = K.trzyma || !!P?.prowadzi;
  if (P?.prowadzi) {      // stacja obraca okręt najszybciej, jak wolno, a kanał nie przenosi na kamerę małych odchyleń dzioba i potem je nadgania: idzie się więc prosto za rufą, a różnica z chwili przejęcia gaśnie
    const prosto = K.kurs - Math.PI / 2, w = r.kierunek - prosto; if (P.czas === 0) P.odchyl = Math.atan2(Math.sin(w), Math.cos(w));
    r.kierunek = prosto + P.odchyl * (1 - gladko(P.czas / KADR_POKLADU.odchylenie));
  }
  if (wziety && !K.z0) K.z0 = k.zoomCel; else if (!wziety && !K.waga && !(P?.g > 0)) K.z0 = 0;
  const cel = K.trzyma && K.z0 ? Math.min(0, Math.log(kadrStartuToru(K.dl) * K.z0 / k.viewH)) : 0;
  if (P?.g > .98) { K.lnP = cel; if (K.trzyma) K.najblizej = K.najblizejOkretu; }      // kadr rigu jest teraz schowany pod kadrem stacji
  else if (K.trzyma || !K.waga) K.lnP += Math.max(-T0.przyblizanie * dt, Math.min(T0.przyblizanie * dt, cel - K.lnP));
  if (!K.trzyma && !K.waga && K.byloW) K.lnP = 0; K.byloW = !K.trzyma && K.waga > 0;
  const baza = r.obsluga ? r.obsluga.przybliz : 1; r.przybliz = baza * Math.exp(K.lnP * (K.byloW ? K.waga : 1));
}
const _baza = { az: 0, kat: 0, pochyl: 0 };
/**
 * Kadr stacji nałożony na gotowy krok rigu: poprawia `r.log` (z niego jest zoom na ekranie), a kąt i pochylenie oddaje w `K.poklad`. True, gdy nakładkę widać. `kadr` — kadr reżysera
 * z tej klatki (`rezyserRingu.js`, { az, kat, dLog }), gdy to on rządzi: wtedy nakładka zaczyna się od niego, a nie od samego rigu.
 */
export function nalozPoklad(r, k, dt, kadr = null) {
  const K = r.tor, P = K.poklad, dLog = kadr ? kadr.dLog : 0; if (!P) return false;
  _baza.az = kadr ? kadr.az : r.az; _baza.kat = kadr ? kadr.kat : r.kat + r.pochyl;
  if (!K.trzyma && P.bok < KADR_POKLADU.trzymaBok) { P.sila = r.sila; P.ciasno = r.ciasno; P.strop = r.strop + K.zOkretu; }      // kadr kanału, do którego wraca okręt po rezygnacji
  const ln0 = Math.log(k.viewH / k.zoom) - (k.bitwa?.log || 0), ln = ln0 - r.log - dLog, n = krokKadruPokladu(P, _baza, ln, K.z0 ? Math.log(K.z0 / k.zoom) : 0, T0.skala, dt);
  r.log = ln0 - n - dLog; return P.g > 0;
}
export { celKadruPokladu };

/**
 * Wejście rigu ringu (`r` = `k.ring`) dla okrętu na platformie w punkcie sceny (x, y, z). Zwraca true, gdy kamerą rządzi tor:
 * na platformie i jeszcze przez chwilę po puszczeniu, dopóki oko nie zjedzie z krzywizny rampy.
 */
export function prowadzTor(r, x, y, z, kurs = 0) {
  const K = r.tor, T = K.trasa, o = T.o, dx = x - r.u.srodekRingu.x, dy = y - r.u.srodekRingu.y;
  // odległość oka z poprzedniej klatki; przed pierwszą — najdalsza
  const d = r.logH ? Math.exp(r.logH) / T0.skala : T0.najdalej; K.zOkretu = z; K.kurs = kurs;
  if (K.obwod.lad) {
    prowadzLad(K, r, dx, dy, T0.odkryty);
    if (K.ped) {
      const Q = K.obwod;
      T.poza(K.droga, 0, 0, Q.P); osiePozy(Q.P, Q.F, Q.L, Q.G);
      kadrPedu(K, K.ped.kadr, 0, d, Q);
    }
    return true;
  }
  if (prowadzObwod(K, r, dx, dy, z, d, naPowrocie(K.droga) ? stropToru(T, K.droga) : stropPasa(K))) {
    K.waga = 1; K.prowadzi = true; K.kadr.czynny = false; r.najblizej = K.najblizej;
    if (K.ped) kadrPedu(K, K.ped.kadr, 0, d, K.obwod);
    if (K.poklad && K.nr !== nrDrogi(K.droga)) { K.nr = nrDrogi(K.droga); K.kres = odcinekNr(T, K.nr); K.przed = null; }
    return true;
  }
  if (K.poklad) { const w = prowadzSiec(K, r, dx, dy, z, kurs, d); if (w !== null) return w; }
  let s = (o.kat - Math.atan2(dy, dx)) * o.r;
  s += o.obwod * Math.round((T.sKorony - s) / o.obwod);
  // powrót z miasta B: droga rośnie od Korony w stronę rampy, więc oko stoi po drugiej stronie okrętu; puszczony na stacji okręt od razu ma zwykły kadr kanału
  const wraca = K.trzyma && naPowrocie(K.droga); if (wraca) s = S_POWROTU + T.sKorony - s; else if (K.wraca && !K.trzyma && !K.obwod.poObwodzie) K.waga = 0; K.wraca = wraca;
  if (K.trzyma) { K.waga = 1; K.obwod.poObwodzie = false; } else if (K.obwod.poObwodzie) return wlotDoMiasta(K, r, s, z, kurs);
  else if (K.waga) {
    // okręt, który zawraca (np. do stacji przy Koronie), od razu wraca do zwykłego kadru kanału: kadr toru patrzy zawsze w stronę jazdy do miasta
    const bok = Math.abs(Math.sqrt(dx * dx + dy * dy) - o.r), q = kurs - (o.kat - s / o.r - Math.PI / 2), skret = Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) / DEG;
    K.waga = s < T.sKorony - 1500 ? 0 : poPuszczeniu(K.waga, s - T.sKorony, skret, bok, z);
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

/** Prześwit na obwodzie, a przed zejściem do portu już taki jak na moście, nad którym wiszą żebra obwodu. */
function stropPasa(K) {
  const S = K.trasa.siec; if (!S || !K.trzyma) return T0.odkryty; const nr = nrDrogi(K.droga);
  return nr === S.powrot.nr ? T0.podObwodem : nr === 1 && K.wyjscie !== 'prosto' ? T0.odkryty + (T0.podObwodem - T0.odkryty) * gladko((K.droga - PASMO - S.port.u + 90000) / 60000) : T0.odkryty;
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
