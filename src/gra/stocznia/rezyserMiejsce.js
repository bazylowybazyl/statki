// REŻYSER KADRU: GDZIE JEST OKRĘT (czyste: bez three, DOM i okna). Bierze rozpoznanie z `kadrRingu.js` i uzupełnia miejsca, w których zwykłe prowadzenie
// się urywa: odkryty tor za Bramą miasta A, dno kanału przy Zapadlisku i daleki dolot do bramy G. Podaje też kierunek, w którym kadr patrzy bez
// spojrzeń w bok, i kadr bezpieczny (dzisiejszy za rufą). Woła `rezyserRingu.js` co klatkę.
import { WLOT_21, lukBramy21, najblizszaBrama21, sektorBramy21 } from '../../game/ringStocznia/bramy21.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { RD } from '../../game/cameraRig.js';

const { min, max, abs, sin, cos, sqrt, PI } = Math, POL = PI / 2, DEG = 180 / PI;
export const TOR = 1, DOK = 2, ZAPADLISKO = 3, RING = 4;
/** Numery w `D.okret` (Float64Array): miejsce w scenie, kurs, prędkość, czas klatki, skręt, wznoszenie. */
export const OK = Object.freeze({ x: 0, y: 1, z: 2, kurs: 3, vx: 4, vy: 5, dt: 6, skret: 7, vz: 8, ILE: 9 });
/** Wysokość kadru na metr odległości przy polu widzenia 50° (jak `KAMERA_GRY.fov`). */
export const SKALA = 2 * Math.tan(25 / DEG);
const KAT_POZA = 40;
export const zawin = (a) => a - 2 * PI * Math.round(a / (2 * PI));
export const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 1 do `pol`, płynnie do 0 na odcinku `zapas`. */
const pas = (od, pol, zapas) => gladko((pol + zapas - abs(od)) / zapas);

/** Dolot do bramy G: od ilu metrów kadr obraca się za rufę, jak szeroki jest lejek i jak blisko osi ma patrzeć dziób (cosinus). */
const DOLOT = Object.freeze({ od: 35000, lejek: .3, dziob: .72 });
/** Oko idzie tyle za okrętem: tak długo miejsce jest jeszcze ciasne po wylocie. */
const ZA_RUFA = 3300;
/** Kurs prawie wzdłuż kanału nie przenosi się na kadr w całości: poprawki sterem nie kołyszą widokiem. Największa różnica [rad]. */
const USPOKOJ = .3;
/** Wysokość kadru między murami Zapadliska [m]. */
const W_ZAPADLISKU = 2400;
/** Szyb Zapadliska jest odkryty, więc oko nie musi schodzić tak nisko jak pod dachem. */
const CIASNO_SZYBU = .45;
/** Dolot do doku: od tej prędkości [m/s] oko jest nisko za rufą, a im wolniej, tym wyżej, żeby przed zatrzymaniem było widać stanowisko i uchwyty. */
const DOLOT_DOKU = Object.freeze({ stoi: 60, leci: 220, ciasno: .36 });

export function utworzMiejsce() {
  return { kto: 0, wRingu: false, sila: 0, luk: 0, bok: 0, kat: 0, psi: 0, azTan: 0, zwrot: 1, ciasno: 0, skret: 0, strop: 0, T: 0, przerwa: false, wKanale: false, zBramy: false, zBoku: 0,
    // brama G w osi dolotu: `od` [m] od osi kanału na zewnątrz, `os` — kierunek do środka, `do` — dziób w stronę ringu
    brama: { jest: false, od: 0, bok: 0, os: 0, doSrodka: 0 } };
}
/** Różnica między kursem a tym, w którą stronę patrzy kadr, `d` w (−π/2, π/2): przy małych poprawkach 80% kursu, w poprzek kanału zero. Przyrost nigdy nie wyprzedza okrętu o więcej niż 15%. */
export const uspokojenie = (d) => .8 * USPOKOJ * Math.tanh(d / USPOKOJ) * (1 - abs(d) / POL);

/** Czy na kadr nakłada się kadr stacji kolei na lewym pokładzie: od przejęcia okrętu przez stację, aż zgaśnie za rufą. */
export const kadrStacji = (r) => { const P = r.tor?.poklad; return !!P && (P.prowadzi || P.naPlatformie || P.g > 0); };

/** Miejsce okrętu na tę klatkę; `D.M.T` — kierunek kadru bez spojrzeń w bok [°]. `D.okret` już wypełnione, `r` po `rozpoznajRing`. */
export function gdzieJest(D, r) {
  const M = D.M, O = D.okret, V = D.V, u = r.u, o = u.droga.orbita, x = O[OK.x], y = O[OK.y], z = O[OK.z], kurs = O[OK.kurs], dx = x - u.srodekRingu.x, dy = y - u.srodekRingu.y, a = Math.atan2(dy, dx), R = sqrt(dx * dx + dy * dy);
  const bok = M.bok = R - V.r, luk = M.luk = zawin(V.kat - a) * V.r; M.kat = a; M.azTan = a - PI; M.psi = zawin(kurs - a + POL);
  // Brama i dok z boku są ciasne tylko dla kogoś, kto w nie wlatuje albo właśnie z nich wyleciał i jeszcze nie ustawił się w osi kanału. Przelot obok nich
  // i zwrot w kanale naprzeciw bramy nie zniżają kadru: oko ma tam zwykłe miejsce, a ucieczką przed ścianą zajmuje się prześwit.
  const zBoku = r.kto === RING ? r.ciasnoTu - r.ciasnoKanalu : 0, poprzek = abs(sin(M.psi)); if (zBoku > .4 && bok > 1900) M.zBramy = true; else if (zBoku < .02 || bok < 1500 && poprzek < .3) M.zBramy = false;
  const ku = sin(M.psi) > 0 ? gladko((O[OK.vx] * cos(a) + O[OK.vy] * sin(a) - 20) / 80) : 0, wGlab = gladko((abs(bok) - 1500) / 800), udzial = max(wGlab, M.zBramy ? 1 : ku); M.zBoku = udzial > M.zBoku || !(O[OK.dt] > 0) ? udzial : M.zBoku + (udzial - M.zBoku) * (1 - Math.exp(-O[OK.dt] * 2)); const wBok = max(wGlab, gladko((poprzek - .35) / .4) * M.zBoku);
  // Stacja kolei na lewym pokładzie prowadzi okręt od pierwszej chwili, choć nad kanałem miejsce rozpoznaje jeszcze ring: rządzi wtedy jej kadr (`tor/kadrPokladu.js`), bez spojrzeń w bok.
  const kto = M.kto = kadrStacji(r) ? TOR : r.kto; M.ciasno = r.kto === RING ? r.ciasnoKanalu + (r.ciasnoTu - r.ciasnoKanalu) * wBok : r.kto === ZAPADLISKO ? CIASNO_SZYBU : r.ciasno; M.skret = r.kto === RING ? r.skret * M.zBoku : r.skret; M.strop = r.kto === ZAPADLISKO ? r.strop : WLOT_21.gora - 125 - z; M.wKanale = abs(bok) < 1700 && z < 2700;
  let sila = r.sila, wlot = r.wlot, os = r.kto === RING ? r.os : a - POL, spokoj = r.kto === RING ? 1 : 0;
  M.przerwa = !!(o && o.przerwa) && wPrzerwie21(o, luk);
  const v = O[OK.vx] * -sin(a - PI) + O[OK.vy] * cos(a - PI); if (abs(v) > 60) M.zwrot = v > 0 ? 1 : -1; else if (abs(cos(M.psi)) > .3) M.zwrot = cos(M.psi) > 0 ? 1 : -1;
  const B = M.brama; B.jest = false;
  if (kto !== TOR && kto !== DOK) {
    // Dno kanału i odkryty tor za Bramą: prowadzi oś ringu, tak samo jak w kanale obok.
    const wKanale = abs(bok) < 1900 ? pas(bok, 1540, 300) : 0;
    if (wKanale && z < 0 && z > -2800 && r.kto !== ZAPADLISKO) { if (wKanale > sila) sila = wKanale; spokoj = 1; }
    if (M.przerwa && z > -2800) { const s = pas(bok, 2400, 1800) * gladko((2700 - z) / 1225); if (s > sila) sila = s; spokoj = 1; }
    if (o && D.brama !== null && abs(bok) < 2600) { const q = D.brama, c = gladko((luk - q[0] + 4500) / 3000) * gladko((q[1] + ZA_RUFA + 3000 - luk) / 3000); if (c > M.ciasno) M.ciasno = c; }
    // Brama G przed dziobem
    if (o && bok > -1500 && bok < DOLOT.od) {
      const i = najblizszaBrama21(o, (o.kat - a) * o.r), b = o.kat - lukBramy21(o, i) / o.r, cb = cos(b), sb = sin(b), od = dx * cb + dy * sb - o.r, szer = dx * sb - dy * cb, m = u.droga.montaz;
      if (abs(szer) < 2100 + max(0, od - WLOT_21.koniec) * DOLOT.lejek && m.obecny(m.adres(sektorBramy21(o, i) + 1, m.pola.zaklad))) {
        B.od = od; B.bok = szer; B.os = b + PI; B.doSrodka = cos(kurs - B.os); B.jest = od < WLOT_21.koniec || B.doSrodka > DOLOT.dziob;
        if (B.jest && od > WLOT_21.kanal && B.doSrodka > DOLOT.dziob && z > -1500 && z < 2475) { sila = 1; if (od > WLOT_21.koniec) { wlot = 1; os = B.os; } }
      }
    }
  }
  // Dolot do doku i na oś portu: tak samo, z daleka i lejkiem
  if (kto !== TOR && kto !== DOK && bok > 14000 && bok < DOLOT.od && z > -1500 && z < 2475) for (let i = 0; i < u.punkty.porty.length; i++) {
    const p = u.punkty.porty[i], ex = x - p.x, ey = y - p.y, ca = cos(p.kurs), sa = sin(p.kurs), od = ey * ca - ex * sa, szer = abs(ex * ca + ey * sa) - (p.id === 'R01' ? 3110 : 0);
    if (od > 13000 && abs(szer) < 1700 + max(0, od - 14500) * DOLOT.lejek && cos(kurs) * sa - sin(kurs) * ca > DOLOT.dziob) { sila = 1; wlot = 1; }
  }
  M.sila = sila; M.wlot = wlot; M.wRingu = sila > (M.wRingu ? .001 : .004);
  if (kto === TOR) M.T = r.az; else if (kto === DOK) M.T = r.kierunek * DEG; else {
    const d0 = zawin(kurs - os), d = d0 > POL ? d0 - PI : d0 < -POL ? d0 + PI : d0; M.T = (kurs - POL - uspokojenie(d) * spokoj * (1 - wlot) * pas(bok, 1700, 1400)) * DEG;
  }
}

/**
 * Kadr bezpieczny: wzory `stepCameraRigRing`, tylko jako cele sprężyn i bez skracania ramienia przy ścianie (`r.sciana`): o ściany pyta prześwit. `D.Hman` — log wysokości kadru z samego kółka, reszta liczy się względem niego.
 * Wynik w `D.R.goal[safe*]`.
 */
export function celeBezpieczne(D, k, r) {
  const M = D.M, g = D.R.goal, p = D.R.pos, B = k.bitwa, base = k.viewH / k.zoom, reczny = B.reka ? base * Math.exp(-B.log) : base;
  if (M.kto === TOR) { D.Hman = r.logH; g[RD.safeTilt] = r.kat; g[RD.safeLog] = 0; g[RD.safeLift] = r.nad / Math.exp(r.logH); return; }
  const wDoku = M.kto === DOK && r.obsluga.faza !== 'naprowadza', maly = wDoku ? 1 : D.maly, blisko = r.najblizej && r.kto === DOK ? r.najblizej : 1950 * maly, przy = r.przybliz || 1, c = M.kto === DOK ? (wDoku ? 0 : DOLOT_DOKU.ciasno + (1 - DOLOT_DOKU.ciasno) * gladko((D.predkosc - DOLOT_DOKU.stoi) / (DOLOT_DOKU.leci - DOLOT_DOKU.stoi))) : M.ciasno, t = M.skret;
  D.Hman = Math.log(max(blisko, min(4200, reczny * .71 * maly * przy)));
  let w = max(min(blisko, 4200 - 1170 * c), min(4200 - 1170 * c, reczny * (.71 - .16 * c) * maly * przy)); w += (1670 * maly - w) * t;
  if (M.kto === ZAPADLISKO) w = min(w, W_ZAPADLISKU);      // szyb ma 6,6 na 3,9 km: krótsze ramię nie musi się co chwilę cofać przed murem
  g[RD.safeLog] = Math.log(w) - D.Hman;
  const h = Math.exp(D.Hman + p[RD.safeLog]), d = h / SKALA, lift = min(h * .078, max(0, M.strop - d * cos(88 / DEG))), kat = max(81 + 5 * t, Math.acos(min(1, max(0, (M.strop - lift) / d))) * DEG);
  g[RD.safeTilt] = 68 + (min(88, kat) - 68) * c;
  g[RD.safeLift] = .078 + (lift / h - .078) * c;
}
export const KADR_POZA_RINGIEM = KAT_POZA;
